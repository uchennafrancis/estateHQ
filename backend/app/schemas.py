"""Request and response contracts. Inputs reject unknown fields."""

import uuid
from datetime import date, datetime
from decimal import Decimal
from typing import Annotated, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    EmailStr,
    Field,
    PlainSerializer,
    StringConstraints,
    model_validator,
)

from .models import COMPANY_RENTAL, OWNER_OCCUPIED

State = Literal["Lagos", "FCT Abuja", "Rivers", "Oyo", "Enugu"]
UnitType = Literal["2 Bedroom", "3 Bedroom"]
Tenure = Literal["Company Yearly Rental", "100-Yr Owner (Owner-Occ.)", "100-Yr Owner (Sublet)"]
LeaseMode = Literal["Direct Yearly Rental", "Sublet (Under 100-Yr Owner)"]
Category = Literal[
    "Rent Cycle (4-Mo)", "Rent Cycle (6-Mo)", "Rent Cycle (12-Mo)", "Maint. & Sewage"
]
Method = Literal["Bank Transfer", "Card / Portal", "Cash Office"]

Money = Annotated[Decimal, PlainSerializer(float, return_type=float, when_used="json")]
MoneyIn = Annotated[Decimal, Field(ge=0, max_digits=12, decimal_places=2)]
PositiveMoney = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=2)]
FeeIn = Annotated[Decimal, Field(gt=0, max_digits=10, decimal_places=2)]
# A leasehold runs for 100 years, and Python dates stop at the year 9999.
LeaseholdStart = Annotated[date, Field(le=date(2199, 12, 31))]
Email = Annotated[EmailStr, Field(max_length=180), AfterValidator(str.lower)]
Password = Annotated[str, Field(min_length=10, max_length=128)]


def _text(max_length: int, min_length: int = 1) -> StringConstraints:
    return StringConstraints(strip_whitespace=True, min_length=min_length, max_length=max_length)


