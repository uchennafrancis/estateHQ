import { api } from '../../api/client';
import { useWrite } from '../../api/hooks';
import type { Receipt } from '../../api/types';
import { formatMoney } from '../../lib/format';
import { useToast } from '../Toast';
import { Form, Input, Modal } from '../ui';

export function VoidForm({ receipt, onClose }: { receipt: Receipt; onClose: () => void }) {
  const toast = useToast();
  const voidReceipt = useWrite((reason: string) =>
    api<Receipt>(`/billing/receipts/${receipt.receipt_no}/void`, 'POST', { reason })
  );
  return (
    <Modal
      title={`Void ${receipt.receipt_no}`}
      intro={`${formatMoney(receipt.amount)} goes back onto the balance owed. The receipt stays on record, marked as voided.`}
      onClose={onClose}
    >
      <Form
        submit="Void receipt"
        variant="danger"
        action={async (fields) => {
          await voidReceipt.mutateAsync(fields.reason ?? '');
          toast(`${receipt.receipt_no} voided`);
          onClose();
        }}
      >
        <Input label="Reason" name="reason" required minLength={5} maxLength={300} placeholder="Bank transfer was reversed" />
      </Form>
    </Modal>
  );
}
