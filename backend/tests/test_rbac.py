"""Who can see and do what. Out-of-scope records must look as if they do not exist."""

import uuid
from datetime import UTC, datetime, timedelta

import pytest
from sqlalchemy import select

from app import models as m

from .conftest import add_lease, lease_body, payment

PAY = "/api/billing/payments"
RENEWAL = {"lease_end": "2030-01-01", "rent_cycle_months": 12, "rent_total_due": "1"}


@pytest.mark.parametrize(
    ("person", "expected"),
    [
        ("manager", {"C-09", "A-04", "B-02", "V-01", "Z-01"}),
        ("officer", {"C-09", "A-04", "B-02", "V-01"}),
        ("other_officer", {"Z-01"}),
        ("owner", {"A-04", "B-02"}),
        ("other_owner", {"Z-01"}),
        ("tenant", {"C-09"}),
        ("subtenant", {"A-04"}),
    ],
)
async def test_portfolio_is_scoped_to_the_role(world, login, person, expected):
    body = (await login(getattr(world, person)).get("/api/properties")).json()
    seen = {unit["unit_number"] for prop in body["properties"] for unit in prop["units"]}
    assert seen == expected
    assert body["kpis"]["total_units"] == len(expected)


async def test_every_private_endpoint_needs_a_session(world, login):
    anonymous = login(None)
    unit = world.company_unit.id
    for path in (
        "/api/auth/me",
        "/api/users",
        "/api/properties",
        "/api/leases",
        "/api/billing/receipts",
        "/api/billing/trend",
        "/api/billing/receipts/EHQ-2026-0001/download",
        f"/api/photos/{unit}",
        "/api/inbox",
        f"/api/inbox/{unit}",
        "/api/alerts",
        "/api/audit",
    ):
        assert (await anonymous.get(path)).status_code == 401, path


@pytest.mark.parametrize("person", ["officer", "owner", "tenant", "subtenant"])
async def test_manager_actions_are_closed_to_everyone_else(world, login, person):
    client = login(getattr(world, person))
    someone = world.tenant.id
    unit = {
        "unit_number": "X",
        "unit_type": "2 Bedroom",
        "tenure_category": m.COMPANY_RENTAL,
    }
    calls = (
        ("GET", "/api/users", None),
        ("POST", f"/api/users/{someone}/verify", None),
        ("PATCH", f"/api/users/{someone}/active", {"is_active": False}),
        ("POST", f"/api/users/{someone}/password-link", None),
        ("POST", "/api/properties", {"property_id": str(world.building.id), "unit": unit}),
        ("POST", "/api/properties/import", {"csv": "", "save": False}),
        ("PATCH", f"/api/properties/{world.building.id}/officer", {"officer_id": None}),
        ("POST", "/api/billing/receipts/EHQ-2026-0001/void", {"reason": "because"}),
    )
    for method, path, body in calls:
        response = await client.request(method, path, json=body)
        assert response.status_code == 403, (method, path)


@pytest.mark.parametrize("person", ["owner", "tenant", "subtenant"])
async def test_residents_and_owners_cannot_write_to_the_ledger(world, login, person):
    client = login(getattr(world, person))
    calls = (
        (PAY, payment(world.company_unit, 45)),
        ("/api/leases", lease_body(world.vacant_unit)),
        (f"/api/leases/{world.lease.id}/end", {}),
        (f"/api/leases/{world.lease.id}/renew", RENEWAL),
    )
    for path, body in calls:
        assert (await client.post(path, json=body)).status_code == 403, path
    assert (await client.get("/api/audit")).status_code == 403


async def test_another_buildings_officer_finds_nothing(world, login):
    paid = await login(world.officer).post(PAY, json=payment(world.company_unit, 45))
    number = paid.json()["receipt"]["receipt_no"]
    room = await world.db.scalar(
        select(m.RoomPhoto.id).where(m.RoomPhoto.unit_id == world.company_unit.id)
    )
    outsider = login(world.other_officer)
    unit = world.company_unit.id
    calls = (
        ("GET", f"/api/billing/receipts/{number}/download", None),
        ("GET", f"/api/photos/{unit}", None),
        ("POST", f"/api/photos/{room}/presign", {"content_type": "image/png", "size": 10}),
        ("PATCH", f"/api/photos/{room}/confirm", {"upload_token": "x"}),
        ("GET", f"/api/inbox/{unit}", None),
        ("POST", f"/api/inbox/{unit}", {"body": "hello"}),
        ("POST", PAY, payment(world.company_unit, 45)),
        ("POST", "/api/leases", lease_body(world.vacant_unit)),
        ("POST", f"/api/leases/{world.lease.id}/end", {}),
        ("POST", f"/api/leases/{world.lease.id}/renew", RENEWAL),
    )
    for method, path, body in calls:
        response = await outsider.request(method, path, json=body)
        assert response.status_code == 404, (method, path, response.text)
    assert (await outsider.get("/api/billing/receipts")).json()["total"] == 0
    assert (await outsider.get("/api/leases")).json() == []
    assert (await outsider.get("/api/audit")).json()["total"] == 0
    assert (await outsider.get("/api/alerts")).json() == []


