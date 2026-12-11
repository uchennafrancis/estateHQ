import { Building2, KeyRound, UserRound } from 'lucide-react';
import { COMPANY_RENTAL, type Lease, type Role, type Unit } from '../api/types';
import { expiryLabel } from '../lib/format';
import { Badge, type Tone } from './ui';

export const ROLE_LABELS: Record<Role, string> = {
  manager: 'Property Manager',
  officer: 'Tenancy Officer',
  owner: '100-Year Owner',
  tenant_lease: 'Yearly Tenant',
  tenant_sublet: 'Sublet Tenant'
};

export const isStaffRole = (role: Role): boolean => role === 'manager' || role === 'officer';

/** Both tenure layers, side by side: who holds the 100-year lease, and who lives there now. */
export function TenureBadges({ unit }: { unit: Unit }) {
  const isCompany = unit.tenure_category === COMPANY_RENTAL;
  return (
    <div className="flex flex-wrap gap-1.5">
      {isCompany ? (
        <Badge>
          <Building2 size={13} aria-hidden /> Company rental
        </Badge>
      ) : (
        <Badge tone="owner">
          <KeyRound size={13} aria-hidden /> Owner: {unit.owner?.full_name ?? '100-year lease'}
        </Badge>
      )}
      {unit.active_lease ? (
        <Badge tone={isCompany ? 'brand' : 'officer'}>
          <UserRound size={13} aria-hidden />
          {isCompany ? 'Yearly tenant' : 'Active sublet'}: {unit.active_lease.tenant.full_name}
        </Badge>
      ) : unit.occupancy_status === 'Vacant' ? (
        <Badge tone="warn">Vacant</Badge>
      ) : (
        <Badge tone="good">Owner living here</Badge>
      )}
    </div>
  );
}

export function expiryTone(days: number): Tone {
  if (days <= 0) return 'bad';
  if (days <= 30) return 'warn';
  return days <= 90 ? 'brand' : 'neutral';
}

export function ExpiryBadge({ lease }: { lease: Lease }) {
  if (lease.status !== 'Active') return <Badge>{lease.status}</Badge>;
  return <Badge tone={expiryTone(lease.days_to_expiry)}>{expiryLabel(lease.days_to_expiry)}</Badge>;
}
