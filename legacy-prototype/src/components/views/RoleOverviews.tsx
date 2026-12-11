import {
  Building2,
  Calendar,
  Camera,
  Clock,
  Info,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import type {
  ChartRange,
  NavSection,
  Officer,
  PaymentReceipt,
  PortfolioState,
  PropertyBuilding,
  SystemSettings,
  TenureFilter,
  UnitRecord,
  UserAccount
} from '../../types/ptms';
import { formatCurrency } from '../../utils/formatters';
import { computeRevenueSeries, computeStateBreakdown } from '../../utils/scoping';
import {
  RevenueAreaChart,
  StateBarComparison,
  TenureDonutChart
} from '../charts/PortfolioCharts';
import {
  DirectoryAccordions,
  DualTenureExplorer,
  OfficerAssignmentAccordion
} from './Accordions';

interface SharedOverviewProps {
  activeAccount: UserAccount;
  properties: PropertyBuilding[];
  scopedProperties: PropertyBuilding[];
  units: UnitRecord[];
  scopedUnits: UnitRecord[];
  filteredUnits: UnitRecord[];
  scopedReceipts: PaymentReceipt[];
  officers: Officer[];
  systemSettings: SystemSettings;
  selectedStateFilter: PortfolioState;
  onSelectStateFilter: (state: PortfolioState) => void;
  tenureFilter: TenureFilter;
  onTenureFilterChange: (filter: TenureFilter) => void;
  chartRange: ChartRange;
  onChartRangeChange: (range: ChartRange) => void;
  onNavigate: (nav: NavSection) => void;
  onReassignOfficer: (propertyId: string, officerId: string) => void;
  onApproveSublet: (unitId: string) => void;
  onOpenSubletModal: (unitId?: string) => void;
  onOpenPaymentModal: (unit: UnitRecord, chargeType?: string, amount?: number) => void;
  onOpenDossier: (unitId: string) => void;
  onUploadRoomPhoto: (unitId: string, roomId: string) => void;
}

export function ManagerOverview(props: SharedOverviewProps) {
  const {
    properties,
    units,
    filteredUnits,
    officers,
    selectedStateFilter,
    onSelectStateFilter,
    tenureFilter,
    onTenureFilterChange,
    chartRange,
    onChartRangeChange,
    onNavigate,
    onReassignOfficer,
    onApproveSublet,
    onOpenSubletModal,
    onOpenPaymentModal,
    onOpenDossier
  } = props;

  const baseUnits = 843;
  const totalUnits = baseUnits + units.length;
  const directYearly = 407 + units.filter((u) => u.occupancyMode === 'Direct_Yearly').length;
  const sublet100Yr = 287 + units.filter((u) => u.occupancyMode === '100Yr_Sublet').length;
  const ownerOcc100Yr = 119 + units.filter((u) => u.occupancyMode === '100Yr_Owner_Occ').length;
  const vacant = 30 + units.filter((u) => u.occupancyMode === 'Vacant').length;

  const rentOverdue = 4645 + units.reduce((s, u) => s + u.rentDue, 0);
  const maintOverdue = 1120 + units.reduce((s, u) => s + u.maintDue, 0);
  const rentCollected = 86400 + units.reduce((s, u) => s + u.rentPaid, 0);
  const maintCollected = 11185 + units.reduce((s, u) => s + u.maintPaid, 0);
  const pendingSublets = units.filter((u) => u.subletApprovalStatus === 'Pending Approval');

  const stateBreakdown = computeStateBreakdown(properties, units);
  const revenueSeries = computeRevenueSeries(units, properties, selectedStateFilter, chartRange);
  const urgentUnit = units.find((u) => u.id === 'unit-103') ?? units[0];

  return (
    <div className="space-y-5">
      {/* Editorial Portfolio Banner */}
      <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] bg-architectural-grid flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-[#4338CA]">
            Executive Estate Command · 5 Nigerian States
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#141517] mt-1">
            Multi-State Tenancy &amp; Leasehold Ledger
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <div className="px-3.5 py-2 rounded-2xl bg-white border border-[#E6E3DC]">
            <span className="text-slate-500">Active Scope: </span>
            <strong className="text-[#141517]">{selectedStateFilter}</strong>
          </div>
          <div className="px-3.5 py-2 rounded-2xl bg-white border border-[#E6E3DC]">
            <span className="text-slate-500">Collection Rate: </span>
            <strong className="font-mono-num text-[#1D6F72]">94.2%</strong>
          </div>
        </div>
      </div>

      {/* Bento Grid */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        {/* Column 1: Overdue, Upcoming, Check Bill, Featured Hub */}
        <div className="md:col-span-3 space-y-4">
          <button
            type="button"
            onClick={() => onNavigate('payments')}
            className="w-full text-left bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs hover:border-[#C2415E]/40 transition cursor-pointer"
          >
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#C2415E]" /> Rent &amp; Maint. Overdue
              </span>
              <Info className="w-3.5 h-3.5 text-slate-300" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <p className="font-mono-num text-xl font-bold text-[#141517]">
                {formatCurrency(rentOverdue + maintOverdue)}
              </p>
              <span className="text-[10px] font-bold text-[#C2415E] flex items-center">
                15.8% <TrendingDown className="w-3 h-3 ml-0.5" />
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">12 Overdue across 5 States</p>
          </button>

          <div className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#1D6F72]" /> Upcoming Receivables
              </span>
              <Info className="w-3.5 h-3.5 text-slate-300" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <p className="font-mono-num text-xl font-bold text-[#141517]">$14,250</p>
              <span className="text-[10px] font-bold text-[#1D6F72] flex items-center">
                +15.8% <TrendingUp className="w-3 h-3 ml-0.5" />
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-1">8 cycles due this month</p>
          </div>

          <div className="bg-[#1D6F72] text-white rounded-3xl p-4 shadow-xs">
            <p className="text-sm font-bold">Maintenance &amp; Sewage</p>
            <p className="text-xs text-teal-100 mt-0.5">
              {urgentUnit?.unitNumber} · {urgentUnit?.maintMonthsAccrued} months accrued
            </p>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs font-semibold">{urgentUnit?.tenantName}</span>
              {urgentUnit && (
                <button
                  type="button"
                  onClick={() =>
                    onOpenPaymentModal(urgentUnit, 'Monthly Maint. & Sewage', urgentUnit.maintDue)
                  }
                  className="text-[11px] font-bold bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-xl cursor-pointer"
                >
                  Settle
                </button>
              )}
            </div>
          </div>

          <div
            onClick={() => urgentUnit && onOpenDossier('unit-101')}
            className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs hover:border-[#4338CA]/40 transition cursor-pointer"
          >
            <div className="h-20 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] flex items-center justify-center mb-3">
              <Building2 className="w-7 h-7 text-[#4338CA]" />
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-[#141517]">Sunrise Heights</p>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 text-[#4338CA]">
                Lagos Hub
              </span>
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">14 Admiralty Way, Lekki</p>
          </div>
        </div>

        {/* Column 2: Urgent Expiry, Tenure Donut, Pending Sublet Review */}
        <div className="md:col-span-4 space-y-4">
          <div className="bg-[#4338CA] text-white rounded-3xl p-4 shadow-xs">
            <p className="text-base font-extrabold">
              Lease expires in {urgentUnit?.daysToExpiry ?? 7}d!
            </p>
            <p className="text-xs text-indigo-100 mt-0.5">
              {urgentUnit?.unitNumber} · Sunrise Heights
            </p>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs font-semibold">{urgentUnit?.tenantName}</span>
              {urgentUnit && (
                <button
                  type="button"
                  onClick={() => onOpenSubletModal(urgentUnit.id)}
                  className="text-[11px] font-bold bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-xl cursor-pointer"
                >
                  Renew
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-[#141517]">Portfolio Tenure Mix</h3>
              <span className="text-[11px] text-slate-400">50 Buildings</span>
            </div>
            <TenureDonutChart
              totalUnits={totalUnits}
              sublet100Yr={sublet100Yr}
              directYearly={directYearly}
              ownerOcc100Yr={ownerOcc100Yr}
              vacant={vacant}
              onSelectTenure={onTenureFilterChange}
            />
          </div>

          <div className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs text-center">
            <p className="text-xs font-extrabold text-[#141517]">
              {pendingSublets.length > 0 ? pendingSublets[0].ownerName : 'All Relocation Sublets'}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {pendingSublets.length > 0
                ? `100-Yr Owner · ${pendingSublets[0].unitNumber} Sublet`
                : 'No pending sublet approvals'}
            </p>
            {pendingSublets.length > 0 ? (
              <button
                type="button"
                onClick={() => onApproveSublet(pendingSublets[0].id)}
                className="mt-3 w-full py-2 rounded-2xl bg-[#4338CA]/10 hover:bg-[#4338CA]/20 text-[#3B33A6] text-xs font-bold transition cursor-pointer"
              >
                Approve Relocation Sublet
              </button>
            ) : (
              <span className="mt-3 inline-block w-full py-2 rounded-2xl bg-emerald-50 text-[#1D6F72] text-xs font-bold">
                All Sublets Verified
              </span>
            )}
          </div>
        </div>

        {/* Column 3: Interactive Cashflow Chart + 5-State Bar Matrix + Quick Payment */}
        <div className="md:col-span-5 space-y-4">
          <RevenueAreaChart
            series={revenueSeries}
            range={chartRange}
            onRangeChange={onChartRangeChange}
            rentCollected={rentCollected}
            maintCollected={maintCollected}
            totalOverdue={rentOverdue + maintOverdue}
          />

          <StateBarComparison
            breakdown={stateBreakdown}
            selectedState={selectedStateFilter}
            onSelectState={onSelectStateFilter}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs">
              <p className="text-xs font-bold text-[#141517]">Monthly Cycle Target</p>
              <p className="font-mono-num text-base font-bold text-[#141517] mt-1">$18,450</p>
              <div className="w-full h-2 bg-[#F1EFEA] rounded-full mt-2 overflow-hidden">
                <div className="h-full w-4/5 bg-[#1D6F72] rounded-full" />
              </div>
            </div>

            <div className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs flex flex-col justify-between">
              <p className="text-xs text-slate-500">Outstanding Receivables</p>
              <div className="flex items-center justify-between mt-1">
                <p className="font-mono-num text-base font-bold text-[#141517]">
                  {formatCurrency(rentOverdue + maintOverdue)}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const target = units.find((u) => u.rentDue > 0) ?? units[0];
                    if (target) onOpenPaymentModal(target);
                  }}
                  className="text-xs font-bold text-[#4338CA] hover:underline cursor-pointer"
                >
                  Receive
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Governance & Explorer Accordions */}
      <OfficerAssignmentAccordion
        properties={properties}
        officers={officers}
        onReassignOfficer={onReassignOfficer}
      />

      <DualTenureExplorer
        activeRole="manager"
        filteredUnits={filteredUnits}
        properties={properties}
        officers={officers}
        tenureFilter={tenureFilter}
        onTenureFilterChange={onTenureFilterChange}
        onOpenSubletModal={onOpenSubletModal}
        onApproveSublet={onApproveSublet}
        onOpenPayment={(u) => onOpenPaymentModal(u)}
        onOpenDossier={onOpenDossier}
      />

      <DirectoryAccordions
        scopedProperties={props.scopedProperties}
        filteredUnits={filteredUnits}
        officers={officers}
        onOpenDossier={onOpenDossier}
      />
    </div>
  );
}

export function OfficerOverview(props: SharedOverviewProps) {
  const {
    scopedProperties,
    scopedUnits,
    filteredUnits,
    scopedReceipts,
    properties,
    officers,
    tenureFilter,
    onTenureFilterChange,
    onNavigate,
    onOpenSubletModal,
    onOpenPaymentModal,
    onOpenDossier
  } = props;

  const totalArrears = scopedUnits.reduce((s, u) => s + u.rentDue + u.maintDue, 0);
  const pendingPhotos = scopedUnits.reduce(
    (acc, u) => acc + u.rooms.filter((r) => r.status === 'Pending').length,
    0
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-4 space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
            <p className="text-xs font-semibold text-slate-500">Assigned Buildings Arrears</p>
            <p className="font-mono-num text-2xl font-bold text-[#141517] mt-1">
              {formatCurrency(totalArrears)}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              Scoped strictly to {scopedProperties.map((p) => p.name).join(' & ')}
            </p>
          </div>

          <div className="bg-[#1D6F72] text-white rounded-3xl p-5 shadow-xs">
            <p className="text-base font-bold">6-Monthly Photo Check</p>
            <p className="text-xs text-teal-100 mt-0.5">
              {pendingPhotos} rooms awaiting inspection photos
            </p>
            <button
              type="button"
              onClick={() => onNavigate('maintenance')}
              className="mt-3 text-xs font-bold bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-xl cursor-pointer"
            >
              Review Room Photos →
            </button>
          </div>
        </div>

        <div className="md:col-span-4 space-y-4">
          <div className="bg-[#4338CA] text-white rounded-3xl p-5 shadow-xs">
            <p className="text-base font-extrabold">Expiring Lease Alert</p>
            <p className="text-xs text-indigo-100 mt-0.5">Unit B-14 (Jacob Jones) · 7 Days Left</p>
            <button
              type="button"
              onClick={() => onOpenSubletModal('unit-103')}
              className="mt-3 text-xs font-bold bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-xl cursor-pointer"
            >
              Process Renewal / Sublet
            </button>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
            <h3 className="text-xs font-bold text-[#141517] mb-1">My Assigned Units</h3>
            <p className="font-mono-num text-2xl font-bold text-[#141517]">
              {scopedUnits.length} Units
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {scopedProperties.map((p) => `${p.name} (${p.state})`).join(', ')}
            </p>
          </div>
        </div>

        <div className="md:col-span-4 bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#141517]">Quick Ledger Action</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Record rent or monthly building maintenance payment for assigned units
            </p>
          </div>
          {scopedReceipts[0] && (
            <div className="my-4 p-3.5 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] text-xs space-y-1">
              <p className="font-bold text-[#141517]">Recent Receipt Issued</p>
              <p className="font-mono-num text-slate-600">
                {scopedReceipts[0].receiptNo} · {formatCurrency(scopedReceipts[0].amount)} (
                {scopedReceipts[0].unitNumber})
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={() => scopedUnits[0] && onOpenPaymentModal(scopedUnits[0])}
            className="w-full py-2.5 rounded-2xl bg-[#141517] text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
          >
            + Log Rent / Maint. Payment
          </button>
        </div>
      </div>

      <DualTenureExplorer
        activeRole="officer"
        filteredUnits={filteredUnits}
        properties={properties}
        officers={officers}
        tenureFilter={tenureFilter}
        onTenureFilterChange={onTenureFilterChange}
        onOpenSubletModal={onOpenSubletModal}
        onApproveSublet={props.onApproveSublet}
        onOpenPayment={(u) => onOpenPaymentModal(u)}
        onOpenDossier={onOpenDossier}
      />

      <DirectoryAccordions
        scopedProperties={scopedProperties}
        filteredUnits={filteredUnits}
        officers={officers}
        onOpenDossier={onOpenDossier}
      />
    </div>
  );
}

export function OwnerOverview(props: SharedOverviewProps) {
  const {
    activeAccount,
    scopedUnits,
    filteredUnits,
    properties,
    officers,
    tenureFilter,
    onTenureFilterChange,
    onOpenSubletModal,
    onOpenPaymentModal,
    onOpenDossier
  } = props;

  const ownerMaintDue = scopedUnits.reduce((s, u) => s + u.maintDue, 0);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-4 space-y-4">
          <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
            <p className="text-xs font-semibold text-slate-500">My Maint. &amp; Sewage Due</p>
            <p className="font-mono-num text-2xl font-bold text-[#141517] mt-1">
              {formatCurrency(ownerMaintDue)}
            </p>
            <p className="text-[11px] text-[#C2415E] font-semibold mt-1">
              Recurring Building Service Charges
            </p>
          </div>

          <div className="bg-[#1D6F72] text-white rounded-3xl p-5 shadow-xs">
            <p className="text-base font-bold">Assigned Officers</p>
            <p className="text-xs text-teal-100 mt-1">
              Lagos (Unit A-04): <strong>A. Bello</strong>
            </p>
            <p className="text-xs text-teal-100">
              Abuja (Unit B-02): <strong>K. Musa</strong>
            </p>
          </div>
        </div>

        <div className="md:col-span-4 space-y-4">
          <div className="bg-[#9D174D] text-white rounded-3xl p-5 shadow-xs">
            <p className="text-base font-extrabold">100-Yr Statutory Lease</p>
            <p className="text-xs text-pink-100 mt-0.5">
              Statutory renewal &amp; relocation subletting rights active on {scopedUnits.length} units
            </p>
            <button
              type="button"
              onClick={() => onOpenSubletModal('unit-201')}
              className="mt-3 text-xs font-bold bg-white/20 hover:bg-white/30 px-3 py-1.5 rounded-xl cursor-pointer"
            >
              Request Relocation Sublet
            </button>
          </div>

          <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
            <h3 className="text-xs font-bold text-[#141517]">Purchased Portfolio</h3>
            <p className="font-mono-num text-2xl font-bold text-[#141517] mt-1">
              {scopedUnits.length} Apartments
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">1 Sublet Active · 1 Owner-Occupied</p>
          </div>
        </div>

        <div className="md:col-span-4 bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-bold text-[#141517]">Sublet &amp; Service Summary</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Unit A-04 sublet to Leslie Alexander (Rent Paid: $4,800)
            </p>
          </div>
          <div className="my-3 p-3.5 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] text-xs">
            <p className="font-bold text-[#141517]">Unit B-02 (Abuja)</p>
            <p className="text-slate-500 mt-0.5">
              Owner-occupied · {formatCurrency(ownerMaintDue)} maint. due
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const target = scopedUnits.find((u) => u.id === 'unit-201') ?? scopedUnits[0];
              if (target) {
                onOpenPaymentModal(
                  { ...target, tenantName: activeAccount.name },
                  'Monthly Maint. & Sewage',
                  target.maintDue || target.monthlyMaintRate
                );
              }
            }}
            className="w-full py-2.5 rounded-2xl bg-[#141517] text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
          >
            Settle Maintenance ({formatCurrency(ownerMaintDue || 45)})
          </button>
        </div>
      </div>

      <DualTenureExplorer
        activeRole="owner"
        filteredUnits={filteredUnits}
        properties={properties}
        officers={officers}
        tenureFilter={tenureFilter}
        onTenureFilterChange={onTenureFilterChange}
        onOpenSubletModal={onOpenSubletModal}
        onApproveSublet={props.onApproveSublet}
        onOpenPayment={(u) => onOpenPaymentModal(u)}
        onOpenDossier={onOpenDossier}
      />
    </div>
  );
}

export function TenantOverview(props: SharedOverviewProps) {
  const {
    scopedUnits,
    scopedReceipts,
    properties,
    officers,
    onOpenPaymentModal,
    onOpenDossier,
    onUploadRoomPhoto
  } = props;

  const myUnit = scopedUnits[0];
  if (!myUnit) return null;
  const myProp = properties.find((p) => p.id === myUnit.propertyId);
  const myOfficer = officers.find((o) => o.id === myProp?.officerId);
  const uploadedCount = myUnit.rooms.filter((r) => r.status === 'Uploaded').length;
  const pct = Math.round((uploadedCount / myUnit.rooms.length) * 100);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
        <div className="md:col-span-4 space-y-4">
          <div className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">Monthly Maint. &amp; Sewage Due</span>
              <Info className="w-3.5 h-3.5 text-slate-300" />
            </div>
            <p className="font-mono-num text-2xl font-bold text-[#141517] mt-1.5">
              {formatCurrency(myUnit.maintDue)}
            </p>
            <p className="text-[11px] text-amber-700 font-semibold mt-1">
              Rate: ${myUnit.monthlyMaintRate}/mo ({myUnit.maintMonthsAccrued} mo accrued)
            </p>
          </div>

          <div className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-semibold">Yearly Rent Balance Due</span>
              <Info className="w-3.5 h-3.5 text-slate-300" />
            </div>
            <p className="font-mono-num text-2xl font-bold text-[#141517] mt-1.5">
              {formatCurrency(myUnit.rentDue)}
            </p>
            <p className="text-[11px] text-[#1D6F72] font-semibold mt-1">
              Paid: {formatCurrency(myUnit.rentPaid)} of {formatCurrency(myUnit.annualRent)}
            </p>
          </div>

          <div className="bg-[#1D6F72] text-white rounded-3xl p-4 shadow-xs">
            <p className="text-sm font-bold">Building Support</p>
            <p className="text-xs text-teal-100 mt-1">
              Officer: <strong>{myOfficer?.name}</strong> · Caretaker:{' '}
              <strong>{myProp?.caretaker}</strong>
            </p>
          </div>
        </div>

        <div className="md:col-span-4 space-y-4">
          <div className="bg-[#4338CA] text-white rounded-3xl p-5 shadow-xs">
            <p className="font-mono-num text-lg font-extrabold">
              {myUnit.daysToExpiry} Days Remaining
            </p>
            <p className="text-xs text-indigo-100 mt-0.5">
              {myUnit.leaseStart} → {myUnit.leaseEnd}
            </p>
            <span className="mt-3 inline-block text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/20">
              {myUnit.occupancyMode === '100Yr_Sublet'
                ? `Sublet via 100-Yr Owner (${myUnit.ownerName})`
                : 'Direct Company Yearly Lease'}
            </span>
          </div>

          <div className="bg-white rounded-3xl p-4 border border-[#E6E3DC] shadow-xs">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-xs font-bold text-[#141517]">6-Monthly Room Photos</h3>
              <span className="text-[11px] text-slate-400">Due {myUnit.conditionCycleDue}</span>
            </div>
            <div className="flex flex-col items-center py-1">
              <div
                className="w-24 h-24 rounded-full flex items-center justify-center"
                style={{
                  background: `conic-gradient(#1D6F72 0% ${pct}%, #F59E0B ${pct}% 100%)`
                }}
              >
                <div className="w-16 h-16 bg-white rounded-full flex flex-col items-center justify-center">
                  <span className="font-mono-num text-sm font-bold text-[#141517]">
                    {uploadedCount}/{myUnit.rooms.length}
                  </span>
                  <span className="text-[9px] text-slate-400">Rooms</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="md:col-span-4 bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#141517]">My Apartment Summary</h3>
              <button
                type="button"
                onClick={() => onOpenDossier(myUnit.id)}
                className="text-[11px] font-bold text-[#4338CA] hover:underline cursor-pointer"
              >
                Full Dossier
              </button>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {myUnit.unitNumber} ({myUnit.unitType}) · {myProp?.name}
            </p>
            <div className="mt-3 space-y-2 text-xs">
              <div className="p-2.5 rounded-2xl bg-[#F6F5F1] flex justify-between">
                <span className="text-slate-500">Deposit Held</span>
                <span className="font-mono-num font-bold text-[#141517]">
                  {formatCurrency(myUnit.depositHeld)}
                </span>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#F6F5F1] flex justify-between">
                <span className="text-slate-500">Rent Cycle</span>
                <span className="font-bold text-[#141517]">{myUnit.rentCycleMonths} Months</span>
              </div>
              <div className="p-2.5 rounded-2xl bg-[#F6F5F1] flex justify-between">
                <span className="text-slate-500">Receipts on File</span>
                <span className="font-mono-num font-bold text-[#4338CA]">
                  {scopedReceipts.length} Verified
                </span>
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-[#E6E3DC] flex gap-2">
            {myUnit.maintDue > 0 && (
              <button
                type="button"
                onClick={() =>
                  onOpenPaymentModal(myUnit, 'Monthly Maint. & Sewage', myUnit.maintDue)
                }
                className="flex-1 py-2.5 rounded-2xl bg-[#141517] text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
              >
                Pay Maint. ({formatCurrency(myUnit.maintDue)})
              </button>
            )}
            {myUnit.rentDue > 0 && (
              <button
                type="button"
                onClick={() => onOpenPaymentModal(myUnit, 'Yearly Rent Cycle', myUnit.rentDue)}
                className="flex-1 py-2.5 rounded-2xl bg-[#4338CA] text-white text-xs font-bold hover:bg-[#3730A3] cursor-pointer"
              >
                Pay Rent ({formatCurrency(myUnit.rentDue)})
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Room Condition Photo Upload Row */}
      <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-bold text-[#141517]">6-Monthly Room Condition Photo Log</h3>
            <p className="text-xs text-slate-500">
              Click any pending room to log a photo, or open your Dossier to attach an image file
            </p>
          </div>
          <span className="font-mono-num text-xs font-bold px-3 py-1 rounded-full bg-[#F6F5F1] border border-[#E6E3DC] text-[#141517]">
            {uploadedCount} / {myUnit.rooms.length} Complete
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {myUnit.rooms.map((room) => {
            const done = room.status === 'Uploaded';
            return (
              <button
                type="button"
                key={room.id}
                onClick={() =>
                  done ? onOpenDossier(myUnit.id) : onUploadRoomPhoto(myUnit.id, room.id)
                }
                className={`p-3.5 rounded-2xl border text-center transition cursor-pointer ${
                  done
                    ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                    : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                }`}
              >
                <Camera className="w-5 h-5 mx-auto mb-1.5" />
                <p className="text-xs font-bold">{room.name}</p>
                <span className="inline-block mt-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-white/80">
                  {done ? 'Uploaded' : 'Upload Photo'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
