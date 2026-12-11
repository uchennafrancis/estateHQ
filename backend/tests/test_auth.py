"""Signup, approval, sessions, set-password links and production safeguards."""

from datetime import timedelta

import pytest
from pydantic import ValidationError
from sqlalchemy import select

from app import models as m
from app.auth import COOKIE_NAME, SESSION, SET_PASSWORD, create_token
from app.cli import create_manager
from app.config import Settings
from app.services import mailer

PASSWORD = "correct horse battery"
CREDENTIALS = {"email": "jordan@example.com", "password": PASSWORD}


def signup(role: str, **fields):
    return {
        "full_name": "Jordan Taylor",
        "email": "Jordan@Example.com",
        "password": PASSWORD,
        "role": role,
        **fields,
    }


async def approve(manager, user_id: str) -> str:
    response = await manager.post(f"/api/users/{user_id}/verify")
    assert response.status_code == 200
    return response.json()["link"]


@pytest.mark.parametrize("role", ["owner", "officer"])
async def test_approval_locks_out_whoever_registered_the_address_first(world, login, role):
    """An impostor who signs up with someone else's email must gain nothing from approval."""
    impostor = login(None)
    created = await impostor.post("/api/auth/register", json=signup(role))
    manager, user_id = login(world.manager), created.json()["user"]["id"]
    link = await approve(manager, user_id)
    assert (await impostor.get("/api/auth/me")).status_code == 401
    assert (await impostor.post("/api/auth/login", json=CREDENTIALS)).status_code == 401
    assert (await manager.post(f"/api/users/{user_id}/verify")).status_code == 409

    real_owner = login(None)
    body = {"token": link.split("#")[1], "password": "the real owner's choice"}
    assert (await real_owner.post("/api/auth/set-password", json=body)).status_code == 200
    assert (await real_owner.get("/api/auth/me")).status_code == 200


@pytest.mark.parametrize("role", ["manager", "officer"])
async def test_staff_signups_wait_for_a_manager(world, login, role):
    visitor = login(None)
    created = await visitor.post("/api/auth/register", json=signup(role))
    assert created.json()["pending_approval"] is True
    assert COOKIE_NAME not in created.cookies
    refused = await visitor.post("/api/auth/login", json=CREDENTIALS)
    assert refused.status_code == 403
    assert "approve" in refused.json()["detail"]

    user_id = created.json()["user"]["id"]
    link = await approve(login(world.manager), user_id)
    body = {"token": link.split("#")[1], "password": PASSWORD}
    assert (await visitor.post("/api/auth/set-password", json=body)).status_code == 200
    assert (await visitor.post("/api/auth/login", json=CREDENTIALS)).status_code == 200
    assert (await visitor.get("/api/auth/me")).json()["user"]["role"] == role


@pytest.mark.parametrize("role", ["owner", "tenant_lease"])
async def test_owner_and_tenant_signups_start_empty(world, login, role):
    visitor = login(None)
    created = await visitor.post("/api/auth/register", json=signup(role))
    assert created.status_code == 201
    cookie = created.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "samesite=lax" in cookie
    assert (await visitor.get("/api/properties")).json()["properties"] == []


async def test_signup_rejects_privileged_fields_and_duplicates(login):
    visitor = login(None)
    for extra in ({"is_active": True}, {"verified_at": "2026-01-01T00:00:00Z"}):
        response = await visitor.post("/api/auth/register", json=signup("manager", **extra))
        assert response.status_code == 422
    assert (await visitor.post("/api/auth/register", json=signup("owner"))).status_code == 201
    again = await visitor.post("/api/auth/register", json=signup("manager"))
    assert again.status_code == 409


async def test_wrong_email_and_wrong_password_look_the_same(login):
    visitor = login(None)
    await visitor.post("/api/auth/register", json=signup("owner"))
    wrong = await visitor.post("/api/auth/login", json=CREDENTIALS | {"password": "nope"})
    unknown = await visitor.post(
        "/api/auth/login", json={"email": "nobody@example.com", "password": "nope"}
    )
    assert wrong.status_code == 401
    assert (wrong.status_code, wrong.json()) == (unknown.status_code, unknown.json())


async def test_login_is_rate_limited(login):
    visitor = login(None)
    body = CREDENTIALS | {"password": "nope"}
    codes = [(await visitor.post("/api/auth/login", json=body)).status_code for _ in range(11)]
    assert codes == [401] * 10 + [429]


