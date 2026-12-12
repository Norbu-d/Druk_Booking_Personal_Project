import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import type { BookingStatus, OwnVenue, VenueBooking } from '@druk/shared';
import { useState } from 'react';
import { formatMoney } from '../lib/money';
import { getVenueRevenue, listVenueBookings, listVenuePayouts } from '../lib/sales';
import { lastMonths, previousMonth, zonedMonthRange, zonedTime } from '../lib/time';
import { getMyVenue } from '../lib/venues';
import { MonthlyChart } from './MonthlyChart';
import { Card, inputClass, Notice, quietButton, Stat, titleCase } from './ui';
import { VENUE_QUERY } from './VenueProfilePage';

const STATUS_TABS: { id: BookingStatus | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'All' },
  { id: 'CONFIRMED', label: 'Confirmed' },
  { id: 'COMPLETED', label: 'Completed' },
  { id: 'CANCELLED', label: 'Cancelled' },
];

const STATUS_STYLE: Partial<Record<BookingStatus, string>> = {
  CONFIRMED: 'text-emerald-700',
  COMPLETED: 'text-slate-500',
  CANCELLED: 'text-red-700',
};

const dayIn = (iso: string, timeZone: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone });
const monthName = (month: string) => new Date(`${month}-15T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

/** Venue admin: the venue's bookings, its sales for a month and the statements the platform pays it. */
export function VenueSalesPage() {
  const venue = useQuery({ queryKey: VENUE_QUERY, queryFn: getMyVenue });
  if (venue.isPending) return <p className="text-slate-500">Loading…</p>;
  if (venue.isError) return <Notice tone="error">{venue.error.message}</Notice>;
  if (!venue.data) return <Notice tone="info">This account has no venue yet.</Notice>;
  if (venue.data.status !== 'APPROVED') return <Notice tone="info">Sales appear once your venue is approved and active.</Notice>;
  return (
    <div className="space-y-6">
      <MonthSales venue={venue.data} />
      <Trend venue={venue.data} />
      <Bookings venue={venue.data} />
      <Payouts venue={venue.data} />
    </div>
  );
}

function Trend({ venue }: { venue: OwnVenue }) {
  const [months] = useState(() => lastMonths(venue.timezone, 6));
  const reports = useQueries({
    queries: months.map((month) => ({
      queryKey: ['venue-revenue', venue.id, month],
      queryFn: () => {
        const r = zonedMonthRange(month, venue.timezone);
        return getVenueRevenue(venue.id, r.from, r.to);
      },
    })),
  });
  if (reports.some((r) => r.isPending)) return null;
  const failed = reports.find((r) => r.isError);
  if (failed?.error) return <Notice tone="error">{failed.error.message}</Notice>;
  const points = months.map((month, i) => {
    const line = reports[i]!.data!.totals.find((t) => t.currency === venue.currency);
    return {
      month,
      value: line?.venueNet ?? 0,
      details: [
        { label: 'Sales', value: line?.gross ?? 0 },
        { label: 'Refunds', value: line?.refunds ?? 0 },
      ],
    };
  });
  return (
    <Card title="Last 6 months" subtitle="Your earnings each month after the platform fee and refunds; the current month is so far.">
      <MonthlyChart title="Your earnings" points={points} currency={venue.currency} />
    </Card>
  );
}

function MonthSales({ venue }: { venue: OwnVenue }) {
  const [month, setMonth] = useState(() => previousMonth(venue.timezone));
  const range = zonedMonthRange(month, venue.timezone);
  const report = useQuery({ queryKey: ['venue-revenue', venue.id, month], queryFn: () => getVenueRevenue(venue.id, range.from, range.to) });

  return (
    <Card title="Sales" subtitle="Paid bookings by the day they were paid, refunds by the day they were refunded.">
      <label className="block max-w-xs text-sm font-medium">
        Month
        <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} className={inputClass} />
      </label>
      {report.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {report.isError && <Notice tone="error">{report.error.message}</Notice>}
      {report.data && report.data.totals.length === 0 && <p className="text-sm text-slate-500">No payments or refunds in {monthName(month)}.</p>}
      {report.data?.totals.map((t) => (
        <section key={t.currency} aria-label={`Sales ${t.currency}`} className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="Sales" value={formatMoney(t.gross, t.currency)} />
          <Stat label="Refunds" value={formatMoney(t.refunds, t.currency)} />
          <Stat label="Platform fee" value={formatMoney(t.platformFee, t.currency)} />
          <Stat label="Your earnings" value={formatMoney(t.venueNet, t.currency)} strong />
          <Stat label="Payments" value={String(t.paymentCount)} />
        </section>
      ))}
    </Card>
  );
}

function Bookings({ venue }: { venue: OwnVenue }) {
  const [status, setStatus] = useState<BookingStatus | 'ALL'>('ALL');
  const bookings = useInfiniteQuery({
    queryKey: ['venue-bookings', venue.id, status],
    queryFn: ({ pageParam }) => listVenueBookings(venue.id, status === 'ALL' ? undefined : status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = bookings.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Card title="Bookings" subtitle={`Newest first. Show times are in the venue's time zone (${venue.timezone}).`}>
      <div role="tablist" aria-label="Booking status" className="flex flex-wrap gap-2">
        {STATUS_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === status}
            onClick={() => setStatus(t.id)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${t.id === status ? 'bg-slate-900 text-white' : 'text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {bookings.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {bookings.isError && <Notice tone="error">{bookings.error.message}</Notice>}
      {bookings.isSuccess && items.length === 0 && <p className="text-sm text-slate-500">No bookings yet.</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((b) => (
          <BookingRow key={b.id} booking={b} timeZone={venue.timezone} />
        ))}
      </ul>
      {bookings.hasNextPage && (
        <button type="button" className={quietButton} disabled={bookings.isFetchingNextPage} onClick={() => void bookings.fetchNextPage()}>
          Load more
        </button>
      )}
    </Card>
  );
}

function BookingRow({ booking: b, timeZone }: { booking: VenueBooking; timeZone: string }) {
  return (
    <li className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm">
      <div>
        <p className="font-medium">
          {b.title} · {dayIn(b.startTime, timeZone)} {zonedTime(b.startTime, timeZone)}
        </p>
        <p className="text-slate-500">
          {b.customerName} · {b.seats.length > 0 ? b.seats.join(', ') : 'Whole court'}
        </p>
        {b.qrUsedAt && <p className="text-slate-500">Admitted {zonedTime(b.qrUsedAt, timeZone)}</p>}
      </div>
      <div className="text-right">
        <p className="font-semibold">{formatMoney(b.totalAmount, b.currency)}</p>
        <p className={STATUS_STYLE[b.bookingStatus] ?? 'text-slate-500'}>
          {titleCase(b.bookingStatus)}
          {b.refundAmount > 0 && ` · refunded ${formatMoney(b.refundAmount, b.currency)}`}
        </p>
      </div>
    </li>
  );
}

function Payouts({ venue }: { venue: OwnVenue }) {
  const payouts = useInfiniteQuery({
    queryKey: ['venue-payouts', venue.id],
    queryFn: ({ pageParam }) => listVenuePayouts(venue.id, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = payouts.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <Card title="Payouts" subtitle="Monthly statements of what Druk Booking owes you, and the bank transfer once it is sent.">
      {payouts.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {payouts.isError && <Notice tone="error">{payouts.error.message}</Notice>}
      {payouts.isSuccess && items.length === 0 && <p className="text-sm text-slate-500">No statements yet. They are made after each month ends.</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
            <div>
              <p className="font-medium">
                {dayIn(p.periodStart, venue.timezone)} – {dayIn(new Date(Date.parse(p.periodEnd) - 1).toISOString(), venue.timezone)}
              </p>
              <p className="text-slate-500">
                Sales {formatMoney(p.gross, p.currency)} · refunds {formatMoney(p.refunds, p.currency)} · fee {formatMoney(p.platformFee, p.currency)}
              </p>
            </div>
            <div className="text-right">
              <p className={`text-lg font-semibold ${p.netAmount < 0 ? 'text-red-700' : ''}`}>{formatMoney(p.netAmount, p.currency)}</p>
              {p.status === 'PAID' ? (
                <p className="text-emerald-700">
                  Paid {p.paidAt && dayIn(p.paidAt, venue.timezone)} · {p.reference}
                </p>
              ) : (
                <p className="text-amber-700">Transfer pending</p>
              )}
            </div>
          </li>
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
