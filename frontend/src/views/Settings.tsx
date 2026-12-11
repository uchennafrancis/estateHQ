import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../api/client';
import { SESSION_KEY, useAudit, useSession } from '../api/hooks';
import type { Session, User } from '../api/types';
import { isStaffRole, ROLE_LABELS } from '../components/domain';
import { useToast } from '../components/Toast';
import { Button, Card, Check, Form, Input, PageHead, Ready, type Fields } from '../components/ui';
import { formatMoment } from '../lib/format';

const PAGE_SIZE = 25;
const MAX_ENTRIES = 100;

function Profile({ user }: { user: User }) {
  const client = useQueryClient();
  const toast = useToast();
  const isEmailOn = useSession().data?.email_enabled ?? false;
  const details = [
    { label: 'Name', value: user.full_name },
    { label: 'Role', value: ROLE_LABELS[user.role] },
    { label: 'Email', value: user.email }
  ];

  async function save(fields: Fields) {
    await api('/auth/me', 'PATCH', {
      phone: fields.phone || null,
      preferences: { email_receipts: fields.email_receipts === 'on', email_alerts: fields.email_alerts === 'on' }
    });
    await client.fetchQuery({ queryKey: SESSION_KEY, queryFn: () => api<Session>('/auth/me'), staleTime: 0 });
    toast('Your details are saved');
  }

  return (
    <Card title="Your details">
      <dl className="mb-5 space-y-3 text-sm">
        {details.map((detail) => (
          <div key={detail.label}>
            <dt className="text-[13px] text-body">{detail.label}</dt>
            <dd className="font-bold break-words">{detail.value}</dd>
          </div>
        ))}
      </dl>
      <Form submit="Save changes" action={save}>
        <Input label="Phone" name="phone" type="tel" maxLength={40} defaultValue={user.phone ?? ''} />
        <div>
          <Check name="email_receipts" label="Email me my receipts" defaultChecked={user.preferences.email_receipts} />
          <Check name="email_alerts" label="Email me lease, arrears and photo alerts" defaultChecked={user.preferences.email_alerts} />
          {!isEmailOn && <p className="mt-1 text-[13px] text-warn">Email is not set up on this server yet, so nothing is being sent.</p>}
        </div>
      </Form>
    </Card>
  );
}

function AuditTrail() {
  const [limit, setLimit] = useState(PAGE_SIZE);
  const audit = useAudit(limit);
  return (
    <Ready query={audit}>
      {(page) => (
        <Card title="Audit trail" aside={<span className="tnum text-[13px] text-body">{page.total.toLocaleString('en-US')} recorded</span>}>
          <p className="mb-4 text-[13px] text-body">Entries cannot be edited or deleted, even by a manager.</p>
          <ol className="divide-y divide-line">
            {page.items.map((entry) => (
              <li key={entry.id} className="grid gap-x-5 py-3 text-sm sm:grid-cols-[8rem_1fr]">
                <time dateTime={entry.created_at} className="tnum text-[13px] text-body">
                  {formatMoment(entry.created_at)}
                </time>
                <p className="min-w-0 break-words">
                  {entry.action}
                  <span className="block text-[13px] text-body">{entry.actor_label}</span>
                </p>
              </li>
            ))}
          </ol>
          {page.total > limit && limit < MAX_ENTRIES && (
            <Button className="mt-5 w-full" onClick={() => setLimit(Math.min(MAX_ENTRIES, limit + PAGE_SIZE))}>
              Show older entries
            </Button>
          )}
        </Card>
      )}
    </Ready>
  );
}

export function Settings({ user }: { user: User }) {
  const isStaff = isStaffRole(user.role);
  return (
    <>
      <PageHead title={isStaff ? 'Settings & audit' : 'Settings'} />
      <div className={`grid items-start gap-4 ${isStaff ? 'xl:grid-cols-[22rem_minmax(0,1fr)]' : 'max-w-xl'}`}>
        <Profile user={user} />
        {isStaff && <AuditTrail />}
      </div>
    </>
  );
}
