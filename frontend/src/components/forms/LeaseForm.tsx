import { useState } from 'react';
import { api } from '../../api/client';
import { usePortfolio, useWrite } from '../../api/hooks';
import type { Invite, Lease, Unit } from '../../api/types';
import { isoDate } from '../../lib/format';
import { useToast } from '../Toast';
import { Form, Input, Modal, Select, type Fields } from '../ui';
import { InviteResult } from './InviteResult';
import { PersonFields, personFrom } from './PersonFields';
import { UnitSelect } from './UnitSelect';

interface Registered {
  lease: Lease;
  invite: Invite | null;
}

const canBeLet = (unit: Unit) => unit.active_lease === null;

export function nextYear(from: string): string {
  const date = new Date(`${from}T00:00:00`);
  const [year, month] = [date.getFullYear() + 1, date.getMonth()];
  const lastDay = new Date(year, month + 1, 0).getDate(); // 29 February becomes the 28th
  return isoDate(new Date(year, month, Math.min(date.getDate(), lastDay)));
}

const toPayload = (fields: Fields, unit: Unit) => ({
  unit_id: unit.id,
  lease_mode: unit.owner ? 'Sublet (Under 100-Yr Owner)' : 'Direct Yearly Rental',
  tenant: personFrom(fields),
  rent_cycle_months: Number(fields.rent_cycle_months),
  rent_total_due: fields.rent_total_due,
  deposit_held: fields.deposit_held || '0',
  lease_start: fields.lease_start,
  lease_end: fields.lease_end
});

export function LeaseForm({ unit: preset, onClose }: { unit?: Unit; onClose: () => void }) {
  const properties = usePortfolio().data?.properties ?? [];
  const [unitId, setUnitId] = useState(preset?.id ?? '');
  const [start, setStart] = useState(isoDate(new Date()));
  const [result, setResult] = useState<{ invite: Invite; name: string } | null>(null);
  const toast = useToast();
  const register = useWrite((body: ReturnType<typeof toPayload>) => api<Registered>('/leases', 'POST', body));
  const unit = properties.flatMap((property) => property.units).find((item) => item.id === unitId);

  if (result) return <InviteResult title="Lease registered" name={result.name} invite={result.invite} onClose={onClose} />;
  return (
    <Modal title="Register a lease" intro="For a direct yearly rental, or a sublet under a 100-year owner." onClose={onClose}>
      <Form
        submit="Register lease"
        action={async (fields) => {
          if (!unit) throw new Error('Choose a unit first.');
          const { lease, invite } = await register.mutateAsync(toPayload(fields, unit));
          toast(`${lease.tenant.full_name} registered on ${lease.unit_number}`);
          if (invite) setResult({ invite, name: lease.tenant.full_name });
          else onClose();
        }}
      >
        <UnitSelect
          properties={properties}
          value={unitId}
          onChange={setUnitId}
          include={canBeLet}
          describe={(item) => (item.owner ? `owned by ${item.owner.full_name}` : 'company rental')}
        />
        {unit && (
          <p className="rounded-xl bg-brand-wash px-3.5 py-3 text-sm text-brand-deep">
            {unit.owner
              ? `This is a sublet. ${unit.owner.full_name} stays on record as the 100-year owner.`
              : 'This is a direct yearly rental from the company.'}
          </p>
        )}
        <PersonFields who="Tenant" />
        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <Input label="Lease starts" name="lease_start" type="date" required value={start} onChange={(event) => setStart(event.target.value)} />
          <Input key={start} label="Lease ends" name="lease_end" type="date" required min={start} defaultValue={start ? nextYear(start) : ''} />
          <Input label="Rent for the whole term ($)" name="rent_total_due" type="number" min="0.01" step="0.01" required />
          <Select label="Rent is paid every" name="rent_cycle_months" defaultValue="12">
            <option value="4">4 months</option>
            <option value="6">6 months</option>
            <option value="12">12 months</option>
          </Select>
          <Input label="Deposit held ($)" name="deposit_held" type="number" min="0" step="0.01" defaultValue="0" />
        </div>
      </Form>
    </Modal>
  );
}
