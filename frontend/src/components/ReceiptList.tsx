import { Download } from 'lucide-react';
import { receiptUrl } from '../api/client';
import type { Receipt } from '../api/types';
import { formatMoment, formatMoney } from '../lib/format';
import { Badge, Button, Empty } from './ui';

interface Props {
  receipts: Receipt[];
  onVoid?: (receipt: Receipt) => void;
}

function ReceiptRow({ receipt, onVoid }: { receipt: Receipt; onVoid: Props['onVoid'] }) {
  const isVoided = receipt.status === 'Voided';
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2 py-3.5 first:pt-0 last:pb-0">
      <div className="min-w-52 flex-1">
        <p className="tnum flex flex-wrap items-center gap-2 text-sm font-bold">
          {receipt.receipt_no}
          {isVoided && <Badge tone="bad">Voided</Badge>}
        </p>
        <p className="text-[13px] text-body">
          {receipt.payer_name}, {receipt.unit_number}, {receipt.property_name}
        </p>
        {receipt.void_reason && <p className="text-[13px] text-bad">Reason: {receipt.void_reason}</p>}
      </div>
      <div className="min-w-40 text-[13px] text-body">
        <p className="font-semibold text-ink">{receipt.category}</p>
        <p>
          {receipt.payment_method}, {formatMoment(receipt.paid_at)}
        </p>
      </div>
      <p className={`tnum w-24 text-right text-base font-extrabold ${isVoided ? 'text-muted line-through' : ''}`}>
        {formatMoney(receipt.amount)}
      </p>
      <div className="ml-auto flex gap-1">
        <a
          href={receiptUrl(receipt.receipt_no)}
          download
          aria-label={`Download receipt ${receipt.receipt_no} as PDF`}
          className="inline-flex min-h-9 pointer-coarse:min-h-11 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold ring-1 ring-line ring-inset hover:bg-well"
        >
          <Download size={15} aria-hidden /> PDF
        </a>
        {onVoid && !isVoided && (
          <Button small variant="quiet" onClick={() => onVoid(receipt)} aria-label={`Void receipt ${receipt.receipt_no}`}>
            Void
          </Button>
        )}
      </div>
    </li>
  );
}

export function ReceiptList({ receipts, onVoid }: Props) {
  if (receipts.length === 0) return <Empty title="No receipts yet">They appear here as soon as a payment is recorded.</Empty>;
  return (
    <ul className="divide-y divide-line">
      {receipts.map((receipt) => (
        <ReceiptRow key={receipt.receipt_no} receipt={receipt} onVoid={onVoid} />
      ))}
    </ul>
  );
}
