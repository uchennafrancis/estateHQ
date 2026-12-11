import type {
  AuditLogEntry,
  InboxMessage,
  Officer,
  PaymentReceipt,
  PropertyBuilding,
  SystemSettings,
  UnitRecord,
  UserAccount
} from '../types/ptms';

export const INITIAL_OFFICERS: Officer[] = [
  { id: 'off-1', name: 'A. Bello', email: 'a.bello@ptms-estates.ng', state: 'Lagos' },
  { id: 'off-2', name: 'K. Musa', email: 'k.musa@ptms-estates.ng', state: 'Abuja' },
  { id: 'off-3', name: 'C. Eze', email: 'c.eze@ptms-estates.ng', state: 'Rivers' },
  { id: 'off-4', name: 'T. Adeyemi', email: 't.adeyemi@ptms-estates.ng', state: 'Oyo' },
  { id: 'off-5', name: 'N. Okonkwo', email: 'n.okonkwo@ptms-estates.ng', state: 'Enugu' }
];

export const INITIAL_PROPERTIES: PropertyBuilding[] = [
  {
    id: 'prop-1',
    code: 'LAG-01',
    name: 'Sunrise Heights',
    state: 'Lagos',
    address: '14 Admiralty Way, Lekki Phase 1, Lagos',
    officerId: 'off-1',
    caretaker: 'Ahmed Suleiman',
    totalBuildingsInState: 14
  },
  {
    id: 'prop-2',
    code: 'ABJ-01',
    name: 'Cedar Court',
    state: 'Abuja',
    address: '28 Nile Street, Maitama, Abuja',
    officerId: 'off-2',
    caretaker: 'Musa Danjuma',
    totalBuildingsInState: 12
  },
  {
    id: 'prop-3',
    code: 'RIV-01',
    name: 'Palm Grove Towers',
    state: 'Rivers',
    address: '7 Peter Odili Road, Port Harcourt',
    officerId: 'off-1',
    caretaker: 'Chidi Nwachukwu',
    totalBuildingsInState: 9
  },
  {
    id: 'prop-4',
    code: 'OYO-01',
    name: 'Heritage Villas',
    state: 'Oyo',
    address: '19 Ring Road, Jericho GRA, Ibadan',
    officerId: 'off-4',
    caretaker: 'Femi Ogunleye',
    totalBuildingsInState: 8
  },
  {
    id: 'prop-5',
    code: 'ENU-01',
    name: 'Coal City Towers',
    state: 'Enugu',
    address: '5 Independence Layout, Enugu',
    officerId: 'off-5',
    caretaker: 'Emeka Ugwu',
    totalBuildingsInState: 7
  }
];

