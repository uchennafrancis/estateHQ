"""Read a spreadsheet of units and check every row, without writing anything.

Saving is left to the router, so imported units are created exactly like typed ones.
"""

import csv
import io
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import date, datetime

from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import joinedload, selectinload

from ..models import (
    COMPANY_RENTAL,
    OWNER_OCCUPIED,
    OWNER_SUBLET,
    STATES,
    UNIT_TYPES,
    Property,
    User,
)
from ..schemas import ImportProblem, PropertyIn, UnitIn
from .ledger import invalid

MAX_ROWS = 1000
REQUIRED = ("building_code", "unit_number", "unit_type", "tenure")
BUILDING_DETAILS = ("building_name", "state", "address", "caretaker", "officer_email")
OPTIONAL = ("monthly_maintenance", "owner_name", "owner_email", "owner_lease_start")
COLUMNS = (*REQUIRED, *BUILDING_DETAILS, *OPTIONAL)
TENURES = {
    "company rental": COMPANY_RENTAL,
    "owner-occupied": OWNER_OCCUPIED,
    "owner sublet": OWNER_SUBLET,
}
# What people typed in, for problems the schemas report under their own field names.
COLUMN_OF = {
    "code": "building_code",
    "name": "building_name",
    "caretaker_name": "caretaker",
    "tenure_category": "tenure",
    "monthly_maint_fee": "monthly_maintenance",
    "statutory_lease_start": "owner_lease_start",
    "full_name": "owner_name",
    "email": "owner_email",
}

Cells = dict[str, str]


@dataclass
class Building:
    """One building in the file. `details` are what later rows must agree with.

    `taken` says, for each unit number that cannot be used again, why not.
    """

    code: str
    details: Cells
    existing: Property | None = None
    new: PropertyIn | None = None
    taken: dict[str, str] = field(default_factory=dict)
    units: list[UnitIn] = field(default_factory=list)

    @property
    def name(self) -> str:
        return self.details["building_name"]


@dataclass
class Plan:
    buildings: list[Building]
    new_owners: int
    errors: list[ImportProblem]


def _key(value: str) -> str:
    return " ".join(value.split()).casefold()


def _canonical(value: str, choices: Iterable[str]) -> str:
    """Forgive capitals and spacing. An unknown value is passed on for the schema to refuse."""
    return next((choice for choice in choices if _key(choice) == _key(value)), value)


def read_rows(text: str) -> list[tuple[int, Cells]]:
    """Every filled row with its spreadsheet row number. Problems with the file itself raise 422."""
    if "�" in text or "\x00" in text:
        raise invalid('Some letters could not be read. In Excel, save the file as "CSV UTF-8".')
    text = text.removeprefix("﻿")
    if not text.strip():
        raise invalid("The file is empty.")
    first_line = text.lstrip().splitlines()[0]
    delimiter = max(",;\t", key=first_line.count)
    try:
        records = list(csv.reader(io.StringIO(text, newline=""), delimiter=delimiter))
    except csv.Error as error:
        raise invalid("This is not a readable CSV file.") from error
    filled = [
        (number, values)
        for number, values in enumerate(records, start=1)
        if any(value.strip() for value in values)
    ]
    if not filled:
        raise invalid("The file is empty.")
    (_, header), *body = filled
    columns = _read_header(header)
    rows = [(number, _read_cells(columns, values)) for number, values in body]
    if not rows:
        raise invalid("The file has headings but no units.")
    if len(rows) > MAX_ROWS:
        raise invalid(f"Import up to {MAX_ROWS:,} units at a time. Split the file and try again.")
    return rows


