"""Importing units from a spreadsheet: checked row by row, then saved all or nothing."""

import asyncio
from datetime import date
from pathlib import Path

import pytest
from sqlalchemy import func, select

from app import models as m

URL = "/api/properties/import"
COLUMNS = (
    "building_code",
    "building_name",
    "state",
    "address",
    "caretaker",
    "officer_email",
    "unit_number",
    "unit_type",
    "tenure",
    "monthly_maintenance",
    "owner_name",
    "owner_email",
    "owner_lease_start",
)
NEW_BUILDING = {
    "building_code": "EHQ-500",
    "building_name": "Palm Court",
    "state": "Lagos",
    "address": "5 Palm Road, Ikeja",
    "caretaker": "Musa Ibrahim",
}
OWNED = {
    "tenure": "Owner sublet",
    "owner_name": "Ngozi Eze",
    "owner_email": "ngozi@example.com",
    "owner_lease_start": "2020-02-29",
}


def row(unit_number: str, **cells: str) -> dict[str, str]:
    return {
        "building_code": "EHQ-500",
        "unit_number": unit_number,
        "unit_type": "2 Bedroom",
        "tenure": "Company rental",
        **cells,
    }


def sheet(*rows: dict[str, str], separator: str = ",") -> str:
    lines = [[f'"{item.get(column, "")}"' for column in COLUMNS] for item in rows]
    return "\r\n".join(separator.join(line) for line in [list(COLUMNS), *lines])


async def send(client, csv: str, *, save: bool = False) -> dict:
    response = await client.post(URL, json={"csv": csv, "save": save})
    assert response.status_code == 200, response.text
    return response.json()


async def count(db, model) -> int:
    return await db.scalar(select(func.count()).select_from(model))


async def problems(client, csv: str) -> list[tuple[int, str]]:
    """Ask to save, so every rejected file is also proven not to write anything."""
    body = await send(client, csv, save=True)
    assert body["saved"] is False
    return [(error["row"], error["message"]) for error in body["errors"]]


async def test_checking_a_file_reports_what_it_would_add_and_writes_nothing(world, login):
    before = await count(world.db, m.Unit)
    csv = sheet(
        row("A-01", **NEW_BUILDING),
        row("A-02", **OWNED),
        row("D-01", building_code="EHQ-101"),
    )

    body = await send(login(world.manager), csv)

    assert body == {
        "saved": False,
        "buildings": [
            {"code": "EHQ-500", "name": "Palm Court", "is_new": True, "units": 2},
            {"code": "EHQ-101", "name": "Building EHQ-101", "is_new": False, "units": 1},
        ],
        "new_owners": 1,
        "errors": [],
        "invites": [],
    }
    assert await count(world.db, m.Unit) == before
    assert await count(world.db, m.EmailOutbox) == 0


async def test_saving_creates_buildings_units_owners_checklists_and_audit(world, login):
    csv = sheet(
        row("A-01", **NEW_BUILDING, officer_email=world.officer.email.upper()),
        row("A-02", **OWNED, unit_type="3 bedroom", monthly_maintenance="60.50"),
        row("A-03", **(OWNED | {"tenure": "Owner-occupied", "owner_name": ""})),
    )

    body = await send(login(world.manager), csv, save=True)

    assert body["saved"] is True
    assert [invite["email"] for invite in body["invites"]] == ["ngozi@example.com"]
    assert "/set-password#" in body["invites"][0]["link"]
    prop = await world.db.scalar(select(m.Property).where(m.Property.code == "EHQ-500"))
    assert prop.officer_id == world.officer.id
    query = select(m.Unit).where(m.Unit.property_id == prop.id).order_by(m.Unit.unit_number)
    rental, sublet, occupied = (await world.db.scalars(query)).all()
    assert (rental.owner_id, rental.occupancy_status) == (None, "Vacant")
    assert float(rental.monthly_maint_fee) == 45
    assert float(sublet.monthly_maint_fee) == 60.5
    assert sublet.statutory_lease_end == date(2120, 2, 29)
    assert occupied.owner_id == sublet.owner_id
    assert occupied.occupancy_status == "Occupied"
    rooms = select(func.count()).select_from(m.RoomPhoto).where(m.RoomPhoto.unit_id == sublet.id)
    assert await world.db.scalar(rooms) == 6
    actions = (await world.db.scalars(select(m.AuditLog.action))).all()
    assert actions == ["Imported 3 units into new building EHQ-500 Palm Court"]


