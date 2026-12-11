import { useState } from 'react';
import { useLeases } from '../api/hooks';
import type { Lease, User } from '../api/types';
import { ExpiryBadge, isStaffRole } from '../components/domain';
import { useModal } from '../components/forms/modals';
import { StateFilter, useFilters } from '../components/StateFilter';
import { Badge, Button, Card, Check, Empty, Facts, PageHead, Ready } from '../components/ui';
import { filterLeases } from '../lib/filter';
import { formatDate, formatMoney, plural } from '../lib/format';

const PAGE_SIZE = 30;

function LeaseActions({ lease }: { lease: Lease }) {
  const open = useModal();
  if (lease.status !== 'Active') {
    return lease.rent_balance > 0 ? (
      <Button small onClick={() => open({ kind: 'old-rent', lease })} aria-label={`Log payment from ${lease.tenant.full_name}`}>
        Log payment
      </Button>
    ) : null;
  }
  return (
    <div className="flex gap-1">
      <Button small onClick={() => open({ kind: 'renew', lease })} aria-label={`Renew lease for ${lease.tenant.full_name}`}>
        Renew
      </Button>
      <Button small variant="quiet" onClick={() => open({ kind: 'end', lease })} aria-label={`End lease for ${lease.tenant.full_name}`}>
        End
      </Button>
    </div>
  );
}

function LeaseRow({ lease, isStaff }: { lease: Lease; isStaff: boolean }) {
  const owes = lease.rent_balance > 0;
  return (
    <li className="grid gap-x-6 gap-y-3 py-4 first:pt-0 last:pb-0 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1.1fr)_minmax(0,1fr)_auto] md:items-center">
      <div>
        <p className="font-bold">{lease.tenant.full_name}</p>
        <p className="mb-1.5 text-[13px] text-body">
          {lease.unit_number}, {lease.property_name}, {lease.state}
        </p>
        {isStaff && (
          <Facts className="mb-1.5 text-[13px] text-body" items={[lease.tenant_email, lease.tenant_phone]} />
        )}
        {lease.owner_name ? <Badge tone="owner">Sublet under {lease.owner_name}</Badge> : <Badge>Direct yearly rental</Badge>}
      </div>
      <div>
        <p className="mb-1.5 text-sm font-semibold">
          {formatDate(lease.lease_start)} to {formatDate(lease.lease_end)}
        </p>
        <ExpiryBadge lease={lease} />
      </div>
      <div className="tnum text-[13px] text-body">
        <p className={`text-sm font-bold ${owes ? 'text-bad' : 'text-good'}`}>
          {owes ? `${formatMoney(lease.rent_balance)} rent owed` : 'Rent fully paid'}
        </p>
        <p>
          {formatMoney(lease.rent_total_due)} for the term, {lease.rent_cycle_months}-month cycle.{' '}
          <span className="whitespace-nowrap">Deposit {formatMoney(lease.deposit_held)}</span>
        </p>
      </div>
      {isStaff && <LeaseActions lease={lease} />}
    </li>
  );
}

function LeaseList({ leases, isStaff }: { leases: Lease[]; isStaff: boolean }) {
  const [shown, setShown] = useState(PAGE_SIZE);
  if (leases.length === 0) return <Empty title="No leases to show" />;
  return (
    <>
      <ul className="divide-y divide-line">
        {leases.slice(0, shown).map((lease) => (
          <LeaseRow key={lease.id} lease={lease} isStaff={isStaff} />
        ))}
      </ul>
      {leases.length > shown && (
        <Button className="mt-5 w-full" onClick={() => setShown(shown + PAGE_SIZE)}>
          Show more leases
        </Button>
      )}
    </>
  );
}

export function Leases({ user }: { user: User }) {
  const isStaff = isStaffRole(user.role);
  const [hasEnded, setHasEnded] = useState(!isStaff);
  const leases = useLeases(hasEnded);
  const { q, state } = useFilters();
  const open = useModal();
  return (
    <>
      <PageHead title="Leases & sublets" note="The soonest to end come first.">
        {isStaff && (
          <Button variant="dark" onClick={() => open({ kind: 'lease' })}>
            Register a lease
          </Button>
        )}
      </PageHead>
      {isStaff && <StateFilter />}
      <Ready query={leases}>
        {(rows) => {
          const found = filterLeases(rows, q, state);
          const toggle = (
            <Check label="Include ended leases" checked={hasEnded} onChange={(event) => setHasEnded(event.target.checked)} />
          );
          return (
            <Card title={plural(found.length, 'lease')} aside={toggle}>
              <LeaseList leases={found} isStaff={isStaff} />
            </Card>
          );
        }}
      </Ready>
    </>
  );
}
