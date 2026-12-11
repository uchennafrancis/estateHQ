export type Role = 'manager' | 'officer' | 'owner' | 'tenant';

export type NavSection =
  | 'overview'
  | 'properties'
  | 'tenants'
  | 'leasing'
  | 'maintenance'
  | 'payments'
  | 'inbox'
  | 'settings';

export type TenureCategory = '100Yr_Owner' | 'Company_Rental';

export type OccupancyMode =
  | '100Yr_Sublet'
  | 'Direct_Yearly'
  | '100Yr_Owner_Occ'
  | 'Vacant';

export type SubletApprovalStatus = 'Approved' | 'Pending Approval' | 'Rejected' | 'N/A';

export type RoomStatus = 'Uploaded' | 'Pending';

export type PortfolioState = 'All States' | 'Lagos' | 'Abuja' | 'Rivers' | 'Oyo' | 'Enugu';

export type TenureFilter = 'All Tenures' | '100-Yr Leaseholds' | 'Company Rentals';

export type ChartRange = 'Last 30 days' | 'Last 6 months' | 'Last 1 Year';

export interface Officer {
  id: string;
  name: string;
  email: string;
  state: Exclude<PortfolioState, 'All States'>;
}

export interface PropertyBuilding {
  id: string;
  code: string;
  name: string;
  state: Exclude<PortfolioState, 'All States'>;
  address: string;
  officerId: string;
  caretaker: string;
  totalBuildingsInState: number;
}

export interface RoomInspection {
  id: string;
  name: string;
  status: RoomStatus;
  uploadedAt: string | null;
  note: string;
  photoPreviewUrl?: string;
}

export interface UnitRecord {
  id: string;
  propertyId: string;
  unitNumber: string;
  unitType: string;
  tenureCategory: TenureCategory;
  ownerName: string;
  ownerId: string | null;
  statutoryLeaseTerm: string;
  statutoryRenewalEligible: boolean;
  occupancyMode: OccupancyMode;
  subletApprovalStatus: SubletApprovalStatus;
  tenantName: string;
  tenantId: string | null;
  leaseStart: string | null;
  leaseEnd: string | null;
  daysToExpiry: number | null;
  rentCycleMonths: number;
  annualRent: number;
  rentPaid: number;
  rentDue: number;
  depositHeld: number;
  monthlyMaintRate: number;
  maintMonthsAccrued: number;
  maintDue: number;
  maintPaid: number;
  conditionCycleDue: string;
  rooms: RoomInspection[];
}

export interface PaymentReceipt {
  id: string;
  receiptNo: string;
  unitId: string;
  unitNumber: string;
  propertyName: string;
  payerName: string;
  chargeType: string;
  amount: number;
  date: string;
  recordedBy: string;
  status: 'Verified' | 'Pending';
}

export interface InboxMessage {
  id: string;
  unitId: string;
  propertyId: string;
  senderRole: string;
  senderName: string;
  type: 'Building Notice' | 'Inbox Message' | 'Inbox Reply';
  text: string;
  timestamp: string;
}

export interface SystemSettings {
  alertWindows: {
    days90: boolean;
    days60: boolean;
    days30: boolean;
    customDaysEnabled: boolean;
    customDaysValue: number;
  };
  maintenanceRules: {
    billingDayOfMonth: number;
    gracePeriodDays: number;
    default2BedRate: number;
    default3BedRate: number;
    autoAccrueMonthlyArrears: boolean;
  };
  photoInspectionRules: {
    cycleMonths: number;
    maxFileSizeMB: number;
    requireAllRoomsBeforeComplete: boolean;
    overdueReminderDaysBefore: number;
  };
  portfolioConfig: {
    activeStatesCount: number;
    totalPortfolioBuildings: number;
    requireManagerApprovalForSublet: boolean;
    statutoryLeaseTermYears: number;
  };
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  category: string;
  action: string;
}

export interface AccountPreferences {
  emailAlerts?: boolean;
  smsDigest?: boolean;
  defaultState?: PortfolioState;
  defaultPropertyId?: string;
  notifyOnPaymentLogged?: boolean;
  notifyOnInboxReply?: boolean;
  autoFillMaintRate?: boolean;
  statutoryRenewalAlerts?: boolean;
  subletStatusAlerts?: boolean;
  maintArrearsAlerts?: boolean;
  photoReminderAlerts?: boolean;
  leaseExpiryAlerts?: boolean;
  inboxReplyAlerts?: boolean;
  preferredContactChannel?: string;
}

export interface UserAccount {
  id: string;
  role: Role;
  officerId?: string;
  ownerId?: string;
  tenantId?: string;
  unitId?: string;
  name: string;
  email: string;
  phone: string;
  roleTitle: string;
  badgeLabel: string;
  initials: string;
  avatarBg: string;
  prefs: AccountPreferences;
}

export interface ToastMessage {
  id: string;
  title: string;
  detail: string;
  tone?: 'success' | 'info' | 'warning';
}
