import type { Property, Unit } from '../../api/types';
import { Select } from '../ui';

interface Props {
  properties: Property[];
  value: string;
  onChange: (unitId: string) => void;
  include?: (unit: Unit) => boolean;
  describe?: (unit: Unit) => string;
  label?: string;
}

export function UnitSelect({ properties, value, onChange, include = () => true, describe, label = 'Unit' }: Props) {
  const groups = properties
    .map((property) => ({ property, units: property.units.filter(include) }))
    .filter((group) => group.units.length > 0);
  return (
    <Select label={label} required value={value} onChange={(event) => onChange(event.target.value)}>
      <option value="">Choose a unit</option>
      {groups.map(({ property, units }) => (
        <optgroup key={property.id} label={`${property.code} · ${property.name}`}>
          {units.map((unit) => (
            <option key={unit.id} value={unit.id}>
              {unit.unit_number}
              {describe ? ` · ${describe(unit)}` : ''}
            </option>
          ))}
        </optgroup>
      ))}
    </Select>
  );
}
