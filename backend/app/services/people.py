"""Accounts: serialising them, finding or creating them, and sending set-password links."""

from datetime import UTC, datetime, timedelta

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import SET_PASSWORD, create_token
from ..config import get_settings
from ..models import TENANT_ROLES, User
from ..schemas import InviteOut, NewPerson, Preferences, UserOut
from . import mailer
from .ledger import conflict


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        role=user.role,
        is_active=user.is_active,
        verified=user.verified_at is not None,
        has_password=user.password_hash is not None,
        preferences=Preferences(**user.preferences),
        created_at=user.created_at,
    )


def send_password_link(db: AsyncSession, user: User, *, reset: bool = False) -> InviteOut:
    """Email a single-use link. Hand it to staff only when the server cannot send mail."""
    settings = get_settings()
    hours = settings.reset_hours if reset else settings.invite_hours
    token = create_token(user, SET_PASSWORD, timedelta(hours=hours))
    # In the fragment, so the token never reaches server or proxy logs.
    link = f"{settings.frontend_url}/set-password#{token}"
    subject = "Reset your estateHQ password" if reset else "Your estateHQ account is ready"
    plural = "hour" if hours == 1 else "hours"
    body = (
        f"Hello {user.full_name},\n\nChoose your password here:\n{link}\n\n"
        f"The link works once and expires in {hours} {plural}."
    )
    emailed = mailer.queue(db, user.email, subject, body)
    return InviteOut(emailed=emailed, link=None if emailed else link)


async def find_or_create(
    db: AsyncSession, person: NewPerson, role: str
) -> tuple[User, InviteOut | None]:
    """Link only accounts that staff created or a manager verified.

    Otherwise anyone could register a future tenant's address first and receive their lease.
    """
    query = select(User).where(User.email == person.email)
    user = (await db.execute(query)).scalar_one_or_none()
    if user is None:
        user = User(
            full_name=person.full_name,
            email=person.email,
            phone=person.phone,
            role=role,
            verified_at=datetime.now(UTC),
            preferences={},
        )
        db.add(user)
        try:
            await db.flush()
        except IntegrityError as error:  # Someone else added the same person a moment ago.
            raise conflict(f"{person.email} was just added by someone else. Try again.") from error
        return user, send_password_link(db, user)

    same_kind = user.role == role or (user.role in TENANT_ROLES and role in TENANT_ROLES)
    if not same_kind or not user.is_active:
        raise conflict("That email belongs to an account that cannot be used here.")
    if user.verified_at is None:
        raise conflict(
            "That email was registered by its user but is not verified. "
            "Ask a Property Manager to verify it under People first."
        )
    return user, None
