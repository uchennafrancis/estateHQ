"""Direct rentals, relocation sublets, renewals and move-outs."""

import uuid

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from ..auth import CurrentUser, Db, Staff
from ..config import today_local
from ..models import (
    DIRECT_LEASE,
    OWNER_OCCUPIED,
    OWNER_SUBLET,
    Lease,
    Property,
    Unit,
    User,
)
from ..schemas import EndLeaseIn, LeaseCreatedOut, LeaseIn, LeaseOut, RenewIn
from ..scoping import lease_scope, lock_unit, not_found
from ..services import audit
from ..services.ledger import conflict, invalid
from ..services.people import find_or_create
from ..services.portfolio import lease_out

router = APIRouter(prefix="/api/leases", tags=["leases"])

LEASE_LOADS = (
    joinedload(Lease.tenant),
    joinedload(Lease.unit).joinedload(Unit.building),
    joinedload(Lease.unit).joinedload(Unit.owner),
)


async def _out(db: Db, lease_id: uuid.UUID, viewer: User) -> LeaseOut:
    query = (
        select(Lease)
        .where(Lease.id == lease_id)
        .options(*LEASE_LOADS)
        .execution_options(populate_existing=True)
    )
    lease = (await db.execute(query)).scalar_one()
    return lease_out(lease, lease.unit, lease.unit.building, viewer, today_local())


@router.get("")
async def list_leases(user: CurrentUser, db: Db, include_ended: bool = False) -> list[LeaseOut]:
    query = (
        select(Lease)
        .join(Lease.unit)
        .join(Unit.building)
        .where(lease_scope(user))
        .order_by(Lease.lease_end, Property.code, Unit.unit_number)
        .options(*LEASE_LOADS)
    )
    if not include_ended:
        query = query.where(Lease.status == "Active")
    today = today_local()
    return [
        lease_out(lease, lease.unit, lease.unit.building, user, today)
        for lease in await db.scalars(query)
    ]


async def _require_free(db: Db, unit: Unit, lease_mode: str) -> None:
    """The two tenure layers must agree: sublets sit under an owner, direct rentals do not."""
    if lease_mode == DIRECT_LEASE and unit.owner_id:
        raise invalid("This unit has a 100-year owner. Register the tenancy as a sublet.")
    if lease_mode != DIRECT_LEASE and unit.owner_id is None:
        raise invalid("Only a unit with a 100-year owner can be sublet.")
    taken = await db.scalar(
        select(Lease.id).where(Lease.unit_id == unit.id, Lease.status == "Active")
    )
    if taken:
        raise conflict("This unit already has an active lease. End or renew it first.")


@router.post("", status_code=status.HTTP_201_CREATED)
async def register_lease(data: LeaseIn, actor: Staff, db: Db) -> LeaseCreatedOut:
    unit = await lock_unit(db, actor, data.unit_id)
    await _require_free(db, unit, data.lease_mode)
    direct = data.lease_mode == DIRECT_LEASE
    role = "tenant_lease" if direct else "tenant_sublet"
    tenant, invite = await find_or_create(db, data.tenant, role)
    tenant.role = role

    lease = Lease(
        tenant_id=tenant.id,
        paid_until=data.lease_start,
        rent_paid=0,
        **data.model_dump(exclude={"tenant"}),
    )
    db.add(lease)
    # unit.owner_id is never touched here: the 100-year record outlives every sublet.
    unit.occupancy_status = "Occupied"
    if direct:
        # Nobody was billed while a company unit stood empty.
        unit.maint_accrued_through = today_local().replace(day=1)
    else:
        unit.tenure_category = OWNER_SUBLET
    await db.flush()
    audit.record(
        db,
        actor,
        f"Registered {tenant.full_name} on {unit.unit_number}, {unit.building.name} "
        f"({data.lease_mode}, {data.lease_start} to {data.lease_end})",
        unit.property_id,
    )
    await db.commit()
    return LeaseCreatedOut(lease=await _out(db, lease.id, actor), invite=invite)