def _read_header(header: list[str]) -> list[str]:
    columns = ["_".join(name.lower().split()) for name in header]
    while columns and not columns[-1]:  # Spreadsheets often export empty columns at the end.
        columns.pop()
    problems = {
        "Missing": [name for name in REQUIRED if name not in columns],
        "Unknown": [name or "(blank)" for name in columns if name not in COLUMNS],
        "Repeated": sorted({name for name in columns if columns.count(name) > 1}),
    }
    for problem, names in problems.items():
        if names:
            listed = ", ".join(names)[:200]
            raise invalid(f"{problem} columns: {listed}. Use the headings from the template.")
    return columns


def _read_cells(columns: list[str], values: list[str]) -> Cells:
    cells = dict.fromkeys(COLUMNS, "") | {
        column: value.strip() for column, value in zip(columns, values, strict=False)
    }
    return cells | {
        "extra": "".join(values[len(columns) :]).strip(),
        "building_code": cells["building_code"].upper(),
        "officer_email": cells["officer_email"].lower(),
        "owner_email": cells["owner_email"].lower(),
    }


def read_date(value: str) -> date | str:
    """Excel rewrites dates in the computer's own style, so 3/4/2018 could mean two days.

    Accept a date only if it has one meaning. Anything else is returned for the caller to refuse.
    """
    found = set()
    for pattern in ("%Y-%m-%d", "%d/%m/%Y", "%m/%d/%Y"):
        try:
            found.add(datetime.strptime(value, pattern).date())  # noqa: DTZ007 - a calendar date
        except ValueError:
            continue
    return found.pop() if len(found) == 1 else value


def _explain(error: ValidationError) -> list[str]:
    messages = []
    for item in error.errors():
        name = str(item["loc"][-1]) if item["loc"] else ""
        column = COLUMN_OF.get(name, name)
        if item["type"] == "missing":
            messages.append(f"{column} is missing.")
        elif column == "building_code":
            messages.append("building_code must look like EHQ-109.")
        elif column == "owner_lease_start":
            messages.append("owner_lease_start must be a date written year-month-day: 2018-01-31.")
        else:
            message = item["msg"].removeprefix("Value error, ")
            messages.append(f"{column}: {message}" if column else message)
    return messages


def _filled(values: dict[str, object]) -> dict[str, object]:
    """Leave blanks out, so the schemas report them as missing or apply their defaults."""
    return {name: value for name, value in values.items() if value != ""}


