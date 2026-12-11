"""Every test runs against real PostgreSQL 16, built by the real migration."""

import atexit
import os
import subprocess
import sys
import tempfile
import uuid
from collections.abc import AsyncIterator, Callable
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from pathlib import Path

BACKEND = Path(__file__).resolve().parent.parent
_workdir = tempfile.mkdtemp(prefix="estatehq-tests-")

if "TEST_DATABASE_URL" in os.environ:
    _url = os.environ["TEST_DATABASE_URL"]
else:
    import pgserver

    _server = pgserver.get_server(Path(_workdir) / "pg", cleanup_mode="delete")
    atexit.register(_server.cleanup)
    _url = _server.get_uri().replace("postgresql://", "postgresql+asyncpg://")

# Set before the app is imported: settings and the engine are created at import time.
os.environ.update(
    DATABASE_URL=_url,
    APP_ENV="test",
    LOCAL_STORAGE_DIR=str(Path(_workdir) / "storage"),
    FRONTEND_URL="http://test",
    SMTP_HOST="",
    SMTP_PASSWORD="",
    R2_ACCOUNT_ID="",
)
subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], cwd=BACKEND, check=True)

import pytest  # noqa: E402
from httpx import ASGITransport, AsyncClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.ext.asyncio import AsyncSession  # noqa: E402

from app import models as m  # noqa: E402
from app.auth import (  # noqa: E402
    COOKIE_NAME,
    SESSION,
    create_token,
    login_limiter,
    signup_limiter,
    upload_limiter,
)
from app.config import today_local  # noqa: E402
from app.database import Base, SessionLocal  # noqa: E402
from app.main import app  # noqa: E402
from app.services.photos import create_checklist  # noqa: E402

HEADERS = {"x-ehq-client": "test"}


@pytest.fixture(autouse=True)
async def clean_state() -> AsyncIterator[None]:
    login_limiter.reset()
    signup_limiter.reset()
    upload_limiter.reset()
    yield
    tables = ", ".join(Base.metadata.tables)
    async with SessionLocal() as session:
        await session.execute(text(f"TRUNCATE {tables} CASCADE"))
        await session.commit()


@pytest.fixture
async def db() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session


Login = Callable[[m.User | None], AsyncClient]


@pytest.fixture
async def login() -> AsyncIterator[Login]:
    clients: list[AsyncClient] = []

    def open_client(user: m.User | None) -> AsyncClient:
        client = AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test", headers=HEADERS
        )
        if user:
            token = create_token(user, SESSION, timedelta(hours=1))
            client.cookies.set(COOKIE_NAME, token)
        clients.append(client)
        return client

    yield open_client
    for client in clients:
        await client.aclose()


@dataclass
class World:
    """Two buildings, each with its own officer, so every isolation rule has an outsider."""

    db: AsyncSession
    manager: m.User
    officer: m.User
    other_officer: m.User
    owner: m.User
    other_owner: m.User
    tenant: m.User
    subtenant: m.User
    building: m.Property
    other_building: m.Property
    company_unit: m.Unit
    sublet_unit: m.Unit
    owner_unit: m.Unit
    vacant_unit: m.Unit
    other_unit: m.Unit
    lease: m.Lease
    sublease: m.Lease

    async def reload(self, row: object) -> None:
        await self.db.commit()
        await self.db.refresh(row)


async def add_user(db: AsyncSession, role: str, name: str, **fields: object) -> m.User:
    user = m.User(
        full_name=name,
        email=f"{uuid.uuid4().hex[:12]}@example.com",
        role=role,
        preferences={},
        **{"verified_at": datetime.now(UTC), "password_hash": "unused", **fields},
    )
    db.add(user)
    await db.flush()
    return user


async def add_unit(db: AsyncSession, prop: m.Property, number: str, **fields: object) -> m.Unit:
    values = {
        "unit_type": "2 Bedroom",
        "tenure_category": m.COMPANY_RENTAL,
        "occupancy_status": "Vacant",
        "monthly_maint_fee": Decimal("45"),
        "maint_accrued_through": today_local().replace(day=1),
    }
    unit = m.Unit(property_id=prop.id, unit_number=number, **(values | fields))
    db.add(unit)
    await db.flush()
    create_checklist(db, unit)
    return unit


