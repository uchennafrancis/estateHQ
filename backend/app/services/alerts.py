"""The 90/60/30-day alerts. One calculation feeds both the screen and the daily emails."""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import date

from sqlalchemy import ColumnElement, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from ..models import AlertLog, Lease, Property, Unit, User
from ..schemas import AlertOut
from . import mailer
from .photos import history_by_unit, is_overdue

WINDOWS = (30, 60, 90)
URGENCY = {"overdue": 0, "today": 1, "30": 2, "60": 3, "90": 4}


@dataclass(frozen=True)
class Alert:
    out: AlertOut
    recipients: tuple[User, ...]
    dedupe_key: str


def window_for(days: int) -> str | None:
    """The tightest window a date falls in, or None when it is over 90 days away."""
    if days < 0:
        return "overdue"
    if days == 0:
        return "today"
    return next((str(window) for window in WINDOWS if days <= window), None)


def _when(days: int) -> str:
    if days == 0:
        return "expires today"
    unit = "day" if abs(days) == 1 else "days"
    return f"expires in {days} {unit}" if days > 0 else f"expired {-days} {unit} ago"


def _people(*users: User | None) -> tuple[User, ...]:
    return tuple({user.id: user for user in users if user}.values())


def _alert(unit: Unit, recipients: tuple[User, ...], dedupe: str, **fields: object) -> Alert:
    lease = unit.active_lease
    person = lease.tenant if lease else unit.owner
    out = AlertOut(
        unit_id=unit.id,
        unit_number=unit.unit_number,
        property_name=unit.building.name,
        state=unit.building.state,
        person=person.full_name if person else None,
        **{"due_date": None, "amount": None, **fields},
    )
    return Alert(out, recipients, f"{out.kind}:{unit.id}:{dedupe}")


def _lease_alert(unit: Unit, today: date) -> Alert | None:
    lease = unit.active_lease
    if lease is None:
        return None
    days = (lease.lease_end - today).days
    window = window_for(days)
    if window is None:
        return None
    return _alert(
        unit,
        _people(lease.tenant, unit.owner, unit.building.officer),
        f"{lease.id}:{window}",
        kind="lease",
        window=window,
        message=f"{lease.tenant.full_name}'s lease {_when(days)}.",
        due_date=lease.lease_end,
    )


def _statutory_alert(unit: Unit, today: date) -> Alert | None:
    if unit.owner is None or unit.statutory_lease_end is None:
        return None
    days = (unit.statutory_lease_end - today).days
    window = window_for(days)
    if window is None:
        return None
    return _alert(
        unit,
        _people(unit.owner, unit.building.officer),
        f"{unit.statutory_lease_end}:{window}",
        kind="statutory",
        window=window,
        message=f"{unit.owner.full_name}'s 100-year leasehold {_when(days)}.",
        due_date=unit.statutory_lease_end,
    )


def _maintenance_alert(unit: Unit, today: date) -> Alert | None:
    months = unit.unpaid_maint_months
    if months == 0:
        return None
    payer = unit.active_lease.tenant if unit.active_lease else unit.owner
    return _alert(
        unit,
        _people(payer, unit.building.officer),
        f"{today:%Y-%m}",
        kind="maintenance",
        window="overdue",
        message=f"{months} month{'s' if months > 1 else ''} of maintenance and sewage unpaid.",
        amount=unit.maint_arrears,
    )


def _photo_alert(unit: Unit, today: date, overdue_rooms: list[str]) -> Alert | None:
    if unit.occupancy_status != "Occupied" or not overdue_rooms:
        return None
    occupant = unit.active_lease.tenant if unit.active_lease else unit.owner
    return _alert(
        unit,
        _people(occupant, unit.building.officer),
        f"{today:%Y-%m}",
        kind="photos",
        window="overdue",
        message=f"Condition photos due: {', '.join(sorted(overdue_rooms))}.",
    )


def _by_urgency(alert: Alert) -> tuple[int, date, str, str]:
    out = alert.out
    return URGENCY[out.window], out.due_date or date.max, out.property_name, out.unit_number


async def find_alerts(db: AsyncSession, scope: ColumnElement[bool], today: date) -> list[Alert]:
    query = (
        select(Unit)
        .where(scope)
        .options(
            joinedload(Unit.building).joinedload(Property.officer),
            joinedload(Unit.owner),
            joinedload(Unit.active_lease).joinedload(Lease.tenant),
        )
    )
    units = (await db.scalars(query)).unique().all()
    photos = await history_by_unit(db, (unit.id for unit in units))

    found: list[Alert | None] = []
    for unit in units:
        overdue_rooms = [
            room for room, rows in photos[unit.id].items() if is_overdue(rows[0], today)
        ]
        found += (
            _lease_alert(unit, today),
            _statutory_alert(unit, today),
            _maintenance_alert(unit, today),
            _photo_alert(unit, today, overdue_rooms),
        )
    return sorted((alert for alert in found if alert), key=_by_urgency)


async def _claim(db: AsyncSession, alert: Alert) -> bool:
    """True the first time an alert is seen; the unique key settles any race."""
    query = (
        insert(AlertLog)
        .values(dedupe_key=alert.dedupe_key)
        .on_conflict_do_nothing()
        .returning(AlertLog.dedupe_key)
    )
    return (await db.execute(query)).scalar_one_or_none() is not None


async def notify(db: AsyncSession, alerts: Iterable[Alert]) -> int:
    """Queue one email per alert and person, once. Returns how many were queued."""
    queued = 0
    for alert in alerts:
        if not await _claim(db, alert):
            continue
        place = f"{alert.out.unit_number}, {alert.out.property_name}"
        amount = f"\nAmount: ${alert.out.amount:,.2f}" if alert.out.amount else ""
        for person in alert.recipients:
            if not person.is_active or not mailer.wants(person, "email_alerts"):
                continue
            queued += mailer.queue(
                db,
                person.email,
                f"estateHQ: {place}",
                f"Hello {person.full_name},\n\n{place}\n{alert.out.message}{amount}\n\n"
                "Sign in to estateHQ for the details.",
            )
    return queued
