"""The audit trail and the live alert list."""

from typing import Annotated

from fastapi import APIRouter, Query
from sqlalchemy import func, or_, select, true

from ..auth import CurrentUser, Db, Staff
from ..config import today_local
from ..models import AuditLog, Property
from ..schemas import AlertOut, AuditOut, AuditPage
from ..scoping import unit_scope
from ..services.alerts import find_alerts

router = APIRouter(prefix="/api", tags=["oversight"])


@router.get("/alerts")
async def alerts(user: CurrentUser, db: Db) -> list[AlertOut]:
    return [alert.out for alert in await find_alerts(db, unit_scope(user), today_local())]


@router.get("/audit")
async def audit_trail(
    user: Staff,
    db: Db,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> AuditPage:
    """Managers read everything; officers read their own actions and their buildings' history."""
    own_buildings = select(Property.id).where(Property.officer_id == user.id)
    scope = (
        true()
        if user.role == "manager"
        else or_(AuditLog.actor_id == user.id, AuditLog.property_id.in_(own_buildings))
    )
    total = await db.scalar(select(func.count()).select_from(AuditLog).where(scope))
    query = (
        select(AuditLog)
        .where(scope)
        .order_by(AuditLog.created_at.desc())
        .limit(limit)
        .offset(offset)
    )
    items = [AuditOut.model_validate(entry) for entry in await db.scalars(query)]
    return AuditPage(items=items, total=total or 0)
