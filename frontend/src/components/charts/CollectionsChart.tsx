import { useState } from 'react';
import type { MonthTotal } from '../../api/types';
import { formatMoney, formatMonth, niceMax } from '../../lib/format';

/* Validated for colour-blind separation and contrast on white; see README. */
const SERIES = [
  { key: 'rent', label: 'Rent', color: 'var(--color-chart-violet)' },
  { key: 'maintenance', label: 'Maintenance & sewage', color: 'var(--color-chart-teal)' }
] as const;
const TICKS = [1, 0.75, 0.5, 0.25, 0];

function TableView({ months }: { months: MonthTotal[] }) {
  return (
    <table className="tnum w-full text-sm">
      <thead className="text-left text-xs text-muted">
        <tr>
          <th className="py-2 font-semibold">Month</th>
          {SERIES.map((series) => (
            <th key={series.key} className="py-2 text-right font-semibold">
              {series.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {months.map((row) => (
          <tr key={row.month} className="border-t border-line">
            <td className="py-2">{formatMonth(row.month)}</td>
            {SERIES.map((series) => (
              <td key={series.key} className="py-2 text-right">
                {formatMoney(row[series.key])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Bars({ months }: { months: MonthTotal[] }) {
  const [active, setActive] = useState<string | null>(null);
  const max = niceMax(Math.max(...months.flatMap((row) => [row.rent, row.maintenance])));
  return (
    <div className="relative h-56 pb-7 pl-14">
      {TICKS.map((tick) => (
        <div key={tick} aria-hidden className="absolute right-0 left-0 flex -translate-y-1/2 items-center" style={{ top: `${(1 - tick) * 87.5}%` }}>
          <span className="tnum w-12 text-right text-[11px] text-muted">{formatMoney(max * tick)}</span>
          <span className="ml-2 h-px flex-1 bg-line" />
        </div>
      ))}
      <div className="relative flex h-full">
        {months.map((row) => {
          const isActive = active === row.month;
          return (
            <button
              key={row.month}
              type="button"
              onMouseEnter={() => setActive(row.month)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(row.month)}
              onBlur={() => setActive(null)}
              aria-label={`${formatMonth(row.month)}: rent ${formatMoney(row.rent)}, maintenance and sewage ${formatMoney(row.maintenance)}`}
              className={`relative flex h-full flex-1 items-end justify-center gap-0.5 rounded-t-lg ${isActive ? 'bg-ink/[0.04]' : ''}`}
            >
              {SERIES.map((series) => (
                <span
                  key={series.key}
                  className="w-[30%] max-w-6 rounded-t"
                  style={{ height: `${(row[series.key] / max) * 100}%`, background: series.color }}
                />
              ))}
              <span aria-hidden className="absolute -bottom-6 text-xs text-muted">
                {formatMonth(row.month)}
              </span>
              {isActive && (
                <span aria-hidden className="tnum absolute -top-3 z-10 rounded-xl bg-ink px-3 py-2 text-left text-xs whitespace-nowrap text-white shadow-xl">
                  <b>{formatMoney(row.rent)}</b> rent
                  <br />
                  <b>{formatMoney(row.maintenance)}</b> maint.
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function CollectionsChart({ months }: { months: MonthTotal[] }) {
  const [isTable, setIsTable] = useState(false);
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-body">
        {SERIES.map((series) => (
          <span key={series.key} className="flex items-center gap-2">
            <i aria-hidden className="size-2.5 rounded-full" style={{ background: series.color }} />
            {series.label}
          </span>
        ))}
        <button type="button" onClick={() => setIsTable(!isTable)} className="ml-auto min-h-9 pointer-coarse:min-h-11 font-semibold text-brand-deep hover:underline">
          {isTable ? 'Show chart' : 'Show table'}
        </button>
      </div>
      {isTable ? <TableView months={months} /> : <Bars months={months} />}
    </div>
  );
}
