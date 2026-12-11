"""Relational schema (data stores D1-D7) plus the operational tables behind them."""

import uuid
from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

STAFF_ROLES = ("manager", "officer")
TENANT_ROLES = ("tenant_lease", "tenant_sublet")
ROLES = (*STAFF_ROLES, "owner", *TENANT_ROLES)
STATES = ("Lagos", "FCT Abuja", "Rivers", "Oyo", "Enugu")
UNIT_TYPES = ("2 Bedroom", "3 Bedroom")

COMPANY_RENTAL = "Company Yearly Rental"
OWNER_OCCUPIED = "100-Yr Owner (Owner-Occ.)"
OWNER_SUBLET = "100-Yr Owner (Sublet)"
TENURES = (COMPANY_RENTAL, OWNER_OCCUPIED, OWNER_SUBLET)

DIRECT_LEASE = "Direct Yearly Rental"
SUBLET_LEASE = "Sublet (Under 100-Yr Owner)"
LEASE_MODES = (DIRECT_LEASE, SUBLET_LEASE)

RENT_CYCLES = (4, 6, 12)
MAINTENANCE = "Maint. & Sewage"
RENT_CATEGORIES = {months: f"Rent Cycle ({months}-Mo)" for months in RENT_CYCLES}
PAYMENT_CATEGORIES = (*RENT_CATEGORIES.values(), MAINTENANCE)

ROOMS = {
    "2 Bedroom": (
        "Master Bedroom",
        "Bedroom 2",
        "Living & Dining",
        "Kitchen",
        "Bathrooms & Sewage Trap",
    ),
    "3 Bedroom": (
        "Master Bedroom",
        "Bedroom 2",
        "Bedroom 3",
        "Living & Dining",
        "Kitchen",
        "Bathrooms & Sewage Trap",
    ),
}


def _one_of(column: str, values: tuple[object, ...]) -> str:
    return f"{column} IN ({', '.join(repr(value) for value in values)})"


def _uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(
        primary_key=True, default=uuid.uuid4, server_default=func.gen_random_uuid()
    )


def _created_at() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), server_default=func.now())


class User(Base):
    """D1. `verified_at` means a manager vouched for the account or staff created it."""

    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(_one_of("role", ROLES), name="role"),
        CheckConstraint("email = lower(email)", name="email_lowercase"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    full_name: Mapped[str] = mapped_column(String(150))
    email: Mapped[str] = mapped_column(String(180), unique=True)
    password_hash: Mapped[str | None] = mapped_column(String(255))
    phone: Mapped[str | None] = mapped_column(String(40))
    role: Mapped[str] = mapped_column(String(32), index=True)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=text("true"), default=True)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    preferences: Mapped[dict] = mapped_column(JSONB, server_default=text("'{}'"), default=dict)
    created_at: Mapped[datetime] = _created_at()

    @property
    def is_staff(self) -> bool:
        return self.role in STAFF_ROLES

    @property
    def is_tenant(self) -> bool:
        return self.role in TENANT_ROLES


