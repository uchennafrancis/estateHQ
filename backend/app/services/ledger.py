"""The split ledger: rent on the lease, maintenance and sewage on the unit.

The arithmetic is pure. Database functions lock unit, then lease, then receipt counter.
"""

from datetime import date, timedelta
from decimal import Decimal

from fastapi import HTTPException, status
from sqlalchemy import Integer, case, cast, exists, extract, or_, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import today_local
from ..models import (
    MAINTENANCE,
    RENT_CATEGORIES,
    Lease,
    PaymentReceipt,
    ReceiptCounter,
    Unit,
    User,
)
from ..schemas import PaymentIn
from ..scoping import lock_unit, not_found


def conflict(message: str) -> HTTPException:
    return HTTPException(status.HTTP_409_CONFLICT, message)


def invalid(message: str) -> HTTPException:
    return HTTPException(422, message)


def paid_until(start: date, end: date, total: Decimal, paid: Decimal) -> date:
    """How far into the term the rent received so far reaches."""
    if paid >= total:
        return end
    covered_days = int((end - start).days * paid / total)
    return start + timedelta(days=covered_days)


def months_covered(amount: Decimal, fee: Decimal, unpaid_months: int) -> int:
    """Whole months a maintenance payment clears. Part months are refused, never rounded."""
    if unpaid_months == 0:
        raise conflict("This unit has no maintenance or sewage arrears to pay.")
    months, remainder = divmod(amount, fee)
    if remainder or months > unpaid_months:
        raise invalid(
            f"Maintenance is paid in whole months of ${fee:,.2f}, "
            f"up to the ${fee * unpaid_months:,.2f} owed."
        )
    return int(months)


async def next_receipt_number(db: AsyncSession, year: int) -> str:
    query = (
        insert(ReceiptCounter)
        .values(year=year, last_no=1)
        .on_conflict_do_update(
            index_elements=[ReceiptCounter.year], set_={"last_no": ReceiptCounter.last_no + 1}
        )
        .returning(ReceiptCounter.last_no)
    )
    number = (await db.execute(query)).scalar_one()
    return f"EHQ-{year}-{number:04d}"


async def _lease_for_payment(db: AsyncSession, data: PaymentIn) -> Lease | None:
    """The named lease, or the active one. Former tenants can still settle an ended lease."""
    query = select(Lease).where(Lease.unit_id == data.unit_id)
    if data.lease_id:
        query = query.where(Lease.id == data.lease_id)
    else:
        query = query.where(Lease.status == "Active")
    query = query.with_for_update().execution_options(populate_existing=True)
    lease = (await db.execute(query)).scalar_one_or_none()
    if data.lease_id and lease is None:
        raise not_found("Lease")
    return lease


def _apply_rent(lease: Lease | None, data: PaymentIn) -> None:
    if lease is None:
        raise conflict("This unit has no active lease, so there is no rent to pay.")
    expected = RENT_CATEGORIES[lease.rent_cycle_months]
    if data.category != expected:
        raise invalid(f"This lease is on a different rent cycle. Choose “{expected}”.")
    if data.amount > lease.rent_balance:
        raise invalid(f"That is more than the ${lease.rent_balance:,.2f} rent still owed.")
    lease.rent_paid += data.amount
    lease.paid_until = paid_until(
        lease.lease_start, lease.lease_end, lease.rent_total_due, lease.rent_paid
    )


def _same_payment(previous: PaymentReceipt, data: PaymentIn) -> bool:
    return (previous.unit_id, previous.category, previous.amount) == (
        data.unit_id,
        data.category,
        data.amount,
    )


async def record_payment(
    db: AsyncSession, actor: User, data: PaymentIn
) -> tuple[PaymentReceipt, bool]:
    """Record a payment exactly once. Returns the receipt and whether it is new."""
    unit = await lock_unit(db, actor, data.unit_id)
    # Safe to check here: a repeat of the same request waits on the unit lock above.
    by_key = select(PaymentReceipt).where(PaymentReceipt.idempotency_key == data.idempotency_key)
    previous = (await db.execute(by_key)).scalar_one_or_none()
    if previous:
        if not _same_payment(previous, data):
            raise conflict("This payment reference was already used for a different payment.")
        return previous, False

    lease = await _lease_for_payment(db, data)
    months = 0
    if data.category == MAINTENANCE:
        months = months_covered(data.amount, unit.monthly_maint_fee, unit.unpaid_maint_months)
        unit.unpaid_maint_months -= months
    else:
        _apply_rent(lease, data)

    payer_id = lease.tenant_id if lease else unit.owner_id
    if payer_id is None:
        raise conflict("Nobody is responsible for this unit yet. Register a lease first.")

    receipt = PaymentReceipt(
        receipt_no=await next_receipt_number(db, today_local().year),
        idempotency_key=data.idempotency_key,
        lease_id=lease.id if lease else None,
        unit_id=unit.id,
        tenant_id=payer_id,
        recorded_by=actor.id,
        category=data.category,
        amount=data.amount,
        months_covered=months,
        payment_method=data.payment_method,
    )
    db.add(receipt)
    await db.flush()
    return receipt, True


async def void_payment(
    db: AsyncSession, actor: User, receipt_no: str, reason: str
) -> PaymentReceipt:
    """Reverse a receipt's effect on the ledger. The receipt itself is kept."""
    by_number = select(PaymentReceipt).where(PaymentReceipt.receipt_no == receipt_no)
    receipt = (await db.execute(by_number)).scalar_one_or_none()
    if receipt is None:
        raise not_found("Receipt")
    unit = await lock_unit(db, actor, receipt.unit_id)
    await db.refresh(receipt)
    if receipt.status == "Voided":
        raise conflict("This receipt has already been voided.")

    if receipt.category == MAINTENANCE:
        unit.unpaid_maint_months += receipt.months_covered
    else:
        lease = await db.get_one(
            Lease, receipt.lease_id, with_for_update=True, populate_existing=True
        )
        lease.rent_paid -= receipt.amount
        lease.paid_until = paid_until(
            lease.lease_start, lease.lease_end, lease.rent_total_due, lease.rent_paid
        )
    receipt.status = "Voided"
    receipt.void_reason = reason
    await db.flush()
    return receipt


async def accrue_maintenance(db: AsyncSession, today: date) -> None:
    """Charge every month since the last run. Safe to repeat, and catches up after downtime.

    Units with neither an occupant nor an owner have nobody to bill, so they are only
    marked as up to date.
    """
    month = today.replace(day=1)
    months_behind = cast(
        (month.year - extract("year", Unit.maint_accrued_through)) * 12
        + (month.month - extract("month", Unit.maint_accrued_through)),
        Integer,
    )
    has_tenant = exists().where(Lease.unit_id == Unit.id, Lease.status == "Active")
    billable = or_(Unit.owner_id.is_not(None), has_tenant)
    await db.execute(
        update(Unit)
        .where(Unit.maint_accrued_through < month)
        .values(
            unpaid_maint_months=Unit.unpaid_maint_months + case((billable, months_behind), else_=0),
            maint_accrued_through=month,
        )
        .execution_options(synchronize_session=False)
    )