export const INITIAL_UNITS: UnitRecord[] = [
  {
    id: 'unit-101',
    propertyId: 'prop-1',
    unitNumber: 'Unit A-04',
    unitType: '3-Bedroom Apt',
    tenureCategory: '100Yr_Owner',
    ownerName: 'Dr. S. Okafor',
    ownerId: 'own-1',
    statutoryLeaseTerm: '2018 – 2118 (100-Yr Statutory)',
    statutoryRenewalEligible: true,
    occupancyMode: '100Yr_Sublet',
    subletApprovalStatus: 'Approved',
    tenantName: 'Leslie Alexander',
    tenantId: 'ten-1',
    leaseStart: '2026-01-01',
    leaseEnd: '2026-12-31',
    daysToExpiry: 29,
    rentCycleMonths: 12,
    annualRent: 4800,
    rentPaid: 4800,
    rentDue: 0,
    depositHeld: 1000,
    monthlyMaintRate: 45,
    maintMonthsAccrued: 1,
    maintDue: 45,
    maintPaid: 495,
    conditionCycleDue: '2026-12-15',
    rooms: [
      { id: 'r1', name: 'Bedroom 1', status: 'Uploaded', uploadedAt: '2026-11-28', note: 'Walls & AC intact' },
      { id: 'r2', name: 'Bedroom 2', status: 'Uploaded', uploadedAt: '2026-11-28', note: 'Wardrobe clean' },
      { id: 'r3', name: 'Living Room', status: 'Uploaded', uploadedAt: '2026-11-29', note: 'Balcony verified' },
      { id: 'r4', name: 'Kitchen', status: 'Pending', uploadedAt: null, note: 'Awaiting 6-mo photo' },
      { id: 'r5', name: 'Bathrooms', status: 'Pending', uploadedAt: null, note: 'Awaiting 6-mo photo' }
    ]
  },
  {
    id: 'unit-102',
    propertyId: 'prop-1',
    unitNumber: 'Unit C-09',
    unitType: '2-Bedroom Apt',
    tenureCategory: 'Company_Rental',
    ownerName: 'PTMS Estates (Company Owned)',
    ownerId: null,
    statutoryLeaseTerm: 'Company Freehold Asset',
    statutoryRenewalEligible: false,
    occupancyMode: 'Direct_Yearly',
    subletApprovalStatus: 'N/A',
    tenantName: 'Kathryn Murphy',
    tenantId: 'ten-2',
    leaseStart: '2026-03-01',
    leaseEnd: '2027-02-28',
    daysToExpiry: 88,
    rentCycleMonths: 12,
    annualRent: 3600,
    rentPaid: 3000,
    rentDue: 600,
    depositHeld: 800,
    monthlyMaintRate: 40,
    maintMonthsAccrued: 2,
    maintDue: 80,
    maintPaid: 320,
    conditionCycleDue: '2026-12-20',
    rooms: [
      { id: 'r1', name: 'Bedroom 1', status: 'Uploaded', uploadedAt: '2026-11-15', note: 'Good condition' },
      { id: 'r2', name: 'Bedroom 2', status: 'Uploaded', uploadedAt: '2026-11-15', note: 'Good condition' },
      { id: 'r3', name: 'Living Room', status: 'Pending', uploadedAt: null, note: 'Pending upload' },
      { id: 'r4', name: 'Kitchen', status: 'Pending', uploadedAt: null, note: 'Pending upload' },
      { id: 'r5', name: 'Bathrooms', status: 'Uploaded', uploadedAt: '2026-11-16', note: 'Plumbing checked' }
    ]
  },
  {
    id: 'unit-103',
    propertyId: 'prop-1',
    unitNumber: 'Unit B-14',
    unitType: '3-Bedroom Apt',
    tenureCategory: '100Yr_Owner',
    ownerName: 'Chief R. Balogun',
    ownerId: 'own-2',
    statutoryLeaseTerm: '2015 – 2115 (100-Yr Statutory)',
    statutoryRenewalEligible: true,
    occupancyMode: '100Yr_Sublet',
    subletApprovalStatus: 'Pending Approval',
    tenantName: 'Jacob Jones',
    tenantId: 'ten-3',
    leaseStart: '2025-12-10',
    leaseEnd: '2026-12-09',
    daysToExpiry: 7,
    rentCycleMonths: 6,
    annualRent: 4600,
    rentPaid: 3150,
    rentDue: 1450,
    depositHeld: 950,
    monthlyMaintRate: 45,
    maintMonthsAccrued: 3,
    maintDue: 135,
    maintPaid: 405,
    conditionCycleDue: '2026-12-05',
    rooms: [
      { id: 'r1', name: 'Bedroom 1', status: 'Pending', uploadedAt: null, note: 'Overdue' },
      { id: 'r2', name: 'Bedroom 2', status: 'Pending', uploadedAt: null, note: 'Overdue' },
      { id: 'r3', name: 'Living Room', status: 'Pending', uploadedAt: null, note: 'Overdue' },
      { id: 'r4', name: 'Kitchen', status: 'Pending', uploadedAt: null, note: 'Overdue' },
      { id: 'r5', name: 'Bathrooms', status: 'Pending', uploadedAt: null, note: 'Overdue' }
    ]
  },
  {
    id: 'unit-201',
    propertyId: 'prop-2',
    unitNumber: 'Unit B-02',
    unitType: '2-Bedroom Apt',
    tenureCategory: '100Yr_Owner',
    ownerName: 'Dr. S. Okafor',
    ownerId: 'own-1',
    statutoryLeaseTerm: '2020 – 2120 (100-Yr Statutory)',
    statutoryRenewalEligible: true,
    occupancyMode: '100Yr_Owner_Occ',
    subletApprovalStatus: 'N/A',
    tenantName: 'Dr. S. Okafor (Owner-Occupied)',
    tenantId: null,
    leaseStart: '2020-05-01',
    leaseEnd: '2120-04-30',
    daysToExpiry: 34118,
    rentCycleMonths: 0,
    annualRent: 0,
    rentPaid: 0,
    rentDue: 0,
    depositHeld: 0,
    monthlyMaintRate: 45,
    maintMonthsAccrued: 2,
    maintDue: 90,
    maintPaid: 450,
    conditionCycleDue: '2027-02-01',
    rooms: [
      { id: 'r1', name: 'Bedroom 1', status: 'Uploaded', uploadedAt: '2026-09-10', note: 'Owner self-log' },
      { id: 'r2', name: 'Bedroom 2', status: 'Uploaded', uploadedAt: '2026-09-10', note: 'Owner self-log' },
      { id: 'r3', name: 'Living Room', status: 'Uploaded', uploadedAt: '2026-09-10', note: 'Owner self-log' },
      { id: 'r4', name: 'Kitchen', status: 'Uploaded', uploadedAt: '2026-09-10', note: 'Owner self-log' },
      { id: 'r5', name: 'Bathrooms', status: 'Uploaded', uploadedAt: '2026-09-10', note: 'Owner self-log' }
    ]
  },
  {
    id: 'unit-301',
    propertyId: 'prop-3',
    unitNumber: 'Unit D-05',
    unitType: '3-Bedroom Apt',
    tenureCategory: 'Company_Rental',
    ownerName: 'PTMS Estates (Company Owned)',
    ownerId: null,
    statutoryLeaseTerm: 'Company Freehold Asset',
    statutoryRenewalEligible: false,
    occupancyMode: 'Vacant',
    subletApprovalStatus: 'N/A',
    tenantName: 'Vacant — Ready for Lease',
    tenantId: null,
    leaseStart: null,
    leaseEnd: null,
    daysToExpiry: null,
    rentCycleMonths: 12,
    annualRent: 4200,
    rentPaid: 0,
    rentDue: 0,
    depositHeld: 0,
    monthlyMaintRate: 40,
    maintMonthsAccrued: 0,
    maintDue: 0,
    maintPaid: 0,
    conditionCycleDue: '2027-03-01',
    rooms: [
      { id: 'r1', name: 'Bedroom 1', status: 'Uploaded', uploadedAt: '2026-11-01', note: 'Move-out cleared' },
      { id: 'r2', name: 'Bedroom 2', status: 'Uploaded', uploadedAt: '2026-11-01', note: 'Repainted' },
      { id: 'r3', name: 'Living Room', status: 'Uploaded', uploadedAt: '2026-11-01', note: 'Cleaned' },
      { id: 'r4', name: 'Kitchen', status: 'Uploaded', uploadedAt: '2026-11-01', note: 'Tested' },
      { id: 'r5', name: 'Bathrooms', status: 'Uploaded', uploadedAt: '2026-11-01', note: 'Sanitized' }
    ]
  },
  {
    id: 'unit-401',
    propertyId: 'prop-4',
    unitNumber: 'Unit E-01',
    unitType: '2-Bedroom Apt',
    tenureCategory: 'Company_Rental',
    ownerName: 'PTMS Estates (Company Owned)',
    ownerId: null,
    statutoryLeaseTerm: 'Company Freehold Asset',
    statutoryRenewalEligible: false,
    occupancyMode: 'Direct_Yearly',
    subletApprovalStatus: 'N/A',
    tenantName: 'Olumide Bakare',
    tenantId: 'ten-4',
    leaseStart: '2026-04-01',
    leaseEnd: '2027-03-31',
    daysToExpiry: 119,
    rentCycleMonths: 12,
    annualRent: 3400,
    rentPaid: 3400,
    rentDue: 0,
    depositHeld: 750,
    monthlyMaintRate: 40,
    maintMonthsAccrued: 1,
    maintDue: 40,
    maintPaid: 320,
    conditionCycleDue: '2027-01-15',
    rooms: [
      { id: 'r1', name: 'Bedroom 1', status: 'Uploaded', uploadedAt: '2026-10-12', note: 'Clean interior' },
      { id: 'r2', name: 'Bedroom 2', status: 'Uploaded', uploadedAt: '2026-10-12', note: 'Windows serviced' },
      { id: 'r3', name: 'Living Room', status: 'Uploaded', uploadedAt: '2026-10-12', note: 'Good condition' },
      { id: 'r4', name: 'Kitchen', status: 'Uploaded', uploadedAt: '2026-10-12', note: 'Cabinetry solid' },
      { id: 'r5', name: 'Bathrooms', status: 'Pending', uploadedAt: null, note: 'Awaiting shower tile snap' }
    ]
  },
  {
    id: 'unit-501',
    propertyId: 'prop-5',
    unitNumber: 'Unit F-03',
    unitType: '3-Bedroom Apt',
    tenureCategory: '100Yr_Owner',
    ownerName: 'Engr. P. Nwosu',
    ownerId: 'own-3',
    statutoryLeaseTerm: '2019 – 2119 (100-Yr Statutory)',
    statutoryRenewalEligible: true,
    occupancyMode: '100Yr_Sublet',
    subletApprovalStatus: 'Approved',
    tenantName: 'Adaeze Chukwu',
    tenantId: 'ten-5',
    leaseStart: '2026-02-01',
    leaseEnd: '2027-01-31',
    daysToExpiry: 60,
    rentCycleMonths: 12,
    annualRent: 4100,
    rentPaid: 4100,
    rentDue: 0,
    depositHeld: 850,
    monthlyMaintRate: 45,
    maintMonthsAccrued: 0,
    maintDue: 0,
    maintPaid: 495,
    conditionCycleDue: '2027-01-10',
    rooms: [
      { id: 'r1', name: 'Bedroom 1', status: 'Uploaded', uploadedAt: '2026-11-20', note: 'Verified' },
      { id: 'r2', name: 'Bedroom 2', status: 'Uploaded', uploadedAt: '2026-11-20', note: 'Verified' },
      { id: 'r3', name: 'Living Room', status: 'Uploaded', uploadedAt: '2026-11-20', note: 'Verified' },
      { id: 'r4', name: 'Kitchen', status: 'Uploaded', uploadedAt: '2026-11-20', note: 'Verified' },
      { id: 'r5', name: 'Bathrooms', status: 'Uploaded', uploadedAt: '2026-11-20', note: 'Verified' }
    ]
  }
];

