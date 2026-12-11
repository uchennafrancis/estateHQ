"""Buildings, units and officer assignment."""

import uuid

from fastapi import APIRouter, status
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload, selectinload, with_loader_criteria

from ..auth import CurrentUser, Db, Manager
from ..config import today_local
from ..models import OWNER_OCCUPIED, Lease, Property, Unit, User
from ..schemas import (
    AddPropertyIn,
    AddPropertyOut,
    ImportBuilding,
    ImportIn,
    ImportInvite,
    ImportOut,
    InviteOut,
    OfficerIn,
    PortfolioOut,
    PropertyIn,
    PropertyOut,
    UnitIn,
)
from ..scoping import not_found, property_scope, unit_scope
from ..services import audit, importer
from ..services.ledger import conflict, invalid
from ..services.people import find_or_create
from ..services.photos import add_months, create_checklist
from ..services.portfolio import compute_kpis, property_out

router = APIRouter(prefix="/api/properties", tags=["properties"])
STATUTORY_YEARS = 100


@router.get("")
async def portfolio(user: CurrentUser, db: Db) -> PortfolioOut:
    """Role-scoped buildings, their visible units, and KPIs over exactly those units."""
    query = (
        select(Property)
        .where(property_scope(user))
        .order_by(Property.code)
        .options(
            joinedload(Property.officer),
            selectinload(Property.units).options(
                joinedload(Unit.owner),
                selectinload(Unit.active_lease).joinedload(Lease.tenant),
            ),
            with_loader_criteria(Unit, unit_scope(user)),
        )
    )
    properties = (await db.scalars(query)).unique().all()
    today = today_local()
    units = [unit for prop in properties for unit in prop.units]
    return PortfolioOut(
        properties=[property_out(prop, prop.units, user, today) for prop in properties],
        kpis=compute_kpis(len(properties), units, today),
    )


async def _require_officer(db: Db, officer_id: uuid.UUID) -> User:
    officer = await db.get(User, officer_id)
    usable = officer and officer.role == "officer" and officer.is_active and officer.verified_at
    if not usable:
        raise invalid("Choose an active, approved Tenancy Officer.")
    return officer


async def _create_property(db: Db, data: PropertyIn) -> Property:
    if data.officer_id:
        await _require_officer(db, data.officer_id)
    prop = Property(**data.model_dump())
    db.add(prop)
    try:
        await db.flush()
    except IntegrityError as error:
        raise conflict(f"Property code {data.code} is already in use.") from error
    return prop


async def _resolve_owner(db: Db, data: UnitIn) -> tuple[User | None, InviteOut | None]:
    if data.new_owner:
        return await find_or_create(db, data.new_owner, "owner")
    if data.owner_id is None:
        return None, None
    owner = await db.get(User, data.owner_id)
    if owner is None or owner.role != "owner" or not owner.is_active or not owner.verified_at:
        raise invalid("Choose an active, verified 100-year owner.")
    return owner, None


async def _create_unit(db: Db, prop: Property, data: UnitIn, owner: User | None) -> Unit:
    start = data.statutory_lease_start
    unit = Unit(
        property_id=prop.id,
        owner_id=owner.id if owner else None,
        statutory_lease_end=add_months(start, 12 * STATUTORY_YEARS) if start else None,
        maint_accrued_through=today_local().replace(day=1),
        **data.model_dump(exclude={"owner_id", "new_owner"}),
    )
    db.add(unit)
    try:
        await db.flush()
    except IntegrityError as error:
        raise conflict(f"{data.unit_number} already exists in {prop.name}.") from error
    create_checklist(db, unit)
    return unit


@router.post("", status_code=status.HTTP_201_CREATED)
async def add_property_or_unit(data: AddPropertyIn, manager: Manager, db: Db) -> AddPropertyOut:
    if data.new_property:
        prop = await _create_property(db, data.new_property)
        audit.record(db, manager, f"Added {prop.code} {prop.name} ({prop.state})", prop.id)
    else:
        prop = await db.get(Property, data.property_id)
        if prop is None:
            raise not_found("Property")
    owner, invite = await _resolve_owner(db, data.unit)
    unit = await _create_unit(db, prop, data.unit, owner)
    held_by = f", held by {owner.full_name}" if owner else ""
    tenure = "owner-occupied" if unit.tenure_category == OWNER_OCCUPIED else unit.occupancy_status
    audit.record(
        db,
        manager,
        f"Added {unit.unit_number} ({unit.unit_type}, {tenure.lower()}{held_by}) to {prop.code}",
        prop.id,
    )
    await db.commit()
    return AddPropertyOut(property_id=prop.id, unit_id=unit.id, owner_invite=invite)


async def _save_building(db: Db, manager: User, building: importer.Building) -> list[ImportInvite]:
    prop = building.existing or await _create_property(db, building.new)
    invites = []
    for data in building.units:
        owner, invite = await _resolve_owner(db, data)
        await _create_unit(db, prop, data, owner)
        if owner and invite:
            person = {"full_name": owner.full_name, "email": owner.email}
            invites.append(ImportInvite(**person, **invite.model_dump()))
    count = f"{len(building.units)} unit{'' if len(building.units) == 1 else 's'}"
    target = f"{'' if building.existing else 'new building '}{prop.code} {prop.name}"
    audit.record(db, manager, f"Imported {count} into {target}", prop.id)
    return invites


@router.post("/import")
async def import_units(data: ImportIn, manager: Manager, db: Db) -> ImportOut:
    """Check a spreadsheet of units and, if asked and faultless, save all of it at once."""
    plan = await importer.make_plan(db, data.csv)
    buildings = [
        ImportBuilding(
            code=building.code,
            name=building.name,
            is_new=building.existing is None,
            units=len(building.units),
        )
        for building in plan.buildings
    ]
    saved = data.save and not plan.errors
    invites = []
    if saved:
        for building in plan.buildings:
            invites += await _save_building(db, manager, building)
        await db.commit()
    return ImportOut(
        saved=saved,
        buildings=buildings,
        new_owners=plan.new_owners,
        errors=plan.errors,
        invites=invites,
    )


@router.patch("/{property_id}/officer")
async def reassign_officer(
    property_id: uuid.UUID, data: OfficerIn, manager: Manager, db: Db
) -> PropertyOut:
    prop = await db.get(Property, property_id, with_for_update=True)
    if prop is None:
        raise not_found("Property")
    officer = await _require_officer(db, data.officer_id) if data.officer_id else None
    prop.officer = officer
    name = officer.full_name if officer else "nobody"
    audit.record(db, manager, f"Assigned {prop.code} {prop.name} to {name}", prop.id)
    await db.commit()
    return property_out(prop, [], manager, today_local())
