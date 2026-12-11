import { SendHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client';
import { usePortfolio, useThread, useThreads, useWrite } from '../api/hooks';
import type { Property, Thread, ThreadSummary } from '../api/types';
import { UnitSelect } from '../components/forms/UnitSelect';
import { useFilters } from '../components/StateFilter';
import { Badge, Card, Empty, ErrorNote, PageHead, Ready } from '../components/ui';
import { formatMoment } from '../lib/format';

function Message({ message }: { message: Thread['messages'][number] }) {
  const mine = message.is_mine;
  return (
    <li className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
      <p className="mb-1 text-xs text-body">
        <b>{mine ? 'You' : message.sender_name}</b>
        {mine ? '' : `, ${message.sender_role}`}, {formatMoment(message.created_at)}
      </p>
      <p
        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm break-words whitespace-pre-wrap ${
          mine ? 'rounded-tr-md bg-brand text-white' : 'rounded-tl-md bg-white'
        }`}
      >
        {message.body}
      </p>
    </li>
  );
}

function Messages({ thread }: { thread: Thread }) {
  const box = useRef<HTMLDivElement>(null);
  const count = thread.messages.length;
  useEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [count]);
  return (
    <div ref={box} tabIndex={0} role="log" aria-label="Messages" className="h-[min(26rem,55dvh)] overflow-y-auto rounded-2xl bg-well p-4">
      {count === 0 && (
        <p className="pt-12 text-center text-sm text-body">No messages yet. Everyone with a role on this unit can read what you write.</p>
      )}
      <ul className="space-y-4">
        {thread.messages.map((message) => (
          <Message key={message.id} message={message} />
        ))}
      </ul>
    </div>
  );
}

function Compose({ unitId }: { unitId: string }) {
  const [body, setBody] = useState('');
  const send = useWrite((text: string) => api<Thread>(`/inbox/${unitId}`, 'POST', { body: text }));
  const canSend = body.trim() !== '' && !send.isPending;
  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canSend) send.mutate(body, { onSuccess: () => setBody('') });
      }}
    >
      <div className="flex items-end gap-2">
        <textarea
          aria-label="Write a message"
          placeholder="Write a message"
          rows={2}
          maxLength={2000}
          value={body}
          onChange={(event) => setBody(event.target.value)}
          className="min-h-12 min-w-0 flex-1 resize-none rounded-2xl bg-well px-4 py-3 text-[15px] ring-1 ring-line ring-inset placeholder:text-muted"
        />
        <button
          type="submit"
          aria-label="Send"
          disabled={!canSend}
          className="grid size-12 shrink-0 place-items-center rounded-full bg-ink text-white hover:bg-ink-hover disabled:opacity-40"
        >
          <SendHorizontal size={19} aria-hidden />
        </button>
      </div>
      {send.error && <ErrorNote message={send.error.message} />}
    </form>
  );
}

function Conversation({ unitId, title }: { unitId: string; title: string }) {
  const thread = useThread(unitId);
  return (
    <Card title={title}>
      <Ready query={thread}>
        {(data) => (
          <>
            <div className="mb-4 flex flex-wrap gap-1.5">
              {data.participants.map((person) => (
                <Badge key={`${person.role}-${person.name}`}>
                  {person.name}, {person.role}
                </Badge>
              ))}
            </div>
            <Messages thread={data} />
            <Compose unitId={unitId} />
          </>
        )}
      </Ready>
    </Card>
  );
}

interface ThreadListProps {
  threads: ThreadSummary[];
  selected: string;
  onOpen: (unitId: string) => void;
}

function ThreadList({ threads, selected, onOpen }: ThreadListProps) {
  if (threads.length === 0) return <Empty title="No conversations yet" />;
  return (
    <ul className="max-h-[34rem] space-y-1 overflow-y-auto">
      {threads.map((thread) => (
        <li key={thread.unit_id}>
          <button
            type="button"
            aria-current={thread.unit_id === selected}
            onClick={() => onOpen(thread.unit_id)}
            className="w-full rounded-2xl px-3.5 py-3 text-left hover:bg-well aria-[current=true]:bg-brand-wash"
          >
            <span className="flex justify-between gap-2 text-sm">
              <b>{thread.unit_number}</b>
              <span className="text-xs text-body">{formatMoment(thread.last_at)}</span>
            </span>
            <span className="block text-xs text-body">{thread.property_name}</span>
            <span className="mt-1 block truncate text-[13px] text-body">
              {thread.last_sender}: {thread.last_message}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function titleFor(properties: Property[], unitId: string): string {
  const property = properties.find((item) => item.units.some((unit) => unit.id === unitId));
  const unit = property?.units.find((item) => item.id === unitId);
  return property && unit ? `${unit.unit_number}, ${property.name}` : 'Conversation';
}

export function Inbox() {
  const portfolio = usePortfolio();
  const threads = useThreads();
  const { unit, set } = useFilters();
  const openUnit = (id: string) => id && set('unit', id);
  return (
    <>
      <PageHead title="Office inbox" note="One shared conversation per unit." />
      <Ready query={portfolio}>
        {({ properties }) => {
          const ids = properties.flatMap((property) => property.units.map((item) => item.id));
          const selected = ids.includes(unit) ? unit : (threads.data?.[0]?.unit_id ?? ids[0]);
          if (!selected) return <Empty title="No unit is linked to your account yet" />;
          const conversation = <Conversation key={selected} unitId={selected} title={titleFor(properties, selected)} />;
          if (ids.length === 1) return conversation;
          return (
            <div className="grid items-start gap-4 xl:grid-cols-[19rem_minmax(0,1fr)]">
              <Card title="Conversations">
                <div className="space-y-4">
                  <UnitSelect properties={properties} value={selected} onChange={openUnit} label="Open a unit" />
                  <Ready query={threads}>{(rows) => <ThreadList threads={rows} selected={selected} onOpen={openUnit} />}</Ready>
                </div>
              </Card>
              {conversation}
            </div>
          );
        }}
      </Ready>
    </>
  );
}
