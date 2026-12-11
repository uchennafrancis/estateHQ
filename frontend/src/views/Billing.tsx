import { useState } from 'react';
import { useLeases, usePortfolio, useReceipts } from '../api/hooks';
import type { Lease, Property, Unit, User } from '../api/types';
import { isStaffRole } from '../components/domain';
import { useModal } from '../components/forms/modals';
import { ReceiptList } from '../components/ReceiptList';
import { TwoBalances } from '../components/UnitSummary';
import { Button, Card, Empty, PageHead, Ready } from '../components/ui';
import { formatMoney, plural } from '../lib/format';

const PAGE_SIZE = 25;
const MAX_RECEIPTS = 100;
const DEBTORS_SHOWN = 8;

interface Debtor {
  unit: Unit;
  property: Property;
  rent: number;
  maintenance: number;
}

const debtorsIn = (properties: Property[]): Debtor[] =>
  properties
    .flatMap((property) =>
      property.units.map((unit) => ({
        unit,
        property,
        rent: unit.active_lease?.rent_balance ?? 0,
        maintenance: unit.maint_arrears
      }))
    )
    .filter((debtor) => debtor.rent + debtor.maintenance > 0)
    .sort((a, b) => b.rent + b.maintenance - a.rent - a.maintenance);

function DebtorRow({ unit, property, rent, maintenance }: Debtor) {
  const open = useModal();
  const payer = unit.active_lease?.tenant.full_name ?? unit.owner?.full_name ?? 'Nobody assigned';
  const balances = [
    { label: 'Rent', amount: rent },
    { label: 'Maintenance', amount: maintenance }
  ];
  return (
    <li className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-44 flex-1">
        <p className="text-sm font-bold">{payer}</p>
        <p className="text-[13px] text-body">
          {unit.unit_number}, {property.name}
        </p>
      </div>
      <dl className="tnum flex gap-6 text-[13px] text-body max-sm:w-full sm:text-right">
        {balances.map(({ label, amount }) => (
          <div key={label} className="min-w-20">
            <dt>{label}</dt>
            <dd className={`text-base font-extrabold ${amount > 0 ? 'text-bad' : 'text-muted'}`}>{formatMoney(amount)}</dd>
          </div>
        ))}
      </dl>
      <Button small onClick={() => open({ kind: 'payment', unitId: unit.id })} aria-label={`Log payment from ${payer}`}>
        Log payment
      </Button>
    </li>
  );
}

function Debtors({ properties }: { properties: Property[] }) {
  const [isAll, setIsAll] = useState(false);
  const debtors = debtorsIn(properties);
  if (debtors.length === 0) return <Empty title="Every balance is settled" />;
  return (
    <>
      <ul className="divide-y divide-line">
        {debtors.slice(0, isAll ? undefined : DEBTORS_SHOWN).map((debtor) => (
          <DebtorRow key={debtor.unit.id} {...debtor} />
        ))}
      </ul>
      {!isAll && debtors.length > DEBTORS_SHOWN && (
        <Button className="mt-4 w-full" onClick={() => setIsAll(true)}>
          Show all {debtors.length}
        </Button>
      )}
    </>
  );
}

const isOldDebt = (lease: Lease) => lease.status !== 'Active' && lease.rent_balance > 0;

/** Rent from finished leases. It belongs to the person who left, never to the unit's next tenant. */
function OldDebts() {
  const open = useModal();
  const debts = useLeases(true).data?.filter(isOldDebt) ?? [];
  if (debts.length === 0) return null;
  return (
    <Card title="Rent owed on earlier leases">
      <ul className="divide-y divide-line">
        {debts.map((lease) => (
          <li key={lease.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 py-3.5 first:pt-0 last:pb-0">
            <div className="min-w-44 flex-1">
              <p className="text-sm font-bold">{lease.tenant.full_name}</p>
              <p className="text-[13px] text-body">
                {lease.unit_number}, {lease.property_name}. Lease {lease.status.toLowerCase()}
              </p>
            </div>
            <b className="tnum text-bad">{formatMoney(lease.rent_balance)}</b>
            <Button small onClick={() => open({ kind: 'old-rent', lease })} aria-label={`Log payment from ${lease.tenant.full_name}`}>
              Log payment
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function MyBalances({ properties, isOwner }: { properties: Property[]; isOwner: boolean }) {
  if (properties.length === 0) return <Empty title="No unit is linked to your account yet" />;
  return (
    <div className="space-y-5">
      {properties.flatMap((property) =>
        property.units.map((unit) => (
          <div key={unit.id}>
            <p className="mb-2 text-sm font-semibold">
              {unit.unit_number}, {property.name}
            </p>
            <TwoBalances unit={unit} isOwner={isOwner} />
          </div>
        ))
      )}
    </div>
  );
}

function Receipts({ isManager }: { isManager: boolean }) {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const receipts = useReceipts(limit);
  const open = useModal();
  return (
    <Ready query={receipts}>
      {(page) => (
        <Card title="Official receipts" aside={<span className="text-[13px] text-body">{plural(page.total, 'receipt')}</span>}>
          <ReceiptList receipts={page.items} onVoid={isManager ? (receipt) => open({ kind: 'void', receipt }) : undefined} />
          {page.total > limit && limit < MAX_RECEIPTS && (
            <Button className="mt-5 w-full" onClick={() => setLimit(Math.min(MAX_RECEIPTS, limit + PAGE_SIZE))}>
              Show more receipts
            </Button>
          )}
          {page.total > limit && limit >= MAX_RECEIPTS && (
            <p className="mt-5 text-center text-[13px] text-body">Showing the latest {MAX_RECEIPTS} receipts.</p>
          )}
        </Card>
      )}
    </Ready>
  );
}

export function Billing({ user }: { user: User }) {
  const isStaff = isStaffRole(user.role);
  const portfolio = usePortfolio();
  const open = useModal();
  return (
    <>
      <PageHead title="Billing & receipts" note="Rent and maintenance are tracked and paid separately.">
        {isStaff && (
          <Button variant="dark" onClick={() => open({ kind: 'payment' })}>
            Log a payment
          </Button>
        )}
      </PageHead>
      <Card title={isStaff ? 'Who owes what' : 'What is owed'}>
        <Ready query={portfolio}>
          {({ properties }) => (isStaff ? <Debtors properties={properties} /> : <MyBalances properties={properties} isOwner={user.role === 'owner'} />)}
        </Ready>
      </Card>
      {isStaff && <OldDebts />}
      <Receipts isManager={user.role === 'manager'} />
    </>
  );
}
