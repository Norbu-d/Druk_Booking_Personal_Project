import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { recordSubscriptionPaymentSchema, type SubscriptionRecord, type SubscriptionState, type VenueSubscription, voidSubscriptionSchema } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { formatMoney, parseMoney } from '../lib/money';
import { getVenueSubscription, listSubscriptions, recordSubscriptionPayment, voidSubscription } from '../lib/subscriptions';
import { Card, Feedback, inputClass, Notice, primaryButton, quietButton } from './ui';

const TABS: { state: SubscriptionState | undefined; label: string }[] = [
  { state: 'PAST_DUE', label: 'Overdue' },
  { state: 'NONE', label: 'Never paid' },
  { state: 'ACTIVE', label: 'Paid up' },
  { state: undefined, label: 'All' },
];
const STATE: Record<SubscriptionState, { label: string; style: string }> = {
  ACTIVE: { label: 'Paid up', style: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  PAST_DUE: { label: 'Overdue', style: 'bg-red-50 text-red-700 ring-red-200' },
  NONE: { label: 'Never paid', style: 'bg-slate-100 text-slate-600 ring-slate-200' },
};
const CURRENCY = 'BTN';
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Thimphu' });

/** Super admin: venue subscriptions (Nu 200/month by default) recorded by hand from bank transfers or cash. */
export function SubscriptionsPage() {
  const [state, setState] = useState<SubscriptionState | undefined>('PAST_DUE');
  const [selected, setSelected] = useState<string | null>(null);
  const venues = useInfiniteQuery({
    queryKey: ['subscriptions', state ?? 'ALL'],
    queryFn: ({ pageParam }) => listSubscriptions(state, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = venues.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Subscription state" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.label}
            role="tab"
            aria-selected={t.state === state}
            onClick={() => {
              setState(t.state);
              setSelected(null);
            }}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${t.state === state ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Venues" className="rounded-xl border border-slate-200 bg-white p-2">
          {venues.isPending && <p className="p-3 text-sm text-slate-500">Loading…</p>}
          {venues.isError && <Notice tone="error">{venues.error.message}</Notice>}
          {venues.isSuccess && items.length === 0 && <p className="p-3 text-sm text-slate-500">No venues here.</p>}
          <ul>
            {items.map((v) => (
              <li key={v.venueId}>
                <VenueButton venue={v} active={selected === v.venueId} onClick={() => setSelected(v.venueId)} />
              </li>
            ))}
          </ul>
          {venues.hasNextPage && (
            <button type="button" className={`${quietButton} m-2`} disabled={venues.isFetchingNextPage} onClick={() => void venues.fetchNextPage()}>
              Load more
            </button>
          )}
        </section>
        {selected ? (
          <VenueSubscriptionPanel key={selected} venueId={selected} />
        ) : (
          <p className="self-start rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">Select a venue to record a payment.</p>
        )}
      </div>
    </div>
  );
}

function VenueButton({ venue, active, onClick }: { venue: VenueSubscription; active: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-current={active ? 'true' : undefined} className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left hover:bg-slate-50 ${active ? 'bg-amber-50' : ''}`}>
      <span>
        <span className="block font-medium">{venue.venueName}</span>
        <span className="block text-sm text-slate-500">{venue.paidUntil ? `Paid until ${day(venue.paidUntil)}` : 'No payment yet'}</span>
      </span>
      <StateChip state={venue.state} />
    </button>
  );
}

function StateChip({ state }: { state: SubscriptionState }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${STATE[state].style}`}>{STATE[state].label}</span>;
}

function VenueSubscriptionPanel({ venueId }: { venueId: string }) {
  const detail = useQuery({ queryKey: ['subscription', venueId], queryFn: () => getVenueSubscription(venueId) });
  if (detail.isPending) return <p className="text-slate-500">Loading…</p>;
  if (detail.isError) return <Notice tone="error">{detail.error.message}</Notice>;
  const d = detail.data;
  return (
    <div className="space-y-4">
      <Card title={d.venueName} subtitle={`Monthly fee ${formatMoney(d.monthlyFee, CURRENCY)}${d.paidUntil ? ` · paid until ${day(d.paidUntil)}` : ''}`} label="Venue subscription">
        <StateChip state={d.state} />
        <PaymentForm venueId={venueId} monthlyFee={d.monthlyFee} />
      </Card>
      <Card title="Payments" subtitle="Newest first; void a record entered by mistake.">
        {d.records.length === 0 ? <p className="text-sm text-slate-500">No payments recorded.</p> : <Records venueId={venueId} records={d.records} />}
      </Card>
    </div>
  );
}

function PaymentForm({ venueId, monthlyFee }: { venueId: string; monthlyFee: number }) {
  const queryClient = useQueryClient();
  const [months, setMonths] = useState(1);
  const [reference, setReference] = useState('');
  const [amount, setAmount] = useState('');
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const record = useMutation({
    mutationFn: (input: Parameters<typeof recordSubscriptionPayment>[1]) => recordSubscriptionPayment(venueId, input),
    onMutate: () => setMessage(null),
    onSuccess: async (r) => {
      await queryClient.invalidateQueries({ queryKey: ['subscription', venueId] });
      await queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
      setReference('');
      setAmount('');
      setMessage({ tone: 'ok', text: `Recorded: ${day(r.periodStart)} to ${day(r.periodEnd)}` });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    let minor: number | undefined;
    if (amount.trim()) {
      const parsed = parseMoney(amount);
      if (parsed === null) return setMessage({ tone: 'error', text: 'Enter the amount in Nu, like 200' });
      minor = parsed;
    }
    const parsed = recordSubscriptionPaymentSchema.safeParse({ months, reference, ...(minor !== undefined ? { amount: minor } : {}) });
    if (!parsed.success) return setMessage({ tone: 'error', text: 'Enter the transfer or receipt reference' });
    record.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} aria-label="Record a payment" className="space-y-3 border-t border-slate-100 pt-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="block text-sm font-medium">
          Months paid
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))} className={inputClass}>
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="block text-sm font-medium">
          Reference
          <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} placeholder="Bank or receipt no." className={inputClass} />
        </label>
        <label className="block text-sm font-medium">
          Amount (Nu)
          <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={String((monthlyFee * months) / 100)} className={inputClass} />
        </label>
      </div>
      <p className="text-xs text-slate-500">Leave the amount empty for {formatMoney(monthlyFee * months, CURRENCY)}. The period continues from the last paid day, or starts today.</p>
      <div className="flex items-center gap-3">
        <button type="submit" className={primaryButton} disabled={record.isPending}>
          Record payment
        </button>
        <Feedback message={message} />
      </div>
    </form>
  );
}

function Records({ venueId, records }: { venueId: string; records: SubscriptionRecord[] }) {
  return (
    <ul className="divide-y divide-slate-100 text-sm">
      {records.map((r) => (
        <RecordRow key={r.id} venueId={venueId} record={r} />
      ))}
    </ul>
  );
}

function RecordRow({ venueId, record }: { venueId: string; record: SubscriptionRecord }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const voidIt = useMutation({
    mutationFn: (why: string) => voidSubscription(record.id, why),
    onMutate: () => setError(null),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['subscription', venueId] });
      await queryClient.invalidateQueries({ queryKey: ['subscriptions'] });
    },
    onError: (e) => setError(e.message),
  });
  const voided = record.status === 'CANCELLED';
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = voidSubscriptionSchema.safeParse({ reason });
    if (!parsed.success) return setError('Say why this record is wrong');
    voidIt.mutate(parsed.data.reason);
  };

  return (
    <li className="space-y-2 py-2">
      <div className="flex items-center justify-between gap-2">
        <div className={voided ? 'text-slate-400 line-through' : ''}>
          <p className="font-medium">
            {day(record.periodStart)} – {day(record.periodEnd)}
          </p>
          <p className="text-slate-500">
            {formatMoney(record.amount, record.currency)} · {record.reference}
          </p>
        </div>
        {voided ? (
          <span className="text-xs text-slate-500">Void</span>
        ) : (
          !open && (
            <button type="button" className={quietButton} onClick={() => setOpen(true)}>
              Void…
            </button>
          )
        )}
      </div>
      {open && !voided && (
        <form onSubmit={submit} aria-label="Void record" className="flex flex-wrap items-end gap-2">
          <label className="block grow text-sm font-medium">
            Why is this record wrong?
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className={inputClass} />
          </label>
          <button type="submit" className={primaryButton} disabled={voidIt.isPending}>
            Void
          </button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </li>
  );
}
