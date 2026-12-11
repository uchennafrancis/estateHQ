import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Download,
  Printer,
  Receipt,
  ShieldCheck,
  X
} from 'lucide-react';
import type {
  Officer,
  PaymentReceipt,
  PortfolioState,
  PropertyBuilding,
  Role,
  UnitRecord,
  UserAccount
} from '../../types/ptms';
import type {
  AddBuildingPayload,
  AddUnitPayload,
  RecordPaymentPayload,
  RegisterSubletPayload
} from '../../hooks/usePtmsStore';
import { formatCurrency, triggerTextDownload } from '../../utils/formatters';

/* -------------------------------------------------------------------------- */
/* 1. FULL-SCREEN AUTH GATE (When Signed Out)                                 */
/* -------------------------------------------------------------------------- */
interface LoginGateProps {
  accounts: UserAccount[];
  activeAccountId: string;
  onSelectAccount: (accountId: string) => void;
}

export function LoginGate({ accounts, activeAccountId, onSelectAccount }: LoginGateProps) {
  const [email, setEmail] = useState(
    accounts.find((a) => a.id === activeAccountId)?.email ?? accounts[0].email
  );
  const [password, setPassword] = useState('••••••••••••');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const matched =
      accounts.find((a) => a.email.toLowerCase() === email.trim().toLowerCase()) ??
      accounts[0];
    onSelectAccount(matched.id);
  };

  return (
    <div className="min-h-screen bg-[#F6F5F1] bg-architectural-grid flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-md w-full p-7 shadow-xl border border-[#E6E3DC]">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-11 h-11 rounded-2xl bg-[#141517] text-white font-display font-bold text-xl flex items-center justify-center">
            P
          </div>
          <div>
            <h1 className="font-display text-2xl font-bold text-[#141517] tracking-tight">
              PropHQ · PTMS
            </h1>
            <p className="text-xs text-slate-500">Property &amp; Tenancy Management Sign In</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Work or Personal Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#F6F5F1] rounded-2xl px-4 py-3 border border-[#E6E3DC] text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#4338CA]"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#F6F5F1] rounded-2xl px-4 py-3 border border-[#E6E3DC] text-[#141517] focus:outline-none focus:ring-2 focus:ring-[#4338CA]"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-2xl bg-[#141517] hover:bg-slate-800 text-white font-bold text-xs transition cursor-pointer"
          >
            Sign In to Portal
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-[#E6E3DC]">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">
            Role-Scoped Portfolio Accounts
          </p>
          <div className="space-y-2">
            {accounts.map((acct) => (
              <button
                key={acct.id}
                type="button"
                onClick={() => onSelectAccount(acct.id)}
                className="w-full p-2.5 rounded-2xl bg-[#F6F5F1] hover:bg-[#E6E3DC]/60 border border-[#E6E3DC] flex items-center justify-between text-left transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-full ${acct.avatarBg} text-white font-bold text-[10px] flex items-center justify-center`}
                  >
                    {acct.initials}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#141517]">{acct.name}</p>
                    <p className="text-[10px] text-slate-500">{acct.badgeLabel}</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400" />
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. ROLE / ACCOUNT SWITCHER MODAL                                           */
/* -------------------------------------------------------------------------- */
interface LoginModalProps {
  open: boolean;
  accounts: UserAccount[];
  activeAccountId: string;
  onClose: () => void;
  onSelectAccount: (accountId: string) => void;
}

export function LoginModal({
  open,
  accounts,
  activeAccountId,
  onClose,
  onSelectAccount
}: LoginModalProps) {
  const [email, setEmail] = useState(
    accounts.find((a) => a.id === activeAccountId)?.email ?? accounts[0].email
  );
  const [password, setPassword] = useState('••••••••••••');

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const matched =
      accounts.find((a) => a.email.toLowerCase() === email.trim().toLowerCase()) ??
      accounts[0];
    onSelectAccount(matched.id);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#141517]/45 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div
        role="dialog"
        aria-label="Switch Role or Sign In"
        className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E6E3DC] animate-fade-up"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E3DC]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#141517] text-white font-display font-bold text-xs flex items-center justify-center">
              P
            </div>
            <h3 className="text-sm font-extrabold text-[#141517]">Switch Role or Sign In</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-[#141517] cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Password</label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 rounded-2xl bg-[#141517] text-white font-bold hover:bg-slate-800 cursor-pointer"
          >
            Sign In
          </button>
        </form>

        <div className="mt-4 pt-4 border-t border-[#E6E3DC]">
          <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-2">
            Select Role Profile (RBAC Scoped Access)
          </p>
          <div className="space-y-1.5">
            {accounts.map((acct) => (
              <button
                key={acct.id}
                type="button"
                onClick={() => {
                  onSelectAccount(acct.id);
                  onClose();
                }}
                className={`w-full p-2.5 rounded-2xl border text-left flex items-center justify-between transition cursor-pointer ${
                  acct.id === activeAccountId
                    ? 'bg-indigo-50/70 border-[#4338CA]'
                    : 'bg-[#F6F5F1] border-[#E6E3DC] hover:bg-[#E6E3DC]/50'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-7 h-7 rounded-full ${acct.avatarBg} text-white font-bold text-[10px] flex items-center justify-center`}
                  >
                    {acct.initials}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[#141517]">{acct.name}</p>
                    <p className="text-[10px] text-slate-500">{acct.badgeLabel}</p>
                  </div>
                </div>
                {acct.id === activeAccountId && (
                  <CheckCircle2 className="w-4 h-4 text-[#4338CA]" />
                )}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. ADD PROPERTY OR APARTMENT UNIT MODAL (Manager Only)                     */
/* -------------------------------------------------------------------------- */
interface AddPropertyModalProps {
  open: boolean;
  properties: PropertyBuilding[];
  officers: Officer[];
  default2BedRate: number;
  default3BedRate: number;
  onClose: () => void;
  onAddUnit: (payload: AddUnitPayload) => void;
  onAddBuilding: (payload: AddBuildingPayload) => void;
}

export function AddPropertyModal({
  open,
  properties,
  officers,
  default2BedRate,
  default3BedRate,
  onClose,
  onAddUnit,
  onAddBuilding
}: AddPropertyModalProps) {
  const [tab, setTab] = useState<'unit' | 'building'>('unit');
  const [unitForm, setUnitForm] = useState<AddUnitPayload>({
    propertyId: properties[0]?.id ?? 'prop-1',
    unitNumber: 'Unit A-08',
    unitType: '2-Bedroom Apt',
    tenureCategory: '100Yr_Owner',
    ownerName: 'Mrs. A. Danladi',
    annualRent: 3800,
    monthlyMaintRate: default2BedRate
  });

  const [buildingForm, setBuildingForm] = useState<AddBuildingPayload>({
    name: 'Victoria Residences',
    code: 'LAG-02',
    state: 'Lagos',
    address: '22 Bourdillon Road, Ikoyi, Lagos',
    officerId: officers[0]?.id ?? 'off-1',
    caretaker: 'Ibrahim Garba'
  });

  if (!open) return null;

  const submitUnit = (e: FormEvent) => {
    e.preventDefault();
    onAddUnit(unitForm);
    onClose();
  };

  const submitBuilding = (e: FormEvent) => {
    e.preventDefault();
    onAddBuilding(buildingForm);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#141517]/45 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div
        role="dialog"
        aria-label="Add Property or Unit"
        className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E6E3DC] animate-fade-up"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E3DC]">
          <h3 className="text-sm font-extrabold text-[#141517]">Register Portfolio Asset</h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-[#141517] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-1.5 bg-[#F6F5F1] p-1 rounded-2xl border border-[#E6E3DC] text-xs font-bold">
          <button
            type="button"
            onClick={() => setTab('unit')}
            className={`py-2 rounded-xl transition cursor-pointer ${
              tab === 'unit' ? 'bg-white text-[#141517] shadow-2xs' : 'text-slate-500'
            }`}
          >
            Add Apartment Unit
          </button>
          <button
            type="button"
            onClick={() => setTab('building')}
            className={`py-2 rounded-xl transition cursor-pointer ${
              tab === 'building' ? 'bg-white text-[#141517] shadow-2xs' : 'text-slate-500'
            }`}
          >
            Add New Building
          </button>
        </div>

        {tab === 'unit' ? (
          <form onSubmit={submitUnit} className="mt-4 space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Building (5 States)</label>
              <select
                value={unitForm.propertyId}
                onChange={(e) => setUnitForm({ ...unitForm, propertyId: e.target.value })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
              >
                {properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — {p.state}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Unit Number</label>
                <input
                  type="text"
                  required
                  value={unitForm.unitNumber}
                  onChange={(e) => setUnitForm({ ...unitForm, unitNumber: e.target.value })}
                  className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Unit Type</label>
                <select
                  value={unitForm.unitType}
                  onChange={(e) =>
                    setUnitForm({
                      ...unitForm,
                      unitType: e.target.value,
                      monthlyMaintRate: e.target.value.startsWith('3')
                        ? default3BedRate
                        : default2BedRate
                    })
                  }
                  className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
                >
                  <option>2-Bedroom Apt</option>
                  <option>3-Bedroom Apt</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Tenure Category</label>
              <select
                value={unitForm.tenureCategory}
                onChange={(e) =>
                  setUnitForm({
                    ...unitForm,
                    tenureCategory: e.target.value as '100Yr_Owner' | 'Company_Rental'
                  })
                }
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
              >
                <option value="100Yr_Owner">100-Year Owner Leasehold</option>
                <option value="Company_Rental">Company-Owned Yearly Rental</option>
              </select>
            </div>
            {unitForm.tenureCategory === '100Yr_Owner' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  100-Year Unit Owner
                </label>
                <input
                  type="text"
                  required
                  value={unitForm.ownerName}
                  onChange={(e) => setUnitForm({ ...unitForm, ownerName: e.target.value })}
                  className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
                />
              </div>
            )}
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-2xl bg-[#F6F5F1] text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-2xl bg-[#141517] text-white font-bold cursor-pointer"
              >
                Save Unit
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitBuilding} className="mt-4 space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Building Name</label>
                <input
                  type="text"
                  required
                  value={buildingForm.name}
                  onChange={(e) => setBuildingForm({ ...buildingForm, name: e.target.value })}
                  className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Code</label>
                <input
                  type="text"
                  required
                  value={buildingForm.code}
                  onChange={(e) => setBuildingForm({ ...buildingForm, code: e.target.value })}
                  className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">State</label>
                <select
                  value={buildingForm.state}
                  onChange={(e) =>
                    setBuildingForm({
                      ...buildingForm,
                      state: e.target.value as Exclude<PortfolioState, 'All States'>
                    })
                  }
                  className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
                >
                  <option>Lagos</option>
                  <option>Abuja</option>
                  <option>Rivers</option>
                  <option>Oyo</option>
                  <option>Enugu</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Tenancy Officer</label>
                <select
                  value={buildingForm.officerId}
                  onChange={(e) => setBuildingForm({ ...buildingForm, officerId: e.target.value })}
                  className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
                >
                  {officers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Street Address</label>
              <input
                type="text"
                required
                value={buildingForm.address}
                onChange={(e) => setBuildingForm({ ...buildingForm, address: e.target.value })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Site Caretaker</label>
              <input
                type="text"
                required
                value={buildingForm.caretaker}
                onChange={(e) => setBuildingForm({ ...buildingForm, caretaker: e.target.value })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
              />
            </div>
            <div className="pt-2 flex justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-2xl bg-[#F6F5F1] text-slate-700 font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-2xl bg-[#4338CA] text-white font-bold cursor-pointer"
              >
                Save Building
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. REGISTER LEASE OR RELOCATION SUBLET MODAL                               */
/* -------------------------------------------------------------------------- */
interface RegisterSubletModalProps {
  open: boolean;
  activeRole: Role;
  scopedUnits: UnitRecord[];
  initialForm: RegisterSubletPayload;
  onClose: () => void;
  onSubmit: (payload: RegisterSubletPayload) => boolean;
}

export function RegisterSubletModal({
  open,
  activeRole,
  scopedUnits,
  initialForm,
  onClose,
  onSubmit
}: RegisterSubletModalProps) {
  const [form, setForm] = useState<RegisterSubletPayload>(initialForm);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (onSubmit(form)) onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#141517]/45 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div
        role="dialog"
        aria-label="Register Lease or Relocation Sublet"
        className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E6E3DC] animate-fade-up"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E3DC]">
          <h3 className="text-sm font-extrabold text-[#141517]">
            {activeRole === 'owner' ? 'Request Relocation Sublet' : 'Register Lease / Sublet'}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-[#141517] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Select Unit</label>
            <select
              value={form.unitId}
              onChange={(e) => setForm({ ...form, unitId: e.target.value })}
              className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
            >
              {scopedUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.unitNumber} (
                  {u.tenureCategory === '100Yr_Owner'
                    ? `100-Yr: ${u.ownerName}`
                    : 'Company Rental'}
                  )
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Tenant Name</label>
            <input
              type="text"
              required
              value={form.tenantName}
              onChange={(e) => setForm({ ...form, tenantName: e.target.value })}
              className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
              <input
                type="date"
                required
                value={form.leaseStart}
                onChange={(e) => setForm({ ...form, leaseStart: e.target.value })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3 py-2 border border-[#E6E3DC]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">End Date</label>
              <input
                type="date"
                required
                value={form.leaseEnd}
                onChange={(e) => setForm({ ...form, leaseEnd: e.target.value })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3 py-2 border border-[#E6E3DC]"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Annual Rent ($)</label>
              <input
                type="number"
                required
                min="100"
                value={form.annualRent}
                onChange={(e) => setForm({ ...form, annualRent: Number(e.target.value) })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2 border border-[#E6E3DC]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Cycle (Months)</label>
              <select
                value={form.rentCycleMonths}
                onChange={(e) => setForm({ ...form, rentCycleMonths: Number(e.target.value) })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2 border border-[#E6E3DC]"
              >
                <option value={12}>12 Months (Yearly)</option>
                <option value={6}>6 Months (Bi-Annual)</option>
              </select>
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-2xl bg-[#F6F5F1] text-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-2xl bg-[#141517] text-white font-bold cursor-pointer"
            >
              Confirm
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. RECORD PAYMENT MODAL                                                    */
/* -------------------------------------------------------------------------- */
interface RecordPaymentModalProps {
  open: boolean;
  scopedUnits: UnitRecord[];
  initialForm: RecordPaymentPayload;
  onClose: () => void;
  onSubmit: (payload: RecordPaymentPayload) => void;
}

export function RecordPaymentModal({
  open,
  scopedUnits,
  initialForm,
  onClose,
  onSubmit
}: RecordPaymentModalProps) {
  const [form, setForm] = useState<RecordPaymentPayload>(initialForm);

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSubmit(form);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#141517]/45 backdrop-blur-xs flex items-center justify-center p-4 no-print">
      <div
        role="dialog"
        aria-label="Record Payment and Issue Receipt"
        className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E6E3DC] animate-fade-up"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E3DC]">
          <h3 className="text-sm font-extrabold text-[#141517]">
            Record Payment &amp; Issue Receipt
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-[#141517] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Apartment Unit</label>
            <select
              value={form.unitId}
              onChange={(e) => {
                const selected = scopedUnits.find((u) => u.id === e.target.value);
                setForm({
                  ...form,
                  unitId: e.target.value,
                  payerName: selected?.tenantName ?? form.payerName
                });
              }}
              className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
            >
              {scopedUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.unitNumber} — Rent Due: {formatCurrency(u.rentDue)} | Maint. Due:{' '}
                  {formatCurrency(u.maintDue)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Payment Category</label>
            <select
              value={form.chargeType}
              onChange={(e) => setForm({ ...form, chargeType: e.target.value })}
              className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
            >
              <option value="Monthly Maint. & Sewage">
                Monthly Building Maintenance &amp; Sewage
              </option>
              <option value="Yearly Rent Cycle">Yearly Rent Cycle</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Amount ($)</label>
              <input
                type="number"
                required
                min="1"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: Number(e.target.value) })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Payer Name</label>
              <input
                type="text"
                required
                value={form.payerName}
                onChange={(e) => setForm({ ...form, payerName: e.target.value })}
                className="w-full bg-[#F6F5F1] rounded-2xl px-3.5 py-2.5 border border-[#E6E3DC]"
              />
            </div>
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-2xl bg-[#F6F5F1] text-slate-700 font-semibold cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-2xl bg-[#141517] text-white font-bold cursor-pointer"
            >
              Confirm &amp; Issue Receipt
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. PRINTABLE OFFICIAL PTMS RECEIPT MODAL                                   */
/* -------------------------------------------------------------------------- */
interface ReceiptModalProps {
  receipt: PaymentReceipt | null;
  onClose: () => void;
}

export function ReceiptModal({ receipt, onClose }: ReceiptModalProps) {
  if (!receipt) return null;

  const handleDownloadText = () => {
    const content = [
      'PROPHQ · PTMS OFFICIAL PAYMENT RECEIPT',
      '========================================',
      `Receipt No:   ${receipt.receiptNo}`,
      `Status:       ${receipt.status}`,
      `Date:         ${receipt.date}`,
      `Unit:         ${receipt.unitNumber}`,
      `Building:     ${receipt.propertyName}`,
      `Payer:        ${receipt.payerName}`,
      `Category:     ${receipt.chargeType}`,
      `Amount Paid:  ${formatCurrency(receipt.amount)}`,
      `Recorded By:  ${receipt.recordedBy}`,
      '========================================'
    ].join('\n');
    triggerTextDownload(`${receipt.receiptNo}.txt`, content, 'text/plain;charset=utf-8;');
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#141517]/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div
        id="printable-receipt"
        role="dialog"
        aria-label={`Payment Receipt ${receipt.receiptNo}`}
        className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-[#E6E3DC] animate-fade-up"
      >
        <div className="flex items-center justify-between pb-3 border-b border-[#E6E3DC]">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#4338CA]/10 text-[#4338CA] flex items-center justify-center">
              <Receipt className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-display text-base font-bold text-[#141517]">
                Official PTMS Receipt
              </h3>
              <p className="font-mono-num text-[11px] text-slate-500">{receipt.receiptNo}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-[#141517] cursor-pointer no-print"
            aria-label="Close receipt"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="my-4 p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-2.5 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Unit &amp; Building</span>
            <span className="font-bold text-[#141517] text-right">
              {receipt.unitNumber} · {receipt.propertyName}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Payer</span>
            <span className="font-bold text-[#141517]">{receipt.payerName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Charge Category</span>
            <span className="font-bold text-[#4338CA]">{receipt.chargeType}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500">Date &amp; Officer</span>
            <span className="font-medium text-slate-700">
              {receipt.date} · {receipt.recordedBy}
            </span>
          </div>
          <div className="flex justify-between items-center pt-3 border-t border-[#E6E3DC]">
            <span className="font-bold text-slate-700 text-xs">Verified Amount</span>
            <span className="font-mono-num text-xl font-bold text-[#1D6F72]">
              {formatCurrency(receipt.amount)}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1D6F72]">
            <ShieldCheck className="w-3.5 h-3.5" /> Ledger Verified
          </span>
          <div className="flex items-center gap-2 no-print">
            <button
              type="button"
              onClick={handleDownloadText}
              className="px-3 py-2 rounded-xl bg-[#F6F5F1] hover:bg-[#E6E3DC]/60 text-[#141517] font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Save
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="px-3.5 py-2 rounded-xl bg-[#141517] hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
