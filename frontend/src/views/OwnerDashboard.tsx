import { Contact, ShieldCheck } from 'lucide-react';
import { usePortfolio } from '../api/hooks';
import type { Property, Unit, User } from '../api/types';
import { TenureBadges } from '../components/domain';
import { TwoBalances, UnitLinks } from '../components/UnitSummary';
import { Card, Empty, PageHead, Ready } from '../components/ui';
import { formatDate, plural } from '../lib/format';

const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

function LongLease({ start, end }: { start: string; end: string }) {
  const [from, to, now] = [Date.parse(start), Date.parse(end), Date.now()];
  const yearsLeft = Math.max(0, Math.floor((to - now) / YEAR_MS));
  const usedShare = Math.min(100, Math.max(1, ((now - from) / (to - from)) * 100));
  return (
    <div className="rounded-2xl bg-owner-wash p-4 text-owner-deep">
      <p className="flex items-center gap-2 text-sm font-bold">
        <ShieldCheck size={17} aria-hidden /> Your 100-year lease: {plural(yearsLeft, 'year')} left
      </p>
      <div aria-hidden className="my-2.5 h-2 overflow-hidden rounded-full bg-white">
        <div className="h-full rounded-full bg-chart-amber" style={{ width: `${usedShare}%` }} />
      </div>
      <p className="text-[13px]">
        {formatDate(start)} to {formatDate(end)}
      </p>
    </div>
  );
}

function OwnedUnit({ unit, property }: { unit: Unit; property: Property }) {
  return (
    <Card>
      <div className="grid gap-6 xl:grid-cols-2">
        <div className="space-y-4">
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight">{unit.unit_number}</h2>
            <p className="text-sm text-body">
              {property.name}, {property.address}
            </p>
          </div>
          <TenureBadges unit={unit} />
          {unit.statutory_lease_start && unit.statutory_lease_end && (
            <LongLease start={unit.statutory_lease_start} end={unit.statutory_lease_end} />
          )}
        </div>
        <div className="space-y-4">
          <TwoBalances unit={unit} isOwner />
          <p className="flex items-start gap-3 rounded-2xl bg-officer-wash p-4 text-sm text-officer-deep">
            <Contact size={19} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              Your tenancy officer is <b>{property.officer?.full_name ?? 'not assigned yet'}</b>. The caretaker is{' '}
              <b>{property.caretaker_name}</b>.
            </span>
          </p>
          <UnitLinks unit={unit} hidePhotos={unit.active_lease !== null} />
        </div>
      </div>
    </Card>
  );
}

export function OwnerDashboard({ user }: { user: User }) {
  const portfolio = usePortfolio();
  const count = portfolio.data?.kpis.total_units;
  return (
    <>
      <PageHead title={`Welcome, ${user.full_name}`} note={count ? `${plural(count, 'unit')} on a 100-year lease` : undefined} />
      <Ready query={portfolio}>
        {({ properties }) =>
          properties.length === 0 ? (
            <Empty title="No unit is linked to your account yet">Ask the estate office to link your unit to {user.email}.</Empty>
          ) : (
            properties.flatMap((property) =>
              property.units.map((unit) => <OwnedUnit key={unit.id} unit={unit} property={property} />)
            )
          )
        }
      </Ready>
    </>
  );
}
