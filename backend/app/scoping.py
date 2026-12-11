"""Row-level access rules. Every query for tenant data starts from one of these filters.

Out-of-scope rows are reported as 404, so a caller cannot probe for what exists.
"""

import uuid

from fastapi import HTTPException, status
from sqlalchemy import ColumnElement, false, or_, select, true
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload

from .models import Lease, PaymentReceipt, Property, Unit, User


def unit_scope(user: User) -> ColumnElement[bool]:
    if user.role == "manager":
        return true()
    if user.role == "officer":
        return Unit.property_id.in_(select(Property.id).where(Property.officer_id == user.id))
    if user.role == "owner":
        return Unit.owner_id == user.id
    if user.is_tenant:
        return Unit.id.in_(
            select(Lease.unit_id).where(Lease.tenant_id == user.id, Lease.status == "Active")
        )
    return false()


def property_scope(user: User) -> ColumnElement[bool]:
    if user.role == "manager":
        return true()
    if user.role == "officer":
        return Property.officer_id == user.id
    return Property.id.in_(select(Unit.property_id).where(unit_scope(user)))


def lease_scope(user: User) -> ColumnElement[bool]:
    if user.is_tenant:
        return Lease.tenant_id == user.id
    return Lease.unit_id.in_(select(Unit.id).where(unit_scope(user)))


def receipt_scope(user: User) -> ColumnElement[bool]:
    """Occupants keep their own receipts after moving out and never see a predecessor's."""
    if user.is_tenant:
        return PaymentReceipt.tenant_id == user.id
    in_units = PaymentReceipt.unit_id.in_(select(Unit.id).where(unit_scope(user)))
    return or_(in_units, PaymentReceipt.tenant_id == user.id) if user.role == "owner" else in_units


def not_found(what: str) -> HTTPException:
    return HTTPException(status.HTTP_404_NOT_FOUND, f"{what} not found.")


async def get_unit(db: AsyncSession, user: User, unit_id: uuid.UUID) -> Unit:
    query = (
        select(Unit)
        .where(Unit.id == unit_id, unit_scope(user))
        .options(
            joinedload(Unit.building).joinedload(Property.officer),
            joinedload(Unit.owner),
            joinedload(Unit.active_lease).joinedload(Lease.tenant),
        )
    )
    unit = (await db.execute(query)).unique().scalar_one_or_none()
    if unit is None:
        raise not_found("Unit")
    return unit


async def lock_unit(db: AsyncSession, user: User, unit_id: uuid.UUID) -> Unit:
    """Lock the unit row first, always: unit, then lease, then receipt counter."""
    query = (
        select(Unit)
        .where(Unit.id == unit_id, unit_scope(user))
        .options(joinedload(Unit.building, innerjoin=True))
        .with_for_update(of=Unit)
        .execution_options(populate_existing=True)
    )
    unit = (await db.execute(query)).scalar_one_or_none()
    if unit is None:
        raise not_found("Unit")
    return unit


def can_view_photos(user: User, unit: Unit) -> bool:
    """A 100-year owner does not see inside a home while someone else is living in it."""
    return user.role != "owner" or unit.active_lease is None