async def _lock_active(db: Db, actor: User, lease_id: uuid.UUID) -> tuple[Unit, Lease]:
    unit_id = await db.scalar(select(Lease.unit_id).where(Lease.id == lease_id))
    if unit_id is None:
        raise not_found("Lease")
    try:
        unit = await lock_unit(db, actor, unit_id)
    except HTTPException as error:
        raise not_found("Lease") from error
    lease = await db.get_one(Lease, lease_id, with_for_update=True, populate_existing=True)
    if lease.status != "Active":
        raise conflict("This lease is no longer active.")
    return unit, lease


@router.post("/{lease_id}/renew", status_code=status.HTTP_201_CREATED)
async def renew_lease(lease_id: uuid.UUID, data: RenewIn, actor: Staff, db: Db) -> LeaseOut:
    """Close the old term and open a new row, so the finished term's ledger never changes."""
    unit, old = await _lock_active(db, actor, lease_id)
    if old.rent_balance > 0:
        raise conflict(f"Collect the ${old.rent_balance:,.2f} rent still owed before renewing.")
    if data.lease_end <= old.lease_end:
        raise invalid(f"The new end date must be after {old.lease_end}.")
    old.status = "Renewed"
    old.ended_on = today_local()
    await db.flush()
    renewed = Lease(
        unit_id=unit.id,
        tenant_id=old.tenant_id,
        lease_mode=old.lease_mode,
        rent_cycle_months=data.rent_cycle_months,
        rent_total_due=data.rent_total_due,
        rent_paid=0,
        deposit_held=old.deposit_held,
        lease_start=old.lease_end,
        lease_end=data.lease_end,
        paid_until=old.lease_end,
        tenancy_since=old.tenancy_since,
    )
    db.add(renewed)
    await db.flush()
    audit.record(
        db,
        actor,
        f"Renewed the lease on {unit.unit_number}, {unit.building.name} to {data.lease_end}",
        unit.property_id,
    )
    await db.commit()
    return await _out(db, renewed.id, actor)


def _settle_arrears(unit: Unit, actor: User, write_off: bool) -> str:
    """Clear a departing tenant's maintenance so the next one never inherits it."""
    if unit.unpaid_maint_months == 0:
        return ""
    owed = unit.maint_arrears
    if not write_off:
        raise conflict(
            f"${owed:,.2f} of maintenance is unpaid. Record the payment, "
            "or ask a Property Manager to write it off."
        )
    if actor.role != "manager":
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Only a Property Manager can write off arrears."
        )
    unit.unpaid_maint_months = 0
    return f"; wrote off ${owed:,.2f} maintenance"


@router.post("/{lease_id}/end")
async def end_lease(lease_id: uuid.UUID, data: EndLeaseIn, actor: Staff, db: Db) -> LeaseOut:
    unit, lease = await _lock_active(db, actor, lease_id)
    if data.deposit_refunded > lease.deposit_held:
        raise invalid(f"The refund cannot exceed the ${lease.deposit_held:,.2f} deposit held.")
    if data.owner_returns and unit.owner_id is None:
        raise invalid("This unit has no 100-year owner to return to it.")
    written_off = _settle_arrears(unit, actor, data.write_off_arrears)

    lease.status = "Ended"
    lease.ended_on = today_local()
    lease.deposit_refunded = data.deposit_refunded
    unit.occupancy_status = "Occupied" if data.owner_returns else "Vacant"
    if data.owner_returns:
        unit.tenure_category = OWNER_OCCUPIED
    owing = f"; ${lease.rent_balance:,.2f} rent still owed" if lease.rent_balance else ""
    audit.record(
        db,
        actor,
        f"Ended the lease on {unit.unit_number}, {unit.building.name}; refunded "
        f"${data.deposit_refunded:,.2f} of ${lease.deposit_held:,.2f} deposit{owing}{written_off}",
        unit.property_id,
    )
    await db.commit()
    return await _out(db, lease.id, actor)