class Property(Base):
    """D2. A residential building."""

    __tablename__ = "properties"
    __table_args__ = (CheckConstraint(_one_of("state", STATES), name="state"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    code: Mapped[str] = mapped_column(String(24), unique=True)
    name: Mapped[str] = mapped_column(String(150))
    state: Mapped[str] = mapped_column(String(64), index=True)
    address: Mapped[str] = mapped_column(Text)
    officer_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    caretaker_name: Mapped[str] = mapped_column(String(150))
    created_at: Mapped[datetime] = _created_at()

    officer: Mapped[User | None] = relationship()
    units: Mapped[list["Unit"]] = relationship(
        back_populates="building", order_by="Unit.unit_number"
    )


class Unit(Base):
    """D3. An apartment. `owner_id` survives every sublet untouched."""

    __tablename__ = "units"
    __table_args__ = (
        UniqueConstraint("property_id", "unit_number"),
        CheckConstraint(_one_of("unit_type", UNIT_TYPES), name="unit_type"),
        CheckConstraint(_one_of("tenure_category", TENURES), name="tenure_category"),
        CheckConstraint(_one_of("occupancy_status", ("Occupied", "Vacant")), name="occupancy"),
        CheckConstraint(
            f"(tenure_category = '{COMPANY_RENTAL}') = (owner_id IS NULL)", name="owner_tenure"
        ),
        CheckConstraint("monthly_maint_fee > 0", name="maint_fee_positive"),
        CheckConstraint("unpaid_maint_months >= 0", name="unpaid_months_positive"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    property_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("properties.id", ondelete="RESTRICT"))
    unit_number: Mapped[str] = mapped_column(String(40))
    unit_type: Mapped[str] = mapped_column(String(24))
    tenure_category: Mapped[str] = mapped_column(String(48))
    owner_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    statutory_lease_start: Mapped[date | None] = mapped_column(Date)
    statutory_lease_end: Mapped[date | None] = mapped_column(Date)
    occupancy_status: Mapped[str] = mapped_column(
        String(24), server_default="Vacant", default="Vacant"
    )
    monthly_maint_fee: Mapped[Decimal] = mapped_column(Numeric(10, 2), server_default="45.00")
    unpaid_maint_months: Mapped[int] = mapped_column(Integer, server_default="0", default=0)
    # First day of the last month already charged; makes the monthly accrual idempotent.
    maint_accrued_through: Mapped[date] = mapped_column(Date)

    building: Mapped[Property] = relationship(back_populates="units")
    owner: Mapped[User | None] = relationship()
    leases: Mapped[list["Lease"]] = relationship(back_populates="unit")
    active_lease: Mapped["Lease | None"] = relationship(
        primaryjoin="and_(Unit.id == Lease.unit_id, Lease.status == 'Active')",
        viewonly=True,
        uselist=False,
    )

    @property
    def maint_arrears(self) -> Decimal:
        return self.monthly_maint_fee * self.unpaid_maint_months


class Lease(Base):
    """D4. One occupancy agreement. A renewal is a new row, so old ledgers stay intact."""

    __tablename__ = "leases"
    __table_args__ = (
        CheckConstraint(_one_of("lease_mode", LEASE_MODES), name="lease_mode"),
        CheckConstraint(_one_of("rent_cycle_months", RENT_CYCLES), name="rent_cycle"),
        CheckConstraint(_one_of("status", ("Active", "Ended", "Renewed")), name="status"),
        CheckConstraint("lease_end > lease_start", name="dates"),
        CheckConstraint("rent_total_due > 0", name="rent_due_positive"),
        CheckConstraint("rent_paid BETWEEN 0 AND rent_total_due", name="rent_paid_range"),
        CheckConstraint("deposit_refunded BETWEEN 0 AND deposit_held", name="deposit_range"),
        Index(
            "uq_leases_one_active_per_unit",
            "unit_id",
            unique=True,
            postgresql_where=text("status = 'Active'"),
        ),
        Index("ix_leases_status_lease_end", "status", "lease_end"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    unit_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT"), index=True
    )
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    lease_mode: Mapped[str] = mapped_column(String(48))
    rent_cycle_months: Mapped[int] = mapped_column(Integer)
    rent_total_due: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    rent_paid: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0", default=0)
    deposit_held: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0", default=0)
    deposit_refunded: Mapped[Decimal] = mapped_column(Numeric(12, 2), server_default="0", default=0)
    lease_start: Mapped[date] = mapped_column(Date)
    lease_end: Mapped[date] = mapped_column(Date)
    paid_until: Mapped[date] = mapped_column(Date)
    status: Mapped[str] = mapped_column(String(32), server_default="Active", default="Active")
    ended_on: Mapped[date | None] = mapped_column(Date)
    # Carried across renewals. Tenants see unit messages from this moment on, never earlier ones.
    tenancy_since: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    created_at: Mapped[datetime] = _created_at()

    unit: Mapped[Unit] = relationship(back_populates="leases")
    tenant: Mapped[User] = relationship()

    @property
    def rent_balance(self) -> Decimal:
        return self.rent_total_due - self.rent_paid


class PaymentReceipt(Base):
    """D5. Never edited or deleted; mistakes are voided with a reason."""

    __tablename__ = "payments_receipts"
    __table_args__ = (
        CheckConstraint(_one_of("category", PAYMENT_CATEGORIES), name="category"),
        CheckConstraint("amount > 0", name="amount_positive"),
        CheckConstraint(_one_of("status", ("Verified", "Voided")), name="status"),
        # Owner-occupied units pay maintenance without a lease; rent always needs one.
        CheckConstraint(
            f"category = '{MAINTENANCE}' OR lease_id IS NOT NULL", name="rent_needs_lease"
        ),
        Index("ix_payments_receipts_paid_at", "paid_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    receipt_no: Mapped[str] = mapped_column(String(32), unique=True)
    idempotency_key: Mapped[uuid.UUID] = mapped_column(unique=True, default=uuid.uuid4)
    lease_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("leases.id", ondelete="RESTRICT"), index=True
    )
    unit_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("units.id", ondelete="RESTRICT"), index=True
    )
    # The payer: the occupant, or the 100-year owner when there is no tenant.
    tenant_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), index=True
    )
    recorded_by: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    category: Mapped[str] = mapped_column(String(48))
    amount: Mapped[Decimal] = mapped_column(Numeric(12, 2))
    months_covered: Mapped[int] = mapped_column(Integer, server_default="0", default=0)
    payment_method: Mapped[str] = mapped_column(String(40))
    status: Mapped[str] = mapped_column(String(24), server_default="Verified", default="Verified")
    void_reason: Mapped[str | None] = mapped_column(Text)
    paid_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    unit: Mapped[Unit] = relationship()
    lease: Mapped[Lease | None] = relationship()
    payer: Mapped[User] = relationship(foreign_keys=[tenant_id])
    recorder: Mapped[User] = relationship(foreign_keys=[recorded_by])


class ReceiptCounter(Base):
    """Gap-free, race-free EHQ-YYYY-XXXX numbering."""

    __tablename__ = "receipt_counters"

    year: Mapped[int] = mapped_column(primary_key=True, autoincrement=False)
    last_no: Mapped[int] = mapped_column(Integer)


class RoomPhoto(Base):
    """D6. One row per room per inspection, so each six-month cycle keeps its evidence."""

    __tablename__ = "room_condition_photos"
    __table_args__ = (Index("ix_room_photos_unit_room", "unit_id", "room_name"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    unit_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("units.id", ondelete="RESTRICT"))
    room_name: Mapped[str] = mapped_column(String(80))
    r2_object_key: Mapped[str | None] = mapped_column(Text, unique=True)
    uploaded: Mapped[bool] = mapped_column(Boolean, server_default=text("false"), default=False)
    uploaded_at: Mapped[date | None] = mapped_column(Date)
    uploaded_by: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT")
    )
    inspector_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.clock_timestamp()
    )


class InboxMessage(Base):
    """D7a. A message on a unit's shared thread."""

    __tablename__ = "inbox_messages"
    __table_args__ = (Index("ix_inbox_unit_created", "unit_id", "created_at"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    unit_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("units.id", ondelete="RESTRICT"))
    sender_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    body: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = _created_at()

    sender: Mapped[User] = relationship()


class AuditLog(Base):
    """D7b. Append-only: a trigger in the first migration rejects UPDATE and DELETE."""

    __tablename__ = "audit_logs"
    __table_args__ = (Index("ix_audit_logs_created_at", "created_at"),)

    id: Mapped[uuid.UUID] = _uuid_pk()
    actor_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    actor_label: Mapped[str] = mapped_column(String(180))
    action: Mapped[str] = mapped_column(Text)
    # Lets officers read the trail for their own buildings only.
    property_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("properties.id", ondelete="RESTRICT"), index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.clock_timestamp()
    )


class EmailOutbox(Base):
    """Mail is written in the same transaction as its cause and sent later by the worker."""

    __tablename__ = "email_outbox"
    __table_args__ = (
        CheckConstraint(_one_of("status", ("queued", "sent", "failed", "skipped")), name="status"),
        Index("ix_email_outbox_due", "status", "next_attempt_at"),
    )

    id: Mapped[uuid.UUID] = _uuid_pk()
    to_email: Mapped[str] = mapped_column(String(180))
    subject: Mapped[str] = mapped_column(String(200))
    body: Mapped[str | None] = mapped_column(Text)
    receipt_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("payments_receipts.id", ondelete="RESTRICT")
    )
    status: Mapped[str] = mapped_column(String(16), server_default="queued", default="queued")
    attempts: Mapped[int] = mapped_column(Integer, server_default="0", default=0)
    last_error: Mapped[str | None] = mapped_column(Text)
    next_attempt_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    created_at: Mapped[datetime] = _created_at()


class AlertLog(Base):
    """One row per alert already notified, so a daily run never repeats itself."""

    __tablename__ = "alert_log"

    dedupe_key: Mapped[str] = mapped_column(String(200), primary_key=True)
    created_at: Mapped[datetime] = _created_at()
