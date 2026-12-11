import { CalendarClock, Camera, Droplets, KeyRound, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAlerts } from '../api/hooks';
import type { Alert, User } from '../api/types';
import { isStaffRole } from '../components/domain';
import { useModal } from '../components/forms/modals';
import { CHIP } from '../components/StateFilter';
import { Badge, Button, Card, Empty, PageHead, Ready, type Tone } from '../components/ui';
import { formatDate, formatMoney } from '../lib/format';

type Kind = Alert['kind'];

const WINDOWS: { id: Alert['window']; title: string; tone: Tone }[] = [
  { id: 'overdue', title: 'Overdue', tone: 'bad' },
  { id: 'today', title: 'Today', tone: 'bad' },
  { id: '30', title: 'Within 30 days', tone: 'warn' },
  { id: '60', title: 'Within 60 days', tone: 'brand' },
  { id: '90', title: 'Within 90 days', tone: 'neutral' }
];

const KINDS: { id: Kind; label: string; icon: LucideIcon }[] = [
  { id: 'lease', label: 'Leases', icon: CalendarClock },
  { id: 'maintenance', label: 'Maintenance', icon: Droplets },
  { id: 'photos', label: 'Photos', icon: Camera },
  { id: 'statutory', label: '100-year leases', icon: KeyRound }
];
const SHOWN = 20;

function AlertRow({ alert, isStaff }: { alert: Alert; isStaff: boolean }) {
  const open = useModal();
  const Icon = KINDS.find((kind) => kind.id === alert.kind)?.icon ?? CalendarClock;
  const details = [alert.person, alert.unit_number, alert.property_name, alert.due_date && formatDate(alert.due_date)];
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-well text-body">
        <Icon size={18} aria-hidden />
      </span>
      <div className="min-w-48 flex-1">
        <p className="text-sm font-bold">{alert.message}</p>
        <p className="text-[13px] text-body">{details.filter(Boolean).join(', ')}</p>
      </div>
      {alert.amount !== null && alert.amount > 0 && <b className="tnum">{formatMoney(alert.amount)}</b>}
      {alert.kind === 'photos' && (
        <Link
          to={`/photos?unit=${alert.unit_id}`}
          aria-label={`Open photos for ${alert.unit_number}`}
          className="inline-flex min-h-9 pointer-coarse:min-h-11 items-center rounded-full px-3.5 text-[13px] font-semibold ring-1 ring-line ring-inset hover:bg-well"
        >
          Open photos
        </Link>
      )}
      {alert.kind === 'maintenance' && isStaff && (
        <Button small onClick={() => open({ kind: 'payment', unitId: alert.unit_id })} aria-label={`Log payment for ${alert.unit_number}`}>
          Log payment
        </Button>
      )}
    </li>
  );
}

interface GroupProps {
  title: string;
  tone: Tone;
  alerts: Alert[];
  isStaff: boolean;
}

function Group({ title, tone, alerts, isStaff }: GroupProps) {
  const [isAll, setIsAll] = useState(false);
  if (alerts.length === 0) return null;
  return (
    <Card title={title} aside={<Badge tone={tone}>{alerts.length}</Badge>}>
      <ul className="divide-y divide-line">
        {alerts.slice(0, isAll ? undefined : SHOWN).map((alert) => (
          <AlertRow key={`${alert.kind}-${alert.unit_id}`} alert={alert} isStaff={isStaff} />
        ))}
      </ul>
      {!isAll && alerts.length > SHOWN && (
        <Button className="mt-4 w-full" onClick={() => setIsAll(true)}>
          Show all {alerts.length}
        </Button>
      )}
    </Card>
  );
}

function KindFilter({ alerts, kind, onChange }: { alerts: Alert[]; kind: Kind | ''; onChange: (kind: Kind | '') => void }) {
  const options = [
    { id: '' as const, label: 'Everything', count: alerts.length },
    ...KINDS.map(({ id, label }) => ({ id, label, count: alerts.filter((alert) => alert.kind === id).length }))
  ];
  return (
    <div role="group" aria-label="Filter alerts" className="flex flex-wrap gap-2 px-1">
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={kind === option.id} onClick={() => onChange(option.id)} className={CHIP}>
          {option.label} <span className="tnum font-normal">{option.count}</span>
        </button>
      ))}
    </div>
  );
}

export function Alerts({ user }: { user: User }) {
  const query = useAlerts();
  const [kind, setKind] = useState<Kind | ''>('');
  return (
    <>
      <PageHead title="Alerts & arrears" note="Worked out from live leases, balances and inspections." />
      <Ready query={query}>
        {(alerts) => {
          const visible = alerts.filter((alert) => !kind || alert.kind === kind);
          return (
            <>
              <KindFilter alerts={alerts} kind={kind} onChange={setKind} />
              {visible.length === 0 && <Empty title="Nothing needs attention" />}
              {WINDOWS.map((window) => (
                <Group
                  key={window.id}
                  title={window.title}
                  tone={window.tone}
                  alerts={visible.filter((alert) => alert.window === window.id)}
                  isStaff={isStaffRole(user.role)}
                />
              ))}
            </>
          );
        }}
      </Ready>
    </>
  );
}
