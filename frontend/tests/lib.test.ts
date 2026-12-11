import type { Lease, Property, Unit } from '../src/api/types';
import { nextYear } from '../src/components/forms/LeaseForm';
import { filterLeases, filterProperties } from '../src/lib/filter';
import { expiryLabel, formatDate, formatMoney, initials, nextDay, niceMax, plural } from '../src/lib/format';

const lease = { tenant: { full_name: 'Leslie Alexander' }, unit_number: 'Unit A-04', state: 'Lagos' } as Lease;
const unit = (unit_number: string, active_lease: Lease | null = null) => ({ unit_number, active_lease, owner: null }) as Unit;
const properties = [
  { code: 'EHQ-101', name: 'Sunrise Heights', state: 'Lagos', units: [unit('Unit A-04', lease), unit('Unit C-09')] },
  { code: 'EHQ-102', name: 'Cedar Court', state: 'FCT Abuja', units: [unit('Unit B-02')] }
] as Property[];

describe('formatting', () => {
  test('shows cents only when there are some', () => {
    expect(formatMoney(1050)).toBe('$1,050');
    expect(formatMoney(1399.5)).toBe('$1,399.50');
  });
  test('never shifts a calendar date across time zones', () => {
    expect(formatDate('2026-12-03')).toBe('3 Dec 2026');
  });
  test('describes expiry on either side of today', () => {
    expect([expiryLabel(-2), expiryLabel(0), expiryLabel(24)]).toEqual(['Expired 2d ago', 'Expires today', '24d left']);
  });
  test('ignores titles in initials and handles single names', () => {
    expect([initials('Dr. Samuel Okafor'), initials('Cher')]).toEqual(['SO', 'C']);
  });
  test('pluralises counts', () => {
    expect([plural(1, 'unit'), plural(1200, 'unit')]).toEqual(['1 unit', '1,200 units']);
  });
  test('rounds a chart axis up to a readable maximum', () => {
    expect([niceMax(0), niceMax(31_000), niceMax(1000)]).toEqual([100, 50_000, 1000]);
  });
});

describe('filters', () => {
  test('a person match keeps only that person’s unit', () => {
    const [found, ...others] = filterProperties(properties, 'leslie', '');
    expect(found?.units.map((item) => item.unit_number)).toEqual(['Unit A-04']);
    expect(others).toEqual([]);
  });
  test('a building match keeps every unit', () => {
    expect(filterProperties(properties, 'sunrise', '')[0]?.units).toHaveLength(2);
  });
  test('combines state and text', () => {
    expect(filterProperties(properties, 'sunrise', 'FCT Abuja')).toEqual([]);
    expect(filterLeases([lease], 'a-04 leslie', 'Lagos')).toHaveLength(1);
    expect(filterLeases([lease], '', 'Oyo')).toEqual([]);
  });
});

test('suggests a lease end one year on, even from a leap day', () => {
  expect([nextYear('2026-12-11'), nextYear('2028-02-29')]).toEqual(['2027-12-11', '2029-02-28']);
  expect(nextDay('2026-12-31')).toBe('2027-01-01');
});
