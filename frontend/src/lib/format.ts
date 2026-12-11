const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2
});
const day = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC'
});
const moment = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZone: 'Africa/Lagos'
});
const month = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' });

/** $1,050 or $1,050.50: cents appear only when there are any. */
export function formatMoney(value: number): string {
  const text = money.format(value);
  return /\.\d$/.test(text) ? `${text}0` : text;
}

/** Calendar dates ("2026-12-03") are formatted in UTC so they never shift by a day. */
export const formatDate = (iso: string): string => day.format(new Date(iso));
export const formatMonth = (iso: string): string => month.format(new Date(iso));
export const formatMoment = (iso: string): string => moment.format(new Date(iso));

export function expiryLabel(days: number): string {
  if (days === 0) return 'Expires today';
  if (days < 0) return `Expired ${-days}d ago`;
  return `${days}d left`;
}

export function initials(name: string): string {
  const parts = name.replace(/^(Dr|Mr|Mrs|Ms|Prof)\.?\s+/i, '').split(/\s+/);
  const first = parts[0]?.[0] ?? '';
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : '';
  return (first + last).toUpperCase();
}

export const plural = (count: number, noun: string): string =>
  `${count.toLocaleString('en-US')} ${noun}${count === 1 ? '' : 's'}`;

/** Local calendar date as YYYY-MM-DD, for date inputs. */
export function isoDate(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Round chart maximum (1, 2, 2.5 or 5 × a power of ten) at or above the data. */
export function niceMax(value: number): number {
  if (value <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * power >= value) ?? 10;
  return step * power;
}

export function nextDay(iso: string): string {
  const date = new Date(`${iso}T00:00:00`);
  return isoDate(new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1));
}
