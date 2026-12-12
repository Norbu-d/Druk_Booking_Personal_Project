import { useState } from 'react';
import { formatMoney } from '../lib/money';

export interface MonthPoint {
  /** 'YYYY-MM' */
  month: string;
  /** The plotted amount, minor units (may be negative when refunds beat sales). */
  value: number;
  /** Extra lines for the tooltip and table, e.g. sales and refunds. */
  details: { label: string; value: number }[];
}

/** Series colour: reference categorical slot 1, validated on the white surface (contrast >= 3:1). */
const SERIES = '#257de0';
const PLOT_HEIGHT = 160;

const shortMonth = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
const longMonth = (m: string) => new Date(`${m}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** A clean axis top: 1, 2 or 5 x 10^k at or above the largest value. */
export function niceMax(max: number): number {
  if (max <= 0) return 10_000; // nothing earned yet: a Nu 100 scale instead of repeated Nu 0.01 ticks
  const p = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 5, 10].find((m) => m * p >= max) ?? 10) * p;
}

/**
 * Columns for one amount per month (one series, so no legend). Hover or focus a column for its numbers;
 * the latest month carries its value on the cap; a table view gives every number.
 */
export function MonthlyChart({ title, points, currency }: { title: string; points: MonthPoint[]; currency: string }) {
  const [active, setActive] = useState<number | null>(null);
  const top = niceMax(Math.max(...points.map((p) => p.value), 0));
  const ticks = [0, top / 2, top];
  const last = points.length - 1;
  const shown = active ?? null;

  return (
    <figure className="space-y-3">
      <figcaption className="text-sm font-medium text-slate-700">{title}</figcaption>
      <div className="relative flex gap-3">
        <div className="relative w-16 shrink-0 text-right text-xs text-slate-500" style={{ height: PLOT_HEIGHT }} aria-hidden>
          {ticks.map((tk) => (
            <span key={tk} className="absolute right-0 -translate-y-1/2" style={{ top: PLOT_HEIGHT - (tk / top) * PLOT_HEIGHT }}>
              {formatMoney(tk, currency).replace(/\.00$/, '')}
            </span>
          ))}
        </div>
        <div className="relative grow" style={{ height: PLOT_HEIGHT }}>
          {ticks.map((tk) => (
            <div key={tk} className="absolute inset-x-0 h-px bg-slate-200" style={{ top: PLOT_HEIGHT - (tk / top) * PLOT_HEIGHT }} aria-hidden />
          ))}
          <div className="absolute inset-0 flex items-end justify-around">
            {points.map((p, i) => {
              const h = Math.max(0, (p.value / top) * PLOT_HEIGHT);
              return (
                <button
                  key={p.month}
                  type="button"
                  aria-label={`${longMonth(p.month)}: ${formatMoney(p.value, currency)}`}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive(null)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  className="relative flex h-full w-12 flex-col items-center justify-end focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  {i === last && <span className="mb-1 text-xs font-medium text-slate-700">{formatMoney(p.value, currency)}</span>}
                  <span className="block w-6 rounded-t" style={{ height: h, backgroundColor: SERIES, opacity: shown === null || shown === i ? 1 : 0.55 }} />
                </button>
              );
            })}
          </div>
          {shown !== null && points[shown] && (
            <div role="tooltip" className="pointer-events-none absolute -top-2 left-1/2 z-10 w-52 -translate-x-1/2 -translate-y-full rounded-lg border border-slate-200 bg-white p-3 text-xs shadow-lg">
              <p className="font-medium text-slate-900">{longMonth(points[shown].month)}</p>
              <p className="mt-1 flex items-center justify-between gap-2 text-slate-700">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: SERIES }} />
                  {title}
                </span>
                <span className="font-medium">{formatMoney(points[shown].value, currency)}</span>
              </p>
              {points[shown].details.map((d) => (
                <p key={d.label} className="flex justify-between text-slate-500">
                  <span>{d.label}</span>
                  <span>{formatMoney(d.value, currency)}</span>
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
      <div className="flex gap-3 text-xs text-slate-500" aria-hidden>
        <div className="w-16 shrink-0" />
        <div className="flex grow justify-around">
          {points.map((p) => (
            <span key={p.month} className="w-12 text-center">
              {shortMonth(p.month)}
            </span>
          ))}
        </div>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer text-slate-600">Show as table</summary>
        <table className="mt-2 w-full text-left">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 font-normal">Month</th>
              <th className="py-1 text-right font-normal">{title}</th>
              {points[0]?.details.map((d) => (
                <th key={d.label} className="py-1 text-right font-normal">
                  {d.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {points.map((p) => (
              <tr key={p.month}>
                <td className="py-1">{longMonth(p.month)}</td>
                <td className="py-1 text-right">{formatMoney(p.value, currency)}</td>
                {p.details.map((d) => (
                  <td key={d.label} className="py-1 text-right">
                    {formatMoney(d.value, currency)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
