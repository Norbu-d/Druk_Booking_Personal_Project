import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createScheduleSchema, createSlotsSchema, MAX_SLOT_DAYS, type Movie, type OwnVenue, type Resource, type Schedule } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { formatMoney, parseMoney } from '../lib/money';
import { listMovies, moviesQuery } from '../lib/movies';
import { cancelSchedule, createSchedule, createSlots, listResources, listSchedules } from '../lib/schedules';
import { endAfter, formatRuntime, nextDay, zonedDayRange, zonedTime, zonedToday, zonedToIso } from '../lib/time';
import { getMyVenue } from '../lib/venues';
import { ResourcesPanel, resourcesQuery } from './ResourcesPanel';
import { SeatEditor } from './SeatEditor';
import { Card, Feedback, inputClass, Notice, primaryButton, quietButton, titleCase } from './ui';
import { VENUE_QUERY } from './VenueProfilePage';

const schedulesQuery = (venueId: string, date: string) => ['schedules', venueId, date] as const;
const STATUS_STYLE: Record<string, string> = {
  UPCOMING: 'text-slate-600',
  ACTIVE: 'text-emerald-700',
  COMPLETED: 'text-slate-400',
  CANCELLED: 'text-red-700',
};

/** Venue admin: halls and courts, and the showtimes of one day (in the venue's time zone). */
export function SchedulesPage() {
  const venue = useQuery({ queryKey: VENUE_QUERY, queryFn: getMyVenue });
  if (venue.isPending) return <p className="text-slate-500">Loading…</p>;
  if (venue.isError) return <Notice tone="error">{venue.error.message}</Notice>;
  if (!venue.data) return <Notice tone="info">This account has no venue yet.</Notice>;
  if (venue.data.status !== 'APPROVED') return <Notice tone="info">Schedules can be managed once your venue is approved and active.</Notice>;
  return <Schedules venue={venue.data} />;
}

function Schedules({ venue }: { venue: OwnVenue }) {
  const resources = useQuery({ queryKey: resourcesQuery(venue.id), queryFn: () => listResources(venue.id) });
  const [date, setDate] = useState(() => zonedToday(venue.timezone));

  if (resources.isPending) return <p className="text-slate-500">Loading halls and courts…</p>;
  if (resources.isError) return <Notice tone="error">{resources.error.message}</Notice>;
  return (
    <div className="space-y-6">
      <DaySchedules venue={venue} date={date} onDate={setDate} />
      {resources.data.length > 0 && <ScheduleForm venue={venue} resources={resources.data} date={date} />}
      {resources.data.some((r) => !r.seatLayout) && <SlotsForm venue={venue} courts={resources.data.filter((r) => !r.seatLayout)} date={date} />}
      <ResourcesPanel venueId={venue.id} resources={resources.data} />
    </div>
  );
}

