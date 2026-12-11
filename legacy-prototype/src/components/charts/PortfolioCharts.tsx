import { useState } from 'react';
import type { ChartRange, PortfolioState } from '../../types/ptms';
import { formatCurrency } from '../../utils/formatters';
import type { MonthlyChartPoint, StateBreakdownItem } from '../../utils/scoping';

interface TenureDonutChartProps {
  totalUnits: number;
  sublet100Yr: number;
  directYearly: number;
  ownerOcc100Yr: number;
  vacant: number;
  onSelectTenure?: (filter: 'All Tenures' | '100-Yr Leaseholds' | 'Company Rentals') => void;
}

export function TenureDonutChart({
  totalUnits,
  sublet100Yr,
  directYearly,
  ownerOcc100Yr,
  vacant,
  onSelectTenure
}: TenureDonutChartProps) {
  const safeTotal = Math.max(totalUnits, 1);
  const pYearly = (directYearly / safeTotal) * 100;
  const pSublet = (sublet100Yr / safeTotal) * 100;
  const pOwner = (ownerOcc100Yr / safeTotal) * 100;

  const stop1 = pYearly;
  const stop2 = stop1 + pSublet;
  const stop3 = stop2 + pOwner;

  return (
    <div className="flex flex-col items-center">
      <div
        className="w-32 h-32 rounded-full flex items-center justify-center shadow-inner transition-all duration-300"
        style={{
          background: `conic-gradient(#4338CA 0% ${stop1}%, #BE185D ${stop1}% ${stop2}%, #1D6F72 ${stop2}% ${stop3}%, #E6E3DC ${stop3}% 100%)`
        }}
      >
        <div className="w-[84px] h-[84px] bg-white rounded-full flex flex-col items-center justify-center shadow-xs border border-[#E6E3DC]/60">
          <span className="font-mono-num text-lg font-bold text-[#141517] leading-none">
            {totalUnits}
          </span>
          <span className="text-[10px] font-medium text-slate-400 mt-1">Portfolio Units</span>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2 w-full text-[11px]">
        <button
          type="button"
          onClick={() => onSelectTenure?.('Company Rentals')}
          className="flex items-center justify-between text-left hover:text-[#141517] text-slate-600 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#4338CA]" /> Yearly
          </span>
          <span className="font-mono-num font-semibold text-[#141517]">{directYearly}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTenure?.('100-Yr Leaseholds')}
          className="flex items-center justify-between text-left hover:text-[#141517] text-slate-600 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#BE185D]" /> 100Yr Sublet
          </span>
          <span className="font-mono-num font-semibold text-[#141517]">{sublet100Yr}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTenure?.('100-Yr Leaseholds')}
          className="flex items-center justify-between text-left hover:text-[#141517] text-slate-600 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#1D6F72]" /> Owner Occ.
          </span>
          <span className="font-mono-num font-semibold text-[#141517]">{ownerOcc100Yr}</span>
        </button>
        <button
          type="button"
          onClick={() => onSelectTenure?.('All Tenures')}
          className="flex items-center justify-between text-left hover:text-[#141517] text-slate-600 cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-[#D6D3CB]" /> Vacant
          </span>
          <span className="font-mono-num font-semibold text-[#141517]">{vacant}</span>
        </button>
      </div>
    </div>
  );
}

interface RevenueAreaChartProps {
  series: MonthlyChartPoint[];
  range: ChartRange;
  onRangeChange: (next: ChartRange) => void;
  rentCollected: number;
  maintCollected: number;
  totalOverdue: number;
}

