"""Demo portfolio. Runs only when SEED_DEMO_DATA=true and the database has no buildings.

python -m app.seed              five buildings, 50 units
python -m app.seed --portfolio  the full case study: 50 buildings, 850 units

Dates are relative to the day of seeding, so "expires today" is true on that day.
"""

import argparse
import asyncio
import random
import secrets
import sys
import uuid
from collections import Counter, defaultdict
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .auth import hash_password
from .config import get_settings, today_local
from .database import Base, SessionLocal
from .models import (
    COMPANY_RENTAL,
    DIRECT_LEASE,
    MAINTENANCE,
    OWNER_OCCUPIED,
    OWNER_SUBLET,
    RENT_CATEGORIES,
    ROOMS,
    STATES,
    SUBLET_LEASE,
    AuditLog,
    InboxMessage,
    Lease,
    PaymentReceipt,
    Property,
    ReceiptCounter,
    RoomPhoto,
    Unit,
    User,
)
from .services.ledger import paid_until
from .services.photos import add_months

# The case-study mix from the implementation pack.
PORTFOLIO_MIX = {COMPANY_RENTAL: 410, OWNER_SUBLET: 290, OWNER_OCCUPIED: 150}
EXTRA_BUILDINGS = 45
FEE = Decimal("45.00")

FIRST_NAMES = (
    "Adaeze Bola Chidi Damilola Efe Fatima Gbenga Halima Ifeanyi Jide Kemi Lanre Musa Ngozi "
    "Obinna Patience Rotimi Sade Tunde Uche Yemi Zara Amaka Emeka Folake Hauwa Ikenna Simi"
).split()
LAST_NAMES = (
    "Adebayo Balogun Chukwu Danladi Ekwueme Fashola Garba Hassan Igwe Johnson Kalu Lawal "
    "Madu Nnamdi Okeke Peters Sanni Thomas Umeh Williams Yusuf Afolabi Bassey Eze"
).split()
NAME_STARTS = "Admiral Baobab Crescent Emerald Garnet Harmony Ivory Juniper Lagoon".split()
NAME_ENDS = ("Court", "Terraces", "Residences", "Place", "Gardens")
STREETS = {
    "Lagos": "Bourdillon Road, Ikoyi, Lagos",
    "FCT Abuja": "Gana Street, Maitama, Abuja",
    "Rivers": "Aba Road, Port Harcourt, Rivers",
    "Oyo": "Awolowo Avenue, Ibadan, Oyo",
    "Enugu": "Ogui Road, Enugu",
}

# code, name, state, address, caretaker, filler units, of which occupied
BUILDINGS = (
    ("EHQ-101", "Sunrise Heights", "Lagos", "14 Admiralty Way, Lekki Phase 1, Lagos",
     "Ahmed Musa", 10, 8),
    ("EHQ-102", "Cedar Court Residences", "FCT Abuja", "28 Aminu Kano Crescent, Wuse II, Abuja",
     "Ibrahim Danjuma", 8, 7),
    ("EHQ-103", "Coral Gardens", "Rivers", "9 Olu Obasanjo Road, Port Harcourt, Rivers",
     "Chinedu Eze", 9, 8),
    ("EHQ-104", "Palm Grove Towers", "Oyo", "21 Ring Road, Bodija Estate, Ibadan, Oyo",
     "Tunde Adeyemi", 9, 6),
    ("EHQ-105", "Hillcrest View Apartments", "Enugu", "6 Independence Layout, Enugu",
     "Obinna Nwosu", 8, 6),
)  # fmt: skip


@dataclass(frozen=True)
class Term:
    """What a seeded lease looks like."""

    days_left: int
    length_days: int
    cycle: int
    total: Decimal
    paid: Decimal
    deposit: Decimal


