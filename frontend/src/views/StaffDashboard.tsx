import { ArrowRight, CalendarClock, Droplets, Wallet, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useLeases, usePortfolio, useTrend } from '../api/hooks';
import { STATES, type Kpis, type Lease, type Property, type User } from '../api/types';
import { CollectionsChart } from '../components/charts/CollectionsChart';
import { TenureDonut } from '../components/charts/TenureDonut';
import { ExpiryBadge } from '../components/domain';
import { useModal } from '../components/forms/modals';
import { Avatar, Button, Card, Empty, PageHead, Ready } from '../components/ui';
import { formatDate, formatMoney, plural } from '../lib/format';

const QUEUE_LENGTH = 6;
const QUEUE_DAYS = 90;

interface BalanceProps {
  icon: LucideIcon;
  label: string;
  value: string;
  note: string;
}

function Balance({ icon: Icon, label, value, note }: BalanceProps) {
  return (
    <section className="flex flex-col justify-between gap-5 rounded-card bg-white p-5 shadow-card">
      <h2 className="flex items-center gap-2.5 text-sm font-semibold text-body">
        <span className="grid size-9 place-items-center rounded-full bg-well text-ink">
          <Icon size={17} aria-hidden />
        </span>
        {label}
      </h2>
      <div>
        <p className="tnum text-3xl font-extrabold tracking-tight">{value}</p>
        <p className="mt-1 text-[13px] text-body">{note}</p>
      </div>
    </section>
  );
}

function headline(lease: Lease): string {
  if (lease.days_to_expiry === 0) return 'Lease expires today';
  if (lease.days_to_expiry < 0) return `Lease ended ${plural(-lease.days_to_expiry, 'day')} ago`;
  return `Lease ends in ${plural(lease.days_to_expiry, 'day')}`;
}

/** The single most urgent lease gets the loudest card on the page. */
function NextExpiry({ lease }: { lease: Lease }) {
  const open = useModal();
  return (
    <section className="flex flex-col justify-between gap-5 rounded-card bg-brand p-5 text-white shadow-card">
      <div>
        <h2 className="text-2xl leading-tight font-bold tracking-tight">{headline(lease)}</h2>
        <p className="mt-1 text-sm text-white/90">
          {lease.unit_number}, {lease.property_name}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Avatar name={lease.tenant.full_name} className="bg-white text-brand-deep" />
        <p className="min-w-0 flex-1 font-semibold">{lease.tenant.full_name}</p>
        <Button small onClick={() => open({ kind: 'renew', lease })}>
          Renew
        </Button>
      </div>
    </section>
  );
}

function Occupancy({ kpis }: { kpis: Kpis }) {
  const vacant = kpis.total_units - kpis.occupied_units;
  return (
    <section className="flex flex-col justify-between gap-5 rounded-card bg-officer-deep p-5 text-white shadow-card">
      <div>
        <h2 className="text-sm font-semibold">Occupied</h2>
        <p className="tnum mt-1 text-4xl font-extrabold tracking-tight">{Math.round(kpis.occupancy_rate)}%</p>
      </div>
      <div>
        <div aria-hidden className="h-2.5 overflow-hidden rounded-full bg-white/20">
          <div className="h-full rounded-full bg-white" style={{ width: `${kpis.occupancy_rate}%` }} />
        </div>
        <p className="tnum mt-2 text-[13px]">
          {kpis.occupied_units} of {kpis.total_units} units, {vacant} vacant
        </p>
      </div>
    </section>
  );
}

