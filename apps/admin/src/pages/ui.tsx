import type { ReactNode } from 'react';

/** Shared pieces of the dashboard: milky glass cards on the mist page, navy pills, saffron only for attention. */
export const inputClass =
  'mt-1 w-full rounded-2xl border border-slate-200 bg-white/90 px-4 py-2.5 text-navy placeholder:text-slate-400 transition focus:border-valley focus:outline-none focus:ring-4 focus:ring-valley/15';
export const primaryButton =
  'rounded-full bg-navy px-6 py-2.5 font-semibold text-white shadow-[0_10px_24px_-12px_rgb(14_39_66/0.7)] transition hover:bg-valley-deep active:scale-[0.98] disabled:opacity-50';
export const quietButton =
  'rounded-full border border-slate-200 bg-white/80 px-4 py-1.5 text-sm font-medium text-navy transition hover:border-valley/40 hover:bg-white disabled:opacity-50';

export function Card({ title, subtitle, children, label }: { title: string; subtitle?: string; children: ReactNode; label?: string }) {
  return (
    <section aria-label={label ?? title} className="glass-milk space-y-5 rounded-[28px] p-6">
      <div className="space-y-1">
        <h3 className="font-display text-lg font-medium tracking-tight">{title}</h3>
        {subtitle && <p className="max-w-[70ch] text-sm text-slate-500">{subtitle}</p>}
      </div>
      {children}
    </section>
  );
}

export function Notice({ tone, children }: { tone: 'info' | 'error'; children: ReactNode }) {
  const style = tone === 'error' ? 'border-red-200 bg-red-50/90 text-red-800' : 'border-white bg-white/70 text-navy';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-2xl border p-4 backdrop-blur ${style}`}>
      {children}
    </p>
  );
}

/** Inline result of a form action. */
export function Feedback({ message }: { message: { tone: 'ok' | 'error'; text: string } | null }) {
  if (!message) return null;
  return (
    <span role={message.tone === 'error' ? 'alert' : 'status'} className={message.tone === 'error' ? 'text-sm text-red-700' : 'text-sm text-emerald-700'}>
      {message.text}
    </span>
  );
}

export const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** One figure in a row of totals; the strong one sits on the sky. */
export function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`rounded-3xl p-5 ${strong ? 'sky text-white' : 'border border-slate-200/80 bg-white/80'}`}>
      <p className={`text-xs ${strong ? 'text-white/75' : 'text-slate-500'}`}>{label}</p>
      <p className="mt-2 font-display text-xl font-medium tracking-tight">{value}</p>
    </div>
  );
}
