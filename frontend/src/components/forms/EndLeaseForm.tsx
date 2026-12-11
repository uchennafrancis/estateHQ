import { api } from '../../api/client';
import { usePortfolio, useSession, useWrite } from '../../api/hooks';
import type { Lease } from '../../api/types';
import { formatMoney } from '../../lib/format';
import { useToast } from '../Toast';
import { Check, ErrorNote, Form, Input, Modal, type Fields } from '../ui';

export function EndLeaseForm({ lease, onClose }: { lease: Lease; onClose: () => void }) {
  const toast = useToast();
  const isManager = useSession().data?.user.role === 'manager';
  const properties = usePortfolio().data?.properties ?? [];
  const unit = properties.flatMap((property) => property.units).find((item) => item.id === lease.unit_id);
  const arrears = unit?.maint_arrears ?? 0;
  const end = useWrite((fields: Fields) =>
    api<Lease>(`/leases/${lease.id}/end`, 'POST', {
      deposit_refunded: fields.deposit_refunded || '0',
      write_off_arrears: fields.write_off === 'on',
      owner_returns: fields.owner_returns === 'on'
    })
  );
  return (
    <Modal title="End lease" intro={`${lease.tenant.full_name} is moving out of ${lease.unit_number}, ${lease.property_name}.`} onClose={onClose}>
      <Form
        submit="End this lease"
        variant="danger"
        action={async (fields) => {
          await end.mutateAsync(fields);
          toast(`Lease on ${lease.unit_number} ended`);
          onClose();
        }}
      >
        {lease.rent_balance > 0 && (
          <ErrorNote message={`${formatMoney(lease.rent_balance)} of rent is unpaid. It stays on the ended lease and in the audit trail.`} />
        )}
        <Input
          label="Deposit to refund ($)"
          name="deposit_refunded"
          type="number"
          min="0"
          max={lease.deposit_held}
          step="0.01"
          required
          defaultValue={lease.deposit_held}
          hint={`${formatMoney(lease.deposit_held)} is held.`}
        />
        {arrears > 0 && !isManager && (
          <ErrorNote message={`${formatMoney(arrears)} of maintenance must be paid first, or written off by a Property Manager.`} />
        )}
        {arrears > 0 && isManager && <Check name="write_off" label={`Write off ${formatMoney(arrears)} of unpaid maintenance`} />}
        {lease.owner_name && <Check name="owner_returns" label={`${lease.owner_name} is moving back in`} />}
      </Form>
    </Modal>
  );
}
