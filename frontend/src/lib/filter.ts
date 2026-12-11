import type { Lease, Property, Unit } from '../api/types';

function matches(query: string, texts: (string | null | undefined)[]): boolean {
  const haystack = texts.filter(Boolean).join(' ').toLowerCase();
  return query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .every((word) => haystack.includes(word));
}

const buildingText = (property: Property) => [
  property.code,
  property.name,
  property.address,
  property.state,
  property.officer?.full_name,
  property.caretaker_name
];

const unitText = (unit: Unit) => [
  unit.unit_number,
  unit.owner?.full_name,
  unit.active_lease?.tenant.full_name,
  unit.occupancy_status
];

/** A building that matches keeps all its units; otherwise only the units that match. */
export function filterProperties(properties: Property[], query: string, state: string): Property[] {
  const inState = properties.filter((property) => !state || property.state === state);
  if (!query.trim()) return inState;
  return inState
    .map((property) => {
      const building = buildingText(property);
      if (matches(query, building)) return property;
      return { ...property, units: property.units.filter((unit) => matches(query, [...building, ...unitText(unit)])) };
    })
    .filter((property) => property.units.length > 0);
}

export function filterLeases(leases: Lease[], query: string, state: string): Lease[] {
  return leases.filter((lease) => {
    if (state && lease.state !== state) return false;
    return matches(query, [
      lease.tenant.full_name,
      lease.owner_name,
      lease.unit_number,
      lease.property_code,
      lease.property_name,
      lease.state
    ]);
  });
}
