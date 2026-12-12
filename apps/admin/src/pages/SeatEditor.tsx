import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Schedule, ScheduleDetail, Seat } from '@druk/shared';
import { useState } from 'react';
import { getScheduleDetail, setSeatsBlocked } from '../lib/schedules';
import { Feedback, Notice, primaryButton, quietButton } from './ui';

type Look = 'free' | 'blocked' | 'held' | 'sold';
const look = (s: Seat): Look => (s.blocked ? 'blocked' : s.state === 'LOCKED' ? 'held' : s.state === 'BOOKED' ? 'sold' : 'free');
const LOOK_STYLE: Record<Look, string> = {
  free: 'border border-slate-300 bg-white text-slate-600 hover:border-slate-500',
  blocked: 'bg-slate-700 text-white',
  held: 'bg-amber-200 text-amber-900',
  sold: 'bg-slate-200 text-slate-400',
};
const LOOK_LABEL: Record<Look, string> = { free: 'For sale', blocked: 'Blocked', held: 'Being booked', sold: 'Sold' };

/** Rows in layout order (A..Z, AA..), seats by number. */
function rows(seats: Seat[]): { label: string; seats: Seat[] }[] {
  const byRow = new Map<string, Seat[]>();
  for (const s of seats) {
    const label = /^([A-Z]{1,2})\d+$/.exec(s.identifier)?.[1] ?? s.identifier;
    byRow.set(label, [...(byRow.get(label) ?? []), s]);
  }
  const num = (s: Seat) => Number(/\d+$/.exec(s.identifier)?.[0] ?? 0);
  return [...byRow.entries()].sort(([a], [b]) => a.length - b.length || a.localeCompare(b)).map(([label, r]) => ({ label, seats: r.sort((x, y) => num(x) - num(y)) }));
}

/** Venue admin: take seats of one upcoming showtime out of sale (broken seats, house seats) or put them back. */
export function SeatEditor({ venueId, schedule, onClose }: { venueId: string; schedule: Schedule; onClose: () => void }) {
  const queryClient = useQueryClient();
  const detail = useQuery({ queryKey: ['schedule-detail', schedule.id], queryFn: () => getScheduleDetail(schedule.id) });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const change = useMutation({
    mutationFn: (blocked: boolean) => setSeatsBlocked(venueId, schedule.id, [...picked], blocked),
    onMutate: () => setMessage(null),
    onSuccess: async (r, blocked) => {
      setPicked(new Set());
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['schedule-detail', schedule.id] }),
        queryClient.invalidateQueries({ queryKey: ['schedules', venueId] }),
      ]);
      const done = `${r.changed} seat${r.changed === 1 ? '' : 's'} ${blocked ? 'blocked' : 'back on sale'}`;
      setMessage({ tone: 'ok', text: r.skipped.length ? `${done}; ${r.skipped.join(', ')} left as is (a customer holds or bought them)` : done });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  const editable = (s: Seat) => look(s) === 'free' || look(s) === 'blocked';
  const toggle = (ids: string[]) =>
    setPicked((prev) => {
      const next = new Set(prev);
      const all = ids.every((id) => next.has(id));
      for (const id of ids) {
        if (all) next.delete(id);
        else next.add(id);
      }
      return next;
    });

  return (
    <section aria-label={`Seats of ${schedule.title}`} className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold">Seats: {schedule.title}</h3>
          <p className="text-sm text-slate-500">Click seats, or a row letter for the whole row, then block or unblock them. Blocked seats show as taken to customers.</p>
        </div>
        <button type="button" className={quietButton} onClick={onClose}>
          Close
        </button>
      </div>
      {detail.isPending && <p className="text-sm text-slate-500">Loading seats…</p>}
      {detail.isError && <Notice tone="error">{detail.error.message}</Notice>}
      {detail.data && <Grid detail={detail.data} picked={picked} editable={editable} toggle={toggle} />}
      <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
        {(Object.keys(LOOK_STYLE) as Look[]).map((l) => (
          <span key={l} className="flex items-center gap-1.5">
            <span className={`inline-block h-3.5 w-3.5 rounded ${LOOK_STYLE[l]}`} />
            {LOOK_LABEL[l]}
          </span>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={primaryButton} disabled={picked.size === 0 || change.isPending} onClick={() => change.mutate(true)}>
          Block {picked.size || ''} selected
        </button>
        <button type="button" className={quietButton} disabled={picked.size === 0 || change.isPending} onClick={() => change.mutate(false)}>
          Put back on sale
        </button>
        {picked.size > 0 && (
          <button type="button" className="text-sm text-slate-500 underline" onClick={() => setPicked(new Set())}>
            Clear selection
          </button>
        )}
      </div>
      <Feedback message={message} />
    </section>
  );
}

function Grid({ detail, picked, editable, toggle }: { detail: ScheduleDetail; picked: Set<string>; editable: (s: Seat) => boolean; toggle: (ids: string[]) => void }) {
  if (detail.seats.length === 1 && detail.seats[0]!.identifier === 'WHOLE') {
    const s = detail.seats[0]!;
    return (
      <button
        type="button"
        aria-pressed={picked.has(s.id)}
        disabled={!editable(s)}
        onClick={() => toggle([s.id])}
        className={`rounded-lg px-4 py-2 text-sm ${LOOK_STYLE[look(s)]} ${picked.has(s.id) ? 'ring-2 ring-amber-500 ring-offset-1' : ''}`}
      >
        Whole court · {LOOK_LABEL[look(s)]}
      </button>
    );
  }
  return (
    <div className="overflow-x-auto">
      <div className="inline-flex flex-col gap-1.5">
        {rows(detail.seats).map((row) => (
          <div key={row.label} className="flex items-center gap-1">
            <button
              type="button"
              aria-label={`Select row ${row.label}`}
              onClick={() => toggle(row.seats.filter(editable).map((s) => s.id))}
              className="w-7 rounded text-xs font-semibold text-slate-500 hover:bg-slate-200"
            >
              {row.label}
            </button>
            {row.seats.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-label={`${s.identifier}, ${LOOK_LABEL[look(s)]}`}
                aria-pressed={picked.has(s.id)}
                disabled={!editable(s)}
                onClick={() => toggle([s.id])}
                className={`h-7 w-7 rounded text-[10px] ${LOOK_STYLE[look(s)]} ${picked.has(s.id) ? 'ring-2 ring-amber-500 ring-offset-1' : ''}`}
              >
                {s.identifier.slice(row.label.length)}
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
