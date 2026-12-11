"""Dual tenure, sublets, renewals, move-outs and the manager's property form."""

import asyncio
from datetime import date, timedelta

import pytest
from sqlalchemy import select

from app import models as m
from app.config import today_local

from .conftest import lease_body, payment

PAY = "/api/billing/payments"


def owner_record(unit: m.Unit) -> tuple:
    return unit.owner_id, unit.statutory_lease_start, unit.statutory_lease_end


async def test_relocation_sublet_keeps_the_hundred_year_owner(world, login):
    unit = world.owner_unit
    before = owner_record(unit)
    response = await login(world.officer).post("/api/leases", json=lease_body(unit))
    assert response.status_code == 201, response.text
    lease = response.json()["lease"]
    assert lease["owner_name"] == "Samuel Okafor"
    assert lease["tenant"]["full_name"] == "Jordan Taylor"
    await world.reload(unit)
    assert owner_record(unit) == before
    assert unit.tenure_category == m.OWNER_SUBLET

    ended = await login(world.manager).post(
        f"/api/leases/{lease['id']}/end", json={"owner_returns": True, "write_off_arrears": True}
    )
    assert ended.status_code == 200, ended.text
    await world.reload(unit)
    assert owner_record(unit) == before
    assert (unit.tenure_category, unit.occupancy_status) == (m.OWNER_OCCUPIED, "Occupied")


async def test_tenure_layers_must_agree(world, login):
    client = login(world.officer)
    sublet_company = lease_body(world.vacant_unit, lease_mode=m.SUBLET_LEASE)
    direct_owned = lease_body(world.owner_unit, lease_mode=m.DIRECT_LEASE)
    assert (await client.post("/api/leases", json=sublet_company)).status_code == 422
    assert (await client.post("/api/leases", json=direct_owned)).status_code == 422


async def test_a_unit_can_only_be_leased_once(world, login):
    client = login(world.manager)
    bodies = [
        lease_body(
            world.vacant_unit, tenant={"full_name": f"Person {n}", "email": f"p{n}@example.com"}
        )
        for n in range(3)
    ]
    responses = await asyncio.gather(*(client.post("/api/leases", json=b) for b in bodies))
    assert sorted(r.status_code for r in responses) == [201, 409, 409]


async def test_lease_cannot_attach_to_an_unverified_self_registration(world, login):
    """Otherwise someone could register a future tenant's email and receive their lease."""
    registered = await login(None).post(
        "/api/auth/register",
        json={
            "full_name": "Impostor",
            "email": "jordan@example.com",
            "password": "long-enough-password",
            "role": "tenant_lease",
        },
    )
    assert registered.status_code == 201
    officer = login(world.officer)
    body = lease_body(world.vacant_unit)
    assert (await officer.post("/api/leases", json=body)).status_code == 409
    user_id = registered.json()["user"]["id"]
    assert (await login(world.manager).post(f"/api/users/{user_id}/verify")).status_code == 200
    assert (await officer.post("/api/leases", json=body)).status_code == 201


async def test_a_staff_email_cannot_become_a_tenant(world, login):
    body = lease_body(world.vacant_unit, tenant={"full_name": "Mary", "email": world.manager.email})
    assert (await login(world.officer).post("/api/leases", json=body)).status_code == 409


async def test_ending_a_lease_settles_arrears_first(world, login):
    path = f"/api/leases/{world.lease.id}/end"
    officer, manager = login(world.officer), login(world.manager)
    assert (await officer.post(path, json={})).status_code == 409
    assert (await officer.post(path, json={"write_off_arrears": True})).status_code == 403
    too_much = {"write_off_arrears": True, "deposit_refunded": "501"}
    assert (await manager.post(path, json=too_much)).status_code == 422
    await officer.post(PAY, json=payment(world.company_unit, 90))
    done = await officer.post(path, json={"deposit_refunded": "500"})
    assert done.json()["status"] == "Ended"
    await world.reload(world.company_unit)
    assert world.company_unit.occupancy_status == "Vacant"


async def test_renewal_opens_a_new_term_and_freezes_the_old_one(world, login):
    officer = login(world.officer)
    path = f"/api/leases/{world.lease.id}/renew"
    old_end = world.lease.lease_end
    body = {
        "lease_end": (old_end + timedelta(days=365)).isoformat(),
        "rent_cycle_months": 6,
        "rent_total_due": "2400",
    }
    assert (await officer.post(path, json=body)).status_code == 409  # rent still owed
    await officer.post(PAY, json=payment(world.company_unit, 1200, "Rent Cycle (12-Mo)"))
    renewed = await officer.post(path, json=body)
    assert renewed.status_code == 201, renewed.text
    assert renewed.json()["lease_start"] == old_end.isoformat()
    assert renewed.json()["rent_paid"] == 0
    await world.reload(world.lease)
    assert (world.lease.status, world.lease.rent_paid) == ("Renewed", 1200)


async def test_end_date_must_follow_start_date(world, login):
    body = lease_body(world.vacant_unit, lease_end=today_local().isoformat())
    response = await login(world.officer).post("/api/leases", json=body)
    assert response.status_code == 422
    assert "after the start date" in response.json()["detail"]


def unit_body(**fields):
    return {
        "unit_number": "Unit A-10",
        "unit_type": "3 Bedroom",
        "tenure_category": m.COMPANY_RENTAL,
        **fields,
    }


async def test_manager_adds_a_building_with_its_first_unit(world, login):
    manager = login(world.manager)
    body = {
        "new_property": {
            "code": "EHQ-200",
            "name": "Horizon Court",
            "state": "Enugu",
            "address": "18 Ogui Road, Enugu",
            "caretaker_name": "Obi Eze",
            "officer_id": str(world.officer.id),
        },
        "unit": unit_body(),
    }
    created = await manager.post("/api/properties", json=body)
    assert created.status_code == 201, created.text
    assert (await manager.post("/api/properties", json=body)).status_code == 409
    portfolio = (await manager.get("/api/properties")).json()
    assert portfolio["kpis"]["total_properties"] == 3
    assert portfolio["kpis"]["total_units"] == 6
    rooms = (await manager.get(f"/api/photos/{created.json()['unit_id']}")).json()["rooms"]
    assert len(rooms) == 6


async def test_owned_unit_needs_an_owner_and_gets_a_hundred_year_term(world, login):
    manager = login(world.manager)
    base = {"property_id": str(world.building.id)}
    owned = unit_body(tenure_category=m.OWNER_OCCUPIED, occupancy_status="Occupied")
    assert (await manager.post("/api/properties", json=base | {"unit": owned})).status_code == 422
    owned |= {
        "new_owner": {"full_name": "Ngozi Eze", "email": "ngozi@example.com"},
        "statutory_lease_start": "2020-02-29",
    }
    created = await manager.post("/api/properties", json=base | {"unit": owned})
    assert created.status_code == 201, created.text
    assert created.json()["owner_invite"]["link"].startswith("http://test/set-password#")
    unit = await world.db.scalar(select(m.Unit).where(m.Unit.unit_number == "Unit A-10"))
    assert unit.statutory_lease_end == date(2120, 2, 29)


@pytest.mark.parametrize("person", ["owner", "tenant", "manager"])
async def test_only_officers_can_be_assigned_to_buildings(world, login, person):
    response = await login(world.manager).patch(
        f"/api/properties/{world.building.id}/officer",
        json={"officer_id": str(getattr(world, person).id)},
    )
    assert response.status_code == 422