async def test_reassigning_an_officer_moves_access_immediately(world, login):
    old, new = login(world.officer), login(world.other_officer)
    thread = f"/api/inbox/{world.company_unit.id}"
    moved = await login(world.manager).patch(
        f"/api/properties/{world.building.id}/officer",
        json={"officer_id": str(world.other_officer.id)},
    )
    assert moved.json()["officer"]["full_name"] == "Kerem Musa"
    assert (await old.get(thread)).status_code == 404
    assert (await new.get(thread)).status_code == 200


async def test_a_new_tenant_sees_nothing_of_the_previous_one(world, login):
    unit, newcomer = world.company_unit, world.subtenant
    before, staff = login(world.tenant), login(world.officer)
    await before.post(f"/api/inbox/{unit.id}", json={"body": "Private to the first tenant"})
    paid = await staff.post(PAY, json=payment(unit, 90))
    number = paid.json()["receipt"]["receipt_no"]
    assert (await staff.post(f"/api/leases/{world.lease.id}/end", json={})).status_code == 200

    world.sublease.status = "Ended"
    await world.db.flush()
    await add_lease(world.db, unit, newcomer, tenancy_since=datetime.now(UTC))
    await world.db.commit()

    after = login(newcomer)
    assert (await after.get(f"/api/inbox/{unit.id}")).json()["messages"] == []
    assert (await after.get("/api/inbox")).json() == []
    assert (await after.get("/api/billing/receipts")).json()["total"] == 0
    download = f"/api/billing/receipts/{number}/download"
    assert (await after.get(download)).status_code == 404
    # The first tenant keeps their receipts, and nothing else.
    assert (await before.get("/api/billing/receipts")).json()["total"] == 1
    assert (await before.get(f"/api/inbox/{unit.id}")).status_code == 404
    assert (await before.get("/api/properties")).json()["properties"] == []


async def test_owner_sees_the_sublet_but_not_inside_the_home(world, login):
    owner = login(world.owner)
    leases = (await owner.get("/api/leases")).json()
    assert [lease["tenant"]["full_name"] for lease in leases] == ["Leslie Alexander"]
    assert leases[0]["tenant_email"] is None
    assert (await owner.get(f"/api/photos/{world.sublet_unit.id}")).status_code == 403
    assert (await owner.get(f"/api/photos/{world.owner_unit.id}")).status_code == 200


async def test_the_unit_thread_is_shared_by_everyone_responsible(world, login):
    path = f"/api/inbox/{world.sublet_unit.id}"
    await login(world.subtenant).post(path, json={"body": "The sink is leaking"})
    for person in ("manager", "officer", "owner", "subtenant"):
        thread = (await login(getattr(world, person)).get(path)).json()
        assert [message["body"] for message in thread["messages"]] == ["The sink is leaking"]
        roles = {participant["role"] for participant in thread["participants"]}
        assert roles == {"Occupant", "100-Yr Owner", "Tenancy Officer", "Caretaker"}
    assert (await login(world.tenant).get(path)).status_code == 404


async def test_messages_from_before_the_tenancy_stay_hidden(world, login):
    path = f"/api/inbox/{world.sublet_unit.id}"
    await login(world.owner).post(path, json={"body": "Before the tenant arrived"})
    world.sublease.tenancy_since = datetime.now(UTC) + timedelta(minutes=1)
    await world.db.commit()
    assert (await login(world.subtenant).get(path)).json()["messages"] == []


async def test_writes_without_the_client_header_are_refused(world, login):
    client = login(world.manager)
    del client.headers["x-ehq-client"]
    response = await client.post(f"/api/users/{world.tenant.id}/verify")
    assert response.status_code == 403


async def test_unknown_ids_are_not_found(world, login):
    manager = login(world.manager)
    missing = uuid.uuid4()
    assert (await manager.get(f"/api/inbox/{missing}")).status_code == 404
    assert (await manager.get(f"/api/photos/{missing}")).status_code == 404
    assert (await manager.post(f"/api/leases/{missing}/end", json={})).status_code == 404
    assert (await manager.post(f"/api/users/{missing}/verify")).status_code == 404


async def test_officer_audit_trail_covers_only_their_buildings(world, login):
    await login(world.manager).patch(
        f"/api/properties/{world.other_building.id}/officer",
        json={"officer_id": str(world.other_officer.id)},
    )
    await login(world.officer).post(PAY, json=payment(world.company_unit, 45))
    mine = (await login(world.officer).get("/api/audit")).json()["items"]
    assert len(mine) == 1
    assert "Received $45.00" in mine[0]["action"]
    assert (await login(world.manager).get("/api/audit")).json()["total"] == 2


async def test_photo_uploads_are_limited_per_unit(world, login):
    tenant = login(world.tenant)
    rooms = (await tenant.get(f"/api/photos/{world.company_unit.id}")).json()["rooms"]
    path = f"/api/photos/{rooms[0]['id']}/presign"
    body = {"content_type": "image/jpeg", "size": 1000}
    codes = [(await tenant.post(path, json=body)).status_code for _ in range(41)]
    assert codes == [200] * 40 + [429]