async def test_password_link_works_once(world, login):
    invite = await login(world.manager).post(f"/api/users/{world.tenant.id}/password-link")
    assert invite.json()["emailed"] is False
    visitor = login(None)
    body = {"token": invite.json()["link"].split("#")[1], "password": PASSWORD}
    assert (await visitor.post("/api/auth/set-password", json=body)).status_code == 200
    assert (await visitor.get("/api/auth/me")).json()["user"]["full_name"] == "Kathryn Murphy"
    assert (await visitor.post("/api/auth/set-password", json=body)).status_code == 400


async def test_changing_the_password_ends_existing_sessions(world, login):
    session = login(world.tenant)
    assert (await session.get("/api/auth/me")).status_code == 200
    token = create_token(world.tenant, SET_PASSWORD, timedelta(hours=1))
    body = {"token": token, "password": PASSWORD}
    await login(None).post("/api/auth/set-password", json=body)
    assert (await session.get("/api/auth/me")).status_code == 401


async def test_tokens_cannot_be_swapped_expired_or_forged(world, login):
    visitor = login(None)
    tokens = (
        create_token(world.tenant, SESSION, timedelta(hours=1)),
        create_token(world.tenant, SET_PASSWORD, timedelta(seconds=-1)),
        create_token(world.tenant, SET_PASSWORD, timedelta(hours=1))[:-6] + "abcdef",
        "nonsense",
    )
    for token in tokens:
        body = {"token": token, "password": PASSWORD}
        assert (await visitor.post("/api/auth/set-password", json=body)).status_code == 400
    invite = create_token(world.tenant, SET_PASSWORD, timedelta(hours=1))
    visitor.cookies.set(COOKIE_NAME, invite)
    assert (await visitor.get("/api/auth/me")).status_code == 401


async def test_deactivation_takes_effect_at_once(world, login):
    manager, tenant = login(world.manager), login(world.tenant)
    off = {"is_active": False}
    path = "/api/users/{}/active"
    assert (await manager.patch(path.format(world.tenant.id), json=off)).status_code == 200
    assert (await tenant.get("/api/auth/me")).status_code == 401
    # Not yourself, and not an officer who still has buildings.
    assert (await manager.patch(path.format(world.manager.id), json=off)).status_code == 409
    assert (await manager.patch(path.format(world.officer.id), json=off)).status_code == 409


async def test_preferences_and_logout(world, login):
    client = login(world.tenant)
    body = {"phone": "+234 1", "preferences": {"email_receipts": False, "email_alerts": True}}
    saved = await client.patch("/api/auth/me", json=body)
    assert saved.json()["user"]["preferences"]["email_receipts"] is False
    response = await client.post("/api/auth/logout")
    assert response.status_code == 204
    assert f'{COOKIE_NAME}=""' in response.headers["set-cookie"]


async def test_forgot_password_never_reveals_accounts(world, login, monkeypatch, db):
    monkeypatch.setattr("app.routers.auth_routes.can_email", lambda _: True)
    monkeypatch.setattr(mailer, "can_email", lambda _: True)
    visitor = login(None)
    known = await visitor.post("/api/auth/forgot", json={"email": world.tenant.email})
    unknown = await visitor.post("/api/auth/forgot", json={"email": "nobody@example.com"})
    assert known.status_code == 202
    assert (known.status_code, known.content) == (unknown.status_code, unknown.content)
    queued = (await db.scalars(select(m.EmailOutbox))).all()
    assert [item.to_email for item in queued] == [world.tenant.email]


async def test_console_creates_the_first_manager(login):
    await create_manager("First Manager", "Boss@Example.com", PASSWORD)
    response = await login(None).post(
        "/api/auth/login", json={"email": "boss@example.com", "password": PASSWORD}
    )
    assert response.status_code == 200
    with pytest.raises(SystemExit):
        await create_manager("First Manager", "boss@example.com", PASSWORD)


def test_production_refuses_a_weak_secret():
    for secret in ("short", "change_me_64_char_random_hex_secret_padding"):
        with pytest.raises(ValidationError):
            Settings(app_env="production", jwt_secret_key=secret)
    assert Settings(app_env="production", jwt_secret_key="x" * 64).is_production


async def test_signing_in_often_does_not_lock_anyone_out_or_clear_failures(login):
    visitor = login(None)
    await visitor.post("/api/auth/register", json=signup("owner"))
    wrong = CREDENTIALS | {"password": "nope"}
    for _ in range(9):
        await visitor.post("/api/auth/login", json=wrong)
    for _ in range(12):
        assert (await visitor.post("/api/auth/login", json=CREDENTIALS)).status_code == 200
    assert (await visitor.post("/api/auth/login", json=wrong)).status_code == 401
    assert (await visitor.post("/api/auth/login", json=wrong)).status_code == 429