export function RevenueAreaChart({
  series,
  range,
  onRangeChange,
  rentCollected,
  maintCollected,
  totalOverdue
}: RevenueAreaChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const width = 240;
  const height = 112;
  const padX = 12;
  const padY = 14;
  const plotW = width - padX * 2;
  const plotH = height - padY * 2 - 14;

  const maxVal = Math.max(...series.map((p) => p.rent + p.maint), 100);
  const coords = series.map((pt, idx) => {
    const x =
      series.length === 1 ? width / 2 : padX + (idx / (series.length - 1)) * plotW;
    const total = pt.rent + pt.maint;
    const y = padY + plotH - (total / maxVal) * plotH;
    return { x, y, ...pt, total };
  });

  const linePath = coords
    .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(
    padY + plotH
  ).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`;

  const activePoint = hoverIdx !== null ? coords[hoverIdx] : coords[coords.length - 1];

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-sm font-bold text-[#141517]">Rental &amp; Maintenance Cashflow</h3>
          <p className="text-[11px] text-slate-500">
            Hover points to inspect split Rent vs. Building Maintenance volume
          </p>
        </div>
        <div className="flex items-center gap-1 bg-[#F1EFEA] p-1 rounded-xl">
          {(['Last 30 days', 'Last 6 months', 'Last 1 Year'] as ChartRange[]).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => onRangeChange(r)}
              className={`px-2.5 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                range === r
                  ? 'bg-white text-[#141517] shadow-2xs'
                  : 'text-slate-500 hover:text-[#141517]'
              }`}
            >
              {r === 'Last 30 days' ? '30D' : r === 'Last 6 months' ? '6M' : '1Y'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-12 gap-4 items-center">
        <div className="col-span-5 space-y-3">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Rent Income
            </p>
            <p className="font-mono-num text-sm font-bold text-[#141517] mt-0.5">
              {formatCurrency(rentCollected)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Maint. Collected
            </p>
            <p className="font-mono-num text-sm font-bold text-[#1D6F72] mt-0.5">
              {formatCurrency(maintCollected)}
            </p>
          </div>
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Arrears Balance
            </p>
            <p className="font-mono-num text-sm font-bold text-[#C2415E] mt-0.5">
              {formatCurrency(totalOverdue)}
            </p>
          </div>
        </div>

        <div className="col-span-7">
          <div className="mb-1 flex items-center justify-between text-[10px] bg-[#F6F5F1] px-2.5 py-1 rounded-lg border border-[#E6E3DC]/70">
            <span className="font-bold text-[#141517]">{activePoint.label}</span>
            <span className="font-mono-num text-[#4338CA] font-semibold">
              Rent {formatCurrency(activePoint.rent)} · Maint {formatCurrency(activePoint.maint)}
            </span>
          </div>
          <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-28 overflow-visible">
            <defs>
              <linearGradient id="ptmsCashflowGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4338CA" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#4338CA" stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={areaPath} fill="url(#ptmsCashflowGrad)" />
            <path
              d={linePath}
              fill="none"
              stroke="#4338CA"
              strokeWidth="2.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {coords.map((c, idx) => {
              const isActive = hoverIdx === idx || (hoverIdx === null && idx === coords.length - 1);
              return (
                <g
                  key={c.label}
                  className="cursor-pointer"
                  onMouseEnter={() => setHoverIdx(idx)}
                  onMouseLeave={() => setHoverIdx(null)}
                >
                  <circle cx={c.x} cy={c.y} r="10" fill="transparent" />
                  <circle
                    cx={c.x}
                    cy={c.y}
                    r={isActive ? 4.5 : 3}
                    fill={isActive ? '#141517' : '#FFFFFF'}
                    stroke="#4338CA"
                    strokeWidth="2"
                  />
                  <text
                    x={c.x}
                    y={height - 2}
                    textAnchor="middle"
                    fill={isActive ? '#141517' : '#94A3B8'}
                    fontSize="8.5"
                    fontWeight={isActive ? '700' : '500'}
                  >
                    {c.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>
    </div>
  );
}

interface StateBarComparisonProps {
  breakdown: StateBreakdownItem[];
  selectedState: PortfolioState;
  onSelectState: (state: PortfolioState) => void;
}

export function StateBarComparison({
  breakdown,
  selectedState,
  onSelectState
}: StateBarComparisonProps) {
  const maxTotal = Math.max(
    ...breakdown.map((b) => b.rentCollected + b.maintCollected),
    1000
  );

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#E6E3DC] shadow-xs">
      <div className="flex items-center justify-between mb-3">
        <div>
          <h3 className="text-sm font-bold text-[#141517]">5-State Revenue &amp; Footprint</h3>
          <p className="text-[11px] text-slate-500">Click any state bar to filter the portfolio</p>
        </div>
        {selectedState !== 'All States' && (
          <button
            type="button"
            onClick={() => onSelectState('All States')}
            className="text-[11px] font-bold text-[#4338CA] hover:underline cursor-pointer"
          >
            Clear Filter
          </button>
        )}
      </div>

      <div className="grid grid-cols-5 gap-2.5 items-end h-28 pt-2">
        {breakdown.map((item) => {
          const total = item.rentCollected + item.maintCollected;
          const rentPct = Math.max(14, Math.round((item.rentCollected / maxTotal) * 100));
          const maintPct = Math.max(8, Math.round((item.maintCollected / maxTotal) * 100));
          const isSelected = selectedState === item.state;

          return (
            <button
              key={item.state}
              type="button"
              onClick={() => onSelectState(isSelected ? 'All States' : item.state)}
              title={`${item.state}: ${item.buildingsCount} buildings · ${formatCurrency(total)} collected`}
              className={`flex flex-col items-center gap-1.5 h-full justify-end p-1.5 rounded-2xl transition cursor-pointer ${
                isSelected ? 'bg-[#4338CA]/8 ring-1 ring-[#4338CA]/30' : 'hover:bg-[#F6F5F1]'
              }`}
            >
              <div className="w-full flex items-end justify-center gap-1 h-full">
                <div
                  style={{ height: `${Math.min(100, rentPct)}%` }}
                  className={`w-3 rounded-t-md transition-all ${
                    isSelected ? 'bg-[#4338CA]' : 'bg-[#4338CA]/75'
                  }`}
                />
                <div
                  style={{ height: `${Math.min(100, maintPct)}%` }}
                  className="w-2.5 rounded-t-md bg-[#1D6F72]/75"
                />
              </div>
              <span
                className={`text-[10px] font-bold ${
                  isSelected ? 'text-[#4338CA]' : 'text-slate-600'
                }`}
              >
                {item.state}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
