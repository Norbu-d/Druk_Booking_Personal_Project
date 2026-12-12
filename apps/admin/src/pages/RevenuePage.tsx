import { useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { markPayoutPaidSchema, type Payout, type PayoutStatus, type RevenueLine, type VenueRevenue } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { createPayout, getRevenue, listPayouts, markPayoutPaid } from '../lib/ledger';
import { formatMoney } from '../lib/money';
import { listMismatches } from '../lib/subscriptions';
import { lastMonths, previousMonth, zonedMonthRange } from '../lib/time';
import { MonthlyChart } from './MonthlyChart';
import { Card, Feedback, inputClass, Notice, primaryButton, quietButton, Stat } from './ui';

/** Reports and payout periods follow Bhutan time, where every venue is today. */
const PLATFORM_TZ = 'Asia/Thimphu';
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: PLATFORM_TZ });
const monthName = (month: string) => new Date(`${month}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** Super admin: platform revenue per month, venue statements (payouts) and their bank transfers. */
export function RevenuePage() {
  const [month, setMonth] = useState(() => previousMonth(PLATFORM_TZ));
  const [openedAt] = useState(() => Date.now());
  const range = zonedMonthRange(month, PLATFORM_TZ);
  const ended = Date.parse(range.to) <= openedAt;
  const report = useQuery({ queryKey: ['revenue', month], queryFn: () => getRevenue(range.from, range.to) });

  return (
    <div className="space-y-6">
      <label className="block max-w-xs text-sm font-medium">
        Month
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className={inputClass} />
      </label>
      {report.isPending && <p className="text-slate-500">Loading…</p>}
      {report.isError && <Notice tone="error">{report.error.message}</Notice>}
      {report.data && (
        <>
          <Totals lines={report.data.totals} month={month} />
          <VenueTable venues={report.data.venues} range={range} ended={ended} />
        </>
      )}
      <Trend />
      <Payouts />
      <Mismatches />
    </div>
  );
}

/** Platform fee per month, last 6 months in Bhutan time (BTN; other currencies are in the month report). */
function Trend() {
  const [months] = useState(() => lastMonths(PLATFORM_TZ, 6));
  const reports = useQueries({
    queries: months.map((m) => ({
      queryKey: ['revenue', m],
      queryFn: () => {
        const r = zonedMonthRange(m, PLATFORM_TZ);
        return getRevenue(r.from, r.to);
      },
    })),
  });
  if (reports.some((r) => r.isPending)) return null;
  const failed = reports.find((r) => r.isError);
  if (failed?.error) return <Notice tone="error">{failed.error.message}</Notice>;
  const points = months.map((m, i) => {
    const line = reports[i]!.data!.totals.find((t) => t.currency === 'BTN');
    return {
      month: m,
      value: line?.platformFee ?? 0,
      details: [
        { label: 'Sales', value: line?.gross ?? 0 },
        { label: 'Refunds', value: line?.refunds ?? 0 },
        { label: 'Owed to venues', value: line?.venueNet ?? 0 },
      ],
    };
  });
  return (
    <Card title="Last 6 months" subtitle="Platform fee earned each month (Nu); the current month is so far.">
      <MonthlyChart title="Platform fee" points={points} currency="BTN" />
    </Card>
  );
}

function Totals({ lines, month }: { lines: RevenueLine[]; month: string }) {
  if (lines.length === 0) return <Notice tone="info">No payments or refunds in {monthName(month)}.</Notice>;
  return (
    <div className="space-y-3">
      {lines.map((t) => (
        <section key={t.currency} aria-label={`Totals ${t.currency}`} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="Sales" value={formatMoney(t.gross, t.currency)} />
          <Stat label="Refunds" value={formatMoney(t.refunds, t.currency)} />
          <Stat label="Platform fee" value={formatMoney(t.platformFee, t.currency)} strong />
          <Stat label="Owed to venues" value={formatMoney(t.venueNet, t.currency)} />
          <Stat label="Payments" value={String(t.paymentCount)} />
        </section>
      ))}
    </div>
  );
}

function VenueTable({ venues, range, ended }: { venues: VenueRevenue[]; range: { from: string; to: string }; ended: boolean }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const create = useMutation({
    mutationFn: (v: VenueRevenue) => createPayout({ venueId: v.venueId, currency: v.currency, periodStart: range.from, periodEnd: range.to }),
    onMutate: () => setMessage(null),
    onSuccess: async (p) => {
      await queryClient.invalidateQueries({ queryKey: ['payouts'] });
      setMessage({ tone: 'ok', text: `Statement for ${p.venueName}: ${formatMoney(p.netAmount, p.currency)} to pay` });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });
  if (venues.length === 0) return null;

  return (
    <Card title="By venue" subtitle={ended ? 'Create a statement to freeze what each venue is owed for this month.' : 'Statements can be created once the month has ended.'}>
      <table className="w-full text-left text-sm">
        <thead className="text-slate-500">
          <tr>
            <th className="py-1 font-normal">Venue</th>
            <th className="py-1 text-right font-normal">Sales</th>
            <th className="py-1 text-right font-normal">Refunds</th>
            <th className="py-1 text-right font-normal">Fee</th>
            <th className="py-1 text-right font-normal">Venue net</th>
            <th />
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {venues.map((v) => (
            <tr key={`${v.venueId}-${v.currency}`}>
              <td className="py-2 font-medium">{v.venueName}</td>
              <td className="py-2 text-right">{formatMoney(v.gross, v.currency)}</td>
              <td className="py-2 text-right">{formatMoney(v.refunds, v.currency)}</td>
              <td className="py-2 text-right">{formatMoney(v.platformFee, v.currency)}</td>
              <td className={`py-2 text-right font-medium ${v.venueNet < 0 ? 'text-red-700' : ''}`}>{formatMoney(v.venueNet, v.currency)}</td>
              <td className="py-2 text-right">
                {ended && (
                  <button type="button" className={quietButton} disabled={create.isPending} onClick={() => create.mutate(v)}>
                    Create statement
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs text-slate-500">A negative net means the venue owes the platform (refunds larger than sales).</p>
      <Feedback message={message} />
    </Card>
  );
}

function Payouts() {
  const [status, setStatus] = useState<PayoutStatus>('PENDING');
  const payouts = useInfiniteQuery({
    queryKey: ['payouts', status],
    queryFn: ({ pageParam }) => listPayouts(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = payouts.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Card title="Payouts" subtitle="Statements to transfer to venues. Record the bank reference once the money is sent.">
      <div role="tablist" aria-label="Payout status" className="flex gap-2">
        {(['PENDING', 'PAID'] as const).map((s) => (
          <button
            key={s}
            role="tab"
            aria-selected={s === status}
            onClick={() => setStatus(s)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${s === status ? 'bg-slate-900 text-white' : 'text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          >
            {s === 'PENDING' ? 'To pay' : 'Paid'}
          </button>
        ))}
      </div>
      {payouts.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {payouts.isError && <Notice tone="error">{payouts.error.message}</Notice>}
      {payouts.isSuccess && items.length === 0 && <p className="text-sm text-slate-500">{status === 'PENDING' ? 'Nothing to pay.' : 'No paid statements yet.'}</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((p) => (
          <PayoutRow key={p.id} payout={p} />
        ))}
      </ul>
      {payouts.hasNextPage && (
        <button type="button" className={quietButton} disabled={payouts.isFetchingNextPage} onClick={() => void payouts.fetchNextPage()}>
          Load more
        </button>
      )}
    </Card>
  );
}

function PayoutRow({ payout }: { payout: Payout }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reference, setReference] = useState('');
  const [error, setError] = useState<string | null>(null);
  const pay = useMutation({
    mutationFn: (ref: string) => markPayoutPaid(payout.id, ref),
    onMutate: () => setError(null),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['payouts'] }),
    onError: (e) => setError(e.message),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = markPayoutPaidSchema.safeParse({ reference });
    if (!parsed.success) return setError('Enter the bank transfer reference');
    pay.mutate(parsed.data.reference);
  };

  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{payout.venueName}</p>
          <p className="text-slate-500">
            {day(payout.periodStart)} – {day(new Date(Date.parse(payout.periodEnd) - 1).toISOString())} · {payout.paymentCount} payments
          </p>
        </div>
        <div className="text-right">
          <p className={`text-lg font-semibold ${payout.netAmount < 0 ? 'text-red-700' : ''}`}>{formatMoney(payout.netAmount, payout.currency)}</p>
          {payout.status === 'PAID' ? (
            <p className="text-emerald-700">
              Paid {payout.paidAt && day(payout.paidAt)} · {payout.reference}
            </p>
          ) : (
            !open && (
              <button type="button" className={quietButton} onClick={() => setOpen(true)}>
                Mark paid…
              </button>
            )
          )}
        </div>
      </div>
      {open && payout.status === 'PENDING' && (
        <form onSubmit={submit} aria-label={`Mark ${payout.venueName} paid`} className="flex flex-wrap items-end gap-2">
          <label className="block grow text-sm font-medium">
            Bank transfer reference
            <input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={120} className={inputClass} />
          </label>
          <button type="submit" className={primaryButton} disabled={pay.isPending}>
            Mark paid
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


/** Payments a provider reported with another amount: the booking was not confirmed; settle them in the provider dashboard. */
function Mismatches() {
  const list = useQuery({ queryKey: ['mismatches'], queryFn: () => listMismatches() });
  return (
    <Card title="Payment mismatches" subtitle="The provider reported a different amount, so the booking was not confirmed. Refund or settle these in the provider's dashboard.">
      {list.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {list.isError && <Notice tone="error">{list.error.message}</Notice>}
      {list.data?.items.length === 0 && <p className="text-sm text-slate-500">None. Every payment matched its booking.</p>}
      {!!list.data?.items.length && (
        <ul className="divide-y divide-slate-100 text-sm">
          {list.data.items.map((m) => (
            <li key={m.paymentId} className="flex flex-wrap justify-between gap-2 py-2">
              <div>
                <p className="font-medium">{m.venueName}</p>
                <p className="text-slate-500">
                  {m.method} · {m.transactionRef ?? 'no reference'} · {day(m.detectedAt)}
                </p>
              </div>
              <p className="text-right">
                expected {formatMoney(m.expectedAmount, m.expectedCurrency)}
                <br />
                <span className="font-semibold text-red-700">reported {formatMoney(m.reportedAmount, m.reportedCurrency)}</span>
              </p>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