function DaySchedules({ venue, date, onDate }: { venue: OwnVenue; date: string; onDate: (d: string) => void }) {
  const queryClient = useQueryClient();
  const { from, to } = zonedDayRange(date, venue.timezone);
  const schedules = useQuery({ queryKey: schedulesQuery(venue.id, date), queryFn: () => listSchedules(venue.id, from, to) });
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const cancel = useMutation({
    mutationFn: (s: Schedule) => cancelSchedule(venue.id, s.id),
    onSuccess: async (s) => {
      await queryClient.invalidateQueries({ queryKey: ['schedules', venue.id] });
      setMessage({ tone: 'ok', text: `${s.title} cancelled; paid customers are refunded in full` });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  return (
    <Card title="Showtimes and slots" subtitle={`Times are in the venue's time zone (${venue.timezone}).`}>
      <label className="block max-w-xs text-sm font-medium">
        Day
        <input type="date" value={date} onChange={(e) => e.target.value && onDate(e.target.value)} className={inputClass} />
      </label>
      {schedules.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {schedules.isError && <Notice tone="error">{schedules.error.message}</Notice>}
      {schedules.data?.length === 0 && <p className="text-sm text-slate-500">Nothing scheduled on this day.</p>}
      {!!schedules.data?.length && (
        <table className="w-full text-left text-sm">
          <thead className="text-slate-500">
            <tr>
              <th className="py-1 font-normal">Time</th>
              <th className="py-1 font-normal">Title</th>
              <th className="py-1 font-normal">Hall or court</th>
              <th className="py-1 font-normal">Price</th>
              <th className="py-1 font-normal">Sold</th>
              <th className="py-1 font-normal">Status</th>
              <th />
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {schedules.data.map((s) => (
              <tr key={s.id}>
                <td className="py-2 font-medium tabular-nums">
                  {zonedTime(s.startTime, venue.timezone)}–{zonedTime(s.endTime, venue.timezone)}
                </td>
                <td className="py-2 font-medium">{s.title}</td>
                <td className="py-2">{s.resourceName}</td>
                <td className="py-2">{formatMoney(s.price, s.currency)}</td>
                <td className="py-2">
                  {s.totalCapacity - s.availableCount} / {s.totalCapacity}
                </td>
                <td className={`py-2 ${STATUS_STYLE[s.status] ?? ''}`}>{titleCase(s.status)}</td>
                <td className="space-x-2 py-2 text-right">
                  {s.status === 'UPCOMING' && (
                    <button type="button" className={quietButton} onClick={() => setEditing(s)}>
                      Seats
                    </button>
                  )}
                  {(s.status === 'UPCOMING' || s.status === 'ACTIVE') && (
                    <button
                      type="button"
                      className={quietButton}
                      disabled={cancel.isPending}
                      onClick={() => {
                        setMessage(null);
                        if (window.confirm(`Cancel ${s.title}? Every paid customer gets a full refund.`)) cancel.mutate(s);
                      }}
                    >
                      Cancel
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {editing && <SeatEditor key={editing.id} venueId={venue.id} schedule={editing} onClose={() => setEditing(null)} />}
      <Feedback message={message} />
    </Card>
  );
}

function ScheduleForm({ venue, resources, date }: { venue: OwnVenue; resources: Resource[]; date: string }) {
  const queryClient = useQueryClient();
  const [resourceId, setResourceId] = useState(resources[0]!.id);
  const movies = useQuery({ queryKey: moviesQuery(venue.id), queryFn: () => listMovies(venue.id) });
  const films = movies.data?.filter((m) => !m.archivedAt) ?? [];
  const [movieId, setMovieId] = useState('');
  const [title, setTitle] = useState('');
  const [start, setStart] = useState('18:00');
  const [end, setEnd] = useState('20:30');
  const movie: Movie | undefined = films.find((m) => m.id === movieId);
  /** A picked film sets the end time from its runtime (rounded up to 5 minutes); it can still be changed. */
  const pickMovie = (id: string) => {
    setMovieId(id);
    const m = films.find((f) => f.id === id);
    if (m) setEnd(endAfter(start, m.runtimeMinutes));
  };
  const changeStart = (t: string) => {
    setStart(t);
    if (movie) setEnd(endAfter(t, movie.runtimeMinutes));
  };
  const [price, setPrice] = useState('');
  const [typePrices, setTypePrices] = useState<{ VIP: string; PREMIUM: string }>({ VIP: '', PREMIUM: '' });
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const create = useMutation({
    mutationFn: (input: Parameters<typeof createSchedule>[1]) => createSchedule(venue.id, input),
    onSuccess: async (s) => {
      await queryClient.invalidateQueries({ queryKey: ['schedules', venue.id] });
      setMessage({ tone: 'ok', text: `${s.title} added at ${zonedTime(s.startTime, venue.timezone)}` });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  const resource = resources.find((r) => r.id === resourceId) ?? resources[0]!;
  const rowTypes = new Set(resource.seatLayout?.rows.map((r) => r.seatType) ?? []);
  const endsNextDay = end <= start;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const standard = parseMoney(price);
    if (standard === null) return setMessage({ tone: 'error', text: 'Enter the price in Nu, like 300 or 300.50' });
    const seatTypePrices: { VIP?: number; PREMIUM?: number } = {};
    for (const t of ['VIP', 'PREMIUM'] as const) {
      if (!rowTypes.has(t) || !typePrices[t].trim()) continue;
      const p = parseMoney(typePrices[t]);
      if (p === null) return setMessage({ tone: 'error', text: `Enter the ${titleCase(t)} price in Nu` });
      seatTypePrices[t] = p;
    }
    const input = {
      resourceId: resource.id,
      ...(movie ? { movieId: movie.id } : { title }),
      startTime: zonedToIso(date, start, venue.timezone),
      endTime: zonedToIso(endsNextDay ? nextDay(date) : date, end, venue.timezone),
      price: standard,
      seatTypePrices,
    };
    const parsed = createScheduleSchema.safeParse(input);
    if (!parsed.success) return setMessage({ tone: 'error', text: parsed.error.issues[0]?.message ?? 'Check the fields' });
    create.mutate(parsed.data);
  };

  return (
    <Card title="Add a showtime" subtitle={`On ${date}. Seats come from the hall's layout.`} label="Add a showtime">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Hall or court
            <select value={resource.id} onChange={(e) => setResourceId(e.target.value)} className={inputClass}>
              {resources.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          {films.length > 0 && (
            <label className="block text-sm font-medium">
              Film
              <select value={movieId} onChange={(e) => pickMovie(e.target.value)} className={inputClass}>
                <option value="">Other (type a title)</option>
                {films.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title} ({formatRuntime(m.runtimeMinutes)})
                  </option>
                ))}
              </select>
            </label>
          )}
          {!movie && (
            <label className="block text-sm font-medium">
              Title
              <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} placeholder="Film name, or Futsal" className={inputClass} />
            </label>
          )}
          <label className="block text-sm font-medium">
            Starts
            <input type="time" value={start} onChange={(e) => changeStart(e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Ends{endsNextDay && <span className="ml-2 text-xs font-normal text-amber-700">next day</span>}
            <input type="time" value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            {resource.seatLayout ? 'Standard seat price (Nu)' : 'Price (Nu)'}
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="300" className={inputClass} />
          </label>
          {(['PREMIUM', 'VIP'] as const)
            .filter((t) => rowTypes.has(t))
            .map((t) => (
              <label key={t} className="block text-sm font-medium">
                {titleCase(t)} seat price (Nu, empty = standard)
                <input value={typePrices[t]} onChange={(e) => setTypePrices((p) => ({ ...p, [t]: e.target.value }))} inputMode="decimal" className={inputClass} />
              </label>
            ))}
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={create.isPending || (!movie && !title.trim()) || !price.trim()} className={primaryButton}>
            {create.isPending ? 'Adding…' : 'Add showtime'}
          </button>
          <Feedback message={message} />
        </div>
      </form>
    </Card>
  );
}

/** Futsal and other courts: generate equal slots every day of a range, in the venue time zone. */
function SlotsForm({ venue, courts, date }: { venue: OwnVenue; courts: Resource[]; date: string }) {
  const queryClient = useQueryClient();
  const [resourceId, setResourceId] = useState(courts[0]!.id);
  const [title, setTitle] = useState('Futsal');
  const [fromDate, setFromDate] = useState(date);
  const [toDate, setToDate] = useState(date);
  const [dailyStart, setDailyStart] = useState('06:00');
  const [dailyEnd, setDailyEnd] = useState('22:00');
  const [slotMinutes, setSlotMinutes] = useState(60);
  const [price, setPrice] = useState('');
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const create = useMutation({
    mutationFn: (input: Parameters<typeof createSlots>[1]) => createSlots(venue.id, input),
    onSuccess: async (created) => {
      await queryClient.invalidateQueries({ queryKey: ['schedules', venue.id] });
      setMessage({ tone: 'ok', text: `${created} slots added` });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  const court = courts.find((c) => c.id === resourceId) ?? courts[0]!;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const minor = parseMoney(price);
    if (minor === null) return setMessage({ tone: 'error', text: 'Enter the price per slot in Nu, like 800' });
    const parsed = createSlotsSchema.safeParse({ resourceId: court.id, title, fromDate, toDate, dailyStart, dailyEnd, slotMinutes, price: minor });
    if (!parsed.success) return setMessage({ tone: 'error', text: parsed.error.issues[0]?.message ?? 'Check the fields' });
    create.mutate(parsed.data);
  };

  return (
    <Card title="Add court slots" subtitle={`Equal slots every day from the first to the last date (at most ${MAX_SLOT_DAYS} days). Any overlap cancels the whole request.`} label="Add court slots">
      <form onSubmit={submit} className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-medium">
            Court
            <select value={court.id} onChange={(e) => setResourceId(e.target.value)} className={inputClass}>
              {courts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Slot title
            <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={160} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            First day
            <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Last day
            <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Opens
            <input type="time" value={dailyStart} onChange={(e) => setDailyStart(e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Closes
            <input type="time" value={dailyEnd} onChange={(e) => setDailyEnd(e.target.value)} className={inputClass} />
          </label>
          <label className="block text-sm font-medium">
            Slot length
            <select value={slotMinutes} onChange={(e) => setSlotMinutes(Number(e.target.value))} className={inputClass}>
              {[30, 45, 60, 90, 120].map((m) => (
                <option key={m} value={m}>
                  {m} minutes
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-medium">
            Price per slot (Nu)
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" placeholder="800" className={inputClass} />
          </label>
        </div>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={create.isPending || !title.trim() || !price.trim()} className={primaryButton}>
            {create.isPending ? 'Adding…' : 'Add slots'}
          </button>
          <Feedback message={message} />
        </div>
      </form>
    </Card>
  );
}