export const INITIAL_RECEIPTS: PaymentReceipt[] = [
  {
    id: 'rec-1',
    receiptNo: 'PTMS-2026-0151',
    unitId: 'unit-101',
    unitNumber: 'Unit A-04',
    propertyName: 'Sunrise Heights (Lagos)',
    payerName: 'Leslie Alexander',
    chargeType: 'Rent Cycle (12 Months)',
    amount: 4800,
    date: '2026-01-04',
    recordedBy: 'A. Bello (Officer)',
    status: 'Verified'
  },
  {
    id: 'rec-2',
    receiptNo: 'PTMS-2026-0184',
    unitId: 'unit-101',
    unitNumber: 'Unit A-04',
    propertyName: 'Sunrise Heights (Lagos)',
    payerName: 'Leslie Alexander',
    chargeType: 'Monthly Maint. & Sewage (11 Mos)',
    amount: 495,
    date: '2026-11-02',
    recordedBy: 'A. Bello (Officer)',
    status: 'Verified'
  },
  {
    id: 'rec-3',
    receiptNo: 'PTMS-2026-0192',
    unitId: 'unit-102',
    unitNumber: 'Unit C-09',
    propertyName: 'Sunrise Heights (Lagos)',
    payerName: 'Kathryn Murphy',
    chargeType: 'Yearly Rent (Partial Installment)',
    amount: 3000,
    date: '2026-03-03',
    recordedBy: 'A. Bello (Officer)',
    status: 'Verified'
  },
  {
    id: 'rec-4',
    receiptNo: 'PTMS-2026-0205',
    unitId: 'unit-201',
    unitNumber: 'Unit B-02',
    propertyName: 'Cedar Court (Abuja)',
    payerName: 'Dr. S. Okafor',
    chargeType: 'Building Maint. & Sewage (10 Mos)',
    amount: 450,
    date: '2026-10-12',
    recordedBy: 'K. Musa (Officer)',
    status: 'Verified'
  },
  {
    id: 'rec-5',
    receiptNo: 'PTMS-2026-0218',
    unitId: 'unit-401',
    unitNumber: 'Unit E-01',
    propertyName: 'Heritage Villas (Oyo)',
    payerName: 'Olumide Bakare',
    chargeType: 'Yearly Rent Cycle',
    amount: 3400,
    date: '2026-04-02',
    recordedBy: 'T. Adeyemi (Officer)',
    status: 'Verified'
  },
  {
    id: 'rec-6',
    receiptNo: 'PTMS-2026-0224',
    unitId: 'unit-501',
    unitNumber: 'Unit F-03',
    propertyName: 'Coal City Towers (Enugu)',
    payerName: 'Adaeze Chukwu',
    chargeType: 'Yearly Rent Cycle',
    amount: 4100,
    date: '2026-02-05',
    recordedBy: 'N. Okonkwo (Officer)',
    status: 'Verified'
  }
];

