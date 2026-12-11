export type Role = 'manager' | 'officer' | 'owner' | 'tenant_lease' | 'tenant_sublet';
export const STATES = ['Lagos', 'FCT Abuja', 'Rivers', 'Oyo', 'Enugu'] as const;
export const COMPANY_RENTAL = 'Company Yearly Rental';
export const OWNER_OCCUPIED = '100-Yr Owner (Owner-Occ.)';
export const OWNER_SUBLET = '100-Yr Owner (Sublet)';
export const MAINTENANCE = 'Maint. & Sewage';
export const METHODS = ['Bank Transfer', 'Card / Portal', 'Cash Office'] as const;

export interface Preferences {
  email_receipts: boolean;
  email_alerts: boolean;
}

export interface User {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
  verified: boolean;
  has_password: boolean;
  preferences: Preferences;
  created_at: string;
}

export interface Session {
  user: User;
  email_enabled: boolean;
}

export interface Person {
  id: string;
  full_name: string;
}

export interface Invite {
  emailed: boolean;
  link: string | null;
}

export interface ImportProblem {
  row: number;
  message: string;
}

export interface ImportInvite extends Invite {
  full_name: string;
  email: string;
}

export interface ImportResult {
  saved: boolean;
  buildings: { code: string; name: string; is_new: boolean; units: number }[];
  new_owners: number;
  errors: ImportProblem[];
  invites: ImportInvite[];
}

export interface Lease {
  id: string;
  unit_id: string;
  unit_number: string;
  property_id: string;
  property_code: string;
  property_name: string;
  state: string;
  tenant: Person;
  tenant_email: string | null;
  tenant_phone: string | null;
  owner_name: string | null;
  lease_mode: string;
  rent_cycle_months: number;
  rent_total_due: number;
  rent_paid: number;
  rent_balance: number;
  deposit_held: number;
  lease_start: string;
  lease_end: string;
  paid_until: string;
  days_to_expiry: number;
  status: 'Active' | 'Ended' | 'Renewed';
}

export interface Unit {
  id: string;
  property_id: string;
  unit_number: string;
  unit_type: string;
  tenure_category: string;
  owner: Person | null;
  statutory_lease_start: string | null;
  statutory_lease_end: string | null;
  occupancy_status: 'Occupied' | 'Vacant';
  monthly_maint_fee: number;
  unpaid_maint_months: number;
  maint_arrears: number;
  active_lease: Lease | null;
}

export interface Property {
  id: string;
  code: string;
  name: string;
  state: string;
  address: string;
  caretaker_name: string;
  officer: Person | null;
  units: Unit[];
}

export interface Kpis {
  total_properties: number;
  total_units: number;
  occupied_units: number;
  occupancy_rate: number;
  rent_owed_total: number;
  maint_arrears_total: number;
  direct_yearly_units: number;
  sublet_units: number;
  owner_occupied_units: number;
  expired: number;
  expiring_today: number;
  expiring_30d: number;
  expiring_60d: number;
  expiring_90d: number;
}

export interface Portfolio {
  properties: Property[];
  kpis: Kpis;
}

export interface Receipt {
  receipt_no: string;
  unit_id: string;
  unit_number: string;
  property_name: string;
  payer_name: string;
  recorded_by: string;
  category: string;
  amount: number;
  payment_method: string;
  status: 'Verified' | 'Voided';
  void_reason: string | null;
  paid_at: string;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface MonthTotal {
  month: string;
  rent: number;
  maintenance: number;
}

export interface Room {
  id: string;
  room_name: string;
  uploaded: boolean;
  uploaded_at: string | null;
  due_on: string | null;
  overdue: boolean;
  inspector_note: string | null;
  photo_url: string | null;
  previous_inspections: number;
}

export interface PhotoChecklist {
  unit_id: string;
  rooms: Room[];
}

export interface Thread {
  unit_id: string;
  participants: { name: string; role: string }[];
  messages: {
    id: string;
    sender_name: string;
    sender_role: string;
    is_mine: boolean;
    body: string;
    created_at: string;
  }[];
}

export interface ThreadSummary {
  unit_id: string;
  unit_number: string;
  property_name: string;
  last_sender: string;
  last_message: string;
  last_at: string;
}

export interface Alert {
  kind: 'lease' | 'statutory' | 'maintenance' | 'photos';
  window: 'overdue' | 'today' | '30' | '60' | '90';
  unit_id: string;
  unit_number: string;
  property_name: string;
  state: string;
  person: string | null;
  message: string;
  due_date: string | null;
  amount: number | null;
}

export interface AuditEntry {
  id: string;
  actor_label: string;
  action: string;
  created_at: string;
}