async def test_an_existing_owner_is_linked_without_a_new_invite(world, login):
    cells = OWNED | {"owner_name": "", "owner_email": world.owner.email}
    csv = sheet(row("D-01", building_code="EHQ-101", **cells))

    body = await send(login(world.manager), csv, save=True)

    assert (body["saved"], body["new_owners"], body["invites"]) == (True, 0, [])
    unit = await world.db.scalar(select(m.Unit).where(m.Unit.unit_number == "D-01"))
    assert unit.owner_id == world.owner.id


async def test_importing_the_same_file_twice_is_refused(world, login):
    client = login(world.manager)
    csv = sheet(row("A-01", **NEW_BUILDING))
    assert (await send(client, csv, save=True))["saved"] is True
    assert await problems(client, csv) == [(2, "A-01 already exists in EHQ-500.")]


async def test_every_problem_is_listed_and_one_bad_row_stops_the_whole_file(world, login):
    before = (await count(world.db, m.Property), await count(world.db, m.User))
    csv = sheet(
        row("A-01", **NEW_BUILDING),
        row("A-02", unit_type="Studio"),
        row("a-01"),
        {},
        row("A-04", tenure="Squatter"),
        row("A-05", **(OWNED | {"owner_email": ""})),
        row("A-06", monthly_maintenance="-1"),
        row("", building_name="Other Court"),
        row("A-08", owner_email="ngozi@example.com"),
    )

    found = await problems(login(world.manager), csv)

    rows = [number for number, _ in found]
    assert rows == sorted(rows)
    assert set(rows) == {3, 4, 6, 7, 8, 9, 10}  # Blank row 5 is skipped but still counted.
    text = dict(found)
    assert "unit_type" in text[3]
    assert text[4] == "a-01 appears twice for EHQ-500."
    assert "tenure" in text[6]
    assert text[7] == "owner_email is missing."
    assert "monthly_maintenance" in text[8]
    assert (9, "unit_number is missing.") in found
    assert any(number == 9 and "Palm Court" in message for number, message in found)
    after = (await count(world.db, m.Property), await count(world.db, m.User))
    assert after == before


@pytest.mark.parametrize(
    ("cells", "expected"),
    [
        ({"building_code": "PALM-1"}, "building_code must look like EHQ-109."),
        ({"building_name": ""}, "building_name is missing."),
        ({"state": "Kano"}, "state"),
        ({"officer_email": "nobody@example.com"}, "officer_email"),
    ],
)
async def test_building_problems(world, login, cells, expected):
    csv = sheet(row("A-01", **(NEW_BUILDING | cells)), row("A-02", **cells))
    found = await problems(login(world.manager), csv)
    assert found[0][0] == 2
    assert expected in found[0][1]


async def test_accounts_that_cannot_own_a_unit_are_refused(world, login):
    world.other_owner.verified_at = None
    await world.db.commit()
    base = OWNED | {"owner_name": "", "building_code": "EHQ-101"}
    csv = sheet(
        row("D-01", **(base | {"owner_email": world.tenant.email})),
        row("D-02", **(base | {"owner_email": world.other_owner.email})),
        row("D-03", **(base | {"owner_email": world.owner.email, "owner_name": "Someone Else"})),
    )
    found = await problems(login(world.manager), csv)
    assert [number for number, _ in found] == [2, 3, 4]
    assert "cannot be used" in found[0][1]
    assert "not verified" in found[1][1]
    assert "Samuel Okafor" in found[2][1]


