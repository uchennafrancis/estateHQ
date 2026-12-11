import { useState, type FormEvent } from 'react';
import {
  Bell,
  Camera,
  CheckCircle2,
  CreditCard,
  Download,
  History,
  Megaphone,
  RotateCcw,
  Save,
  Send,
  ShieldCheck
} from 'lucide-react';
import type {
  AccountPreferences,
  AuditLogEntry,
  InboxMessage,
  PaymentReceipt,
  PropertyBuilding,
  Role,
  SystemSettings,
  UnitRecord,
  UserAccount
} from '../../types/ptms';
import {
  exportReceiptsToCsv,
  formatCurrency,
  triggerTextDownload
} from '../../utils/formatters';

/* -------------------------------------------------------------------------- */
/* 1. PAYMENTS & SPLIT RECEIPTS VIEW                                          */
/* -------------------------------------------------------------------------- */
interface PaymentsViewProps {
  activeAccount: UserAccount;
  scopedReceipts: PaymentReceipt[];
  onOpenPaymentModal: () => void;
  onSelectReceipt: (receipt: PaymentReceipt) => void;
  onExportToast: (count: number) => void;
}

export function PaymentsView({
  activeAccount,
  scopedReceipts,
  onOpenPaymentModal,
  onSelectReceipt,
  onExportToast
}: PaymentsViewProps) {
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'Rent' | 'Maint'>('All');

  const visibleReceipts = scopedReceipts.filter((r) => {
    if (categoryFilter === 'All') return true;
    const isMaint = r.chargeType.toLowerCase().includes('maint');
    return categoryFilter === 'Maint' ? isMaint : !isMaint;
  });

  const handleExportCsv = () => {
    const csv = exportReceiptsToCsv(visibleReceipts);
    triggerTextDownload(`ptms-receipts-${activeAccount.role}.csv`, csv);
    onExportToast(visibleReceipts.length);
  };

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-[#141517]">
            Split Rent &amp; Monthly Maintenance Receipts
          </h2>
          <p className="text-xs text-slate-500">
            Showing {visibleReceipts.length} verified receipt(s) authorized for {activeAccount.name}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="px-3.5 py-2 rounded-2xl bg-[#F6F5F1] hover:bg-[#E6E3DC]/60 text-[#141517] text-xs font-bold border border-[#E6E3DC] flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={onOpenPaymentModal}
            className="px-4 py-2 rounded-2xl bg-[#141517] text-white text-xs font-bold hover:bg-slate-800 cursor-pointer"
          >
            + Log Payment
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: 'All', label: 'All Ledgers' },
            { id: 'Rent', label: 'Rent Cycles' },
            { id: 'Maint', label: 'Monthly Maint. & Sewage' }
          ] as const
        ).map((pill) => (
          <button
            key={pill.id}
            type="button"
            onClick={() => setCategoryFilter(pill.id)}
            className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
              categoryFilter === pill.id
                ? 'bg-[#141517] text-white'
                : 'bg-[#F6F5F1] text-slate-600 hover:bg-[#E6E3DC]/70'
            }`}
          >
            {pill.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {visibleReceipts.map((rec) => (
          <div
            key={rec.id}
            className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] flex items-center justify-between text-xs"
          >
            <div>
              <p className="font-mono-num font-bold text-[#141517]">
                {rec.receiptNo} · {formatCurrency(rec.amount)}
              </p>
              <p className="text-slate-700 font-semibold mt-0.5">
                {rec.unitNumber} ({rec.propertyName})
              </p>
              <p className="text-[11px] text-slate-500">
                {rec.chargeType} · {rec.date} · {rec.payerName}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onSelectReceipt(rec)}
              className="px-3 py-1.5 rounded-xl bg-white border border-[#E6E3DC] font-bold text-[#4338CA] hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> Receipt
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. CONDITION PHOTO INSPECTIONS VIEW                                        */
/* -------------------------------------------------------------------------- */
interface MaintenanceViewProps {
  filteredUnits: UnitRecord[];
  systemSettings: SystemSettings;
  onUploadRoomPhoto: (unitId: string, roomId: string) => void;
  onOpenDossier: (unitId: string) => void;
}

export function MaintenanceView({
  filteredUnits,
  systemSettings,
  onUploadRoomPhoto,
  onOpenDossier
}: MaintenanceViewProps) {
  return (
    <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-xl font-bold text-[#141517]">
            {systemSettings.photoInspectionRules.cycleMonths}-Monthly Room Condition Inspections
          </h2>
          <p className="text-xs text-slate-500">
            Max photo size: {systemSettings.photoInspectionRules.maxFileSizeMB} MB · Reminder lead:{' '}
            {systemSettings.photoInspectionRules.overdueReminderDaysBefore} days
          </p>
        </div>
      </div>

      {filteredUnits.map((u) => {
        const uploaded = u.rooms.filter((r) => r.status === 'Uploaded').length;
        return (
          <div
            key={u.id}
            className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <span className="font-mono-num font-bold text-[#141517]">{u.unitNumber}</span>
                <span className="font-semibold text-slate-700"> — {u.tenantName}</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-slate-500">
                  Due: {u.conditionCycleDue} ({uploaded}/{u.rooms.length})
                </span>
                <button
                  type="button"
                  onClick={() => onOpenDossier(u.id)}
                  className="font-bold text-[#4338CA] hover:underline cursor-pointer"
                >
                  Open Dossier
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              {u.rooms.map((room) => {
                const done = room.status === 'Uploaded';
                return (
                  <button
                    type="button"
                    key={room.id}
                    onClick={() =>
                      done ? onOpenDossier(u.id) : onUploadRoomPhoto(u.id, room.id)
                    }
                    className={`p-3 rounded-2xl border text-center text-xs transition cursor-pointer ${
                      done
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                        : 'bg-amber-50 border-amber-300 text-amber-900 hover:bg-amber-100'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 mx-auto mb-1 text-emerald-600" />
                    ) : (
                      <Camera className="w-4 h-4 mx-auto mb-1" />
                    )}
                    <p className="font-bold">{room.name}</p>
                    <p className="text-[10px] mt-0.5">{done ? room.uploadedAt : 'Upload'}</p>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. BUILDING OFFICE & CARETAKER INBOX                                       */
