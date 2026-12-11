import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  INITIAL_AUDIT_LOGS,
  INITIAL_MESSAGES,
  INITIAL_OFFICERS,
  INITIAL_PROPERTIES,
  INITIAL_RECEIPTS,
  INITIAL_SYSTEM_SETTINGS,
  INITIAL_UNITS,
  INITIAL_USER_ACCOUNTS
} from '../data/seedData';
import type {
  AccountPreferences,
  AuditLogEntry,
  InboxMessage,
  Officer,
  PaymentReceipt,
  PropertyBuilding,
  SystemSettings,
  ToastMessage,
  UnitRecord,
  UserAccount
} from '../types/ptms';
import { computeDaysRemaining, formatDateToday, formatTimestampNow } from '../utils/formatters';

const STORAGE_KEY = 'prophq_ptms_workspace_v1';

interface PersistedWorkspace {
  accounts: UserAccount[];
  activeAccountId: string;
  properties: PropertyBuilding[];
  units: UnitRecord[];
  receipts: PaymentReceipt[];
  messages: InboxMessage[];
  systemSettings: SystemSettings;
  auditLogs: AuditLogEntry[];
}

function loadPersistedState(): PersistedWorkspace | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedWorkspace;
    if (!parsed.accounts || !parsed.units || !parsed.properties) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AddUnitPayload {
  propertyId: string;
  unitNumber: string;
  unitType: string;
  tenureCategory: '100Yr_Owner' | 'Company_Rental';
  ownerName: string;
  annualRent: number;
  monthlyMaintRate: number;
}

export interface AddBuildingPayload {
  name: string;
  code: string;
  state: 'Lagos' | 'Abuja' | 'Rivers' | 'Oyo' | 'Enugu';
  address: string;
  officerId: string;
  caretaker: string;
}

export interface RegisterSubletPayload {
  unitId: string;
  tenantName: string;
  leaseStart: string;
  leaseEnd: string;
  rentCycleMonths: number;
  annualRent: number;
  depositHeld: number;
}

export interface RecordPaymentPayload {
  unitId: string;
  chargeType: string;
  amount: number;
  payerName: string;
}

