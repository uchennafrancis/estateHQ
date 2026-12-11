import { api } from '../../api/client';
import { useWrite } from '../../api/hooks';
import type { Lease } from '../../api/types';
import { formatDate, formatMoney, nextDay } from '../../lib/format';
import { useToast } from '../Toast';
import { ErrorNote, Form, Input, Modal, Select, type Fields } from '../ui';
import { nextYear } from './LeaseForm';

export function RenewForm({ lease, onClose }: { lease: Lease; onClose: () => void }) {
  const toast = useToast();
  const renew = useWrite((fields: Fields) =>
    api<Lease>(`/leases/${lease.id}/renew`, 'POST', {
      lease_end: fields.lease_end,
      rent_cycle_months: Number(fields.rent_cycle_months),
      rent_total_due: fields.rent_total_due
    })
  );
  const intro = `${lease.tenant.full_name}, ${lease.unit_number}. The new term starts ${formatDate(lease.lease_end)}.`;
  return (
    <Modal title="Renew lease" intro={intro} onClose={onClose}>
      {lease.rent_balance > 0 ? (
        <ErrorNote message={`Collect the ${formatMoney(lease.rent_balance)} rent still owed before renewing.`} />
      ) : (
        <Form
          submit="Renew lease"
          action={async (fields) => {
            await renew.mutateAsync(fields);
            toast(`Lease renewed to ${formatDate(fields.lease_end ?? '')}`);
            onClose();
          }}
        >
          <Input label="New end date" name="lease_end" type="date" required min={nextDay(lease.lease_end)} defaultValue={nextYear(lease.lease_end)} />
          <Input label="Rent for the new term ($)" name="rent_total_due" type="number" min="0.01" step="0.01" required defaultValue={lease.rent_total_due} />
          <Select label="Rent is paid every" name="rent_cycle_months" defaultValue={String(lease.rent_cycle_months)}>
            <option value="4">4 months</option>
            <option value="6">6 months</option>
            <option value="12">12 months</option>
          </Select>
        </Form>
      )}
    </Modal>
  );
}