@pytest.mark.parametrize(
    ("written", "expected"),
    [
        ("2018-03-04", date(2018, 3, 4)),
        ("15/03/2018", date(2018, 3, 15)),
        ("3/15/2018", date(2018, 3, 15)),
        ("1/1/2018", date(2018, 1, 1)),
        ("3/4/2018", None),
        ("soon", None),
        ("9950-01-01", None),
    ],
)
async def test_dates_are_read_only_when_they_have_one_meaning(world, login, written, expected):
    cells = OWNED | {"owner_lease_start": written}
    csv = sheet(row("D-01", building_code="EHQ-101", **cells))
    body = await send(login(world.manager), csv, save=True)
    if expected is None:
        assert "year-month-day" in body["errors"][0]["message"]
        return
    unit = await world.db.scalar(select(m.Unit).where(m.Unit.unit_number == "D-01"))
    assert unit.statutory_lease_start == expected


async def test_the_template_people_download_is_valid(world, login):
    template = Path(__file__).parents[2] / "frontend/public/unit-import-template.csv"
    body = await send(login(world.manager), template.read_text(encoding="utf-8"))
    assert body["errors"] == []
    assert (body["buildings"][0]["units"], body["new_owners"]) == (3, 1)


async def test_row_numbers_match_the_spreadsheet_after_leading_blank_lines(world, login):
    csv = "\r\n,,\r\n" + sheet(row("A-01", building_code="EHQ-101", unit_type="Studio"))
    found = await problems(login(world.manager), csv)
    assert [number for number, _ in found] == [4]


async def test_a_file_of_empty_cells_is_explained(world, login):
    response = await login(world.manager).post(URL, json={"csv": ",,\n,,", "save": True})
    assert (response.status_code, response.json()["detail"]) == (422, "The file is empty.")


async def test_two_managers_adding_the_same_owner_at_once_never_crash(world, login):
    """Whoever loses the race is told so, or links to the account that won."""
    files = [sheet(row("D-01", building_code=code, **OWNED)) for code in ("EHQ-101", "EHQ-102")]
    client = login(world.manager)
    replies = await asyncio.gather(
        *(client.post(URL, json={"csv": csv, "save": True}) for csv in files)
    )
    assert {reply.status_code for reply in replies} <= {200, 409}
    query = select(func.count()).select_from(m.User).where(m.User.email == "ngozi@example.com")
    assert await world.db.scalar(query) == 1


async def test_excel_variants_are_understood(world, login):
    """A byte-order mark, semicolons and friendly headings all come from real spreadsheets."""
    csv = "﻿" + sheet(row("A-01", **NEW_BUILDING), separator=";")
    csv = csv.replace("building_code", "Building Code", 1)
    assert (await send(login(world.manager), csv))["errors"] == []


@pytest.mark.parametrize(
    ("csv", "expected"),
    [
        ("", "empty"),
        (sheet(), "no units"),
        ("building_code,unit_number\nEHQ-500,A-01", "Missing columns: unit_type, tenure"),
        (sheet().replace("caretaker", "caretakr"), "Unknown columns: caretakr"),
        (sheet().replace("caretaker", "state"), "Repeated columns: state"),
        (sheet(row("A-01")) + "\nJos�", "CSV UTF-8"),
        (sheet(row("A-01")) + "\x00", "CSV UTF-8"),
        (sheet(*[row(f"A-{n}") for n in range(1001)]), "1,000"),
    ],
)
async def test_unreadable_files_are_explained(world, login, csv, expected):
    response = await login(world.manager).post(URL, json={"csv": csv, "save": True})
    assert response.status_code == 422
    assert expected in response.json()["detail"]


async def test_an_unquoted_comma_is_explained_instead_of_shifting_the_cells(world, login):
    header = "building_code,unit_number,unit_type,tenure,address"
    csv = f"{header}\nEHQ-101,D-01,2 Bedroom,Company rental,1 Test Road, Ikeja"
    found = await problems(login(world.manager), csv)
    assert found[0][0] == 2
    assert "quotation marks" in found[0][1]
