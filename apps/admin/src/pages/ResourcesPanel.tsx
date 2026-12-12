import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createResourceSchema, MAX_RESOURCES_PER_VENUE, type Resource, type SeatType } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { createResource, deleteResource } from '../lib/schedules';
import { Card, Feedback, inputClass, primaryButton, quietButton, titleCase } from './ui';

export const resourcesQuery = (venueId: string) => ['resources', venueId] as const;

interface RowDraft {
  seats: number;
  seatType: SeatType;
}

/** Row labels A..Z, then AA, AB.. (the API allows 1-2 capital letters, at most 52 rows). */
export const rowLabel = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)));

/** Halls (seated) and courts or lanes (booked whole) of the venue. */
export function ResourcesPanel({ venueId, resources }: { venueId: string; resources: Resource[] }) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const remove = useMutation({
    mutationFn: (id: string) => deleteResource(venueId, id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: resourcesQuery(venueId) }),
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  return (
    <Card title="Halls and courts" subtitle="A hall has numbered seats; a court, lane or pitch is booked whole.">
      {resources.length === 0 ? (
        <p className="text-sm text-slate-500">Nothing yet. Add your first hall or court below.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {resources.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-3 py-2">
              <div>
                <p className="font-medium">{r.name}</p>
                <p className="text-sm text-slate-500">{r.seatLayout ? `${r.seatCount} seats in ${r.seatLayout.rows.length} rows` : 'Booked whole'}</p>
              </div>
              <button
                type="button"
                className={quietButton}
                disabled={remove.isPending}
                onClick={() => {
                  setMessage(null);
                  if (window.confirm(`Remove ${r.name}? Past schedules keep their records.`)) remove.mutate(r.id);
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      )}
      <Feedback message={message} />
      {resources.length < MAX_RESOURCES_PER_VENUE && <ResourceForm venueId={venueId} />}
    </Card>
  );
}

function ResourceForm({ venueId }: { venueId: string }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [seated, setSeated] = useState(true);
  const [rows, setRows] = useState<RowDraft[]>([{ seats: 10, seatType: 'STANDARD' }]);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const create = useMutation({
    mutationFn: (input: Parameters<typeof createResource>[1]) => createResource(venueId, input),
    onSuccess: async (r) => {
      await queryClient.invalidateQueries({ queryKey: resourcesQuery(venueId) });
      setName('');
      setMessage({ tone: 'ok', text: `${r.name} added` });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  const total = rows.reduce((n, r) => n + r.seats, 0);
  const setRow = (i: number, patch: Partial<RowDraft>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setMessage(null);
    const input = { name, seatLayout: seated ? { rows: rows.map((r, i) => ({ label: rowLabel(i), ...r })) } : null };
    const parsed = createResourceSchema.safeParse(input);
    if (!parsed.success) return setMessage({ tone: 'error', text: parsed.error.issues[0]?.message ?? 'Check the fields' });
    create.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} aria-label="Add a hall or court" className="space-y-3 border-t border-slate-100 pt-4">
      <h4 className="font-medium">Add a hall or court</h4>
      <label className="block text-sm font-medium">
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Hall 1, Court A" className={inputClass} />
      </label>
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Kind</legend>
        <label className="flex items-center gap-2">
          <input type="radio" checked={seated} onChange={() => setSeated(true)} /> Seated hall
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={!seated} onChange={() => setSeated(false)} /> Booked whole (court, lane, pitch)
        </label>
      </fieldset>
      {seated && (
        <div className="space-y-2">
          <p className="text-sm text-slate-500">
            {rows.length} rows, {total} seats. The layout cannot change later; add a new hall for a new layout.
          </p>
          <ul className="space-y-1">
            {rows.map((r, i) => (
              <li key={i} className="flex items-center gap-2 text-sm">
                <span className="w-8 font-semibold tabular-nums">{rowLabel(i)}</span>
                <input
                  aria-label={`Row ${rowLabel(i)} seats`}
                  type="number"
                  min={1}
                  max={60}
                  value={r.seats}
                  onChange={(e) => setRow(i, { seats: Math.trunc(Number(e.target.value)) || 0 })}
                  className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right"
                />
                <span>seats</span>
                <select
                  aria-label={`Row ${rowLabel(i)} type`}
                  value={r.seatType}
                  onChange={(e) => setRow(i, { seatType: e.target.value as SeatType })}
                  className="rounded-lg border border-slate-300 px-2 py-1"
                >
                  {(['STANDARD', 'PREMIUM', 'VIP'] as const).map((t) => (
                    <option key={t} value={t}>
                      {titleCase(t)}
                    </option>
                  ))}
                </select>
                {rows.length > 1 && (
                  <button type="button" onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))} className="text-slate-500 hover:text-red-700">
                    Remove
                  </button>
                )}
              </li>
            ))}
          </ul>
          {rows.length < 52 && (
            <button type="button" onClick={() => setRows((rs) => [...rs, { ...(rs.at(-1) ?? { seats: 10, seatType: 'STANDARD' }) }])} className="text-sm font-medium text-valley hover:text-navy">
              + Add a row
            </button>
          )}
        </div>
      )}
      <div className="flex items-center gap-3">
        <button type="submit" disabled={create.isPending || !name.trim()} className={primaryButton}>
          {create.isPending ? 'Adding…' : 'Add'}
        </button>
        <Feedback message={message} />
      </div>
    </form>
  );
}