class _Checker:
    def __init__(self, buildings: dict[str, Building], accounts: dict[str, User]) -> None:
        self.buildings = buildings
        self.accounts = accounts
        self.new_owners: dict[str, str] = {}

    def check(self, cells: Cells) -> list[str]:
        if cells["extra"]:
            return [
                "This row has more cells than there are headings. "
                "Put quotation marks around any text that contains a comma."
            ]
        code = cells["building_code"]
        if not code:
            return ["building_code is missing."]
        building = self.buildings.get(code)
        if building is None:
            building, messages = self._new_building(code, cells)
            self.buildings[code] = building
        else:
            messages = self._disagreements(building, cells)
        return [*messages, *self._owner_problems(cells), *self._add_unit(building, cells)]

    def _new_building(self, code: str, cells: Cells) -> tuple[Building, list[str]]:
        building = Building(code, {name: cells[name] for name in BUILDING_DETAILS})
        officer = self.accounts.get(cells["officer_email"])
        messages = []
        if cells["officer_email"] and not _is_usable(officer, "officer"):
            messages.append("officer_email must belong to an active, approved Tenancy Officer.")
        values = {
            "code": code,
            "name": cells["building_name"],
            "state": _canonical(cells["state"], STATES),
            "address": cells["address"],
            "caretaker_name": cells["caretaker"],
            "officer_id": officer.id if officer else None,
        }
        try:
            building.new = PropertyIn(**_filled(values))
        except ValidationError as error:
            messages += _explain(error)
        return building, messages

    def _disagreements(self, building: Building, cells: Cells) -> list[str]:
        if not (building.existing or building.new):
            return []  # Its first row is already reported.
        return [
            f'{building.code} already has {name} "{building.details[name] or "none"}". '
            "Leave this cell blank or make it match."
            for name in BUILDING_DETAILS
            if cells[name] and _key(cells[name]) != _key(building.details[name])
        ]

    def _owner_problems(self, cells: Cells) -> list[str]:
        email, name = cells["owner_email"], cells["owner_name"]
        account = self.accounts.get(email)
        if account and (account.role != "owner" or not account.is_active):
            return [f"{email} belongs to an account that cannot be used as a 100-year owner."]
        if account and not account.verified_at:
            return [f"{email} is registered but not verified. Verify it under People first."]
        known = self._known_name(email)
        if known and name and _key(name) != _key(known):
            return [f'{email} belongs to "{known}". Leave owner_name blank or make it match.']
        return []

    def _add_unit(self, building: Building, cells: Cells) -> list[str]:
        if cells["tenure"] and _key(cells["tenure"]) not in TENURES:
            return [f"tenure must be one of: {', '.join(TENURES)}."]
        try:
            unit = UnitIn(**self._unit_values(cells))
        except ValidationError as error:
            return _explain(error)
        number = _key(unit.unit_number)
        if number in building.taken:
            return [f"{unit.unit_number} {building.taken[number]} {building.code}."]
        building.taken[number] = "appears twice for"
        building.units.append(unit)
        if unit.new_owner and cells["owner_email"] not in self.accounts:
            self.new_owners.setdefault(cells["owner_email"], unit.new_owner.full_name)
        return []

    def _unit_values(self, cells: Cells) -> dict[str, object]:
        tenure = TENURES.get(_key(cells["tenure"]), "")
        name = self._known_name(cells["owner_email"]) or cells["owner_name"]
        owner = _filled({"full_name": name, "email": cells["owner_email"]})
        return _filled(
            {
                "unit_number": cells["unit_number"],
                "unit_type": _canonical(cells["unit_type"], UNIT_TYPES),
                "tenure_category": tenure,
                "occupancy_status": "Occupied" if tenure == OWNER_OCCUPIED else "Vacant",
                "monthly_maint_fee": cells["monthly_maintenance"],
                "statutory_lease_start": read_date(cells["owner_lease_start"]),
                "new_owner": owner if owner or tenure in (OWNER_OCCUPIED, OWNER_SUBLET) else "",
            }
        )

    def _known_name(self, email: str) -> str:
        account = self.accounts.get(email)
        return account.full_name if account else self.new_owners.get(email, "")


def _is_usable(user: User | None, role: str) -> bool:
    return bool(user and user.role == role and user.is_active and user.verified_at)


def _on_file(prop: Property) -> Building:
    details = {
        "building_name": prop.name,
        "state": prop.state,
        "address": prop.address,
        "caretaker": prop.caretaker_name,
        "officer_email": prop.officer.email if prop.officer else "",
    }
    taken = {_key(unit.unit_number): "already exists in" for unit in prop.units}
    return Building(prop.code, details, existing=prop, taken=taken)


async def make_plan(db: AsyncSession, text: str) -> Plan:
    rows = read_rows(text)
    codes = {cells["building_code"] for _, cells in rows}
    emails = {cells[name] for _, cells in rows for name in ("owner_email", "officer_email")}
    properties = await db.scalars(
        select(Property)
        .where(Property.code.in_(codes))
        .options(joinedload(Property.officer), selectinload(Property.units))
    )
    users = await db.scalars(select(User).where(User.email.in_(emails)))
    checker = _Checker(
        {prop.code: _on_file(prop) for prop in properties}, {user.email: user for user in users}
    )
    errors = [
        ImportProblem(row=number, message=message)
        for number, cells in rows
        for message in checker.check(cells)
    ]
    # In the order the file mentions them, whether new or already on file.
    order = dict.fromkeys(cells["building_code"] for _, cells in rows)
    buildings = [checker.buildings[code] for code in order if code in checker.buildings]
    return Plan(buildings, len(checker.new_owners), errors)