Name = Annotated[str, _text(150, 2)]
ShortText = Annotated[str, _text(40)]
Reason = Annotated[str, _text(300, 5)]
Phone = Annotated[str, _text(40, 0)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Output(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# --- People -----------------------------------------------------------------


class RegisterIn(Input):
    full_name: Name
    email: Email
    password: Password
    phone: Phone | None = None
    role: Literal["manager", "officer", "owner", "tenant_lease"]


class LoginIn(Input):
    email: Email
    password: Annotated[str, Field(max_length=128)]


class ForgotIn(Input):
    email: Email


class SetPasswordIn(Input):
    token: Annotated[str, Field(max_length=2000)]
    password: Password


class Preferences(Input):
    email_receipts: bool = True
    email_alerts: bool = True


class ProfileIn(Input):
    phone: Phone | None = None
    preferences: Preferences


class UserOut(Output):
    id: uuid.UUID
    full_name: str
    email: str
    phone: str | None
    role: str
    is_active: bool
    verified: bool
    has_password: bool
    preferences: Preferences
    created_at: datetime


class SessionOut(Output):
    user: UserOut
    email_enabled: bool


class RegisterOut(Output):
    user: UserOut
    pending_approval: bool


class ActiveIn(Input):
    is_active: bool


class InviteOut(Output):
    """`link` is only present when the server cannot email it."""

    emailed: bool
    link: str | None


class PersonRef(Output):
    id: uuid.UUID
    full_name: str


class NewPerson(Input):
    full_name: Name
    email: Email
    phone: Phone | None = None


# --- Portfolio --------------------------------------------------------------


class LeaseOut(Output):
    id: uuid.UUID
    unit_id: uuid.UUID
    unit_number: str
    property_id: uuid.UUID
    property_code: str
    property_name: str
    state: str
    tenant: PersonRef
    tenant_email: str | None
    tenant_phone: str | None
    owner_name: str | None
    lease_mode: str
    rent_cycle_months: int
    rent_total_due: Money
    rent_paid: Money
    rent_balance: Money
    deposit_held: Money
    lease_start: date
    lease_end: date
    paid_until: date
    days_to_expiry: int
    status: str


class UnitOut(Output):
    id: uuid.UUID
    property_id: uuid.UUID
    unit_number: str
    unit_type: str
    tenure_category: str
    owner: PersonRef | None
    statutory_lease_start: date | None
    statutory_lease_end: date | None
    occupancy_status: str
    monthly_maint_fee: Money
    unpaid_maint_months: int
    maint_arrears: Money
    active_lease: LeaseOut | None


class PropertyOut(Output):
    id: uuid.UUID
    code: str
    name: str
    state: str
    address: str
    caretaker_name: str
    officer: PersonRef | None
    units: list[UnitOut]


class Kpis(Output):
    total_properties: int
    total_units: int
    occupied_units: int
    occupancy_rate: float
    rent_owed_total: Money
    maint_arrears_total: Money
    direct_yearly_units: int
    sublet_units: int
    owner_occupied_units: int
    expired: int
    expiring_today: int
    expiring_30d: int
    expiring_60d: int
    expiring_90d: int


class PortfolioOut(Output):
    properties: list[PropertyOut]
    kpis: Kpis


class UnitIn(Input):
    unit_number: ShortText
    unit_type: UnitType
    tenure_category: Tenure
    occupancy_status: Literal["Occupied", "Vacant"] = "Vacant"
    monthly_maint_fee: FeeIn = Decimal("45.00")
    owner_id: uuid.UUID | None = None
    new_owner: NewPerson | None = None
    statutory_lease_start: LeaseholdStart | None = None

    @model_validator(mode="after")
    def _owner_matches_tenure(self) -> "UnitIn":
        given = sum(owner is not None for owner in (self.owner_id, self.new_owner))
        if self.tenure_category == COMPANY_RENTAL:
            if given or self.statutory_lease_start:
                raise ValueError("Company rentals do not have a 100-year owner.")
            return self
        if given != 1:
            raise ValueError("Choose the 100-year owner, or add a new one.")
        if self.statutory_lease_start is None:
            raise ValueError("Enter the date the 100-year leasehold started.")
        if self.tenure_category == OWNER_OCCUPIED and self.occupancy_status != "Occupied":
            raise ValueError("An owner-occupied unit must be marked as occupied.")
        return self


class PropertyIn(Input):
    code: Annotated[str, StringConstraints(pattern=r"^EHQ-\d{3,5}$")]
    name: Name
    state: State
    address: Annotated[str, _text(300, 5)]
    officer_id: uuid.UUID | None = None
    caretaker_name: Name


class AddPropertyIn(Input):
    """Either a new building with its first unit, or a unit for an existing building."""

    property_id: uuid.UUID | None = None
    new_property: PropertyIn | None = None
    unit: UnitIn

    @model_validator(mode="after")
    def _exactly_one_target(self) -> "AddPropertyIn":
        if (self.property_id is None) == (self.new_property is None):
            raise ValueError("Choose an existing property or describe a new one.")
        return self


class AddPropertyOut(Output):
    property_id: uuid.UUID
    unit_id: uuid.UUID
    owner_invite: InviteOut | None


class ImportIn(Input):
    """A CSV file's text. Without `save` it is only checked."""

    csv: Annotated[str, Field(max_length=1_000_000)]
    save: bool


class ImportProblem(Output):
    row: int
    message: str


class ImportBuilding(Output):
    code: str
    name: str
    is_new: bool
    units: int


class ImportInvite(InviteOut):
    full_name: str
    email: str


class ImportOut(Output):
    saved: bool
    buildings: list[ImportBuilding]
    new_owners: int
    errors: list[ImportProblem]
    invites: list[ImportInvite]


class OfficerIn(Input):
    officer_id: uuid.UUID | None


# --- Leases -----------------------------------------------------------------


class LeaseIn(Input):
    unit_id: uuid.UUID
    lease_mode: LeaseMode
    tenant: NewPerson
    rent_cycle_months: Literal[4, 6, 12]
    rent_total_due: PositiveMoney
    deposit_held: MoneyIn = Decimal("0")
    lease_start: date
    lease_end: date

    @model_validator(mode="after")
    def _dates_in_order(self) -> "LeaseIn":
        if self.lease_end <= self.lease_start:
            raise ValueError("The lease end date must be after the start date.")
        return self


class LeaseCreatedOut(Output):
    lease: LeaseOut
    invite: InviteOut | None


class RenewIn(Input):
    lease_end: date
    rent_cycle_months: Literal[4, 6, 12]
    rent_total_due: PositiveMoney


class EndLeaseIn(Input):
    deposit_refunded: MoneyIn = Decimal("0")
    write_off_arrears: bool = False
    owner_returns: bool = False


# --- Billing ----------------------------------------------------------------


class PaymentIn(Input):
    unit_id: uuid.UUID
    lease_id: uuid.UUID | None = None
    category: Category
    amount: PositiveMoney
    payment_method: Method
    idempotency_key: uuid.UUID


class VoidIn(Input):
    reason: Reason


class ReceiptOut(Output):
    receipt_no: str
    unit_id: uuid.UUID
    unit_number: str
    property_name: str
    payer_name: str
    recorded_by: str
    category: str
    amount: Money
    payment_method: str
    status: str
    void_reason: str | None
    paid_at: datetime


class PaymentOut(Output):
    receipt: ReceiptOut
    emailed: bool


class ReceiptPage(Output):
    items: list[ReceiptOut]
    total: int


class MonthTotal(Output):
    month: date
    rent: Money
    maintenance: Money


# --- Photos, inbox, alerts, audit -------------------------------------------


class RoomOut(Output):
    id: uuid.UUID
    room_name: str
    uploaded: bool
    uploaded_at: date | None
    due_on: date | None
    overdue: bool
    inspector_note: str | None
    photo_url: str | None
    previous_inspections: int


class PhotoChecklistOut(Output):
    unit_id: uuid.UUID
    rooms: list[RoomOut]


class PresignIn(Input):
    content_type: Literal["image/jpeg", "image/png", "image/webp"]
    size: Annotated[int, Field(gt=0)]


class PresignOut(Output):
    url: str
    headers: dict[str, str]
    upload_token: str


class ConfirmPhotoIn(Input):
    upload_token: Annotated[str, Field(max_length=2000)]
    inspector_note: Annotated[str, _text(500, 0)] | None = None


class MessageIn(Input):
    body: Annotated[str, _text(2000)]


class MessageOut(Output):
    id: uuid.UUID
    sender_name: str
    sender_role: str
    is_mine: bool
    body: str
    created_at: datetime


class Participant(Output):
    name: str
    role: str


class ThreadOut(Output):
    unit_id: uuid.UUID
    participants: list[Participant]
    messages: list[MessageOut]


class ThreadSummary(Output):
    unit_id: uuid.UUID
    unit_number: str
    property_name: str
    last_sender: str
    last_message: str
    last_at: datetime


class AlertOut(Output):
    kind: Literal["lease", "statutory", "maintenance", "photos"]
    window: Literal["overdue", "today", "30", "60", "90"]
    unit_id: uuid.UUID
    unit_number: str
    property_name: str
    state: str
    person: str | None
    message: str
    due_date: date | None
    amount: Money | None


class AuditOut(Output):
    id: uuid.UUID
    actor_label: str
    action: str
    created_at: datetime


class AuditPage(Output):
    items: list[AuditOut]
    total: int
