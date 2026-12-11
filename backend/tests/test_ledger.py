"""Split ledger arithmetic, concurrency, voids, accrual and receipts."""

import asyncio
from datetime import date, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import func, select

from app import models as m
from app.config import today_local
from app.services.ledger import accrue_maintenance, months_covered, paid_until

from .conftest import add_lease, payment

PAY = "/api/billing/payments"
RENT_12 = "Rent Cycle (12-Mo)"


@pytest.mark.parametrize(
    ("paid", "expected"),
    [
        (0, date(2026, 1, 1)),
        (600, date(2026, 7, 2)),
        (1199, date(2026, 12, 31)),
        (1200, date(2027, 1, 1)),
    ],
)
def test_paid_until_tracks_the_share_of_rent_received(paid, expected):
    got = paid_until(date(2026, 1, 1), date(2027, 1, 1), Decimal(1200), Decimal(paid))
    assert got == expected


def test_months_covered_accepts_only_whole_months_owed():
    assert months_covered(Decimal(90), Decimal(45), 3) == 2
    for amount in (44, 46, 180):
        with pytest.raises(Exception, match="whole months"):
            months_covered(Decimal(amount), Decimal(45), 3)


async def test_rent_payment_changes_only_the_rent_ledger(world, login):
    response = await login(world.officer).post(PAY, json=payment(world.company_unit, 600, RENT_12))
    assert response.status_code == 201, response.text
    assert response.json()["receipt"]["receipt_no"] == f"EHQ-{today_local().year}-0001"
    await world.reload(world.lease)
    await world.reload(world.company_unit)
    assert world.lease.rent_paid == 600
    assert world.lease.paid_until == world.lease.lease_start + timedelta(days=180)
    assert world.company_unit.unpaid_maint_months == 2


async def test_maintenance_payment_changes_only_the_maintenance_ledger(world, login):
    response = await login(world.officer).post(PAY, json=payment(world.company_unit, 45))
    assert response.status_code == 201
    await world.reload(world.lease)
    await world.reload(world.company_unit)
    assert world.company_unit.unpaid_maint_months == 1
    assert world.lease.rent_paid == 0


@pytest.mark.parametrize(
    ("amount", "category"),
    [(1201, RENT_12), (100, "Rent Cycle (4-Mo)"), (50, m.MAINTENANCE), (135, m.MAINTENANCE)],
)
async def test_payments_that_do_not_fit_the_ledger_are_refused(world, login, amount, category):
    response = await login(world.officer).post(
        PAY, json=payment(world.company_unit, amount, category)
    )
    assert response.status_code == 422
    assert await world.db.scalar(select(func.count()).select_from(m.PaymentReceipt)) == 0
    assert await world.db.scalar(select(func.count()).select_from(m.ReceiptCounter)) == 0


async def test_owner_pays_maintenance_on_an_owner_occupied_unit(world, login):
    response = await login(world.officer).post(PAY, json=payment(world.owner_unit, 45))
    assert response.status_code == 201
    assert response.json()["receipt"]["payer_name"] == "Samuel Okafor"
    listed = await login(world.owner).get("/api/billing/receipts")
    assert listed.json()["total"] == 1


async def test_parallel_payments_cannot_exceed_the_balance(world, login):
    client = login(world.officer)
    responses = await asyncio.gather(
        *(client.post(PAY, json=payment(world.company_unit, 700, RENT_12)) for _ in range(4))
    )
    assert sorted(r.status_code for r in responses) == [201, 422, 422, 422]
    await world.reload(world.lease)
    assert world.lease.rent_paid == 700


async def test_a_double_click_creates_one_receipt(world, login):
    client = login(world.officer)
    body = payment(world.company_unit, 45)
    responses = await asyncio.gather(*(client.post(PAY, json=body) for _ in range(4)))
    assert sorted(r.status_code for r in responses) == [200, 200, 200, 201]
    assert len({r.json()["receipt"]["receipt_no"] for r in responses}) == 1
    await world.reload(world.company_unit)
    assert world.company_unit.unpaid_maint_months == 1


async def test_reusing_a_reference_for_another_payment_is_refused(world, login):
    client = login(world.officer)
    body = payment(world.company_unit, 45)
    await client.post(PAY, json=body)
    assert (await client.post(PAY, json=body | {"amount": "90"})).status_code == 409


