import { useState, type ChangeEvent } from 'react';
import {
  Camera,
  CheckCircle2,
  CreditCard,
  FileText,
  MapPin,
  Receipt,
  ShieldCheck,
  Upload,
  UserCheck,
  X
} from 'lucide-react';
import type {
  InboxMessage,
  Officer,
  PaymentReceipt,
  PropertyBuilding,
  Role,
  SystemSettings,
  UnitRecord
} from '../../types/ptms';
import { formatCurrency, getOccupancyBadgeMeta } from '../../utils/formatters';

interface UnitDossierDrawerProps {
  unit: UnitRecord | null;
  property?: PropertyBuilding;
  officer?: Officer;
  activeRole: Role;
  receipts: PaymentReceipt[];
  messages: InboxMessage[];
  systemSettings: SystemSettings;
  onClose: () => void;
  onApproveSublet: (unitId: string) => void;
  onRejectSublet: (unitId: string) => void;
  onOpenPayment: (unit: UnitRecord, chargeType: string, amount: number) => void;
  onOpenSubletModal: (unitId: string) => void;
  onOpenReceipt: (receipt: PaymentReceipt) => void;
  onUploadRoomPhoto: (
    unitId: string,
    roomId: string,
    note?: string,
    photoPreviewUrl?: string
  ) => void;
  onFileSizeWarning: (maxMB: number) => void;
}