function ExpiryQueue({ leases }: { leases: Lease[] }) {
  const open = useModal();
  const soon = leases.filter((lease) => lease.days_to_expiry <= QUEUE_DAYS);
  const allLeases = (
    <Link to="/leases" className="flex min-h-9 pointer-coarse:min-h-11 items-center gap-1 text-[13px] font-semibold text-brand-deep hover:underline">
      All leases <ArrowRight size={14} aria-hidden />
    </Link>
  );
  return (
    <Card title="Leases to renew" aside={allLeases}>
      {soon.length === 0 && <Empty title="No lease ends in the next 90 days" />}
      <ul className="divide-y divide-line">
        {soon.slice(0, QUEUE_LENGTH).map((lease) => (
          <li key={lease.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
            <Avatar name={lease.tenant.full_name} />
            <div className="min-w-32 flex-1">
              <p className="text-sm font-bold">{lease.tenant.full_name}</p>
              <p className="text-[13px] text-body">
                {lease.unit_number}, {lease.property_name}. Ends {formatDate(lease.lease_end)}
              </p>
            </div>
            <ExpiryBadge lease={lease} />
            <Button small onClick={() => open({ kind: 'renew', lease })} aria-label={`Renew lease for ${lease.tenant.full_name}`}>
              Renew
            </Button>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function ByState({ properties }: { properties: Property[] }) {
  const rows = STATES.map((state) => {
    const buildings = properties.filter((property) => property.state === state);
    const units = buildings.flatMap((property) => property.units);
    const occupied = units.filter((unit) => unit.occupancy_status === 'Occupied').length;
    return { state, buildings: buildings.length, units: units.length, occupied };
  }).filter((row) => row.units > 0);
  return (
    <Card title="Occupancy by state">
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.state}>
            <Link to={`/properties?state=${encodeURIComponent(row.state)}`} className="-mx-2 block rounded-xl px-2 py-2 hover:bg-well">
              <span className="flex justify-between gap-3 text-sm">
                <b>{row.state}</b>
                <span className="tnum text-right text-body">
                  {row.occupied} of {row.units} units, {plural(row.buildings, 'building')}
                </span>
              </span>
              <span aria-hidden className="mt-2 block h-2 overflow-hidden rounded-full bg-track">
                <span className="block h-full rounded-full bg-brand" style={{ width: `${(row.occupied / row.units) * 100}%` }} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Headlines({ kpis, properties, next }: { kpis: Kpis; properties: Property[]; next: Lease | undefined }) {
  const units = properties.flatMap((property) => property.units);
  const behind = units.filter((unit) => unit.unpaid_maint_months > 0).length;
  const owing = units.filter((unit) => (unit.active_lease?.rent_balance ?? 0) > 0).length;
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {next ? <NextExpiry lease={next} /> : <Balance icon={CalendarClock} label="Active leases" value="0" note="None registered yet" />}
      <Occupancy kpis={kpis} />
      <Balance icon={Wallet} label="Rent owed" value={formatMoney(kpis.rent_owed_total)} note={`${plural(owing, 'lease')} with a balance`} />
      <Balance icon={Droplets} label="Maintenance & sewage owed" value={formatMoney(kpis.maint_arrears_total)} note={`${plural(behind, 'unit')} behind`} />
    </div>
  );
}

export function StaffDashboard({ user }: { user: User }) {
  const portfolio = usePortfolio();
  const leases = useLeases(false);
  const trend = useTrend();
  const kpis = portfolio.data?.kpis;
  return (
    <>
      <PageHead
        title={user.role === 'manager' ? 'Portfolio overview' : 'My buildings'}
        note={kpis && `${plural(kpis.total_properties, 'building')}, ${plural(kpis.total_units, 'unit')}`}
      />
      <Ready query={portfolio}>
        {(data) => (
          <>
            <Headlines kpis={data.kpis} properties={data.properties} next={leases.data?.[0]} />
            <div className="grid items-start gap-4 xl:grid-cols-[1.55fr_1fr]">
              <div className="min-w-0 space-y-4">
                <Card title="Money received, last six months">
                  <Ready query={trend}>{(months) => <CollectionsChart months={months} />}</Ready>
                </Card>
                <Ready query={leases}>{(rows) => <ExpiryQueue leases={rows} />}</Ready>
              </div>
              <div className="min-w-0 space-y-4">
                <Card title="How units are held">
                  <TenureDonut kpis={data.kpis} />
                </Card>
                <ByState properties={data.properties} />
              </div>
            </div>
          </>
        )}
      </Ready>
    </>
  );
}
