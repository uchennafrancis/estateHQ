import { describe, expect, it } from 'vitest';
import {
  INITIAL_MESSAGES,
  INITIAL_PROPERTIES,
  INITIAL_RECEIPTS,
  INITIAL_SYSTEM_SETTINGS,
  INITIAL_UNITS,
  INITIAL_USER_ACCOUNTS
} from '../data/seedData';
import { exportReceiptsToCsv, formatCurrency, getOccupancyBadgeMeta } from './formatters';
import {
  computeRevenueSeries,
  computeStateBreakdown,
  filterUnits,
  getActiveAlertWindows,
  getScopedMessages,
  getScopedProperties,
  getScopedReceipts,
  getScopedUnits
} from './scoping';

describe('RBAC scoping utilities', () => {
  const manager = INITIAL_USER_ACCOUNTS.find((a) => a.role === 'manager')!;
  const officer = INITIAL_USER_ACCOUNTS.find((a) => a.role === 'officer')!;
  const owner = INITIAL_USER_ACCOUNTS.find((a) => a.role === 'owner')!;
  const tenant = INITIAL_USER_ACCOUNTS.find((a) => a.role === 'tenant')!;

  it('gives manager full visibility across all 5 states and units', () => {
    const props = getScopedProperties(manager, INITIAL_PROPERTIES, INITIAL_UNITS);
    const units = getScopedUnits(manager, INITIAL_UNITS, props);
    expect(props).toHaveLength(5);
    expect(units).toHaveLength(INITIAL_UNITS.length);
  });

  it('scopes tenancy officer strictly to assigned buildings', () => {
    const props = getScopedProperties(officer, INITIAL_PROPERTIES, INITIAL_UNITS);
    expect(props.every((p) => p.officerId === officer.officerId)).toBe(true);
    const units = getScopedUnits(officer, INITIAL_UNITS, props);
    const propIds = new Set(props.map((p) => p.id));
    expect(units.every((u) => propIds.has(u.propertyId))).toBe(true);
    expect(units.some((u) => u.id === 'unit-201')).toBe(false);
  });

  it('scopes 100-year owner strictly to their purchased units', () => {
    const props = getScopedProperties(owner, INITIAL_PROPERTIES, INITIAL_UNITS);
    const units = getScopedUnits(owner, INITIAL_UNITS, props);
    expect(units).toHaveLength(2);
    expect(units.every((u) => u.ownerId === owner.ownerId)).toBe(true);
  });

  it('scopes tenant strictly to their own occupied unit, receipts, and messages', () => {
    const props = getScopedProperties(tenant, INITIAL_PROPERTIES, INITIAL_UNITS);
    const units = getScopedUnits(tenant, INITIAL_UNITS, props);
    const receipts = getScopedReceipts(units, INITIAL_RECEIPTS);
    const messages = getScopedMessages(units, props, INITIAL_MESSAGES);

    expect(units).toHaveLength(1);
    expect(units[0].id).toBe(tenant.unitId);
    expect(receipts.every((r) => r.unitId === tenant.unitId)).toBe(true);
    expect(
      messages.every(
        (m) => m.unitId === tenant.unitId || (m.type === 'Building Notice' && m.propertyId === props[0].id)
      )
    ).toBe(true);
  });
});

describe('Portfolio filtering and analytics', () => {
  it('filters units by state, tenure category, and search query', () => {
    const lagos100Yr = filterUnits(
      INITIAL_UNITS,
      INITIAL_PROPERTIES,
      'Lagos',
      '100-Yr Leaseholds',
      'Leslie'
    );
    expect(lagos100Yr).toHaveLength(1);
    expect(lagos100Yr[0].unitNumber).toBe('Unit A-04');
  });

  it('computes active alert windows and defaults to [30] when all disabled', () => {
    expect(getActiveAlertWindows(INITIAL_SYSTEM_SETTINGS)).toEqual([90, 60, 30]);
    const disabled = {
      ...INITIAL_SYSTEM_SETTINGS,
      alertWindows: {
        days90: false,
        days60: false,
        days30: false,
        customDaysEnabled: false,
        customDaysValue: 0
      }
    };
    expect(getActiveAlertWindows(disabled)).toEqual([30]);
  });

  it('computes 5-state breakdown and dynamic revenue series', () => {
    const breakdown = computeStateBreakdown(INITIAL_PROPERTIES, INITIAL_UNITS);
    expect(breakdown).toHaveLength(5);
    expect(breakdown.find((b) => b.state === 'Lagos')?.buildingsCount).toBe(14);

    const series6m = computeRevenueSeries(
      INITIAL_UNITS,
      INITIAL_PROPERTIES,
      'All States',
      'Last 6 months'
    );
    expect(series6m).toHaveLength(6);
    expect(series6m[0].rent).toBeGreaterThan(0);
  });
});

describe('Formatters and CSV export', () => {
  it('formats currencies and occupancy badges cleanly', () => {
    expect(formatCurrency(4800)).toBe('$4,800');
    expect(formatCurrency(45.5)).toBe('$45.50');
    expect(getOccupancyBadgeMeta('100Yr_Sublet').shortLabel).toBe('100-Yr Sublet');
  });

  it('exports receipts to properly escaped CSV', () => {
    const csv = exportReceiptsToCsv(INITIAL_RECEIPTS.slice(0, 2));
    expect(csv).toContain('"Receipt No","Date","Unit"');
    expect(csv).toContain('"PTMS-2026-0151"');
    expect(csv.split('\n')).toHaveLength(3);
  });
});