export function usePtmsStore() {
  const initial = useMemo(() => loadPersistedState(), []);

  const [isAuthenticated, setIsAuthenticated] = useState(true);
  const [officers] = useState<Officer[]>(INITIAL_OFFICERS);
  const [accounts, setAccounts] = useState<UserAccount[]>(
    initial?.accounts ?? INITIAL_USER_ACCOUNTS
  );
  const [activeAccountId, setActiveAccountId] = useState<string>(
    initial?.activeAccountId ?? 'acct-manager'
  );
  const [properties, setProperties] = useState<PropertyBuilding[]>(
    initial?.properties ?? INITIAL_PROPERTIES
  );
  const [units, setUnits] = useState<UnitRecord[]>(initial?.units ?? INITIAL_UNITS);
  const [receipts, setReceipts] = useState<PaymentReceipt[]>(
    initial?.receipts ?? INITIAL_RECEIPTS
  );
  const [messages, setMessages] = useState<InboxMessage[]>(
    initial?.messages ?? INITIAL_MESSAGES
  );
  const [systemSettings, setSystemSettings] = useState<SystemSettings>(
    initial?.systemSettings ?? INITIAL_SYSTEM_SETTINGS
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(
    initial?.auditLogs ?? INITIAL_AUDIT_LOGS
  );
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const activeAccount = useMemo(
    () => accounts.find((a) => a.id === activeAccountId) ?? accounts[0],
    [accounts, activeAccountId]
  );

  // Persist changes automatically
  useEffect(() => {
    try {
      const payload: PersistedWorkspace = {
        accounts,
        activeAccountId,
        properties,
        units,
        receipts,
        messages,
        systemSettings,
        auditLogs
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [accounts, activeAccountId, properties, units, receipts, messages, systemSettings, auditLogs]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (title: string, detail: string, tone: ToastMessage['tone'] = 'success') => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, title, detail, tone }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const appendAuditLog = useCallback(
    (category: string, action: string, customActor?: string) => {
      const entry: AuditLogEntry = {
        id: `aud-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        timestamp: formatTimestampNow(),
        actor: customActor ?? `${activeAccount.name} (${activeAccount.roleTitle})`,
        category,
        action
      };
      setAuditLogs((prev) => [entry, ...prev]);
    },
    [activeAccount]
  );

  const switchAccount = useCallback(
    (accountId: string) => {
      const target = accounts.find((a) => a.id === accountId) ?? accounts[0];
      setActiveAccountId(target.id);
      setIsAuthenticated(true);
      showToast(`Signed in as ${target.name}`, `Portal scoped to ${target.badgeLabel}.`, 'info');
      return target;
    },
    [accounts, showToast]
  );

  const signOut = useCallback(() => {
    setIsAuthenticated(false);
  }, []);

  const reassignOfficer = useCallback(
    (propertyId: string, newOfficerId: string) => {
      const prop = properties.find((p) => p.id === propertyId);
      const off = officers.find((o) => o.id === newOfficerId);
      setProperties((prev) =>
        prev.map((p) => (p.id === propertyId ? { ...p, officerId: newOfficerId } : p))
      );
      appendAuditLog(
        'Officer Assignment',
        `Assigned ${off?.name ?? newOfficerId} to ${prop?.name ?? propertyId} (${prop?.state ?? ''})`
      );
      showToast(
        'Officer Assignment Updated',
        `${off?.name ?? 'Officer'} is now assigned to ${prop?.name ?? 'building'} (${prop?.state ?? ''}).`
      );
    },
    [properties, officers, appendAuditLog, showToast]
  );

  const addBuilding = useCallback(
    (payload: AddBuildingPayload) => {
      const created: PropertyBuilding = {
        id: `prop-${Date.now()}`,
        code: payload.code.toUpperCase(),
        name: payload.name,
        state: payload.state,
        address: payload.address,
        officerId: payload.officerId,
        caretaker: payload.caretaker,
        totalBuildingsInState: 1
      };
      setProperties((prev) => [...prev, created]);
      appendAuditLog(
        'Property Registry',
        `Registered new building ${created.name} (${created.code}) in ${created.state}`
      );
      showToast('Building Registered', `${created.name} (${created.state}) added to portfolio.`);
      return created;
    },
    [appendAuditLog, showToast]
  );

  const addUnit = useCallback(
    (payload: AddUnitPayload) => {
      const is100Yr = payload.tenureCategory === '100Yr_Owner';
      const defaultMaint = payload.unitType.startsWith('3')
        ? systemSettings.maintenanceRules.default3BedRate
        : systemSettings.maintenanceRules.default2BedRate;
      const termYears = systemSettings.portfolioConfig.statutoryLeaseTermYears;

      const created: UnitRecord = {
        id: `unit-${Date.now()}`,
        propertyId: payload.propertyId,
        unitNumber: payload.unitNumber,
        unitType: payload.unitType,
        tenureCategory: payload.tenureCategory,
        ownerName: is100Yr ? payload.ownerName : 'PTMS Estates (Company Owned)',
        ownerId: is100Yr ? 'own-1' : null,
        statutoryLeaseTerm: is100Yr
          ? `2026 – ${2026 + termYears} (${termYears}-Yr Statutory)`
          : 'Company Freehold Asset',
        statutoryRenewalEligible: is100Yr,
        occupancyMode: is100Yr ? '100Yr_Owner_Occ' : 'Vacant',
        subletApprovalStatus: 'N/A',
        tenantName: is100Yr
          ? `${payload.ownerName} (Owner-Occupied)`
          : 'Vacant — Ready for Lease',
        tenantId: null,
        leaseStart: is100Yr ? '2026-12-01' : null,
        leaseEnd: is100Yr ? `${2026 + termYears}-11-30` : null,
        daysToExpiry: is100Yr ? termYears * 365 : null,
        rentCycleMonths: 12,
        annualRent: Number(payload.annualRent),
        rentPaid: 0,
        rentDue: 0,
        depositHeld: 0,
        monthlyMaintRate: Number(payload.monthlyMaintRate || defaultMaint),
        maintMonthsAccrued: 0,
        maintDue: 0,
        maintPaid: 0,
        conditionCycleDue: '2027-06-01',
        rooms: [
          { id: 'r1', name: 'Bedroom 1', status: 'Pending', uploadedAt: null, note: 'Initial check' },
          { id: 'r2', name: 'Bedroom 2', status: 'Pending', uploadedAt: null, note: 'Initial check' },
          { id: 'r3', name: 'Living Room', status: 'Pending', uploadedAt: null, note: 'Initial check' },
          { id: 'r4', name: 'Kitchen', status: 'Pending', uploadedAt: null, note: 'Initial check' },
          { id: 'r5', name: 'Bathrooms', status: 'Pending', uploadedAt: null, note: 'Initial check' }
        ]
      };

      setUnits((prev) => [created, ...prev]);
      appendAuditLog(
        'Property & Unit',
        `Registered ${created.unitNumber} (${created.unitType}, ${is100Yr ? '100-Yr Leasehold' : 'Company Rental'})`
      );
      showToast('Apartment Unit Added', `${created.unitNumber} registered in portfolio.`);
      return created;
    },
    [systemSettings, appendAuditLog, showToast]
  );

  const approveSublet = useCallback(
    (unitId: string) => {
      const target = units.find((u) => u.id === unitId);
      setUnits((prev) =>
        prev.map((u) => (u.id === unitId ? { ...u, subletApprovalStatus: 'Approved' } : u))
      );
      appendAuditLog(
        'Sublet Approval',
        `Approved 100-yr relocation sublet on ${target?.unitNumber ?? unitId} (${target?.tenantName ?? ''})`
      );
      showToast('Sublet Approved', 'Relocation sublet verified and active across Owner and Tenant portals.');
    },
    [units, appendAuditLog, showToast]
  );

  const rejectSublet = useCallback(
    (unitId: string, reason?: string) => {
      const target = units.find((u) => u.id === unitId);
      setUnits((prev) =>
        prev.map((u) => (u.id === unitId ? { ...u, subletApprovalStatus: 'Rejected' } : u))
      );
      appendAuditLog(
        'Sublet Review',
        `Declined sublet request on ${target?.unitNumber ?? unitId}${reason ? `: ${reason}` : ''}`
      );
      showToast('Sublet Declined', `Owner notified regarding ${target?.unitNumber ?? 'unit'}.`, 'warning');
    },
    [units, appendAuditLog, showToast]
  );

  const registerSubletOrLease = useCallback(
    (payload: RegisterSubletPayload): boolean => {
      if (new Date(payload.leaseEnd) <= new Date(payload.leaseStart)) {
        showToast('Invalid Lease Dates', 'Lease end date must be after start date.', 'warning');
        return false;
      }
      const targetUnit = units.find((u) => u.id === payload.unitId);
      const requiresApproval = systemSettings.portfolioConfig.requireManagerApprovalForSublet;
      const daysLeft = computeDaysRemaining(payload.leaseEnd) ?? 365;

      setUnits((prev) =>
        prev.map((u) => {
          if (u.id !== payload.unitId) return u;
          const is100Yr = u.tenureCategory === '100Yr_Owner';
          return {
            ...u,
            occupancyMode: is100Yr ? '100Yr_Sublet' : 'Direct_Yearly',
            subletApprovalStatus: is100Yr
              ? activeAccount.role === 'owner' && requiresApproval
                ? 'Pending Approval'
                : 'Approved'
              : 'N/A',
            tenantName: payload.tenantName,
            tenantId: u.tenantId ?? 'ten-1',
            leaseStart: payload.leaseStart,
            leaseEnd: payload.leaseEnd,
            daysToExpiry: daysLeft,
            rentCycleMonths: Number(payload.rentCycleMonths),
            annualRent: Number(payload.annualRent),
            rentPaid: Number(payload.annualRent),
            rentDue: 0,
            depositHeld: Number(payload.depositHeld)
          };
        })
      );

      appendAuditLog(
        'Lease & Sublet',
        `Registered ${targetUnit?.tenureCategory === '100Yr_Owner' ? 'relocation sublet' : 'yearly tenancy'} for ${payload.tenantName} on ${targetUnit?.unitNumber ?? payload.unitId}`
      );
      showToast(
        activeAccount.role === 'owner' && requiresApproval
          ? 'Relocation Sublet Submitted'
          : 'Lease / Sublet Registered',
        `Occupancy linked for ${payload.tenantName}.`
      );
      return true;
    },
    [units, systemSettings, activeAccount.role, appendAuditLog, showToast]
  );

  const recordPayment = useCallback(
    (payload: RecordPaymentPayload): PaymentReceipt | null => {
      const amt = Number(payload.amount);
      if (amt <= 0 || Number.isNaN(amt)) {
        showToast('Invalid Amount', 'Payment amount must be greater than $0.', 'warning');
        return null;
      }

      const targetUnit = units.find((u) => u.id === payload.unitId);
      const prop = properties.find((p) => p.id === targetUnit?.propertyId);
      const isMaint = payload.chargeType.toLowerCase().includes('maint');

      setUnits((prev) =>
        prev.map((u) => {
          if (u.id !== payload.unitId) return u;
          if (isMaint) {
            const newDue = Math.max(0, u.maintDue - amt);
            const monthsCleared = Math.floor(amt / (u.monthlyMaintRate || 45));
            return {
              ...u,
              maintDue: newDue,
              maintPaid: u.maintPaid + amt,
              maintMonthsAccrued: Math.max(0, u.maintMonthsAccrued - monthsCleared)
            };
          }
          return {
            ...u,
            rentDue: Math.max(0, u.rentDue - amt),
            rentPaid: u.rentPaid + amt
          };
        })
      );

      const nextSeq = 230 + receipts.length;
      const newRec: PaymentReceipt = {
        id: `rec-${Date.now()}`,
        receiptNo: `PTMS-2026-0${nextSeq}`,
        unitId: payload.unitId,
        unitNumber: targetUnit?.unitNumber ?? 'Unit',
        propertyName: `${prop?.name ?? 'Building'} (${prop?.state ?? ''})`,
        payerName: payload.payerName,
        chargeType: payload.chargeType,
        amount: amt,
        date: formatDateToday(),
        recordedBy: `${activeAccount.name} (${activeAccount.roleTitle})`,
        status: 'Verified'
      };

      setReceipts((prev) => [newRec, ...prev]);
      appendAuditLog(
        'Split Billing & Receipt',
        `Issued receipt ${newRec.receiptNo} ($${amt}) for ${payload.chargeType} on ${newRec.unitNumber}`
      );
      showToast('Payment Recorded', `Receipt ${newRec.receiptNo} ($${amt}) issued.`);
      return newRec;
    },
    [units, properties, receipts.length, activeAccount, appendAuditLog, showToast]
  );

  const uploadRoomPhoto = useCallback(
    (unitId: string, roomId: string, customNote?: string, photoPreviewUrl?: string) => {
      const targetUnit = units.find((u) => u.id === unitId);
      const targetRoom = targetUnit?.rooms.find((r) => r.id === roomId);

      setUnits((prev) =>
        prev.map((u) => {
          if (u.id !== unitId) return u;
          return {
            ...u,
            rooms: u.rooms.map((r) =>
              r.id === roomId
                ? {
                    ...r,
                    status: 'Uploaded',
                    uploadedAt: formatDateToday(),
                    note: customNote?.trim() || 'Verified condition photo',
                    photoPreviewUrl: photoPreviewUrl ?? r.photoPreviewUrl
                  }
                : r
            )
          };
        })
      );
      appendAuditLog(
        'Condition Photos',
        `Uploaded ${targetRoom?.name ?? 'room'} condition photo (≤${systemSettings.photoInspectionRules.maxFileSizeMB}MB) for ${targetUnit?.unitNumber ?? unitId}`
      );
      showToast('Condition Photo Logged', `${targetRoom?.name ?? 'Room'} inspection verified and saved.`);
    },
    [units, systemSettings.photoInspectionRules.maxFileSizeMB, appendAuditLog, showToast]
  );

  const sendMessage = useCallback(
    (
      text: string,
      options?: { unitId?: string; propertyId?: string; type?: InboxMessage['type'] }
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;
      const msg: InboxMessage = {
        id: `msg-${Date.now()}`,
        unitId: options?.unitId ?? 'unit-101',
        propertyId: options?.propertyId ?? 'prop-1',
        senderRole: activeAccount.roleTitle,
        senderName: `${activeAccount.name} (${activeAccount.roleTitle})`,
        type: options?.type ?? 'Inbox Message',
        text: trimmed,
        timestamp: formatTimestampNow()
      };
      setMessages((prev) => [...prev, msg]);
      appendAuditLog(
        msg.type === 'Building Notice' ? 'Building Notice' : 'Office Inbox',
        `${msg.type === 'Building Notice' ? 'Broadcasted notice' : 'Sent message'}: "${trimmed.slice(0, 48)}${trimmed.length > 48 ? '…' : ''}"`
      );
      showToast(
        msg.type === 'Building Notice' ? 'Building Notice Published' : 'Message Sent',
        'Delivered to authorized building stakeholders.'
      );
    },
    [activeAccount, appendAuditLog, showToast]
  );

  const saveSystemSettings = useCallback(
    (nextSettings: SystemSettings) => {
      setSystemSettings(nextSettings);
      const rate2 = Number(nextSettings.maintenanceRules.default2BedRate);
      const rate3 = Number(nextSettings.maintenanceRules.default3BedRate);
      setUnits((prev) =>
        prev.map((u) => ({
          ...u,
          monthlyMaintRate: u.unitType.startsWith('3') ? rate3 : rate2,
          conditionCycleDue:
            nextSettings.photoInspectionRules.cycleMonths === 3 ? '2027-03-02' : '2027-06-02'
        }))
      );
      appendAuditLog(
        'System Policy Settings',
        `Updated maint. rates ($${rate2} 2-bed / $${rate3} 3-bed) and ${nextSettings.photoInspectionRules.cycleMonths}-mo inspection cycle`
      );
      showToast('System Settings Saved', 'Policy rules and unit maintenance rates updated across PTMS.');
    },
    [appendAuditLog, showToast]
  );

  const resetSystemSettings = useCallback(() => {
    setSystemSettings(INITIAL_SYSTEM_SETTINGS);
    appendAuditLog('System Policy Settings', 'Reset policy configuration to baseline defaults');
    showToast('Settings Restored', 'System policy defaults restored.', 'info');
  }, [appendAuditLog, showToast]);

  const updateAccountProfile = useCallback(
    (name: string, email: string, phone: string, prefs: AccountPreferences) => {
      setAccounts((prev) =>
        prev.map((acc) =>
          acc.id === activeAccount.id
            ? { ...acc, name, email, phone, prefs: { ...prefs } }
            : acc
        )
      );
      appendAuditLog(
        'User Preferences',
        `Updated profile contact details and ${activeAccount.roleTitle} preferences`
      );
      showToast('Preferences Saved', `${activeAccount.roleTitle} profile updated.`);
    },
    [activeAccount, appendAuditLog, showToast]
  );

  const resetWorkspaceData = useCallback(() => {
    window.localStorage.removeItem(STORAGE_KEY);
    setAccounts(INITIAL_USER_ACCOUNTS);
    setActiveAccountId('acct-manager');
    setProperties(INITIAL_PROPERTIES);
    setUnits(INITIAL_UNITS);
    setReceipts(INITIAL_RECEIPTS);
    setMessages(INITIAL_MESSAGES);
    setSystemSettings(INITIAL_SYSTEM_SETTINGS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    showToast('Demo Workspace Reset', 'All records restored to initial 5-state portfolio.', 'info');
  }, [showToast]);

  return {
    isAuthenticated,
    setIsAuthenticated,
    officers,
    accounts,
    activeAccount,
    activeAccountId,
    properties,
    units,
    receipts,
    messages,
    systemSettings,
    auditLogs,
    toasts,
    dismissToast,
    showToast,
    switchAccount,
    signOut,
    reassignOfficer,
    addBuilding,
    addUnit,
    approveSublet,
    rejectSublet,
    registerSubletOrLease,
    recordPayment,
    uploadRoomPhoto,
    sendMessage,
    saveSystemSettings,
    resetSystemSettings,
    updateAccountProfile,
    resetWorkspaceData
  };
}
