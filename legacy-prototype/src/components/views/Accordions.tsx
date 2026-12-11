import { useState } from 'react';
import {
  Building2,
  ChevronDown,
  Eye,
  FileText,
  MapPin,
  UserCheck,
  Users
} from 'lucide-react';
import type {
  Officer,
  PropertyBuilding,
  Role,
  TenureFilter,
  UnitRecord
} from '../../types/ptms';
import { formatCurrency, getOccupancyBadgeMeta } from '../../utils/formatters';

interface OfficerAssignmentAccordionProps {
  properties: PropertyBuilding[];
  officers: Officer[];
  onReassignOfficer: (propertyId: string, officerId: string) => void;
  defaultOpen?: boolean;
}

export function OfficerAssignmentAccordion({
  properties,
  officers,
  onReassignOfficer,
  defaultOpen = false
}: OfficerAssignmentAccordionProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);
  const totalBuildings = properties.reduce((s, p) => s + p.totalBuildingsInState, 0);

  return (
    <div className="bg-white rounded-3xl border border-[#E6E3DC] shadow-xs overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6F5F1]/60 transition cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[#4338CA]/10 text-[#4338CA] flex items-center justify-center">
            <UserCheck className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#141517]">
                Building &amp; Officer Assignment
              </h3>
              <span className="font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F6F5F1] text-slate-700 border border-[#E6E3DC]">
                {totalBuildings} Buildings · {properties.length} Hubs
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Assign a Tenancy Officer to each estate hub to scope their operational access
            </p>
          </div>
        </div>
        <ChevronDown
          className={`w-4 h-4 text-slate-500 transition-transform duration-200 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div className="px-5 pb-5 pt-3 border-t border-[#E6E3DC] grid grid-cols-1 md:grid-cols-2 gap-3">
          {properties.map((prop) => (
            <div
              key={prop.id}
              className="p-3.5 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] flex items-center justify-between gap-2"
            >
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#4338CA] border border-[#E6E3DC]">
                    {prop.state}
                  </span>
                  <p className="text-xs font-bold text-[#141517]">{prop.name}</p>
                  <span className="font-mono-num text-[10px] text-slate-400">{prop.code}</span>
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Caretaker: {prop.caretaker} · {prop.totalBuildingsInState} state buildings
                </p>
              </div>
              <select
                aria-label={`Assign officer for ${prop.name}`}
                value={prop.officerId}
                onChange={(e) => onReassignOfficer(prop.id, e.target.value)}
                className="bg-white text-xs font-semibold text-[#141517] px-3 py-1.5 rounded-xl border border-[#E6E3DC] focus:outline-none focus:ring-2 focus:ring-[#4338CA] cursor-pointer"
              >
                {officers.map((off) => (
                  <option key={off.id} value={off.id}>
                    {off.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface DualTenureExplorerProps {
  activeRole: Role;
  filteredUnits: UnitRecord[];
  properties: PropertyBuilding[];
  officers: Officer[];
  tenureFilter: TenureFilter;
  onTenureFilterChange: (filter: TenureFilter) => void;
  onOpenSubletModal: (unitId?: string) => void;
  onApproveSublet: (unitId: string) => void;
  onOpenPayment: (unit: UnitRecord) => void;
  onOpenDossier: (unitId: string) => void;
  defaultOpen?: boolean;
}

export function DualTenureExplorer({
  activeRole,
  filteredUnits,
  properties,
  officers,
  tenureFilter,
  onTenureFilterChange,
  onOpenSubletModal,
  onApproveSublet,
  onOpenPayment,
  onOpenDossier,
  defaultOpen = true
}: DualTenureExplorerProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div className="bg-white rounded-3xl border border-[#E6E3DC] shadow-xs overflow-hidden">
      <div
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-5 py-4 flex flex-wrap items-center justify-between gap-2 text-left hover:bg-[#F6F5F1]/60 transition cursor-pointer"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[#BE185D]/10 text-[#BE185D] flex items-center justify-center">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-[#141517]">
                {activeRole === 'owner'
                  ? 'My 100-Year Leasehold Units & Sublet Status'
                  : 'Dual-Layer Unit Tenure & Occupancy Explorer'}
              </h3>
              <span className="font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#F6F5F1] text-slate-700 border border-[#E6E3DC]">
                {filteredUnits.length} Unit(s)
              </span>
            </div>
            <p className="text-xs text-slate-500">
              100-year owner leaseholds (with relocation sublets) vs. direct company yearly rentals
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
          <button
            type="button"
            onClick={() => onOpenSubletModal()}
            className="text-xs font-bold px-3.5 py-1.5 rounded-xl bg-[#141517] text-white hover:bg-slate-800 transition cursor-pointer"
          >
            + Register Lease / Sublet
          </button>
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            className="p-1.5 rounded-xl hover:bg-[#F1EFEA] text-slate-500 cursor-pointer"
            aria-label="Toggle unit explorer"
          >
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="px-5 pb-5 pt-3 border-t border-[#E6E3DC] space-y-3">
          {activeRole !== 'owner' && (
            <div className="flex flex-wrap gap-1.5">
              {(['All Tenures', '100-Yr Leaseholds', 'Company Rentals'] as TenureFilter[]).map(
                (pill) => (
                  <button
                    type="button"
                    key={pill}
                    onClick={() => onTenureFilterChange(pill)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                      tenureFilter === pill
                        ? 'bg-[#141517] text-white'
                        : 'bg-[#F6F5F1] text-slate-600 hover:bg-[#E6E3DC]/70'
                    }`}
                  >
                    {pill}
                  </button>
                )
              )}
            </div>
          )}

          {filteredUnits.length === 0 ? (
            <div className="p-6 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] text-center text-xs text-slate-500">
              No apartment units match your current state, tenure, or search filter.
            </div>
          ) : (
            filteredUnits.map((unit) => {
              const prop = properties.find((p) => p.id === unit.propertyId);
              const assignedOfficer = officers.find((o) => o.id === prop?.officerId);
              const is100Yr = unit.tenureCategory === '100Yr_Owner';
              const badge = getOccupancyBadgeMeta(unit.occupancyMode);

              return (
                <div
                  key={unit.id}
                  className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] hover:border-[#4338CA]/35 transition flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-xs font-bold text-[#141517]">
                        {unit.unitNumber}
                      </span>
                      <span className="text-xs font-semibold text-slate-700">
                        · {unit.unitType}
                      </span>
                      <span className="text-xs text-slate-500">
                        ({prop?.name}, {prop?.state})
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                      {unit.subletApprovalStatus === 'Pending Approval' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                          Pending Approval
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-600">
                      <strong>Tenure Holder:</strong>{' '}
                      {is100Yr ? `${unit.ownerName} (${unit.statutoryLeaseTerm})` : unit.ownerName}{' '}
                      · <strong>Occupant:</strong> {unit.tenantName}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Officer: <strong>{assignedOfficer?.name}</strong> · Rent Due:{' '}
                      <strong
                        className={`font-mono-num ${
                          unit.rentDue > 0 ? 'text-[#C2415E]' : 'text-[#1D6F72]'
                        }`}
                      >
                        {formatCurrency(unit.rentDue)}
                      </strong>{' '}
                      · Maint. Arrears:{' '}
                      <strong
                        className={`font-mono-num ${
                          unit.maintDue > 0 ? 'text-amber-700' : 'text-[#1D6F72]'
                        }`}
                      >
                        {formatCurrency(unit.maintDue)}
                      </strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDossier(unit.id)}
                      className="px-3 py-1.5 rounded-xl bg-white border border-[#E6E3DC] text-[#141517] text-xs font-bold hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-slate-500" /> Dossier
                    </button>
                    {activeRole === 'manager' &&
                      unit.subletApprovalStatus === 'Pending Approval' && (
                        <button
                          type="button"
                          onClick={() => onApproveSublet(unit.id)}
                          className="px-3 py-1.5 rounded-xl bg-[#1D6F72] text-white text-xs font-bold hover:bg-[#16595B] cursor-pointer"
                        >
                          Approve Sublet
                        </button>
                      )}
                    {is100Yr && unit.occupancyMode === '100Yr_Owner_Occ' && (
                      <button
                        type="button"
                        onClick={() => onOpenSubletModal(unit.id)}
                        className="px-3 py-1.5 rounded-xl bg-white border border-[#E6E3DC] text-[#4338CA] text-xs font-bold hover:bg-indigo-50 cursor-pointer"
                      >
                        Sublet Unit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenPayment(unit)}
                      className="px-3 py-1.5 rounded-xl bg-[#141517] text-white text-xs font-semibold hover:bg-slate-800 cursor-pointer"
                    >
                      Receive
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

interface DirectoryAccordionsProps {
  scopedProperties: PropertyBuilding[];
  filteredUnits: UnitRecord[];
  officers: Officer[];
  onOpenDossier: (unitId: string) => void;
}

export function DirectoryAccordions({
  scopedProperties,
  filteredUnits,
  officers,
  onOpenDossier
}: DirectoryAccordionsProps) {
  const [openProps, setOpenProps] = useState(false);
  const [openTenants, setOpenTenants] = useState(false);
  const [expandedPropRows, setExpandedPropRows] = useState<Record<string, boolean>>({
    'prop-1': true
  });

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="bg-white rounded-3xl border border-[#E6E3DC] shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenProps((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6F5F1]/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-sky-50 text-sky-700 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#141517]">Properties Directory</h3>
              <p className="text-xs text-slate-500">
                {scopedProperties.length} Scoped Estate Hub(s)
              </p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 transition-transform ${
              openProps ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openProps && (
          <div className="px-5 pb-4 pt-3 border-t border-[#E6E3DC] space-y-2">
            {scopedProperties.map((prop) => {
              const off = officers.find((o) => o.id === prop.officerId);
              const isRowOpen = !!expandedPropRows[prop.id];
              return (
                <div
                  key={prop.id}
                  className="rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] p-3 text-xs"
                >
                  <div
                    onClick={() =>
                      setExpandedPropRows((prev) => ({ ...prev, [prop.id]: !prev[prop.id] }))
                    }
                    className="flex items-center justify-between cursor-pointer"
                  >
                    <div>
                      <p className="font-bold text-[#141517]">
                        {prop.name} ({prop.state})
                      </p>
                      <p className="text-[11px] text-slate-500">Officer: {off?.name}</p>
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 transition-transform ${
                        isRowOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                  {isRowOpen && (
                    <p className="mt-2 pt-2 border-t border-[#E6E3DC] text-[11px] text-slate-600">
                      <MapPin className="w-3 h-3 inline mr-1 text-slate-400" />
                      {prop.address} · Caretaker: {prop.caretaker}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="bg-white rounded-3xl border border-[#E6E3DC] shadow-xs overflow-hidden">
        <button
          type="button"
          onClick={() => setOpenTenants((prev) => !prev)}
          className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-[#F6F5F1]/60 transition cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-[#1D6F72]/10 text-[#1D6F72] flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#141517]">Tenants &amp; Owners Listing</h3>
              <p className="text-xs text-slate-500">{filteredUnits.length} Scoped Units</p>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-slate-500 transition-transform ${
              openTenants ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openTenants && (
          <div className="px-5 pb-4 pt-3 border-t border-[#E6E3DC] space-y-2">
            {filteredUnits.map((u) => (
              <button
                type="button"
                key={u.id}
                onClick={() => onOpenDossier(u.id)}
                className="w-full rounded-2xl bg-[#F6F5F1] hover:bg-[#E6E3DC]/60 border border-[#E6E3DC] p-3 text-xs flex items-center justify-between text-left transition cursor-pointer"
              >
                <div>
                  <p className="font-bold text-[#141517]">{u.tenantName}</p>
                  <p className="text-[11px] text-slate-500">
                    <span className="font-mono-num">{u.unitNumber}</span> ·{' '}
                    {u.occupancyMode === '100Yr_Sublet' ? 'Sublet' : 'Direct / Owner'}
                  </p>
                </div>
                <span
                  className={`font-mono-num text-[11px] font-bold px-2.5 py-0.5 rounded-full ${
                    u.rentDue + u.maintDue > 0
                      ? 'bg-rose-100 text-[#C2415E]'
                      : 'bg-emerald-100 text-[#1D6F72]'
                  }`}
                >
                  {u.rentDue + u.maintDue > 0 ? `${formatCurrency(u.rentDue + u.maintDue)} Due` : 'Paid'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