async def test_parallel_receipts_get_unique_gap_free_numbers(world, login):
    client = login(world.manager)
    bodies = [payment(world.company_unit, 10, RENT_12) for _ in range(5)]
    bodies += [payment(world.sublet_unit, 10, "Rent Cycle (4-Mo)") for _ in range(5)]
    responses = await asyncio.gather(*(client.post(PAY, json=body) for body in bodies))
    numbers = sorted(int(r.json()["receipt"]["receipt_no"][-4:]) for r in responses)
    assert numbers == list(range(1, 11))


async def test_voiding_restores_the_ledger_and_keeps_the_receipt(world, login):
    manager = login(world.manager)
    rent = await manager.post(PAY, json=payment(world.company_unit, 600, RENT_12))
    maint = await manager.post(PAY, json=payment(world.company_unit, 90))
    reason = {"reason": "Entered against the wrong unit"}
    for made in (rent, maint):
        path = f"/api/billing/receipts/{made.json()['receipt']['receipt_no']}/void"
        assert (await login(world.officer).post(path, json=reason)).status_code == 403
        assert (await manager.post(path, json=reason)).json()["status"] == "Voided"
        assert (await manager.post(path, json=reason)).status_code == 409
    await world.reload(world.lease)
    await world.reload(world.company_unit)
    assert (world.lease.rent_paid, world.lease.paid_until) == (0, world.lease.lease_start)
    assert world.company_unit.unpaid_maint_months == 2
    assert (await manager.get("/api/billing/receipts")).json()["total"] == 2
    trend = (await manager.get("/api/billing/trend")).json()
    assert all(month["rent"] == month["maintenance"] == 0 for month in trend)


async def test_accrual_is_idempotent_and_catches_up_after_downtime(world):
    units = (world.company_unit, world.vacant_unit, world.owner_unit)
    for unit in units:
        unit.maint_accrued_through = date(2026, 10, 1)
    await world.db.commit()
    for day in (date(2027, 1, 1), date(2027, 1, 1), date(2027, 1, 28)):
        await accrue_maintenance(world.db, day)
        await world.db.commit()
    for unit in units:
        await world.reload(unit)
    assert world.company_unit.unpaid_maint_months == 2 + 3
    assert world.owner_unit.unpaid_maint_months == 1 + 3
    assert world.vacant_unit.unpaid_maint_months == 0  # an empty company unit has no payer
    assert world.vacant_unit.maint_accrued_through == date(2027, 1, 1)


async def test_receipt_downloads_as_pdf(world, login):
    made = await login(world.officer).post(PAY, json=payment(world.company_unit, 45))
    number = made.json()["receipt"]["receipt_no"]
    response = await login(world.tenant).get(f"/api/billing/receipts/{number}/download")
    assert response.headers["content-type"] == "application/pdf"
    assert response.content.startswith(b"%PDF")


async def test_former_tenant_can_settle_an_ended_lease(world, login):
    world.lease.status = "Ended"
    await world.db.flush()
    await add_lease(world.db, world.company_unit, world.subtenant)
    await world.db.commit()
    body = payment(world.company_unit, 200, RENT_12, lease_id=str(world.lease.id))
    response = await login(world.officer).post(PAY, json=body)
    assert response.json()["receipt"]["payer_name"] == "Kathryn Murphy"


async def test_trend_separates_rent_from_maintenance(world, login):
    client = login(world.officer)
    await client.post(PAY, json=payment(world.company_unit, 600, RENT_12))
    await client.post(PAY, json=payment(world.company_unit, 45))
    trend = (await client.get("/api/billing/trend")).json()
    assert len(trend) == 6
    assert trend[-1] == {
        "month": today_local().replace(day=1).isoformat(),
        "rent": 600.0,
        "maintenance": 45.0,
    }


async def test_audit_log_cannot_be_rewritten(world):
    world.db.add(m.AuditLog(actor_label="System", action="original"))
    await world.db.commit()
    entry = (await world.db.scalars(select(m.AuditLog))).one()
    entry.action = "tampered"
    with pytest.raises(Exception, match="append-only"):
        await world.db.commit()
    await world.db.rollback()
