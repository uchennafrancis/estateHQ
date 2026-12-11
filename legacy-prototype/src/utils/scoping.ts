import type {
  ChartRange,
  InboxMessage,
  PaymentReceipt,
  PortfolioState,
  PropertyBuilding,
  SystemSettings,
  TenureFilter,
  UnitRecord,
  UserAccount
} from '../types/ptms';

export function getScopedProperties(
  account: UserAccount,
  properties: PropertyBuilding[],
  units: UnitRecord[]
): PropertyBuilding[] {
  switch (account.role) {
    case 'manager':
      return properties;
    case 'officer':
      return properties.filter((p) => p.officerId === account.officerId);
    case 'owner': {
      const ownerPropIds = new Set(
        units.filter((u) => u.ownerId === account.ownerId).map((u) => u.propertyId)
      );
      return properties.filter((p) => ownerPropIds.has(p.id));
    }
    case 'tenant': {
      const myUnit = units.find((u) => u.id === account.unitId);
      return myUnit ? properties.filter((p) => p.id === myUnit.propertyId) : [];
    }
    default:
      return [];
  }
}

export function getScopedUnits(
  account: UserAccount,
  units: UnitRecord[],
  scopedProperties: PropertyBuilding[]
): UnitRecord[] {
  switch (account.role) {
    case 'manager':
      return units;
    case 'officer': {
      const allowedPropIds = new Set(scopedProperties.map((p) => p.id));
      return units.filter((u) => allowedPropIds.has(u.propertyId));
    }
    case 'owner':
      return units.filter((u) => u.ownerId === account.ownerId);
    case 'tenant':
      return units.filter((u) => u.id === account.unitId);
    default:
      return [];
  }
}

export function getScopedReceipts(
  scopedUnits: UnitRecord[],
  receipts: PaymentReceipt[]
): PaymentReceipt[] {
  const allowedUnitIds = new Set(scopedUnits.map((u) => u.id));
  return receipts.filter((r) => allowedUnitIds.has(r.unitId));
}

export function getScopedMessages(
  scopedUnits: UnitRecord[],
  scopedProperties: PropertyBuilding[],
  messages: InboxMessage[]
): InboxMessage[] {
  const allowedUnitIds = new Set(scopedUnits.map((u) => u.id));
  const allowedPropIds = new Set(scopedProperties.map((p) => p.id));
  return messages.filter(
    (m) =>
      allowedUnitIds.has(m.unitId) ||
      (m.type === 'Building Notice' && allowedPropIds.has(m.propertyId))
  );
}

export function filterUnits(
  scopedUnits: UnitRecord[],
  properties: PropertyBuilding[],
  selectedStateFilter: PortfolioState,
  tenureFilter: TenureFilter,
  searchQuery: string
): UnitRecord[] {
  const q = searchQuery.trim().toLowerCase();
  const propMap = new Map(properties.map((p) => [p.id, p]));

  return scopedUnits.filter((u) => {
    const prop = propMap.get(u.propertyId);
    const matchesState =
      selectedStateFilter === 'All States' || prop?.state === selectedStateFilter;
    const matchesTenure =
      tenureFilter === 'All Tenures' ||
      (tenureFilter === '100-Yr Leaseholds' && u.tenureCategory === '100Yr_Owner') ||
      (tenureFilter === 'Company Rentals' && u.tenureCategory === 'Company_Rental');
    const matchesQuery =
      !q ||
      u.unitNumber.toLowerCase().includes(q) ||
      u.unitType.toLowerCase().includes(q) ||
      u.tenantName.toLowerCase().includes(q) ||
      u.ownerName.toLowerCase().includes(q) ||
      (prop?.name.toLowerCase().includes(q) ?? false) ||
      (prop?.state.toLowerCase().includes(q) ?? false);

    return matchesState && matchesTenure && matchesQuery;
  });
}

export function getActiveAlertWindows(settings: SystemSettings): number[] {
  const list: number[] = [];
  if (settings.alertWindows.days90) list.push(90);
  if (settings.alertWindows.days60) list.push(60);
  if (settings.alertWindows.days30) list.push(30);
  if (
    settings.alertWindows.customDaysEnabled &&
    Number(settings.alertWindows.customDaysValue) > 0
  ) {
    list.push(Number(settings.alertWindows.customDaysValue));
  }
  return list.length > 0 ? [...new Set(list)].sort((a, b) => b - a) : [30];
}

export interface StateBreakdownItem {
  state: Exclude<PortfolioState, 'All States'>;
  buildingsCount: number;
  trackedUnits: number;
  rentCollected: number;
  maintCollected: number;
  overdueTotal: number;
}

export function computeStateBreakdown(
  properties: PropertyBuilding[],
  units: UnitRecord[]
): StateBreakdownItem[] {
  const states: Exclude<PortfolioState, 'All States'>[] = [
    'Lagos',
    'Abuja',
    'Rivers',
    'Oyo',
    'Enugu'
  ];

  return states.map((state) => {
    const stateProps = properties.filter((p) => p.state === state);
    const propIds = new Set(stateProps.map((p) => p.id));
    const stateUnits = units.filter((u) => propIds.has(u.propertyId));

    return {
      state,
      buildingsCount: stateProps.reduce((sum, p) => sum + p.totalBuildingsInState, 0),
      trackedUnits: stateUnits.length,
      rentCollected: stateUnits.reduce((sum, u) => sum + u.rentPaid, 0),
      maintCollected: stateUnits.reduce((sum, u) => sum + u.maintPaid, 0),
      overdueTotal: stateUnits.reduce((sum, u) => sum + u.rentDue + u.maintDue, 0)
    };
  });
}

export interface MonthlyChartPoint {
  label: string;
  rent: number;
  maint: number;
}

export function computeRevenueSeries(
  units: UnitRecord[],
  properties: PropertyBuilding[],
  selectedStateFilter: PortfolioState,
  range: ChartRange
): MonthlyChartPoint[] {
  const propMap = new Map(properties.map((p) => [p.id, p]));
  const matchingUnits = units.filter((u) => {
    if (selectedStateFilter === 'All States') return true;
    return propMap.get(u.propertyId)?.state === selectedStateFilter;
  });

  const rentSum = matchingUnits.reduce((s, u) => s + u.rentPaid, 0);
  const maintSum = matchingUnits.reduce((s, u) => s + u.maintPaid, 0);

  const weights30 = [0.18, 0.24, 0.14, 0.26, 0.18];
  const labels30 = ['Wk 1', 'Wk 2', 'Wk 3', 'Wk 4', 'Curr'];

  const weights6M = [0.14, 0.19, 0.15, 0.17, 0.16, 0.19];
  const labels6M = ['Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  const weights1Y = [0.11, 0.15, 0.12, 0.14, 0.13, 0.17, 0.18];
  const labels1Y = ['Q1a', 'Q1b', 'Q2a', 'Q2b', 'Q3a', 'Q3b', 'Q4'];

  const weights =
    range === 'Last 30 days' ? weights30 : range === 'Last 6 months' ? weights6M : weights1Y;
  const labels =
    range === 'Last 30 days' ? labels30 : range === 'Last 6 months' ? labels6M : labels1Y;

  const baseRent = Math.max(rentSum, 1200);
  const baseMaint = Math.max(maintSum, 240);

  return labels.map((label, idx) => ({
    label,
    rent: Math.round(baseRent * weights[idx]),
    maint: Math.round(baseMaint * weights[idx])
  }));
}
