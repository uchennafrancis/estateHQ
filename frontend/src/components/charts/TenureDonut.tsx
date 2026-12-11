import type { Kpis } from '../../api/types';

const RADIUS = 42;
const LENGTH = 2 * Math.PI * RADIUS;
const GAP = 2;

export function TenureDonut({ kpis }: { kpis: Kpis }) {
  const slices = [
    { label: 'Direct yearly rentals', value: kpis.direct_yearly_units, color: 'var(--color-chart-violet)' },
    { label: '100-year, sublet', value: kpis.sublet_units, color: 'var(--color-chart-teal)' },
    { label: '100-year, owner-occupied', value: kpis.owner_occupied_units, color: 'var(--color-chart-amber)' }
  ];
  const total = Math.max(1, kpis.total_units);
  const placed = slices.map((slice, index) => ({
    ...slice,
    size: (slice.value / total) * LENGTH,
    start: (slices.slice(0, index).reduce((sum, item) => sum + item.value, 0) / total) * LENGTH
  }));
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-4">
      <div className="relative size-40 shrink-0">
        <svg viewBox="0 0 100 100" className="-rotate-90" aria-hidden>
          <circle cx="50" cy="50" r={RADIUS} fill="none" stroke="var(--color-track)" strokeWidth="13" />
          {placed.map((slice) => (
            <circle
              key={slice.label}
              cx="50"
              cy="50"
              r={RADIUS}
              fill="none"
              stroke={slice.color}
              strokeWidth="13"
              strokeDasharray={`${Math.max(0, slice.size - GAP)} ${LENGTH}`}
              strokeDashoffset={-slice.start}
            >
              <title>{`${slice.label}: ${slice.value}`}</title>
            </circle>
          ))}
        </svg>
        <p className="absolute inset-0 grid place-content-center text-center">
          <b className="tnum text-3xl font-extrabold tracking-tight">{kpis.total_units}</b>
          <span className="text-xs text-muted">units</span>
        </p>
      </div>
      <ul className="min-w-44 flex-1 space-y-2.5 text-[13px] text-body">
        {slices.map((slice) => (
          <li key={slice.label} className="flex items-center gap-2.5">
            <i aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: slice.color }} />
            <span className="flex-1">{slice.label}</span>
            <b className="tnum text-ink">{slice.value}</b>
          </li>
        ))}
      </ul>
    </div>
  );
}