export const INITIAL_MESSAGES: InboxMessage[] = [
  {
    id: 'msg-1',
    unitId: 'unit-101',
    propertyId: 'prop-1',
    senderRole: 'Manager',
    senderName: 'Uchenna F. Nwokporo (Manager)',
    type: 'Building Notice',
    text: 'Scheduled water tank & sewage line servicing at Sunrise Heights this Saturday 9:00 AM – 12:00 PM.',
    timestamp: '2026-11-30 09:15'
  },
  {
    id: 'msg-2',
    unitId: 'unit-101',
    propertyId: 'prop-1',
    senderRole: 'Tenant',
    senderName: 'Leslie Alexander (Unit A-04)',
    type: 'Inbox Message',
    text: 'Good morning office, I uploaded Bedroom 1, Bedroom 2, and Living Room photos for the 6-month check. Kitchen & Bathrooms follow today.',
    timestamp: '2026-12-01 14:22'
  },
  {
    id: 'msg-3',
    unitId: 'unit-101',
    propertyId: 'prop-1',
    senderRole: 'Tenancy Officer',
    senderName: 'A. Bello (Officer)',
    type: 'Inbox Reply',
    text: 'Received with thanks Leslie! Caretaker Ahmed is scheduled for tomorrow at 10:00 AM.',
    timestamp: '2026-12-01 15:05'
  },
  {
    id: 'msg-4',
    unitId: 'unit-102',
    propertyId: 'prop-1',
    senderRole: 'Tenant',
    senderName: 'Kathryn Murphy (Unit C-09)',
    type: 'Inbox Message',
    text: 'Hello Officer Bello, I plan to settle my remaining $600 rent balance and 2 months maintenance fee on Monday.',
    timestamp: '2026-12-02 08:40'
  }
];

