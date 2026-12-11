"""The shared thread for each unit."""

import uuid

from fastapi import APIRouter, status
from sqlalchemy import ColumnElement, select, true
from sqlalchemy.dialects.postgresql import distinct_on
from sqlalchemy.orm import contains_eager, joinedload

from ..auth import CurrentUser, Db
from ..models import InboxMessage, Lease, Unit, User
from ..schemas import MessageIn, MessageOut, Participant, ThreadOut, ThreadSummary
from ..scoping import get_unit, unit_scope
from ..services import audit

router = APIRouter(prefix="/api/inbox", tags=["inbox"])
THREAD_LIMIT = 200


def message_scope(user: User) -> ColumnElement[bool]:
    """Tenants see the thread from the day they moved in, never a predecessor's messages."""
    if not user.is_tenant:
        return true()
    return (
        select(Lease.id)
        .where(
            Lease.unit_id == InboxMessage.unit_id,
            Lease.tenant_id == user.id,
            Lease.status == "Active",
            Lease.tenancy_since <= InboxMessage.created_at,
        )
        .exists()
    )


def _participants(unit: Unit) -> list[Participant]:
    prop = unit.building
    people = []
    if unit.active_lease:
        people.append(Participant(name=unit.active_lease.tenant.full_name, role="Occupant"))
    if unit.owner:
        people.append(Participant(name=unit.owner.full_name, role="100-Yr Owner"))
    if prop.officer:
        people.append(Participant(name=prop.officer.full_name, role="Tenancy Officer"))
    # Caretakers have no login; the officer passes messages on.
    people.append(Participant(name=prop.caretaker_name, role="Caretaker"))
    return people


async def _thread(db: Db, unit: Unit, user: User) -> ThreadOut:
    query = (
        select(InboxMessage)
        .where(InboxMessage.unit_id == unit.id, message_scope(user))
        .order_by(InboxMessage.created_at.desc())
        .limit(THREAD_LIMIT)
        .options(joinedload(InboxMessage.sender))
    )
    newest_first = (await db.scalars(query)).all()
    return ThreadOut(
        unit_id=unit.id,
        participants=_participants(unit),
        messages=[
            MessageOut(
                id=message.id,
                sender_name=message.sender.full_name,
                sender_role=audit.ROLE_LABELS[message.sender.role],
                is_mine=message.sender_id == user.id,
                body=message.body,
                created_at=message.created_at,
            )
            for message in reversed(newest_first)
        ],
    )


@router.get("")
async def threads(user: CurrentUser, db: Db) -> list[ThreadSummary]:
    """Units that have messages, most recent first."""
    latest = (
        select(InboxMessage.id)
        .join(Unit, Unit.id == InboxMessage.unit_id)
        .where(unit_scope(user), message_scope(user))
        .ext(distinct_on(InboxMessage.unit_id))
        .order_by(InboxMessage.unit_id, InboxMessage.created_at.desc())
    )
    query = (
        select(InboxMessage, Unit)
        .join(Unit, Unit.id == InboxMessage.unit_id)
        .join(Unit.building)
        .where(InboxMessage.id.in_(latest))
        .order_by(InboxMessage.created_at.desc())
        .options(joinedload(InboxMessage.sender), contains_eager(Unit.building))
        .limit(THREAD_LIMIT)
    )
    return [
        ThreadSummary(
            unit_id=unit.id,
            unit_number=unit.unit_number,
            property_name=unit.building.name,
            last_sender=message.sender.full_name,
            last_message=message.body[:140],
            last_at=message.created_at,
        )
        for message, unit in await db.execute(query)
    ]


@router.get("/{unit_id}")
async def read_thread(unit_id: uuid.UUID, user: CurrentUser, db: Db) -> ThreadOut:
    return await _thread(db, await get_unit(db, user, unit_id), user)


@router.post("/{unit_id}", status_code=status.HTTP_201_CREATED)
async def post_message(unit_id: uuid.UUID, data: MessageIn, user: CurrentUser, db: Db) -> ThreadOut:
    unit = await get_unit(db, user, unit_id)
    db.add(InboxMessage(unit_id=unit.id, sender_id=user.id, body=data.body))
    audit.record(
        db,
        user,
        f"Sent a message on {unit.unit_number}, {unit.building.name}",
        unit.property_id,
    )
    await db.commit()
    return await _thread(db, unit, user)
