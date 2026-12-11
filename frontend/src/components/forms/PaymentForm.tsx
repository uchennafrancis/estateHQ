import { useState } from 'react';
import { api, receiptUrl } from '../../api/client';
import { usePortfolio, useWrite } from '../../api/hooks';
import { MAINTENANCE, METHODS, type Lease, type Receipt, type Unit } from '../../api/types';
import { formatMoney } from '../../lib/format';
import { Button, Form, Input, Modal, Select } from '../ui';
import { UnitSelect } from './UnitSelect';

interface Paid {
  receipt: Receipt;
  emailed: boolean;
}

const rentOwed = (unit: Unit) => unit.active_lease?.rent_balance ?? 0;
const owesMoney = (unit: Unit) => rentOwed(unit) > 0 || unit.maint_arrears > 0;
const describe = (unit: Unit) => unit.active_lease?.tenant.full_name ?? unit.owner?.full_name ?? 'no occupant';

function Success({ paid, onClose }: { paid: Paid; onClose: () => void }) {
  return (
    <Modal title="Payment recorded" onClose={onClose}>
      <dl className="tnum rounded-2xl bg-well p-5 text-sm">
        <dt className="text-body">Official receipt {paid.receipt.receipt_no}</dt>
        <dd className="mt-1 text-3xl font-extrabold tracking-tight">{formatMoney(paid.receipt.amount)}</dd>
        <dd className="mt-1 text-body">
          {paid.receipt.payer_name} · {paid.receipt.category}
        </dd>
      </dl>
      <p className="my-4 text-sm text-body">
        {paid.emailed
          ? 'The receipt is being emailed to the payer.'
          : 'This receipt was not emailed. Download it to share a copy.'}
      </p>
      <div className="flex flex-wrap gap-2">
        <a href={receiptUrl(paid.receipt.receipt_no)} download className="grid min-h-11 flex-1 place-items-center rounded-full bg-ink px-5 text-sm font-semibold text-white">
          Download PDF
        </a>
        <Button onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}

function MethodSelect() {
  return (
    <Select label="Paid by" name="payment_method">
      {METHODS.map((method) => (
        <option key={method}>{method}</option>
      ))}
    </Select>
  );
}

function AmountFields({ unit }: { unit: Unit }) {
  const rent = rentOwed(unit);
  const [kind, setKind] = useState(rent > 0 ? 'rent' : 'maintenance');
  const isRent = kind === 'rent';
  const owed = isRent ? rent : unit.maint_arrears;
  return (
    <>
      <fieldset className="grid grid-cols-2 gap-3">
        <legend className="mb-1.5 text-[13px] font-semibold text-body">What is this payment for?</legend>
        {[
          { id: 'rent', label: 'Rent owed', owed: rent },
          { id: 'maintenance', label: 'Maint. & sewage', owed: unit.maint_arrears }
        ].map((option) => (
          <label key={option.id} className="cursor-pointer rounded-2xl p-4 ring-1 ring-line ring-inset has-checked:bg-brand-wash has-checked:ring-2 has-checked:ring-brand has-disabled:cursor-not-allowed has-disabled:opacity-50 has-focus-visible:outline-2 has-focus-visible:outline-brand">
            <input type="radio" name="kind" value={option.id} checked={kind === option.id} disabled={option.owed === 0} onChange={() => setKind(option.id)} className="sr-only" />
            <span className="block text-[13px] text-body">{option.label}</span>
            <b className="tnum text-xl">{formatMoney(option.owed)}</b>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Input
          key={`${unit.id}-${kind}`}
          label="Amount received ($)"
          name="amount"
          type="number"
          required
          min={isRent ? 0.01 : unit.monthly_maint_fee}
          max={owed}
          step={isRent ? 0.01 : unit.monthly_maint_fee}
          defaultValue={owed}
          hint={isRent ? 'Part payments are fine.' : `Whole months of ${formatMoney(unit.monthly_maint_fee)}.`}
        />
        <MethodSelect />
      </div>
    </>
  );
}

interface Payment {
  unit_id: string;
  lease_id: string | null;
  category: string;
  amount: string | undefined;
  payment_method: string | undefined;
}

const rentCategory = (lease: Lease) => `Rent Cycle (${lease.rent_cycle_months}-Mo)`;

function usePayment() {
  // Fixed for the life of the form: a retry after a dropped connection can never charge twice.
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  return useWrite((payment: Payment) =>
    api<Paid>('/billing/payments', 'POST', { ...payment, idempotency_key: idempotencyKey })
  );
}

/** Rent left unpaid on a lease that has ended or been renewed. */
export function OldLeasePaymentForm({ lease, onClose }: { lease: Lease; onClose: () => void }) {
  const [paid, setPaid] = useState<Paid | null>(null);
  const pay = usePayment();
  if (paid) return <Success paid={paid} onClose={onClose} />;
  return (
    <Modal
      title="Log a payment"
      intro={`${lease.tenant.full_name} still owes ${formatMoney(lease.rent_balance)} rent on an earlier lease of ${lease.unit_number}, ${lease.property_name}.`}
      onClose={onClose}
    >
      <Form
        submit="Record payment and issue receipt"
        action={async ({ amount, payment_method }) =>
          setPaid(
            await pay.mutateAsync({
              unit_id: lease.unit_id,
              lease_id: lease.id,
              category: rentCategory(lease),
              amount,
              payment_method
            })
          )
        }
      >
        <Input label="Amount received ($)" name="amount" type="number" required min="0.01" step="0.01" max={lease.rent_balance} defaultValue={lease.rent_balance} />
        <MethodSelect />
      </Form>
    </Modal>
  );
}

export function PaymentForm({ unitId: preset, onClose }: { unitId?: string; onClose: () => void }) {
  const properties = usePortfolio().data?.properties ?? [];
  const [unitId, setUnitId] = useState(preset ?? '');
  const [paid, setPaid] = useState<Paid | null>(null);
  const pay = usePayment();
  const unit = properties.flatMap((property) => property.units).find((item) => item.id === unitId);

  if (paid) return <Success paid={paid} onClose={onClose} />;
  return (
    <Modal title="Log a payment" intro="Rent and maintenance are separate balances, with a receipt for each." onClose={onClose}>
      <Form
        submit="Record payment and issue receipt"
        action={async (fields) => {
          if (!unit || !owesMoney(unit)) throw new Error('Choose a unit with a balance to pay.');
          const lease = unit.active_lease;
          setPaid(
            await pay.mutateAsync({
              unit_id: unit.id,
              lease_id: lease?.id ?? null,
              category: fields.kind === 'rent' && lease ? rentCategory(lease) : MAINTENANCE,
              amount: fields.amount,
              payment_method: fields.payment_method
            })
          );
        }}
      >
        <UnitSelect
          properties={properties}
          value={unitId}
          onChange={setUnitId}
          include={(item) => owesMoney(item) || item.id === preset}
          describe={describe}
          label="Unit with a balance"
        />
        {unit && owesMoney(unit) && <AmountFields key={unit.id} unit={unit} />}
        {unit && !owesMoney(unit) && <p className="text-sm text-good">Nothing is owed on this unit.</p>}
      </Form>
    </Modal>
  );
}