export const INITIAL_SYSTEM_SETTINGS: SystemSettings = {
  alertWindows: {
    days90: true,
    days60: true,
    days30: true,
    customDaysEnabled: false,
    customDaysValue: 14
  },
  maintenanceRules: {
    billingDayOfMonth: 1,
    gracePeriodDays: 7,
    default2BedRate: 40,
    default3BedRate: 45,
    autoAccrueMonthlyArrears: true
  },
  photoInspectionRules: {
    cycleMonths: 6,
    maxFileSizeMB: 5,
    requireAllRoomsBeforeComplete: true,
    overdueReminderDaysBefore: 10
  },
  portfolioConfig: {
    activeStatesCount: 5,
    totalPortfolioBuildings: 50,
    requireManagerApprovalForSublet: true,
    statutoryLeaseTermYears: 100
  }
};

export const INITIAL_AUDIT_LOGS: AuditLogEntry[] = [
  {
    id: 'aud-1',
    timestamp: '2026-12-02 06:15',
    actor: 'Uchenna F. Nwokporo (Manager)',
    category: 'Officer Assignment',
    action: 'Confirmed A. Bello as Tenancy Officer for Sunrise Heights (Lagos)'
  },
  {
    id: 'aud-2',
    timestamp: '2026-12-01 15:05',
    actor: 'A. Bello (Tenancy Officer)',
    category: 'Inbox & Caretaker',
    action: 'Dispatched caretaker inspection for Unit A-04 (Leslie Alexander)'
  },
  {
    id: 'aud-3',
    timestamp: '2026-11-30 09:15',
    actor: 'Uchenna F. Nwokporo (Manager)',
    category: 'Building Notice',
    action: 'Published water tank & sewage servicing notice to Sunrise Heights'
  }
];

