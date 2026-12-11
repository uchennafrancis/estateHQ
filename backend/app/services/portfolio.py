"""Turning units, leases and buildings into API responses, and the KPIs over them."""

from collections.abc import Iterable
from datetime import date
from decimal import Decimal

from ..models import COMPANY_RENTAL, OWNER_OCCUPIED, OWNER_SUBLET, Lease, Property, Unit, User
from ..schemas import Kpis, LeaseOut, PersonRef, PropertyOut, UnitOut


def person_ref(user: User | None) -> PersonRef | None:
    return PersonRef(id=user.id, full_name=user.full_name) if user else None


def lease_out(lease: Lease, unit: Unit, prop: Property, viewer: User, today: date) -> LeaseOut:
    # Owners see who lives in their unit, but not how to contact them outside the inbox.
    sees_contact = viewer.is_staff or viewer.id == lease.tenant_id
    return LeaseOut(
        id=lease.id,
        unit_id=unit.id,
        unit_number=unit.unit_number,
        property_id=prop.id,
        property_code=prop.code,
        property_name=prop.name,
        state=prop.state,
        tenant=person_ref(lease.tenant),
        tenant_email=lease.tenant.email if sees_contact else None,
        tenant_phone=lease.tenant.phone if sees_contact else None,
        owner_name=unit.owner.full_name if unit.owner else None,
        lease_mode=lease.lease_mode,
        rent_cycle_months=lease.rent_cycle_months,
        rent_total_due=lease.rent_total_due,
        rent_paid=lease.rent_paid,
        rent_balance=lease.rent_balance,
        deposit_held=lease.deposit_held,
        lease_start=lease.lease_start,
        lease_end=lease.lease_end,
        paid_until=lease.paid_until,
        days_to_expiry=(lease.lease_end - today).days,
        status=lease.status,
    )


def unit_out(unit: Unit, prop: Property, viewer: User, today: date) -> UnitOut:
    lease = unit.active_lease
    return UnitOut(
        id=unit.id,
        property_id=prop.id,
        unit_number=unit.unit_number,
        unit_type=unit.unit_type,
        tenure_category=unit.tenure_category,
        owner=person_ref(unit.owner),
        statutory_lease_start=unit.statutory_lease_start,
        statutory_lease_end=unit.statutory_lease_end,
        occupancy_status=unit.occupancy_status,
        monthly_maint_fee=unit.monthly_maint_fee,
        unpaid_maint_months=unit.unpaid_maint_months,
        maint_arrears=unit.maint_arrears,
        active_lease=lease_out(lease, unit, prop, viewer, today) if lease else None,
    )


def property_out(prop: Property, units: Iterable[Unit], viewer: User, today: date) -> PropertyOut:
    return PropertyOut(
        id=prop.id,
        code=prop.code,
        name=prop.name,
        state=prop.state,
        address=prop.address,
        caretaker_name=prop.caretaker_name,
        officer=person_ref(prop.officer),
        units=[unit_out(unit, prop, viewer, today) for unit in units],
    )


def compute_kpis(total_properties: int, units: list[Unit], today: date) -> Kpis:
    """Counts only the units the caller may see, so totals never leak a neighbour's data."""
    leases = [unit.active_lease for unit in units if unit.active_lease]
    days = [(lease.lease_end - today).days for lease in leases]
    tenures = [unit.tenure_category for unit in units]
    occupied = sum(unit.occupancy_status == "Occupied" for unit in units)
    return Kpis(
        total_properties=total_properties,
        total_units=len(units),
        occupied_units=occupied,
        occupancy_rate=round(100 * occupied / len(units), 1) if units else 0.0,
        rent_owed_total=sum((lease.rent_balance for lease in leases), Decimal(0)),
        maint_arrears_total=sum((unit.maint_arrears for unit in units), Decimal(0)),
        direct_yearly_units=tenures.count(COMPANY_RENTAL),
        sublet_units=tenures.count(OWNER_SUBLET),
        owner_occupied_units=tenures.count(OWNER_OCCUPIED),
        expired=sum(day < 0 for day in days),
        expiring_today=sum(day == 0 for day in days),
        expiring_30d=sum(0 < day <= 30 for day in days),
        expiring_60d=sum(30 < day <= 60 for day in days),
        expiring_90d=sum(60 < day <= 90 for day in days),
    )
