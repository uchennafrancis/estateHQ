"""Six-monthly room condition photos."""

import asyncio
import uuid
from datetime import date

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import select

from ..auth import CurrentUser, Db, upload_limiter
from ..config import get_settings, today_local
from ..models import RoomPhoto, Unit, User
from ..schemas import ConfirmPhotoIn, PhotoChecklistOut, PresignIn, PresignOut, RoomOut
from ..scoping import can_view_photos, get_unit, not_found
from ..services import audit
from ..services.ledger import conflict, invalid
from ..services.photos import due_on, history_by_unit, is_overdue
from ..services.storage import (
    UPLOAD_TTL,
    LocalStorage,
    detect_type,
    get_storage,
    new_key,
    sign,
    unsign,
)

router = APIRouter(prefix="/api/photos", tags=["photos"])
CONFIRM = "photo-confirm"


async def _unit_with_photos(db: Db, user: User, unit_id: uuid.UUID) -> Unit:
    unit = await get_unit(db, user, unit_id)
    if not can_view_photos(user, unit):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Condition photos are private while the unit is sublet."
        )
    return unit


def _room_out(rows: list[RoomPhoto], today: date) -> RoomOut:
    latest = rows[0]
    return RoomOut(
        id=latest.id,
        room_name=latest.room_name,
        uploaded=latest.uploaded,
        uploaded_at=latest.uploaded_at,
        due_on=due_on(latest),
        overdue=is_overdue(latest, today),
        inspector_note=latest.inspector_note,
        photo_url=get_storage().view_url(latest.r2_object_key) if latest.r2_object_key else None,
        previous_inspections=len(rows) - 1,
    )


async def _checklist(db: Db, unit_id: uuid.UUID) -> PhotoChecklistOut:
    rooms = (await history_by_unit(db, [unit_id]))[unit_id]
    today = today_local()
    return PhotoChecklistOut(
        unit_id=unit_id, rooms=[_room_out(rooms[name], today) for name in sorted(rooms)]
    )


def _local_storage() -> LocalStorage:
    storage = get_storage()
    if not isinstance(storage, LocalStorage):
        raise not_found("Photo")
    return storage


@router.put("/local/{token}", status_code=status.HTTP_204_NO_CONTENT)
async def local_upload(token: str, request: Request) -> None:
    """Stand-in for the R2 PUT. The signed token fixes the key, the type and the exact size."""
    storage = _local_storage()
    claims = unsign("photo-put", token)
    if claims is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This upload link has expired.")
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > claims["size"]:
            break
    if len(data) != claims["size"] or detect_type(bytes(data)) != claims["type"]:
        raise invalid("The file does not match what was announced.")
    await asyncio.to_thread(storage.write, claims["key"], bytes(data))


@router.get("/local/{token}")
async def local_view(token: str) -> Response:
    storage = _local_storage()
    claims = unsign("photo-get", token)
    data = await asyncio.to_thread(storage.read, claims["key"]) if claims else None
    if data is None:
        raise not_found("Photo")
    return Response(
        data,
        media_type=detect_type(data) or "application/octet-stream",
        headers={"Cache-Control": "private, max-age=600"},
    )


@router.get("/{unit_id}")
async def checklist(unit_id: uuid.UUID, user: CurrentUser, db: Db) -> PhotoChecklistOut:
    unit = await _unit_with_photos(db, user, unit_id)
    return await _checklist(db, unit.id)


async def _room(db: Db, user: User, room_id: uuid.UUID) -> tuple[RoomPhoto, Unit]:
    room = await db.get(RoomPhoto, room_id)
    if room is None:
        raise not_found("Room")
    return room, await _unit_with_photos(db, user, room.unit_id)


@router.post("/{room_id}/presign")
async def presign(room_id: uuid.UUID, data: PresignIn, user: CurrentUser, db: Db) -> PresignOut:
    limit = get_settings().max_photo_bytes
    if data.size > limit:
        raise invalid(f"Photos can be at most {limit // (1024 * 1024)} MB.")
    room, unit = await _room(db, user, room_id)
    upload_limiter.check(f"unit:{unit.id}")
    key = new_key(unit.id, data.content_type)
    return PresignOut(
        url=get_storage().upload_url(key, data.content_type, data.size),
        headers={"Content-Type": data.content_type},
        upload_token=sign(
            CONFIRM,
            UPLOAD_TTL,
            key=key,
            room=str(room.id),
            user=str(user.id),
            type=data.content_type,
            size=data.size,
        ),
    )


@router.patch("/{room_id}/confirm")
async def confirm(
    room_id: uuid.UUID, data: ConfirmPhotoIn, user: CurrentUser, db: Db
) -> PhotoChecklistOut:
    """Record the upload once storage confirms the object really arrived."""
    room, unit = await _room(db, user, room_id)
    claims = unsign(CONFIRM, data.upload_token)
    if claims is None or (claims["room"], claims["user"]) != (str(room.id), str(user.id)):
        raise invalid("This upload has expired. Please choose the photo again.")
    stored = await get_storage().head(claims["key"])
    if stored is None or (stored.size, stored.content_type) != (claims["size"], claims["type"]):
        raise conflict("The photo did not finish uploading. Please try again.")
    used = await db.scalar(select(RoomPhoto.id).where(RoomPhoto.r2_object_key == claims["key"]))
    if used:
        return await _checklist(db, unit.id)

    # An inspected room gets a new row, so earlier evidence is never overwritten.
    entry = RoomPhoto(unit_id=unit.id, room_name=room.room_name) if room.uploaded else room
    db.add(entry)
    entry.r2_object_key = claims["key"]
    entry.uploaded = True
    entry.uploaded_at = today_local()
    entry.uploaded_by = user.id
    entry.inspector_note = data.inspector_note or None
    audit.record(
        db,
        user,
        f"Uploaded a condition photo of {room.room_name} in {unit.unit_number}, "
        f"{unit.building.name}",
        unit.property_id,
    )
    await db.commit()
    return await _checklist(db, unit.id)
