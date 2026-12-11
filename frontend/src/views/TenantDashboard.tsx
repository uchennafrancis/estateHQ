import { CalendarDays, Contact } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLeases, usePortfolio, useReceipts } from '../api/hooks';
import type { Lease, Property, Unit, User } from '../api/types';
import { ReceiptList } from '../components/ReceiptList';
import { TwoBalances, UnitLinks } from '../components/UnitSummary';
import { Card, Empty, PageHead, Ready } from '../components/ui';
import { formatDate, formatMoney, plural } from '../lib/format';

const RECENT = 5;

interface HomeProps {
  unit: Unit;
  property: Property;
  lease: Lease;
}

function termText(lease: Lease): string {
  if (lease.days_to_expiry === 0) return 'Your lease ends today';
  if (lease.days_to_expiry < 0) return 'Your lease has ended';
  return `${plural(lease.days_to_expiry, 'day')} left on your lease`;
}

function TermCard({ unit, property, lease }: HomeProps) {
  return (
    <section className="flex flex-col justify-between gap-8 rounded-card bg-brand p-6 text-white shadow-card">
      <div>
        <h2 className="text-3xl leading-tight font-extrabold tracking-tight">{termText(lease)}</h2>
        <p className="mt-2 flex items-center gap-2 text-sm text-white/90">
          <CalendarDays size={16} aria-hidden /> {formatDate(lease.lease_start)} to {formatDate(lease.lease_end)}
        </p>
      </div>
      <p>
        <b className="block text-xl">{unit.unit_number}</b>
        <span className="text-sm text-white/90">
          {property.name}, {property.address}
        </span>
      </p>
    </section>
  );
}

function Home({ unit, property, lease }: HomeProps) {
  const paidShare = Math.min(100, (lease.rent_paid / lease.rent_total_due) * 100);
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
      <TermCard unit={unit} property={property} lease={lease} />
      <Card title="What you owe">
        <div className="space-y-4">
          <TwoBalances unit={unit} />
          <div>
            <div className="tnum flex flex-wrap justify-between gap-x-4 text-[13px] text-body">
              <span>{formatMoney(lease.rent_paid)} rent paid</span>
              <span>Covered up to {formatDate(lease.paid_until)}</span>
            </div>
            <div aria-hidden className="mt-2 h-2.5 overflow-hidden rounded-full bg-[#e7ebf3]">
              <div className="h-full rounded-full bg-brand" style={{ width: `${paidShare}%` }} />
            </div>
          </div>
          <p className="flex items-start gap-3 text-sm text-body">
            <Contact size={18} className="mt-0.5 shrink-0" aria-hidden />
            <span>
              To pay, contact <b className="text-ink">{property.officer?.full_name ?? 'the estate office'}</b>. Your receipt
              appears here once the payment is recorded. We hold a {formatMoney(lease.deposit_held)} deposit.
            </span>
          </p>
          <UnitLinks unit={unit} />
        </div>
      </Card>
    </div>
  );
}

const homesIn = (properties: Property[]): HomeProps[] =>
  properties.flatMap((property) =>
    property.units.flatMap((unit) => (unit.active_lease ? [{ property, unit, lease: unit.active_lease }] : []))
  );

function NoHome({ email }: { email: string }) {
  const hasHistory = (useLeases(true).data?.length ?? 0) > 0;
  if (!hasHistory) {
    return <Empty title="No lease is linked to your account yet">Ask the estate office to register your lease with {email}.</Empty>;
  }
  return (
    <Empty title="Your lease has ended">
      Your receipts are below. See{' '}
      <Link to="/leases" className="font-semibold text-brand-deep underline">
        your lease records
      </Link>{' '}
      for any balance.
    </Empty>
  );
}

export function TenantDashboard({ user }: { user: User }) {
  const portfolio = usePortfolio();
  const receipts = useReceipts(RECENT);
  return (
    <>
      <PageHead title={`Welcome, ${user.full_name}`} />
      <Ready query={portfolio}>
        {({ properties }) => {
          const homes = homesIn(properties);
          if (homes.length > 0) return homes.map((home) => <Home key={home.unit.id} {...home} />);
          return <NoHome email={user.email} />;
        }}
      </Ready>
      <Card title="Your latest receipts">
        <Ready query={receipts}>{(page) => <ReceiptList receipts={page.items} />}</Ready>
      </Card>
    </>
  );
}
