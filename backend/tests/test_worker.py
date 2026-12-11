"""Alerts, email delivery, photos and the demo seed."""

import smtplib
from datetime import UTC, date, datetime, timedelta
from time import perf_counter

import pytest
from sqlalchemy import func, select, true

from app import models as m
from app.config import get_settings, today_local
from app.scheduler import run_daily
from app.seed import seed_demo
from app.services import mailer
from app.services.alerts import find_alerts, notify, window_for
from app.services.photos import add_months

from .conftest import payment

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 100
EDGES = {-1: "overdue", 0: "today", 1: "30", 30: "30", 31: "60", 60: "60", 61: "90", 90: "90"}


def test_alert_windows_at_their_edges():
    assert {days: window_for(days) for days in EDGES} == EDGES
    assert window_for(91) is None


def test_six_month_cycle_handles_short_months():
    assert add_months(date(2026, 8, 31), 6) == date(2027, 2, 28)
    assert add_months(date(2026, 7, 15), 6) == date(2027, 1, 15)
    assert add_months(date(2026, 1, 31), -2) == date(2025, 11, 30)


@pytest.fixture
def mail_on(monkeypatch):
    monkeypatch.setattr(get_settings(), "smtp_host", "smtp.test")
    monkeypatch.setattr(get_settings(), "smtp_password", "secret")


async def test_alerts_notify_each_person_once(world, db, mail_on):
    today = today_local()
    world.lease.lease_end = today + timedelta(days=25)
    await world.db.commit()
    found = [a for a in await find_alerts(db, true(), today) if a.out.kind == "lease"]
    assert [(a.out.unit_number, a.out.window) for a in found] == [("C-09", "30")]
    assert await notify(db, found) == 2  # the tenant and the officer
    assert await notify(db, found) == 0
    later = await find_alerts(db, true(), today + timedelta(days=25))
    due = [a for a in later if a.out.kind == "lease" and a.out.window == "today"]
    assert await notify(db, due) == 2


async def test_alert_preference_is_respected(world, db, mail_on):
    world.tenant.preferences = {"email_alerts": False}
    world.lease.lease_end = today_local()
    await world.db.commit()
    alerts = await find_alerts(db, m.Unit.id == world.company_unit.id, today_local())
    await notify(db, [alert for alert in alerts if alert.out.kind == "lease"])
    sent_to = (await db.scalars(select(m.EmailOutbox.to_email))).all()
    assert sent_to == [world.officer.email]


async def test_daily_run_is_repeatable(world, db):
    await run_daily()
    count = await db.scalar(select(func.count()).select_from(m.AlertLog))
    await run_daily()
    assert count
    assert await db.scalar(select(func.count()).select_from(m.AlertLog)) == count


async def test_receipt_email_carries_the_pdf_and_is_scrubbed(
    world, login, db, mail_on, monkeypatch
):
    sent = []
    monkeypatch.setattr(mailer, "_send", sent.append)
    made = await login(world.officer).post(
        "/api/billing/payments", json=payment(world.company_unit, 45)
    )
    assert made.json()["emailed"] is True
    assert await mailer.deliver_due(db) == 1
    assert sent[0]["To"] == world.tenant.email
    assert [part.get_content_type() for part in sent[0].iter_attachments()] == ["application/pdf"]
    item = (await db.scalars(select(m.EmailOutbox))).one()
    assert (item.status, item.body) == ("sent", None)
    assert await mailer.deliver_due(db) == 0


async def test_failed_email_is_retried_then_given_up(world, db, mail_on, monkeypatch):
    def refuse(_):
        raise smtplib.SMTPServerDisconnected("down")

    monkeypatch.setattr(mailer, "_send", refuse)
    assert mailer.queue(db, "person@example.com", "Hi", "Body")
    await db.commit()
    for _ in range(mailer.MAX_ATTEMPTS):
        assert await mailer.deliver_due(db) == 0
        item = (await db.scalars(select(m.EmailOutbox))).one()
        item.next_attempt_at = datetime.now(UTC) - timedelta(seconds=1)
        await db.commit()
    assert (item.status, item.attempts) == ("failed", mailer.MAX_ATTEMPTS)


async def test_demo_addresses_are_never_emailed(db, mail_on):
    assert mailer.queue(db, "l.alexander@estatehq.com", "Hi", "Body") is False


async def upload(client, room_id, data=PNG, **fields):
    announced = {"content_type": "image/png", "size": len(data), **fields}
    ticket = (await client.post(f"/api/photos/{room_id}/presign", json=announced)).json()
    put = await client.put(ticket["url"], content=data)
    confirmed = await client.patch(
        f"/api/photos/{room_id}/confirm", json={"upload_token": ticket["upload_token"]}
    )
    return put, confirmed


