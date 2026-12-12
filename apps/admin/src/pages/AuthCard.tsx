import type { ReactNode } from 'react';
import { BrandMark } from './Brand';

/**
 * Sign-in and email-link pages: Buddha Dordenma under the Thimphu sky on the left (wide screens),
 * the form on milky glass on the right.
 */
export function AuthCard({ title, children, onBack }: { title: string; children: ReactNode; onBack?: () => void }) {
  return (
    <main className="grid min-h-screen bg-mist p-2 sm:p-4 lg:grid-cols-[1.1fr_1fr] lg:gap-4">
      <aside className="sky relative isolate hidden overflow-hidden rounded-[40px] text-white lg:block">
        <img src="/img/dordenma.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_60%] opacity-80 mix-blend-luminosity" />
        <div aria-hidden className="absolute inset-0 -z-10 bg-gradient-to-t from-valley-deep/85 via-valley/30 to-transparent" />
        <div className="flex h-full flex-col justify-between p-10">
          <span className="flex items-center gap-3">
            <BrandMark />
            <span className="font-display text-lg font-medium">Druk Booking</span>
          </span>
          <p className="animate-rise max-w-md font-display text-4xl leading-tight tracking-tight">
            <span className="block font-light">Your venue,</span>
            <span className="block font-semibold">full every night</span>
          </p>
        </div>
      </aside>
      <div className="flex items-center justify-center px-2 py-10">
        <div className="animate-settle w-full max-w-sm space-y-6">
          <div className="flex items-center justify-between lg:hidden">
            <span className="flex items-center gap-2">
              <BrandMark small />
              <span className="font-display text-sm font-medium">Druk Booking</span>
            </span>
          </div>
          <div className="glass-milk rounded-[32px] p-7">
            <h1 className="font-display text-2xl font-light tracking-tight">{title}</h1>
            <div className="mt-6">{children}</div>
          </div>
          {onBack && (
            <button type="button" onClick={onBack} className="mx-auto block text-sm text-slate-500 underline-offset-4 hover:text-navy hover:underline">
              Back to the home page
            </button>
          )}
        </div>
      </div>
    </main>
  );
}

export const buttonClass =
  'w-full rounded-full bg-navy px-4 py-3 font-semibold text-white shadow-[0_10px_24px_-12px_rgb(14_39_66/0.7)] transition hover:bg-valley-deep active:scale-[0.99] disabled:opacity-50';