/* -------------------------------------------------------------------------- */
interface InboxSectionProps {
  activeRole: Role;
  scopedMessages: InboxMessage[];
  scopedProperties: PropertyBuilding[];
  scopedUnits: UnitRecord[];
  onSendMessage: (
    text: string,
    options?: { unitId?: string; propertyId?: string; type?: InboxMessage['type'] }
  ) => void;
}

export function InboxSection({
  activeRole,
  scopedMessages,
  scopedProperties,
  scopedUnits,
  onSendMessage
}: InboxSectionProps) {
  const [text, setText] = useState('');
  const [messageType, setMessageType] = useState<InboxMessage['type']>('Inbox Message');
  const [targetPropertyId, setTargetPropertyId] = useState(
    scopedProperties[0]?.id ?? 'prop-1'
  );

  const canBroadcast = activeRole === 'manager' || activeRole === 'officer';

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    onSendMessage(text, {
      unitId: scopedUnits[0]?.id ?? 'unit-101',
      propertyId: targetPropertyId,
      type: canBroadcast ? messageType : 'Inbox Message'
    });
    setText('');
  };

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div>
          <h3 className="text-sm font-bold text-[#141517]">
            Building Office &amp; Caretaker Inbox
          </h3>
          <p className="text-xs text-slate-500">
            Direct communication thread scoped to your authorized building(s)
          </p>
        </div>
        <span className="font-mono-num text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F6F5F1] border border-[#E6E3DC] text-slate-600">
          {scopedMessages.length} Messages
        </span>
      </div>

      <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1 mb-3">
        {scopedMessages.map((m) => (
          <div
            key={m.id}
            className={`p-3.5 rounded-2xl text-xs ${
              m.type === 'Building Notice'
                ? 'bg-amber-50 border border-amber-200'
                : 'bg-[#F6F5F1] border border-[#E6E3DC]'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <div className="flex items-center gap-2">
                {m.type === 'Building Notice' && (
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-200/70 text-amber-950">
                    <Megaphone className="w-3 h-3" /> Notice
                  </span>
                )}
                <span className="font-bold text-[#141517]">{m.senderName}</span>
              </div>
              <span className="font-mono-num text-[10px] text-slate-400">{m.timestamp}</span>
            </div>
            <p className="text-slate-700 leading-relaxed">{m.text}</p>
          </div>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-2.5">
        {canBroadcast && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1 bg-[#F6F5F1] p-1 rounded-xl border border-[#E6E3DC]">
              {(['Inbox Message', 'Building Notice'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setMessageType(t)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                    messageType === t ? 'bg-[#141517] text-white' : 'text-slate-600'
                  }`}
                >
                  {t === 'Building Notice' ? 'Building-Wide Notice' : 'Direct Thread'}
                </button>
              ))}
            </div>
            <select
              value={targetPropertyId}
              onChange={(e) => setTargetPropertyId(e.target.value)}
              className="bg-[#F6F5F1] text-[11px] font-semibold px-3 py-1.5 rounded-xl border border-[#E6E3DC]"
            >
              {scopedProperties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.state})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={
              messageType === 'Building Notice'
                ? 'Publish building-wide maintenance or utility notice...'
                : 'Write a message to building office or caretaker...'
            }
            className="flex-1 bg-[#F6F5F1] rounded-2xl px-4 py-2.5 text-xs text-[#141517] border border-[#E6E3DC] focus:outline-none focus:ring-2 focus:ring-[#4338CA]/30"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-2xl bg-[#141517] text-white text-xs font-bold hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" /> Send
          </button>
        </div>
      </form>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. SYSTEM POLICY & ROLE PREFERENCES SETTINGS VIEW                          */
/* -------------------------------------------------------------------------- */
interface SettingsViewProps {
  activeAccount: UserAccount;
  scopedProperties: PropertyBuilding[];
  systemSettings: SystemSettings;
  auditLogs: AuditLogEntry[];
  onSaveSystemSettings: (next: SystemSettings) => void;
  onResetSystemSettings: () => void;
  onUpdateAccountProfile: (
    name: string,
    email: string,
    phone: string,
    prefs: AccountPreferences
  ) => void;
  onResetWorkspaceData: () => void;
}

export function SettingsView({
  activeAccount,
  scopedProperties,
  systemSettings,
  auditLogs,
  onSaveSystemSettings,
  onResetSystemSettings,
  onUpdateAccountProfile,
  onResetWorkspaceData
}: SettingsViewProps) {
  const [draft, setDraft] = useState<SystemSettings>(systemSettings);
  const [profileName, setProfileName] = useState(activeAccount.name);
  const [profileEmail, setProfileEmail] = useState(activeAccount.email);
  const [profilePhone, setProfilePhone] = useState(activeAccount.phone);
  const [profilePrefs, setProfilePrefs] = useState<AccountPreferences>({
    ...activeAccount.prefs
  });

  if (activeAccount.role !== 'manager') {
    const submitProfile = (e: FormEvent) => {
      e.preventDefault();
      onUpdateAccountProfile(profileName, profileEmail, profilePhone, profilePrefs);
    };

    return (
      <form
        onSubmit={submitProfile}
        className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E6E3DC]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141517]">
              {activeAccount.roleTitle} Settings &amp; Preferences
            </h2>
            <p className="text-xs text-slate-500">
              Manage your contact details and alert preferences for {activeAccount.badgeLabel}
            </p>
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-2xl bg-[#141517] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" /> Save Preferences
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-3">
            <h3 className="font-extrabold text-[#141517]">Profile &amp; Contact Info</h3>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Full Name
              </label>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                className="w-full bg-white rounded-xl px-3 py-2 border border-[#E6E3DC] font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Email Address
              </label>
              <input
                type="email"
                value={profileEmail}
                onChange={(e) => setProfileEmail(e.target.value)}
                className="w-full bg-white rounded-xl px-3 py-2 border border-[#E6E3DC] font-semibold"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                Phone Number
              </label>
              <input
                type="text"
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                className="w-full bg-white rounded-xl px-3 py-2 border border-[#E6E3DC] font-semibold"
              />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-3">
            <h3 className="font-extrabold text-[#141517]">Alert &amp; Workflow Preferences</h3>

            {activeAccount.role === 'officer' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Default Assigned Building Focus
                  </label>
                  <select
                    value={profilePrefs.defaultPropertyId ?? 'prop-1'}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, defaultPropertyId: e.target.value }))
                    }
                    className="w-full bg-white rounded-xl px-3 py-2 border border-[#E6E3DC] font-semibold"
                  >
                    {scopedProperties.map((prop) => (
                      <option key={prop.id} value={prop.id}>
                        {prop.name} ({prop.state})
                      </option>
                    ))}
                  </select>
                </div>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.notifyOnPaymentLogged}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, notifyOnPaymentLogged: e.target.checked }))
                    }
                  />
                  Alert me when rent or maintenance receipts are issued
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.notifyOnInboxReply}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, notifyOnInboxReply: e.target.checked }))
                    }
                  />
                  Alert me on new tenant or owner inbox messages
                </label>
              </>
            )}

            {activeAccount.role === 'owner' && (
              <>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.statutoryRenewalAlerts}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({
                        ...p,
                        statutoryRenewalAlerts: e.target.checked
                      }))
                    }
                  />
                  100-year statutory lease milestone &amp; renewal alerts
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.subletStatusAlerts}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, subletStatusAlerts: e.target.checked }))
                    }
                  />
                  Relocation sublet approval &amp; sub-tenant expiry notifications
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.maintArrearsAlerts}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, maintArrearsAlerts: e.target.checked }))
                    }
                  />
                  Monthly building maintenance &amp; sewage arrears reminders
                </label>
              </>
            )}

            {activeAccount.role === 'tenant' && (
              <>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.photoReminderAlerts}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, photoReminderAlerts: e.target.checked }))
                    }
                  />
                  {systemSettings.photoInspectionRules.cycleMonths}-monthly room condition photo check
                  reminders
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.leaseExpiryAlerts}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, leaseExpiryAlerts: e.target.checked }))
                    }
                  />
                  Lease renewal &amp; rent/maintenance due date alerts
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!profilePrefs.inboxReplyAlerts}
                    onChange={(e) =>
                      setProfilePrefs((p) => ({ ...p, inboxReplyAlerts: e.target.checked }))
                    }
                  />
                  Notify when Tenancy Officer or caretaker replies in Office Inbox
                </label>
              </>
            )}
          </div>
        </div>
      </form>
    );
  }

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    onSaveSystemSettings(draft);
  };

  return (
    <div className="space-y-5">
      <form
        onSubmit={handleSave}
        className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E6E3DC]">
          <div>
            <h2 className="font-display text-xl font-bold text-[#141517]">
              PTMS System &amp; Policy Settings
            </h2>
            <p className="text-xs text-slate-500">
              Configure portfolio rules across {draft.portfolioConfig.totalPortfolioBuildings}{' '}
              buildings and {draft.portfolioConfig.activeStatesCount} states
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onResetWorkspaceData}
              className="px-3.5 py-2 rounded-2xl bg-rose-50 hover:bg-rose-100 text-[#C2415E] text-xs font-bold border border-rose-200 cursor-pointer"
            >
              Reset Demo Data
            </button>
            <button
              type="button"
              onClick={() => {
                onResetSystemSettings();
                setDraft(systemSettings);
              }}
              className="px-3.5 py-2 rounded-2xl bg-[#F6F5F1] hover:bg-[#E6E3DC]/60 text-[#141517] text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Policy
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-2xl bg-[#141517] hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" /> Save System Settings
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-3">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-[#4338CA]" />
              <h3 className="font-extrabold text-[#141517]">Lease Expiry Alert Windows</h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                { key: 'days90', label: '90-Day Notice' },
                { key: 'days60', label: '60-Day Notice' },
                { key: 'days30', label: '30-Day Notice' }
              ].map((item) => {
                const key = item.key as 'days90' | 'days60' | 'days30';
                const active = draft.alertWindows[key];
                return (
                  <button
                    type="button"
                    key={key}
                    onClick={() =>
                      setDraft((prev) => ({
                        ...prev,
                        alertWindows: { ...prev.alertWindows, [key]: !prev.alertWindows[key] }
                      }))
                    }
                    className={`px-3 py-1.5 rounded-xl font-bold border cursor-pointer ${
                      active
                        ? 'bg-[#4338CA] text-white border-[#4338CA]'
                        : 'bg-white text-slate-600 border-[#E6E3DC]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between pt-1">
              <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.alertWindows.customDaysEnabled}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      alertWindows: {
                        ...prev.alertWindows,
                        customDaysEnabled: e.target.checked
                      }
                    }))
                  }
                />
                Urgent Final Window (Days)
              </label>
              <input
                type="number"
                min="1"
                max="120"
                value={draft.alertWindows.customDaysValue}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    alertWindows: {
                      ...prev.alertWindows,
                      customDaysValue: Number(e.target.value)
                    }
                  }))
                }
                className="w-20 bg-white rounded-xl px-2.5 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
              />
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-3">
            <div className="flex items-center gap-2">
              <CreditCard className="w-4 h-4 text-[#1D6F72]" />
              <h3 className="font-extrabold text-[#141517]">
                Maintenance &amp; Sewage Accrual Rules
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Default 2-Bed Rate ($/mo)
                </label>
                <input
                  type="number"
                  min="0"
                  value={draft.maintenanceRules.default2BedRate}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      maintenanceRules: {
                        ...prev.maintenanceRules,
                        default2BedRate: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Default 3-Bed Rate ($/mo)
                </label>
                <input
                  type="number"
                  min="0"
                  value={draft.maintenanceRules.default3BedRate}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      maintenanceRules: {
                        ...prev.maintenanceRules,
                        default3BedRate: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Monthly Billing Day (1–28)
                </label>
                <input
                  type="number"
                  min="1"
                  max="28"
                  value={draft.maintenanceRules.billingDayOfMonth}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      maintenanceRules: {
                        ...prev.maintenanceRules,
                        billingDayOfMonth: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Grace Period (Days)
                </label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={draft.maintenanceRules.gracePeriodDays}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      maintenanceRules: {
                        ...prev.maintenanceRules,
                        gracePeriodDays: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
                />
              </div>
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-3">
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-[#BE185D]" />
              <h3 className="font-extrabold text-[#141517]">
                Condition Photo Cycle &amp; Uploads
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Inspection Cycle
                </label>
                <select
                  value={draft.photoInspectionRules.cycleMonths}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      photoInspectionRules: {
                        ...prev.photoInspectionRules,
                        cycleMonths: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-bold"
                >
                  <option value={6}>Every 6 Months (Standard)</option>
                  <option value={3}>Every 3 Months (Quarterly)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Max Photo Size (MB)
                </label>
                <input
                  type="number"
                  min="1"
                  max="25"
                  value={draft.photoInspectionRules.maxFileSizeMB}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      photoInspectionRules: {
                        ...prev.photoInspectionRules,
                        maxFileSizeMB: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.photoInspectionRules.requireAllRoomsBeforeComplete}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    photoInspectionRules: {
                      ...prev.photoInspectionRules,
                      requireAllRoomsBeforeComplete: e.target.checked
                    }
                  }))
                }
              />
              Require all 5 rooms for inspection cycle completion
            </label>
          </div>

          <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] space-y-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#1D6F72]" />
              <h3 className="font-extrabold text-[#141517]">
                100-Yr Leasehold &amp; Sublet Governance
              </h3>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Statutory Term (Yrs)
                </label>
                <input
                  type="number"
                  min="50"
                  max="150"
                  value={draft.portfolioConfig.statutoryLeaseTermYears}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      portfolioConfig: {
                        ...prev.portfolioConfig,
                        statutoryLeaseTermYears: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Portfolio States
                </label>
                <input
                  type="number"
                  min="1"
                  max="36"
                  value={draft.portfolioConfig.activeStatesCount}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      portfolioConfig: {
                        ...prev.portfolioConfig,
                        activeStatesCount: Number(e.target.value)
                      }
                    }))
                  }
                  className="w-full bg-white rounded-xl px-3 py-1.5 border border-[#E6E3DC] font-mono-num font-bold"
                />
              </div>
            </div>
            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.portfolioConfig.requireManagerApprovalForSublet}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    portfolioConfig: {
                      ...prev.portfolioConfig,
                      requireManagerApprovalForSublet: e.target.checked
                    }
                  }))
                }
              />
              Require Manager approval before activating 100-year owner relocation sublets
            </label>
          </div>
        </div>
      </form>

      {/* Live Audit Trail */}
      <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#4338CA]" />
            <h3 className="text-sm font-extrabold text-[#141517]">
              System Audit Log (Live Activity Trail)
            </h3>
          </div>
          <span className="font-mono-num text-[11px] font-semibold px-2.5 py-1 rounded-full bg-[#F6F5F1] border border-[#E6E3DC] text-slate-600">
            {auditLogs.length} Events
          </span>
        </div>

        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
          {auditLogs.map((log) => (
            <div
              key={log.id}
              className="p-3 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-white text-[#4338CA] border border-[#E6E3DC] mr-2">
                  {log.category}
                </span>
                <span className="font-semibold text-[#141517]">{log.action}</span>
                <p className="text-[11px] text-slate-500 mt-0.5">By: {log.actor}</p>
              </div>
              <span className="font-mono-num text-[11px] text-slate-400">{log.timestamp}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