async def test_photo_upload_keeps_earlier_inspections(world, login):
    tenant = login(world.tenant)
    rooms = (await tenant.get(f"/api/photos/{world.company_unit.id}")).json()["rooms"]
    assert all(room["overdue"] for room in rooms)
    put, confirmed = await upload(tenant, rooms[0]["id"])
    assert (put.status_code, confirmed.status_code) == (204, 200), confirmed.text
    room = confirmed.json()["rooms"][0]
    assert room["uploaded"]
    assert not room["overdue"]
    assert (await tenant.get(room["photo_url"])).content == PNG

    _, second = await upload(tenant, room["id"])
    assert second.json()["rooms"][0]["previous_inspections"] == 1
    assert len(second.json()["rooms"]) == len(rooms)


async def test_photo_must_match_what_was_announced(world, login):
    tenant = login(world.tenant)
    path = f"/api/photos/{world.company_unit.id}"
    room = (await tenant.get(path)).json()["rooms"][0]
    for data, fields in (
        (b"<script>alert(1)</script>", {}),
        (PNG, {"size": len(PNG) - 1}),
        (PNG, {"content_type": "image/jpeg"}),
    ):
        put, confirmed = await upload(tenant, room["id"], data, **fields)
        assert (put.status_code, confirmed.status_code) == (422, 409)
    huge = {"content_type": "image/png", "size": 9 * 1024 * 1024}
    refused = await tenant.post(f"/api/photos/{room['id']}/presign", json=huge)
    assert refused.status_code == 422
    assert not any(r["uploaded"] for r in (await tenant.get(path)).json()["rooms"])


async def test_upload_ticket_belongs_to_one_room_and_person(world, login):
    tenant, officer = login(world.tenant), login(world.officer)
    rooms = (await tenant.get(f"/api/photos/{world.company_unit.id}")).json()["rooms"]
    body = {"content_type": "image/png", "size": len(PNG)}
    ticket = (await tenant.post(f"/api/photos/{rooms[0]['id']}/presign", json=body)).json()
    await tenant.put(ticket["url"], content=PNG)
    token = {"upload_token": ticket["upload_token"]}
    wrong_room = await tenant.patch(f"/api/photos/{rooms[1]['id']}/confirm", json=token)
    wrong_person = await officer.patch(f"/api/photos/{rooms[0]['id']}/confirm", json=token)
    assert (wrong_room.status_code, wrong_person.status_code) == (422, 422)


async def test_seed_matches_the_report_and_runs_once(db, login):
    assert await seed_demo(db, "demo-password-1") is True
    assert await seed_demo(db, "demo-password-1") is False
    manager = await db.scalar(select(m.User).where(m.User.role == "manager"))
    kpis = (await login(manager).get("/api/properties")).json()["kpis"]
    assert (kpis["total_properties"], kpis["total_units"], kpis["occupied_units"]) == (5, 50, 39)
    assert (kpis["rent_owed_total"], kpis["maint_arrears_total"]) == (1050.0, 315.0)
    assert (kpis["expiring_today"], kpis["expiring_30d"]) == (1, 1)


async def test_seeded_ledgers_agree_with_their_receipts(db):
    await seed_demo(db, "demo-password-1", portfolio=True)
    received = (
        select(func.coalesce(func.sum(m.PaymentReceipt.amount), 0))
        .where(m.PaymentReceipt.lease_id == m.Lease.id, m.PaymentReceipt.months_covered == 0)
        .scalar_subquery()
    )
    wrong = select(func.count()).select_from(m.Lease).where(m.Lease.rent_paid != received)
    assert await db.scalar(wrong) == 0


async def test_full_portfolio_loads_within_three_seconds(db, login):
    await seed_demo(db, "demo-password-1", portfolio=True)
    manager = await db.scalar(select(m.User).where(m.User.role == "manager"))
    client = login(manager)
    for path in ("/api/properties", "/api/leases", "/api/alerts", "/api/billing/receipts"):
        started = perf_counter()
        response = await client.get(path)
        elapsed = perf_counter() - started
        assert response.status_code == 200
        assert elapsed < 3, f"{path} took {elapsed:.2f}s"
    kpis = (await client.get("/api/properties")).json()["kpis"]
    mix = (kpis["direct_yearly_units"], kpis["sublet_units"], kpis["owner_occupied_units"])
    assert (kpis["total_properties"], kpis["total_units"], mix) == (50, 850, (410, 290, 150))