export const INITIAL_USER_ACCOUNTS: UserAccount[] = [
  {
    id: 'acct-manager',
    role: 'manager',
    name: 'Uchenna F. Nwokporo',
    email: 'u.nwokporo@ptms-estates.ng',
    phone: '+234 803 555 0101',
    roleTitle: 'Manager',
    badgeLabel: 'Property Manager / Admin',
    initials: 'UN',
    avatarBg: 'bg-[#4338CA]',
    prefs: {
      emailAlerts: true,
      smsDigest: false,
      defaultState: 'All States'
    }
  },
  {
    id: 'acct-officer',
    role: 'officer',
    officerId: 'off-1',
    name: 'A. Bello',
    email: 'a.bello@ptms-estates.ng',
    phone: '+234 803 555 0144',
    roleTitle: 'Tenancy Officer',
    badgeLabel: 'Assigned Buildings Officer',
    initials: 'AB',
    avatarBg: 'bg-[#1D6F72]',
    prefs: {
      defaultPropertyId: 'prop-1',
      notifyOnPaymentLogged: true,
      notifyOnInboxReply: true,
      autoFillMaintRate: true
    }
  },
  {
    id: 'acct-owner',
    role: 'owner',
    ownerId: 'own-1',
    name: 'Dr. S. Okafor',
    email: 's.okafor@medconsult.ng',
    phone: '+234 802 555 0188',
    roleTitle: '100-Yr Unit Owner',
    badgeLabel: 'Statutory Leaseholder',
    initials: 'SO',
    avatarBg: 'bg-[#9D174D]',
    prefs: {
      statutoryRenewalAlerts: true,
      subletStatusAlerts: true,
      maintArrearsAlerts: true,
      preferredContactChannel: 'Email + Portal'
    }
  },
  {
    id: 'acct-tenant-sublet',
    role: 'tenant',
    tenantId: 'ten-1',
    unitId: 'unit-101',
    name: 'Leslie Alexander',
    email: 'leslie.alex@gmail.com',
    phone: '+234 809 555 0122',
    roleTitle: 'Tenant (Sublet)',
    badgeLabel: 'Unit A-04 Occupant',
    initials: 'LA',
    avatarBg: 'bg-emerald-700',
    prefs: {
      photoReminderAlerts: true,
      leaseExpiryAlerts: true,
      inboxReplyAlerts: true,
      preferredContactChannel: 'Portal Inbox'
    }
  },
  {
    id: 'acct-tenant-direct',
    role: 'tenant',
    tenantId: 'ten-2',
    unitId: 'unit-102',
    name: 'Kathryn Murphy',
    email: 'k.murphy@designhub.ng',
    phone: '+234 805 555 0177',
    roleTitle: 'Tenant (Direct)',
    badgeLabel: 'Unit C-09 Occupant',
    initials: 'KM',
    avatarBg: 'bg-sky-700',
    prefs: {
      photoReminderAlerts: true,
      leaseExpiryAlerts: true,
      inboxReplyAlerts: true,
      preferredContactChannel: 'Email + Portal'
    }
  }
];
