"""Accounts, sessions and the manager's people console."""

import uuid
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError

from ..auth import (
    SET_PASSWORD,
    CurrentUser,
    Db,
    Manager,
    client_ip,
    end_session,
    hash_password,
    login_limiter,
    resolve_token,
    signup_limiter,
    start_session,
    verify_password,
)
from ..config import get_settings
from ..models import Property, User
from ..schemas import (
    ActiveIn,
    ForgotIn,
    InviteOut,
    LoginIn,
    ProfileIn,
    RegisterIn,
    RegisterOut,
    SessionOut,
    SetPasswordIn,
    UserOut,
)
from ..scoping import not_found
from ..services import audit
from ..services.ledger import conflict
from ..services.mailer import can_email
from ..services.people import send_password_link, user_out

router = APIRouter(prefix="/api/auth", tags=["auth"])
users_router = APIRouter(prefix="/api/users", tags=["people"])


def _session(user: User) -> SessionOut:
    return SessionOut(user=user_out(user), email_enabled=get_settings().email_enabled)


async def _by_email(db: Db, email: str) -> User | None:
    return (await db.execute(select(User).where(User.email == email))).scalar_one_or_none()


@router.post("/register", status_code=status.HTTP_201_CREATED)
async def register(data: RegisterIn, request: Request, response: Response, db: Db) -> RegisterOut:
    """Owners and tenants can sign in at once and see nothing until a unit is linked.

    Manager and officer accounts wait for an existing manager to verify them.
    """
    signup_limiter.check(f"signup:{client_ip(request)}")
    user = User(
        full_name=data.full_name,
        email=data.email,
        phone=data.phone,
        role=data.role,
        password_hash=hash_password(data.password),
        preferences={},
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as error:
        raise conflict("An account with this email already exists. Sign in instead.") from error
    audit.record(db, user, "Created an account")
    await db.commit()
    if not user.is_staff:
        start_session(response, user)
    return RegisterOut(user=user_out(user), pending_approval=user.is_staff)


@router.post("/login")
async def login(data: LoginIn, request: Request, response: Response, db: Db) -> SessionOut:
    keys = (f"ip:{client_ip(request)}", f"email:{data.email}")
    login_limiter.check(*keys)
    user = await _by_email(db, data.email)
    if not verify_password(data.password, user.password_hash if user else None):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "The email or password is incorrect.")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account has been deactivated.")
    if user.is_staff and user.verified_at is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Your account is waiting for a Property Manager to approve it.",
        )
    login_limiter.refund(*keys)
    audit.record(db, user, "Signed in")
    await db.commit()
    start_session(response, user)
    return _session(user)


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response, user: CurrentUser, db: Db) -> None:
    audit.record(db, user, "Signed out")
    await db.commit()
    end_session(response)


@router.get("/me")
async def me(user: CurrentUser) -> SessionOut:
    return _session(user)


@router.patch("/me")
async def update_profile(data: ProfileIn, user: CurrentUser, db: Db) -> SessionOut:
    user.phone = data.phone or None
    user.preferences = data.preferences.model_dump()
    audit.record(db, user, "Updated their preferences")
    await db.commit()
    return _session(user)


@router.post("/forgot", status_code=status.HTTP_202_ACCEPTED)
async def forgot_password(data: ForgotIn, request: Request, db: Db) -> None:
    """Always answers the same way, whether or not the account exists."""
    signup_limiter.check(f"forgot:{client_ip(request)}", f"forgot:{data.email}")
    user = await _by_email(db, data.email)
    if user and user.is_active and can_email(user.email):
        send_password_link(db, user, reset=True)
        await db.commit()


@router.post("/set-password")
async def set_password(
    data: SetPasswordIn, request: Request, response: Response, db: Db
) -> SessionOut:
    login_limiter.check(f"set-password:{client_ip(request)}")
    user = await resolve_token(db, data.token, SET_PASSWORD)
    if user is None:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST, "This link has expired or was already used."
        )
    user.password_hash = hash_password(data.password)
    audit.record(db, user, "Set a new password")
    await db.commit()
    if user.is_staff and user.verified_at is None:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Password saved. Your account is still waiting for approval.",
        )
    start_session(response, user)
    return _session(user)


# --- People console (managers only) -------------------------------------------


@users_router.get("")
async def list_users(
    _: Manager, db: Db, role: Literal["manager", "officer", "owner", "tenant"] | None = None
) -> list[UserOut]:
    query = select(User).order_by(User.verified_at.is_not(None), User.full_name)
    if role == "tenant":
        query = query.where(User.role.in_(("tenant_lease", "tenant_sublet")))
    elif role:
        query = query.where(User.role == role)
    return [user_out(user) for user in await db.scalars(query)]


async def _get_user(db: Db, user_id: uuid.UUID) -> User:
    user = await db.get(User, user_id)
    if user is None:
        raise not_found("Account")
    return user


@users_router.post("/{user_id}/verify")
async def verify_user(user_id: uuid.UUID, manager: Manager, db: Db) -> InviteOut:
    """Approve a self-registered account.

    Signing up never proved who owns the address. Dropping the password also ends any open
    session, so only someone who receives the new link can use the approved account.
    """
    user = await _get_user(db, user_id)
    if user.verified_at is not None:
        raise conflict("This account is already approved.")
    user.verified_at = datetime.now(UTC)
    user.password_hash = None
    invite = send_password_link(db, user)
    role = audit.ROLE_LABELS[user.role]
    audit.record(db, manager, f"Verified {user.full_name} ({user.email}) as {role}")
    await db.commit()
    return invite


@users_router.patch("/{user_id}/active")
async def set_active(user_id: uuid.UUID, data: ActiveIn, manager: Manager, db: Db) -> UserOut:
    user = await _get_user(db, user_id)
    if user.id == manager.id:
        raise conflict("You cannot deactivate your own account.")
    assigned = await db.scalar(select(func.count()).where(Property.officer_id == user.id))
    if not data.is_active and assigned:
        raise conflict(f"Reassign this officer's {assigned} building(s) first.")
    user.is_active = data.is_active
    verb = "Reactivated" if data.is_active else "Deactivated"
    audit.record(db, manager, f"{verb} the account of {user.full_name} ({user.email})")
    await db.commit()
    return user_out(user)


@users_router.post("/{user_id}/password-link")
async def password_link(user_id: uuid.UUID, manager: Manager, db: Db) -> InviteOut:
    user = await _get_user(db, user_id)
    if not user.is_active:
        raise conflict("Reactivate this account first.")
    invite = send_password_link(db, user, reset=user.password_hash is not None)
    audit.record(db, manager, f"Issued a password link for {user.full_name} ({user.email})")
    await db.commit()
    return invite
