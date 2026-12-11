"""Which room inspections are current, and which are due."""

import uuid
from calendar import monthrange
from collections import defaultdict
from collections.abc import Iterable
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import ROOMS, RoomPhoto, Unit

CYCLE_MONTHS = 6


def add_months(day: date, months: int) -> date:
    year, month0 = divmod(day.year * 12 + day.month - 1 + months, 12)
    return date(year, month0 + 1, min(day.day, monthrange(year, month0 + 1)[1]))


def due_on(photo: RoomPhoto) -> date | None:
    """Next inspection date, or None when the room has never been photographed."""
    return add_months(photo.uploaded_at, CYCLE_MONTHS) if photo.uploaded_at else None


def is_overdue(photo: RoomPhoto, today: date) -> bool:
    due = due_on(photo)
    return due is None or due <= today


def create_checklist(db: AsyncSession, unit: Unit) -> None:
    db.add_all(RoomPhoto(unit_id=unit.id, room_name=room) for room in ROOMS[unit.unit_type])


async def history_by_unit(
    db: AsyncSession, unit_ids: Iterable[uuid.UUID]
) -> dict[uuid.UUID, dict[str, list[RoomPhoto]]]:
    """Every inspection per room, newest first."""
    query = (
        select(RoomPhoto)
        .where(RoomPhoto.unit_id.in_(list(unit_ids)))
        .order_by(RoomPhoto.created_at.desc())
    )
    grouped: dict[uuid.UUID, dict[str, list[RoomPhoto]]] = defaultdict(lambda: defaultdict(list))
    for photo in await db.scalars(query):
        grouped[photo.unit_id][photo.room_name].append(photo)
    return grouped
