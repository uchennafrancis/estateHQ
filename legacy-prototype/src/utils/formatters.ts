import type { OccupancyMode, PaymentReceipt } from '../types/ptms';

export function formatCurrency(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2
  })}`;
}

export function formatTimestampNow(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export function formatDateToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function computeDaysRemaining(endDateStr: string | null): number | null {
  if (!endDateStr) return null;
  const target = new Date(endDateStr);
  const now = new Date('2026-12-02T00:00:00');
  const diffMs = target.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
}

export interface OccupancyBadgeMeta {
  label: string;
  shortLabel: string;
  className: string;
}

export function getOccupancyBadgeMeta(mode: OccupancyMode): OccupancyBadgeMeta {
  switch (mode) {
    case '100Yr_Sublet':
      return {
        label: '100-Yr Owner → Yearly Sublet',
        shortLabel: '100-Yr Sublet',
        className: 'bg-[#4338CA]/10 text-[#3B33A6] border border-[#4338CA]/20'
      };
    case 'Direct_Yearly':
      return {
        label: 'Direct Company Yearly',
        shortLabel: 'Company Yearly',
        className: 'bg-sky-50 text-sky-800 border border-sky-200'
      };
    case '100Yr_Owner_Occ':
      return {
        label: '100-Yr Owner-Occupied',
        shortLabel: 'Owner-Occupied',
        className: 'bg-[#1D6F72]/10 text-[#1D6F72] border border-[#1D6F72]/20'
      };
    case 'Vacant':
    default:
      return {
        label: 'Vacant — Ready for Lease',
        shortLabel: 'Vacant',
        className: 'bg-amber-50 text-amber-800 border border-amber-200'
      };
  }
}

export function exportReceiptsToCsv(receipts: PaymentReceipt[]): string {
  const headers = [
    'Receipt No',
    'Date',
    'Unit',
    'Property',
    'Payer',
    'Category',
    'Amount ($)',
    'Recorded By',
    'Status'
  ];
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const rows = receipts.map((r) =>
    [
      r.receiptNo,
      r.date,
      r.unitNumber,
      r.propertyName,
      r.payerName,
      r.chargeType,
      r.amount,
      r.recordedBy,
      r.status
    ]
      .map(escape)
      .join(',')
  );
  return [headers.map(escape).join(','), ...rows].join('\n');
}

export function triggerTextDownload(filename: string, content: string, mimeType = 'text/csv;charset=utf-8;') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