async def add_lease(db: AsyncSession, unit: m.Unit, tenant: m.User, **fields: object) -> m.Lease:
    start = today_local() - timedelta(days=100)
    values = {
        "lease_mode": m.SUBLET_LEASE if unit.owner_id else m.DIRECT_LEASE,
        "rent_cycle_months": 12,
        "rent_total_due": Decimal("1200"),
        "rent_paid": Decimal("0"),
        "deposit_held": Decimal("500"),
        "lease_start": start,
        "lease_end": start + timedelta(days=360),
        "paid_until": start,
        "tenancy_since": datetime.now(UTC) - timedelta(days=100),
    }
    lease = m.Lease(unit_id=unit.id, tenant_id=tenant.id, **(values | fields))
    db.add(lease)
    unit.occupancy_status = "Occupied"
    await db.flush()
    return lease


async def add_building(db: AsyncSession, code: str, officer: m.User) -> m.Property:
    prop = m.Property(
        code=code,
        name=f"Building {code}",
        state="Lagos",
        address="1 Test Road",
        officer_id=officer.id,
        caretaker_name="Ahmed Musa",
    )
    db.add(prop)
    await db.flush()
    return prop


@pytest.fixture
async def world(db: AsyncSession) -> World:
    people = {
        "manager": await add_user(db, "manager", "Mary Manager"),
        "officer": await add_user(db, "officer", "Amina Bello"),
        "other_officer": await add_user(db, "officer", "Kerem Musa"),
        "owner": await add_user(db, "owner", "Samuel Okafor"),
        "other_owner": await add_user(db, "owner", "Zainab Mansoor"),
        "tenant": await add_user(db, "tenant_lease", "Kathryn Murphy"),
        "subtenant": await add_user(db, "tenant_sublet", "Leslie Alexander"),
    }
    first = await add_building(db, "EHQ-101", people["officer"])
    second = await add_building(db, "EHQ-102", people["other_officer"])
    owned = {
        "owner_id": people["owner"].id,
        "statutory_lease_start": date(2018, 1, 1),
        "statutory_lease_end": date(2118, 1, 1),
    }
    sublet = {"tenure_category": m.OWNER_SUBLET, **owned}
    occupied = {"tenure_category": m.OWNER_OCCUPIED, "occupancy_status": "Occupied", **owned}
    units = {
        "company_unit": await add_unit(db, first, "C-09", unpaid_maint_months=2),
        "sublet_unit": await add_unit(db, first, "A-04", unpaid_maint_months=2, **sublet),
        "owner_unit": await add_unit(db, first, "B-02", unpaid_maint_months=1, **occupied),
        "vacant_unit": await add_unit(db, first, "V-01"),
        "other_unit": await add_unit(
            db, second, "Z-01", **(sublet | {"owner_id": people["other_owner"].id})
        ),
    }
    lease = await add_lease(db, units["company_unit"], people["tenant"])
    sublease = await add_lease(db, units["sublet_unit"], people["subtenant"], rent_cycle_months=4)
    await db.commit()
    return World(
        db=db,
        building=first,
        other_building=second,
        lease=lease,
        sublease=sublease,
        **people,
        **units,
    )


def payment(unit: m.Unit, amount: object, category: str = m.MAINTENANCE, **fields: object) -> dict:
    return {
        "unit_id": str(unit.id),
        "category": category,
        "amount": str(amount),
        "payment_method": "Bank Transfer",
        "idempotency_key": str(uuid.uuid4()),
        **fields,
    }


def lease_body(unit: m.Unit, **fields: object) -> dict:
    start = today_local()
    return {
        "unit_id": str(unit.id),
        "lease_mode": m.SUBLET_LEASE if unit.owner_id else m.DIRECT_LEASE,
        "tenant": {"full_name": "Jordan Taylor", "email": "Jordan@Example.com"},
        "rent_cycle_months": 12,
        "rent_total_due": "4800",
        "deposit_held": "1000",
        "lease_start": start.isoformat(),
        "lease_end": (start + timedelta(days=365)).isoformat(),
        **fields,
    }
