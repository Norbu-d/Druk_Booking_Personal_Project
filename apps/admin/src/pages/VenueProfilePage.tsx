import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type OwnVenue, type RefundPolicy, type RefundRule, refundPolicySchema, updateVenueSchema, type UpdateVenueInput } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { getMyVenue, updateVenue } from '../lib/venues';

const VENUE_QUERY = ['my-venue'] as const;
const STATUS_STYLE: Record<string, string> = {
  APPROVED: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  PENDING: 'bg-amber-50 text-amber-700 ring-amber-200',
  REJECTED: 'bg-red-50 text-red-700 ring-red-200',
  SUSPENDED: 'bg-red-50 text-red-700 ring-red-200',
};
const inputClass = 'mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200';
const saveClass = 'rounded-full bg-amber-500 px-5 py-2 font-semibold text-slate-900 hover:bg-amber-400 disabled:opacity-60';

/** Venue admin: their venue's details, contact fields and refund policy (new bookings only). */
export function VenueProfilePage() {
  const venue = useQuery({ queryKey: VENUE_QUERY, queryFn: getMyVenue });

  if (venue.isPending) return <p className="text-slate-500">Loading your venue…</p>;
  if (venue.isError) return <Notice tone="error">{venue.error.message}</Notice>;
  if (!venue.data) return <Notice tone="info">This account has no venue yet.</Notice>;

  const v = venue.data;
  const editable = v.status === 'APPROVED';
  return (
    <div className="space-y-6">
      <VenueSummary venue={v} />
      {!editable && (
        <Notice tone="info">
          {v.status === 'SUSPENDED'
            ? 'Your venue is suspended, so its details cannot be changed. Contact support.'
            : 'Details can be edited once your venue is approved.'}
        </Notice>
      )}
      {editable && (
        <>
          <ContactForm venue={v} />
          <RefundPolicyForm venue={v} />
        </>
      )}
    </div>
  );
}

