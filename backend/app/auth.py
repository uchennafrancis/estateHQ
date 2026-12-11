"""Password hashing, signed tokens, the session cookie and role guards."""

import hashlib
import hmac
import time
import uuid
from collections import defaultdict, deque
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from typing import Annotated

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from .config import get_settings
from .database import get_db
from .models import User

COOKIE_NAME = "ehq_session"
ALGORITHM = "HS256"
SESSION = "session"
SET_PASSWORD = "set-password"  # noqa: S105 - a token purpose, not a password

_hasher = PasswordHasher()
# Verified when the email is unknown, so both failures take the same time.
_DUMMY_HASH = _hasher.hash(uuid.uuid4().hex)


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password: str, password_hash: str | None) -> bool:
    try:
        matches = _hasher.verify(password_hash or _DUMMY_HASH, password)
    except (VerificationError, InvalidHashError):
        return False
    return matches and password_hash is not None


def _fingerprint(user: User) -> str:
    """Changes with the password, so set-password links are single use and old sessions die."""
    key = get_settings().jwt_secret_key.encode()
    message = f"{user.id}:{user.password_hash or 'unset'}".encode()
    return hmac.new(key, message, hashlib.sha256).hexdigest()[:24]


def create_token(user: User, purpose: str, lifetime: timedelta) -> str:
    claims = {
        "sub": str(user.id),
        "purpose": purpose,
        "fp": _fingerprint(user),
        "exp": datetime.now(UTC) + lifetime,
    }
    return jwt.encode(claims, get_settings().jwt_secret_key, algorithm=ALGORITHM)


async def resolve_token(db: AsyncSession, token: str, purpose: str) -> User | None:
    try:
        claims = jwt.decode(
            token,
            get_settings().jwt_secret_key,
            algorithms=[ALGORITHM],
            options={"require": ["exp", "sub"]},
        )
        user_id = uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, ValueError):
        return None
    if claims.get("purpose") != purpose:
        return None
    user = await db.get(User, user_id)
    if user is None or not user.is_active:
        return None
    if not hmac.compare_digest(str(claims.get("fp", "")), _fingerprint(user)):
        return None
    return user


def start_session(response: Response, user: User) -> None:
    settings = get_settings()
    lifetime = timedelta(hours=settings.session_hours)
    # No Domain attribute: the cookie stays on this exact host, not its subdomains.
    response.set_cookie(
        COOKIE_NAME,
        create_token(user, SESSION, lifetime),
        max_age=int(lifetime.total_seconds()),
        httponly=True,
        secure=settings.is_production,
        samesite="lax",
        path="/",
    )


def end_session(response: Response) -> None:
    response.delete_cookie(
        COOKIE_NAME,
        path="/",
        httponly=True,
        secure=get_settings().is_production,
        samesite="lax",
    )


async def get_current_user(request: Request, db: Annotated[AsyncSession, Depends(get_db)]) -> User:
    token = request.cookies.get(COOKIE_NAME)
    user = await resolve_token(db, token, SESSION) if token else None
    if user is None or (user.is_staff and user.verified_at is None):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Please sign in to continue.")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
Db = Annotated[AsyncSession, Depends(get_db)]


def require_roles(*roles: str) -> Callable[[User], User]:
    def guard(user: CurrentUser) -> User:
        if user.role not in roles:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Your role does not allow this action.")
        return user

    return guard


Manager = Annotated[User, Depends(require_roles("manager"))]
Staff = Annotated[User, Depends(require_roles("manager", "officer"))]


class RateLimiter:
    """Sliding window, per process. Enough for one VPS; use Redis beyond that."""

    def __init__(self, limit: int, window_seconds: int) -> None:
        self.limit = limit
        self.window = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, *keys: str) -> None:
        now = time.monotonic()
        self._forget_stale(now)
        for key in keys:
            if len(self._hits[key]) >= self.limit:
                raise HTTPException(
                    status.HTTP_429_TOO_MANY_REQUESTS,
                    "Too many attempts. Please wait a few minutes and try again.",
                )
        for key in keys:
            self._hits[key].append(now)

    def refund(self, *keys: str) -> None:
        """Forget this attempt only. Earlier failures still count."""
        for key in keys:
            if self._hits.get(key):
                self._hits[key].pop()

    def reset(self) -> None:
        self._hits.clear()

    def _forget_stale(self, now: float) -> None:
        for key in list(self._hits):
            hits = self._hits[key]
            while hits and now - hits[0] > self.window:
                hits.popleft()
            if not hits:
                del self._hits[key]


login_limiter = RateLimiter(limit=10, window_seconds=300)
signup_limiter = RateLimiter(limit=10, window_seconds=3600)
# Counted per unit, so an officer can still inspect many homes in an hour.
upload_limiter = RateLimiter(limit=40, window_seconds=3600)


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"
