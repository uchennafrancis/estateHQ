import { Camera, MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Unit } from '../api/types';
import { formatMoney, plural } from '../lib/format';

/** Rent and maintenance are owed separately, so they are never shown as one total. */
export function TwoBalances({ unit, isOwner = false }: { unit: Unit; isOwner?: boolean }) {
  const lease = unit.active_lease;
  const months = `${plural(unit.unpaid_maint_months, 'month')} at ${formatMoney(unit.monthly_maint_fee)}`;
  const balances = [
    {
      label: isOwner ? 'Rent owed by your tenant' : 'Rent owed',
      owed: lease?.rent_balance ?? 0,
      detail: `of ${formatMoney(lease?.rent_total_due ?? 0)}`
    },
    { label: 'Maintenance & sewage', owed: unit.maint_arrears, detail: months }
  ];
  return (
    <dl className="grid grid-cols-2 gap-3">
      {balances.map((balance) => (
        <div key={balance.label} className="rounded-2xl bg-well p-4">
          <dt className="text-[13px] text-body">{balance.label}</dt>
          <dd className="tnum mt-1 text-2xl font-extrabold tracking-tight">{formatMoney(balance.owed)}</dd>
          <dd className="text-xs text-body">{balance.owed === 0 ? 'Nothing due' : balance.detail}</dd>
        </div>
      ))}
    </dl>
  );
}

const LINK =
  'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 ring-line ring-inset hover:bg-well';

export function UnitLinks({ unit, hidePhotos = false }: { unit: Unit; hidePhotos?: boolean }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Link to={`/inbox?unit=${unit.id}`} className={LINK}>
        <MessageSquare size={16} aria-hidden /> Message the office
      </Link>
      {!hidePhotos && (
        <Link to={`/photos?unit=${unit.id}`} className={LINK}>
          <Camera size={16} aria-hidden /> Condition photos
        </Link>
      )}
    </div>
  );
}