function VenueSummary({ venue }: { venue: OwnVenue }) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold">{venue.name}</h2>
          <p className="text-slate-500">
            {titleCase(venue.venueType)} · {venue.location}, {venue.city}
          </p>
        </div>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${STATUS_STYLE[venue.status] ?? ''}`}>{titleCase(venue.status)}</span>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-4 text-sm sm:grid-cols-3">
        <Fact label="Commission" value={`${venue.commissionRateBps / 100}% per booking`} />
        <Fact label="Currency" value={venue.currency} />
        <Fact label="Time zone" value={venue.timezone} />
      </dl>
      <p className="mt-4 text-xs text-slate-500">Name, type and city changes go through support.</p>
    </section>
  );
}

function ContactForm({ venue }: { venue: OwnVenue }) {
  const [description, setDescription] = useState(venue.description ?? '');
  const [phone, setPhone] = useState(venue.phone);
  const [email, setEmail] = useState(venue.email);
  const save = useSaveVenue(venue.id);

  const changes: UpdateVenueInput = {
    ...(description.trim() !== (venue.description ?? '') ? { description: description.trim() || null } : {}),
    ...(phone.trim() !== venue.phone ? { phone: phone.trim() } : {}),
    ...(email.trim() !== venue.email ? { email: email.trim() } : {}),
  };
  const dirty = Object.keys(changes).length > 0;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = updateVenueSchema.safeParse(changes);
    if (!parsed.success) return save.fail(parsed.error.issues[0]?.message ?? 'Check the fields');
    save.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5" aria-label="Contact details">
      <h3 className="text-lg font-semibold">Contact details</h3>
      <label className="block text-sm font-medium">
        Description
        <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={2000} className={inputClass} />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium">
          Phone
          <input value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" className={inputClass} />
        </label>
        <label className="block text-sm font-medium">
          Email
          <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" className={inputClass} />
        </label>
      </div>
      <SaveRow save={save} disabled={!dirty} />
    </form>
  );
}

function RefundPolicyForm({ venue }: { venue: OwnVenue }) {
  const [rules, setRules] = useState<RefundRule[]>(venue.refundPolicy);
  const save = useSaveVenue(venue.id);
  const parsed = refundPolicySchema.safeParse(rules);
  const dirty = JSON.stringify(rules) !== JSON.stringify(venue.refundPolicy);

  const setRule = (i: number, patch: Partial<RefundRule>) => setRules((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!parsed.success) return save.fail(parsed.error.issues[0]?.message ?? 'Check the rules');
    save.mutate({ refundPolicy: parsed.data });
  };

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5" aria-label="Refund policy">
      <div>
        <h3 className="text-lg font-semibold">Refund policy</h3>
        <p className="text-sm text-slate-500">Applies to new bookings only; existing bookings keep the policy they were booked under.</p>
      </div>
      <ul className="space-y-2">
        {rules.map((r, i) => (
          <li key={i} className="flex flex-wrap items-center gap-2 text-sm">
            <span>Cancel at least</span>
            <NumberField label={`Rule ${i + 1} hours`} value={r.hoursBefore} max={720} onChange={(n) => setRule(i, { hoursBefore: n })} />
            <span>hours before the start:</span>
            <NumberField label={`Rule ${i + 1} percent`} value={r.percent} max={100} onChange={(n) => setRule(i, { percent: n })} />
            <span>% back</span>
            {rules.length > 1 && (
              <button type="button" onClick={() => setRules((rs) => rs.filter((_, j) => j !== i))} className="ml-auto text-slate-500 hover:text-red-700">
                Remove
              </button>
            )}
          </li>
        ))}
      </ul>
      {rules.length < 6 && (
        <button
          type="button"
          onClick={() => setRules((rs) => [...rs, { hoursBefore: Math.max(0, (rs.at(-1)?.hoursBefore ?? 1) - 1), percent: 0 }])}
          className="text-sm font-medium text-amber-700 hover:text-amber-600"
        >
          + Add a rule
        </button>
      )}
      <div className="rounded-lg bg-slate-50 p-3 text-sm" aria-live="polite">
        {parsed.success ? <PolicyPreview policy={parsed.data} /> : <span className="text-red-700">{parsed.error.issues[0]?.message}</span>}
      </div>
      <SaveRow save={save} disabled={!dirty || !parsed.success} />
    </form>
  );
}

/** What customers will read: one line per rule, then what happens after the last one. */
export function PolicyPreview({ policy }: { policy: RefundPolicy }) {
  const last = policy.at(-1)!;
  return (
    <ul className="space-y-1">
      {policy.map((r) => (
        <li key={r.hoursBefore}>
          {r.hoursBefore === 0 ? 'Cancel any time before the start' : `Cancel ${r.hoursBefore} h or more before the start`}: {r.percent}% back
        </li>
      ))}
      {last.hoursBefore > 0 && <li className="text-slate-500">Later than {last.hoursBefore} h before the start: no refund</li>}
    </ul>
  );
}

function NumberField({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (n: number) => void }) {
  return (
    <input
      aria-label={label}
      type="number"
      min={0}
      max={max}
      step={1}
      value={value}
      onChange={(e) => onChange(Math.trunc(Number(e.target.value)) || 0)}
      className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-right focus:border-amber-500 focus:outline-none"
    />
  );
}

type Save = ReturnType<typeof useSaveVenue>;

/** One save action per form: its own pending, error and saved states; refreshes the venue on success. */
function useSaveVenue(id: string) {
  const queryClient = useQueryClient();
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const mutation = useMutation({
    mutationFn: (input: UpdateVenueInput) => updateVenue(id, input),
    onMutate: () => setMessage(null),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: VENUE_QUERY });
      setMessage({ tone: 'ok', text: 'Saved' });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });
  return { mutate: mutation.mutate, isPending: mutation.isPending, message, fail: (text: string) => setMessage({ tone: 'error', text }) };
}

function SaveRow({ save, disabled }: { save: Save; disabled: boolean }) {
  return (
    <div className="flex items-center gap-3">
      <button type="submit" disabled={disabled || save.isPending} className={saveClass}>
        {save.isPending ? 'Saving…' : 'Save'}
      </button>
      {save.message && (
        <span role={save.message.tone === 'error' ? 'alert' : 'status'} className={save.message.tone === 'error' ? 'text-sm text-red-700' : 'text-sm text-emerald-700'}>
          {save.message.text}
        </span>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium">{value}</dd>
    </div>
  );
}

function Notice({ tone, children }: { tone: 'info' | 'error'; children: React.ReactNode }) {
  const style = tone === 'error' ? 'border-red-300 bg-red-50 text-red-800' : 'border-amber-300 bg-amber-50 text-amber-900';
  return (
    <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border p-4 ${style}`}>
      {children}
    </p>
  );
}

const titleCase = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();
