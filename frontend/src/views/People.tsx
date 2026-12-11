import { useState } from 'react';
import { api } from '../api/client';
import { useUsers, useWrite } from '../api/hooks';
import type { Invite, User } from '../api/types';
import { ROLE_LABELS } from '../components/domain';
import { InviteResult } from '../components/forms/InviteResult';
import { useToast } from '../components/Toast';
import { Avatar, Badge, Button, Card, Empty, Input, PageHead, Ready } from '../components/ui';

const SHOWN = 40;

const isWaiting = (person: User) => person.is_active && !person.verified;

function Status({ person }: { person: User }) {
  if (!person.is_active) return <Badge tone="bad">Deactivated</Badge>;
  if (isWaiting(person)) return <Badge tone="warn">Waiting for approval</Badge>;
  return person.has_password ? <Badge tone="good">Active</Badge> : <Badge>Has not signed in yet</Badge>;
}

interface ActionsProps {
  person: User;
  onInvite: (invite: Invite) => void;
}

function PersonActions({ person, onInvite }: ActionsProps) {
  const toast = useToast();
  const approve = useWrite((id: string) => api<Invite>(`/users/${id}/verify`, 'POST'));
  const link = useWrite((id: string) => api<Invite>(`/users/${id}/password-link`, 'POST'));
  const setActive = useWrite((isActive: boolean) => api(`/users/${person.id}/active`, 'PATCH', { is_active: isActive }));
  // Awaited rather than passed as callbacks: approving re-sorts the list, which can unmount this
  // row, and a one-time link must still reach the screen.
  const onError = (error: Error) => toast(error.message);
  const toggle = person.is_active ? 'Deactivate' : 'Reactivate';
  return (
    <div className="flex flex-wrap gap-1">
      {isWaiting(person) && (
        <Button
          small
          variant="brand"
          disabled={approve.isPending}
          aria-label={`Approve ${person.full_name}`}
          onClick={() => void approve.mutateAsync(person.id).then(onInvite, onError)}
        >
          Approve
        </Button>
      )}
      {person.is_active && person.verified && (
        <Button
          small
          disabled={link.isPending}
          aria-label={`Password link for ${person.full_name}`}
          onClick={() => void link.mutateAsync(person.id).then(onInvite, onError)}
        >
          Password link
        </Button>
      )}
      <Button
        small
        variant="quiet"
        disabled={setActive.isPending}
        aria-label={`${toggle} ${person.full_name}`}
        onClick={() =>
          setActive.mutate(!person.is_active, { onSuccess: () => toast(`${person.full_name}: ${toggle.toLowerCase()}d`), onError })
        }
      >
        {toggle}
      </Button>
    </div>
  );
}

function PersonRow({ person, isSelf, onInvite }: ActionsProps & { isSelf: boolean }) {
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5 first:pt-0 last:pb-0">
      <Avatar name={person.full_name} />
      <div className="min-w-48 flex-1">
        <p className="text-sm font-bold">{person.full_name}</p>
        <p className="text-[13px] break-words text-body">
          {[ROLE_LABELS[person.role], person.email, person.phone].filter(Boolean).join(', ')}
        </p>
      </div>
      <Status person={person} />
      {!isSelf && <PersonActions person={person} onInvite={onInvite} />}
    </li>
  );
}

function search(people: User[], text: string): User[] {
  const query = text.trim().toLowerCase();
  return people
    .filter((person) => `${person.full_name} ${person.email} ${ROLE_LABELS[person.role]}`.toLowerCase().includes(query))
    .sort((a, b) => Number(isWaiting(b)) - Number(isWaiting(a)));
}

export function People({ user }: { user: User }) {
  const people = useUsers();
  const [text, setText] = useState('');
  const [invited, setInvited] = useState<{ invite: Invite; name: string } | null>(null);
  return (
    <>
      <PageHead title="People" note="Approve people who signed up themselves, reset passwords and remove access." />
      <Ready query={people}>
        {(rows) => {
          const found = search(rows, text);
          return (
            <Card>
              <Input label="Find someone" type="search" value={text} onChange={(event) => setText(event.target.value)} className="mb-6 max-w-sm" />
              {found.length === 0 && <Empty title="Nobody matches" />}
              <ul className="divide-y divide-line">
                {found.slice(0, SHOWN).map((person) => (
                  <PersonRow
                    key={person.id}
                    person={person}
                    isSelf={person.id === user.id}
                    onInvite={(invite) => setInvited({ invite, name: person.full_name })}
                  />
                ))}
              </ul>
              {found.length > SHOWN && (
                <p className="mt-5 text-center text-[13px] text-body">
                  Showing {SHOWN} of {found.length}. Search to narrow the list.
                </p>
              )}
            </Card>
          );
        }}
      </Ready>
      {invited && <InviteResult title="Password link" name={invited.name} invite={invited.invite} onClose={() => setInvited(null)} />}
    </>
  );
}