export function UnitDossierDrawer({
  unit,
  property,
  officer,
  activeRole,
  receipts,
  messages,
  systemSettings,
  onClose,
  onApproveSublet,
  onRejectSublet,
  onOpenPayment,
  onOpenSubletModal,
  onOpenReceipt,
  onUploadRoomPhoto,
  onFileSizeWarning
}: UnitDossierDrawerProps) {
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const [roomNote, setRoomNote] = useState('');

  if (!unit) return null;

  const badge = getOccupancyBadgeMeta(unit.occupancyMode);
  const unitReceipts = receipts.filter((r) => r.unitId === unit.id);
  const unitMessages = messages.filter((m) => m.unitId === unit.id);
  const uploadedCount = unit.rooms.filter((r) => r.status === 'Uploaded').length;
  const maxMB = systemSettings.photoInspectionRules.maxFileSizeMB;

  const handleFileChange = (roomId: string, e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > maxMB * 1024 * 1024) {
      onFileSizeWarning(maxMB);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      onUploadRoomPhoto(
        unit.id,
        roomId,
        roomNote || `Photo attached (${file.name})`,
        typeof reader.result === 'string' ? reader.result : undefined
      );
      setSelectedRoomId(null);
      setRoomNote('');
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end no-print">
      <div
        className="fixed inset-0 bg-[#141517]/40 backdrop-blur-xs"
        onClick={onClose}
      />

      <div
        role="dialog"
        aria-label={`Unit dossier for ${unit.unitNumber}`}
        className="relative z-10 w-full max-w-xl bg-white h-full shadow-2xl border-l border-[#E6E3DC] flex flex-col animate-slide-in-right"
      >
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E6E3DC] bg-[#F6F5F1]/60 flex items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-num text-xs font-bold px-2.5 py-0.5 rounded-lg bg-[#141517] text-white">
                {unit.unitNumber}
              </span>
              <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full ${badge.className}`}>
                {badge.label}
              </span>
            </div>
            <h2 className="font-display text-xl font-bold text-[#141517] mt-2">
              {unit.unitType} · {property?.name ?? 'Building'}
            </h2>
            <p className="text-xs text-slate-500 flex items-center gap-1.5 mt-0.5">
              <MapPin className="w-3.5 h-3.5 text-slate-400" />
              {property?.address} ({property?.state})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-2xl bg-white border border-[#E6E3DC] text-slate-500 hover:text-[#141517] cursor-pointer"
            aria-label="Close unit dossier"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Dual-Layer Tenure Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Layer 1 · Statutory Tenure
              </p>
              <p className="font-bold text-[#141517] mt-1">{unit.ownerName}</p>
              <p className="text-[11px] text-slate-600 mt-0.5">{unit.statutoryLeaseTerm}</p>
            </div>

            <div className="p-4 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC]">
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Layer 2 · Active Occupancy
              </p>
              <p className="font-bold text-[#141517] mt-1">{unit.tenantName}</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                {unit.leaseStart && unit.leaseEnd
                  ? `${unit.leaseStart} → ${unit.leaseEnd}`
                  : 'No active lease term'}
              </p>
            </div>
          </div>

          {/* Pending Sublet Governance Banner */}
          {unit.subletApprovalStatus === 'Pending Approval' && (
            <div className="p-4 rounded-2xl bg-indigo-50 border border-[#4338CA]/25 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <ShieldCheck className="w-4 h-4 text-[#4338CA] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-bold text-[#3B33A6]">
                    Relocation Sublet Awaiting Manager Approval
                  </p>
                  <p className="text-[#4338CA]/80 mt-0.5">
                    Proposed sub-tenant: {unit.tenantName}
                  </p>
                </div>
              </div>
              {activeRole === 'manager' && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onRejectSublet(unit.id)}
                    className="px-3 py-1.5 rounded-xl bg-white border border-rose-200 text-[#C2415E] text-xs font-bold hover:bg-rose-50 cursor-pointer"
                  >
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => onApproveSublet(unit.id)}
                    className="px-3 py-1.5 rounded-xl bg-[#4338CA] text-white text-xs font-bold hover:bg-[#3730A3] cursor-pointer"
                  >
                    Approve Sublet
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Building Staff Assignment */}
          <div className="p-3.5 rounded-2xl bg-white border border-[#E6E3DC] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5">
              <UserCheck className="w-4 h-4 text-[#1D6F72]" />
              <span>
                Tenancy Officer: <strong>{officer?.name ?? 'Unassigned'}</strong> · Caretaker:{' '}
                <strong>{property?.caretaker ?? 'N/A'}</strong>
              </span>
            </div>
            {activeRole !== 'tenant' && (
              <button
                type="button"
                onClick={() => onOpenSubletModal(unit.id)}
                className="text-xs font-bold text-[#4338CA] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> Update Lease / Sublet
              </button>
            )}
          </div>

          {/* Split Financial Ledger */}
          <div className="p-4 rounded-2xl border border-[#E6E3DC] bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <CreditCard className="w-3.5 h-3.5" /> Split Billing Ledger
              </h3>
              <span className="font-mono-num text-[11px] text-slate-500">
                Deposit Held: {formatCurrency(unit.depositHeld)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC]/80 flex flex-col justify-between">
                <div>
                  <p className="text-[11px] text-slate-500">
                    Rent Cycle ({unit.rentCycleMonths || 12} Months)
                  </p>
                  <p className="font-mono-num text-lg font-bold text-[#141517] mt-0.5">
                    {formatCurrency(unit.rentDue)}{' '}
                    <span className="text-[11px] font-normal text-slate-500">due</span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Paid: {formatCurrency(unit.rentPaid)} / {formatCurrency(unit.annualRent)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenPayment(unit, 'Yearly Rent Cycle', unit.rentDue > 0 ? unit.rentDue : 500)
                  }
                  className="mt-3 w-full py-2 rounded-xl bg-[#141517] text-white font-bold hover:bg-slate-800 cursor-pointer"
                >
                  {unit.rentDue > 0 ? `Settle Rent (${formatCurrency(unit.rentDue)})` : 'Record Rent'}
                </button>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC]/80 flex flex-col justify-between">
                <div>
                  <p className="text-[11px] text-slate-500">
                    Monthly Maint. &amp; Sewage (${unit.monthlyMaintRate}/mo)
                  </p>
                  <p className="font-mono-num text-lg font-bold text-[#1D6F72] mt-0.5">
                    {formatCurrency(unit.maintDue)}{' '}
                    <span className="text-[11px] font-normal text-slate-500">
                      ({unit.maintMonthsAccrued} mo)
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Total Paid: {formatCurrency(unit.maintPaid)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onOpenPayment(
                      unit,
                      'Monthly Maint. & Sewage',
                      unit.maintDue > 0 ? unit.maintDue : unit.monthlyMaintRate
                    )
                  }
                  className="mt-3 w-full py-2 rounded-xl bg-[#1D6F72] text-white font-bold hover:bg-[#16595B] cursor-pointer"
                >
                  {unit.maintDue > 0
                    ? `Settle Maint. (${formatCurrency(unit.maintDue)})`
                    : 'Prepay Maint.'}
                </button>
              </div>
            </div>
          </div>

          {/* 6-Monthly Room Condition Inspection */}
          <div className="p-4 rounded-2xl border border-[#E6E3DC] bg-white space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Camera className="w-3.5 h-3.5" />{' '}
                  {systemSettings.photoInspectionRules.cycleMonths}-Monthly Room Condition Photos
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Cycle due {unit.conditionCycleDue} · {uploadedCount}/{unit.rooms.length} rooms verified
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {unit.rooms.map((room) => {
                const done = room.status === 'Uploaded';
                const isEditing = selectedRoomId === room.id;

                return (
                  <div
                    key={room.id}
                    className={`p-3 rounded-2xl border text-xs transition ${
                      done
                        ? 'bg-emerald-50/60 border-emerald-200'
                        : 'bg-amber-50/70 border-amber-200'
                    }`}
                  >
                    {room.photoPreviewUrl && (
                      <img
                        src={room.photoPreviewUrl}
                        alt={room.name}
                        className="w-full h-16 object-cover rounded-xl mb-2 border border-white"
                      />
                    )}
                    <div className="flex items-center justify-between gap-1">
                      <p className="font-bold text-[#141517]">{room.name}</p>
                      {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5 truncate">{room.note}</p>

                    {!done && !isEditing && (
                      <button
                        type="button"
                        onClick={() => setSelectedRoomId(room.id)}
                        className="mt-2 w-full py-1.5 rounded-xl bg-white border border-amber-300 text-amber-900 text-[11px] font-bold hover:bg-amber-100 cursor-pointer"
                      >
                        Log / Upload Photo
                      </button>
                    )}

                    {isEditing && (
                      <div className="mt-2 space-y-1.5">
                        <input
                          type="text"
                          value={roomNote}
                          onChange={(e) => setRoomNote(e.target.value)}
                          placeholder="Condition note..."
                          className="w-full bg-white rounded-lg px-2 py-1 text-[11px] border border-[#E6E3DC]"
                        />
                        <label className="w-full py-1.5 px-2 rounded-lg bg-[#4338CA] text-white text-[10px] font-bold flex items-center justify-center gap-1 cursor-pointer hover:bg-[#3730A3]">
                          <Upload className="w-3 h-3" /> Attach Image (≤{maxMB}MB)
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => handleFileChange(room.id, e)}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => {
                            onUploadRoomPhoto(unit.id, room.id, roomNote || 'Verified condition');
                            setSelectedRoomId(null);
                            setRoomNote('');
                          }}
                          className="w-full py-1 rounded-lg bg-[#141517] text-white text-[10px] font-bold cursor-pointer"
                        >
                          Quick Verify Now
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Unit Receipts */}
          {unitReceipts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Unit Receipts ({unitReceipts.length})
              </h3>
              {unitReceipts.map((rec) => (
                <div
                  key={rec.id}
                  className="p-3 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] flex items-center justify-between text-xs"
                >
                  <div>
                    <p className="font-mono-num font-bold text-[#141517]">
                      {rec.receiptNo} · {formatCurrency(rec.amount)}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      {rec.chargeType} · {rec.date}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(rec)}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-[#E6E3DC] text-[#4338CA] font-bold flex items-center gap-1 hover:bg-slate-50 cursor-pointer"
                  >
                    <Receipt className="w-3.5 h-3.5" /> View
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Unit Messages */}
          {unitMessages.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Recent Unit Notes ({unitMessages.length})
              </h3>
              {unitMessages.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-2xl bg-[#F6F5F1] border border-[#E6E3DC] text-xs"
                >
                  <div className="flex justify-between">
                    <span className="font-bold text-[#141517]">{m.senderName}</span>
                    <span className="text-[10px] text-slate-400">{m.timestamp}</span>
                  </div>
                  <p className="text-slate-600 mt-1">{m.text}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