class Seeder:
    def __init__(self, db: AsyncSession, password_hash: str) -> None:
        self.db = db
        self.rows: list[Base] = []
        self.password_hash = password_hash
        self.today = today_local()
        self.random = random.Random(403)
        self.people: dict[str, User] = {}
        self.buildings: dict[str, Property] = {}
        self.receipts: list[PaymentReceipt] = []
        self.fixed_numbers: dict[uuid.UUID, int] = {}
        self.tenures: Counter[str] = Counter()
        self.filler_people = 0

    async def save(self) -> None:
        """Insert parents before children; rows are linked by id, not by relationship."""
        for table in Base.metadata.sorted_tables:
            self.db.add_all(row for row in self.rows if row.__table__ is table)
            await self.db.flush()
        await self.db.commit()

    def days_ago(self, days: int, hour: int = 10, minute: int = 0) -> datetime:
        day = self.today - timedelta(days=days)
        return datetime.combine(day, time(hour, minute), UTC)

    def person(self, name: str, email: str, role: str, *, can_sign_in: bool = True) -> User:
        user = User(
            id=uuid.uuid4(),
            full_name=name,
            email=email,
            phone=f"+234 80{self.random.randint(2, 9)} 555 0{self.random.randint(100, 199)}",
            role=role,
            password_hash=self.password_hash if can_sign_in else None,
            verified_at=datetime.now(UTC),
            preferences={},
        )
        self.rows.append(user)
        self.people[email] = user
        return user

    def filler_person(self, role: str) -> User:
        self.filler_people += 1
        first = FIRST_NAMES[self.filler_people % len(FIRST_NAMES)]
        last = LAST_NAMES[(self.filler_people * 7 + self.filler_people // 28) % len(LAST_NAMES)]
        email = f"{first}.{last}.{self.filler_people}@estatehq.com".lower()
        return self.person(f"{first} {last}", email, role, can_sign_in=False)

    def building(
        self, code: str, name: str, state: str, address: str, caretaker: str, officer: User
    ) -> Property:
        prop = Property(
            id=uuid.uuid4(),
            code=code,
            name=name,
            state=state,
            address=address,
            caretaker_name=caretaker,
            officer_id=officer.id,
        )
        self.rows.append(prop)
        self.buildings[code] = prop
        return prop

    def unit(
        self,
        prop: Property,
        number: str,
        bedrooms: int,
        tenure: str,
        *,
        owner: User | None = None,
        owned_since: date | None = None,
        occupied: bool = True,
        fee: Decimal = FEE,
        unpaid: int = 0,
        pending_rooms: tuple[str, ...] = (),
        photo_age: int = 60,
    ) -> Unit:
        unit_type = f"{bedrooms} Bedroom"
        unit = Unit(
            id=uuid.uuid4(),
            property_id=prop.id,
            unit_number=number,
            unit_type=unit_type,
            tenure_category=tenure,
            owner_id=owner.id if owner else None,
            statutory_lease_start=owned_since,
            statutory_lease_end=add_months(owned_since, 1200) if owned_since else None,
            occupancy_status="Occupied" if occupied else "Vacant",
            monthly_maint_fee=fee,
            unpaid_maint_months=unpaid,
            maint_accrued_through=self.today.replace(day=1),
        )
        self.rows.append(unit)
        self.tenures[tenure] += 1
        for room in ROOMS[unit_type]:
            done = occupied and room not in pending_rooms
            self.rows.append(
                RoomPhoto(
                    unit_id=unit.id,
                    room_name=room,
                    uploaded=done,
                    uploaded_at=self.today - timedelta(days=photo_age) if done else None,
                    inspector_note="Good condition (demo record, no image)" if done else None,
                )
            )
        return unit

    def lease(self, unit: Unit, tenant: User, term: Term) -> Lease:
        end = self.today + timedelta(days=term.days_left)
        start = end - timedelta(days=term.length_days)
        lease = Lease(
            id=uuid.uuid4(),
            unit_id=unit.id,
            tenant_id=tenant.id,
            lease_mode=SUBLET_LEASE if unit.owner_id else DIRECT_LEASE,
            rent_cycle_months=term.cycle,
            rent_total_due=term.total,
            rent_paid=term.paid,
            deposit_held=term.deposit,
            lease_start=start,
            lease_end=end,
            paid_until=paid_until(start, end, term.total, term.paid),
            tenancy_since=datetime.combine(start, time(8), UTC),
        )
        self.rows.append(lease)
        return lease

    def receipt(
        self,
        lease: Lease,
        officer: User,
        amount: Decimal,
        days_ago: int,
        *,
        months: int = 0,
        number: int | None = None,
    ) -> None:
        receipt = PaymentReceipt(
            id=uuid.uuid4(),
            lease_id=lease.id,
            unit_id=lease.unit_id,
            tenant_id=lease.tenant_id,
            recorded_by=officer.id,
            category=MAINTENANCE if months else RENT_CATEGORIES[lease.rent_cycle_months],
            amount=amount,
            months_covered=months,
            payment_method="Card / Portal" if months else "Bank Transfer",
            paid_at=self.days_ago(days_ago),
        )
        self.receipts.append(receipt)
        if number:
            self.fixed_numbers[receipt.id] = number

    def filler_unit(
        self, prop: Property, index: int, tenure: str, owners: list[User], *, occupied: bool,
        unpaid: int = 0,
    ) -> None:  # fmt: skip
        bedrooms = 2 + index % 2
        owner = None if tenure == COMPANY_RENTAL else owners[index % len(owners)]
        unit = self.unit(
            prop,
            f"Unit {'GHJKLMNP'[index // 10]}-{index % 10 + 1:02d}",
            bedrooms,
            tenure,
            owner=owner,
            owned_since=date(2012 + index % 10, 1 + index % 12, 1) if owner else None,
            occupied=occupied,
            unpaid=unpaid,
            photo_age=self.random.randint(10, 150),
        )
        if not occupied or tenure == OWNER_OCCUPIED:
            return
        days_left = self.random.choice((45, 75, 110, 160, 200, 250, 300, 340))
        cycle = (4, 6, 12)[index % 3]
        instalments = 12 // cycle
        total = Decimal((3600 if bedrooms == 2 else 4800) + 120 * (index % 5))
        lease = self.lease(
            unit,
            self.filler_person("tenant_sublet" if owner else "tenant_lease"),
            Term(days_left, 365, cycle, total, total, Decimal(1000)),
        )
        officer = next(user for user in self.people.values() if user.id == prop.officer_id)
        elapsed = 365 - days_left
        for step in range(instalments):
            self.receipt(
                lease, officer, total / instalments, elapsed * (step + 1) // (instalments + 1)
            )

    def number_receipts(self) -> None:
        """Number in date order within each year, around the numbers quoted in the report."""
        by_year: dict[int, list[PaymentReceipt]] = defaultdict(list)
        for receipt in sorted(self.receipts, key=lambda item: item.paid_at):
            by_year[receipt.paid_at.year].append(receipt)
        for year, receipts in by_year.items():
            fixed = {self.fixed_numbers[r.id] for r in receipts if r.id in self.fixed_numbers}
            free = (number for number in range(1, 100_000) if number not in fixed)
            used = []
            for receipt in receipts:
                number = self.fixed_numbers.get(receipt.id) or next(free)
                receipt.receipt_no = f"EHQ-{year}-{number:04d}"
                used.append(number)
            self.rows.extend(receipts)
            self.rows.append(ReceiptCounter(year=year, last_no=max(used)))


def _accounts(seed: Seeder) -> None:
    seed.person("Estate Manager", "admin@estatehq.com", "manager")
    seed.person("Amina Bello", "a.bello@estatehq.com", "officer")
    seed.person("Kerem Musa", "k.musa@estatehq.com", "officer")
    seed.person("Dr. Samuel Okafor", "s.okafor@estatehq.com", "owner")
    seed.person("Zainab Al-Mansoor", "z.mansoor@estatehq.com", "owner")
    seed.person("Kathryn Murphy", "k.murphy@estatehq.com", "tenant_lease")
    seed.person("Leslie Alexander", "l.alexander@estatehq.com", "tenant_sublet")


def _officer_for(seed: Seeder, state: str) -> User:
    email = "a.bello@estatehq.com" if state in ("Lagos", "FCT Abuja") else "k.musa@estatehq.com"
    return seed.people[email]


def _named_units(seed: Seeder) -> None:
    """The units quoted throughout the report and the prototype."""
    people, buildings = seed.people, seed.buildings
    bello = people["a.bello@estatehq.com"]
    okafor = people["s.okafor@estatehq.com"]
    mansoor = people["z.mansoor@estatehq.com"]

    a04 = seed.unit(
        buildings["EHQ-101"], "Unit A-04", 3, OWNER_SUBLET,
        owner=okafor, owned_since=date(2018, 1, 1), unpaid=2, photo_age=170,
        pending_rooms=("Kitchen", "Bathrooms & Sewage Trap"),
    )  # fmt: skip
    leslie = seed.lease(
        a04,
        people["l.alexander@estatehq.com"],
        Term(24, 360, 4, Decimal(4800), Decimal(4800), Decimal(1000)),
    )
    seed.receipt(leslie, bello, Decimal(1600), 310)
    seed.receipt(leslie, bello, Decimal(1600), 190)
    seed.receipt(leslie, bello, Decimal(135), 74, months=3, number=127)
    seed.receipt(leslie, bello, Decimal(1600), 60, number=151)

    c09 = seed.unit(
        buildings["EHQ-101"], "Unit C-09", 2, COMPANY_RENTAL,
        fee=Decimal("40.00"), unpaid=1, photo_age=155,
    )  # fmt: skip
    kathryn = seed.lease(
        c09,
        people["k.murphy@estatehq.com"],
        Term(0, 365, 12, Decimal(5400), Decimal(4350), Decimal(1200)),
    )
    seed.receipt(kathryn, bello, Decimal(4350), 37, number=188)

    seed.unit(
        buildings["EHQ-102"], "Unit B-02", 3, OWNER_OCCUPIED,
        owner=okafor, owned_since=date(2018, 1, 1),
    )  # fmt: skip
    seed.unit(
        buildings["EHQ-102"], "Unit D-01", 3, OWNER_SUBLET,
        owner=mansoor, owned_since=date(2020, 6, 1), occupied=False,
        fee=Decimal("50.00"), unpaid=1,
    )  # fmt: skip
    seed.unit(
        buildings["EHQ-103"], "Unit E-05", 2, COMPANY_RENTAL, occupied=False, fee=Decimal("35.00")
    )
    seed.unit(
        buildings["EHQ-104"], "Unit F-03", 3, OWNER_OCCUPIED,
        owner=mansoor, owned_since=date(2020, 6, 1), fee=Decimal("40.00"),
    )  # fmt: skip

    seed.rows.extend(
        (
            InboxMessage(
                unit_id=a04.id,
                sender_id=leslie.tenant_id,
                body="Hello team, could the caretaker check the kitchen sink trap before we "
                "upload the remaining 6-monthly condition photos?",
                created_at=seed.days_ago(2, 8, 40),
            ),
            InboxMessage(
                unit_id=a04.id,
                sender_id=bello.id,
                body="Confirmed. Ahmed Musa will be at Unit A-04 tomorrow morning, and "
                "Dr. Okafor can see this thread too.",
                created_at=seed.days_ago(2, 10, 15),
            ),
            AuditLog(
                actor_label="System",
                action="Demo portfolio created",
                created_at=seed.days_ago(0, 0),
            ),
        )
    )


def _filler_units(seed: Seeder, owners: list[User]) -> None:
    pattern = (COMPANY_RENTAL, OWNER_SUBLET, COMPANY_RENTAL, OWNER_OCCUPIED)
    arrears_left = 3
    for code, _, _, _, _, count, occupied_count in BUILDINGS:
        for index in range(count):
            occupied = index < occupied_count
            # An owner-occupied unit cannot stand vacant.
            tenure = pattern[index % 4] if occupied else COMPANY_RENTAL
            unpaid = 1 if arrears_left and index == 1 else 0
            arrears_left -= unpaid
            seed.filler_unit(
                seed.buildings[code], index, tenure, owners, occupied=occupied, unpaid=unpaid
            )


def _rest_of_portfolio(seed: Seeder) -> None:
    """Forty-five more buildings that bring the mix to exactly 410 / 290 / 150."""
    owners = [seed.filler_person("owner") for _ in range(60)]
    remaining = [
        tenure
        for tenure, target in PORTFOLIO_MIX.items()
        for _ in range(target - seed.tenures[tenure])
    ]
    seed.random.shuffle(remaining)
    base, extra = divmod(len(remaining), EXTRA_BUILDINGS)
    tenures = iter(remaining)
    for position in range(EXTRA_BUILDINGS):
        state = STATES[position % len(STATES)]
        start, end = NAME_STARTS[position // 5], NAME_ENDS[position % 5]
        prop = seed.building(
            f"EHQ-{106 + position}",
            f"{start} {end}",
            state,
            f"{10 + position} {STREETS[state]}",
            f"{FIRST_NAMES[position % 28]} {LAST_NAMES[position % 24]}",
            _officer_for(seed, state),
        )
        for index in range(base + (position < extra)):
            tenure = next(tenures)
            occupied = tenure == OWNER_OCCUPIED or seed.random.random() < 0.88
            seed.filler_unit(prop, index, tenure, owners, occupied=occupied)


async def seed_demo(db: AsyncSession, password: str, *, portfolio: bool = False) -> bool:
    """Returns False, changing nothing, when the database already holds buildings."""
    if await db.scalar(select(Property.id).limit(1)):
        return False
    seed = Seeder(db, hash_password(password))
    _accounts(seed)
    owners = [seed.filler_person("owner") for _ in range(8)]
    for code, name, state, address, caretaker, _, _ in BUILDINGS:
        seed.building(code, name, state, address, caretaker, _officer_for(seed, state))
    _named_units(seed)
    _filler_units(seed, owners)
    if portfolio:
        _rest_of_portfolio(seed)
    seed.number_receipts()
    await seed.save()
    return True


async def main() -> None:
    parser = argparse.ArgumentParser(prog="app.seed")
    parser.add_argument("--portfolio", action="store_true", help="seed all 50 buildings")
    args = parser.parse_args()
    settings = get_settings()
    if not settings.seed_demo_data:
        sys.stdout.write("SEED_DEMO_DATA is not true; nothing seeded.\n")
        return
    password = settings.seed_demo_password or secrets.token_urlsafe(12)
    async with SessionLocal() as db:
        created = await seed_demo(db, password, portfolio=args.portfolio)
    if not created:
        sys.stdout.write("The database already has buildings; nothing seeded.\n")
        return
    shown = "from SEED_DEMO_PASSWORD" if settings.seed_demo_password else password
    sys.stdout.write(f"Demo portfolio created. Demo account password: {shown}\n")


if __name__ == "__main__":
    asyncio.run(main())
