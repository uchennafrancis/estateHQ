import { Camera, ImageOff, LoaderCircle, Upload } from 'lucide-react';
import { useState } from 'react';
import { uploadPhoto, usePhotos, usePortfolio, useWrite } from '../api/hooks';
import type { Property, Room, User } from '../api/types';
import { UnitSelect } from '../components/forms/UnitSelect';
import { useFilters } from '../components/StateFilter';
import { useToast } from '../components/Toast';
import { Badge, Card, Empty, ErrorNote, Input, PageHead, Ready } from '../components/ui';
import { formatDate, plural } from '../lib/format';

function RoomStatus({ room }: { room: Room }) {
  if (room.overdue) return <Badge tone="bad">Photo due</Badge>;
  return room.uploaded ? <Badge tone="good">Up to date</Badge> : <Badge tone="warn">No photo yet</Badge>;
}

function RoomImage({ room }: { room: Room }) {
  if (!room.photo_url) {
    return (
      <div className="grid aspect-3/2 place-items-center bg-[#dfe5ef] text-muted">
        <ImageOff size={30} aria-hidden />
      </div>
    );
  }
  return (
    <img
      src={room.photo_url}
      alt={`${room.room_name}${room.uploaded_at ? `, ${formatDate(room.uploaded_at)}` : ''}`}
      width="480"
      height="320"
      loading="lazy"
      className="aspect-3/2 w-full object-cover"
    />
  );
}

function roomHistory(room: Room): string {
  return [
    room.uploaded_at && `Taken ${formatDate(room.uploaded_at)}.`,
    room.due_on && `Next due ${formatDate(room.due_on)}.`,
    room.previous_inspections > 0 && `${plural(room.previous_inspections, 'earlier photo')} kept on record.`
  ]
    .filter(Boolean)
    .join(' ');
}

function Uploader({ room }: { room: Room }) {
  const [note, setNote] = useState('');
  const upload = useWrite(uploadPhoto);
  const toast = useToast();

  function send(file: File | undefined) {
    if (!file) return;
    upload.mutate(
      { roomId: room.id, file, note: note.trim() },
      {
        onSuccess: () => {
          setNote('');
          toast(`${room.room_name} photo saved`);
        }
      }
    );
  }

  const Icon = upload.isPending ? LoaderCircle : Upload;
  const idleLabel = room.uploaded ? 'Add a new photo' : 'Add photo';
  return (
    <div className="mt-auto space-y-3">
      <Input label="Note about this room (optional)" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
      <label className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-white hover:bg-[#33333c] has-disabled:opacity-60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand">
        <Icon size={17} className={upload.isPending ? 'animate-spin' : ''} aria-hidden />
        {upload.isPending ? 'Uploading' : idleLabel}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={upload.isPending}
          aria-label={`${idleLabel} of ${room.room_name}`}
          className="sr-only"
          onChange={(event) => {
            send(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
      </label>
      {upload.error && <ErrorNote message={upload.error.message} />}
    </div>
  );
}

function RoomCard({ room }: { room: Room }) {
  return (
    <li className="flex flex-col overflow-hidden rounded-card bg-white shadow-card">
      <RoomImage room={room} />
      <div className="flex flex-1 flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-bold">{room.room_name}</h2>
          <RoomStatus room={room} />
        </div>
        <p className="text-[13px] text-body">{roomHistory(room)}</p>
        {room.inspector_note && <p className="rounded-xl bg-well px-3.5 py-2.5 text-[13px]">{room.inspector_note}</p>}
        <Uploader room={room} />
      </div>
    </li>
  );
}

function Checklist({ unitId }: { unitId: string }) {
  const photos = usePhotos(unitId);
  return (
    <Ready query={photos}>
      {({ rooms }) => (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rooms.map((room) => (
            <RoomCard key={room.room_name} room={room} />
          ))}
        </ul>
      )}
    </Ready>
  );
}

/** Owners cannot see inside a home while someone else is living in it. */
const visibleTo = (user: User, properties: Property[]): Property[] =>
  user.role !== 'owner'
    ? properties
    : properties.map((property) => ({ ...property, units: property.units.filter((unit) => !unit.active_lease) }));

export function Photos({ user }: { user: User }) {
  const portfolio = usePortfolio();
  const { unit: chosen, set } = useFilters();
  return (
    <>
      <PageHead
        title="Condition photos"
        note="Each room is photographed every six months. Earlier photos stay on record, and location data is removed before upload."
      />
      <Ready query={portfolio}>
        {(data) => {
          const properties = visibleTo(user, data.properties);
          const units = properties.flatMap((property) => property.units);
          const selected = units.find((unit) => unit.id === chosen) ?? units[0];
          if (!selected) {
            return (
              <Empty title="No photos to show">
                {user.role === 'owner' ? 'Photos are private while your unit is sublet.' : 'Photos appear once a unit is linked to you.'}
              </Empty>
            );
          }
          return (
            <>
              {units.length > 1 && (
                <Card>
                  <UnitSelect
                    properties={properties}
                    value={selected.id}
                    onChange={(id) => set('unit', id)}
                    describe={(unit) => unit.active_lease?.tenant.full_name ?? unit.occupancy_status}
                  />
                </Card>
              )}
              {units.length === 1 && (
                <p className="flex items-center gap-2 px-1 text-sm font-semibold">
                  <Camera size={16} aria-hidden /> {selected.unit_number}
                </p>
              )}
              <Checklist key={selected.id} unitId={selected.id} />
            </>
          );
        }}
      </Ready>
    </>
  );
}
