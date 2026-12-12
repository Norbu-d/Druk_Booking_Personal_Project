import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { type AdminVenue, REQUIRED_VENUE_DOCUMENTS, venueReasonSchema, type VenueStatus } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { documentUrl, listAdminVenues, type ReviewAction, reviewVenue } from '../lib/adminVenues';
import { Feedback, inputClass, Notice, primaryButton, quietButton, titleCase } from './ui';

const TABS: { status: VenueStatus; label: string }[] = [
  { status: 'PENDING', label: 'Waiting for review' },
  { status: 'APPROVED', label: 'Live' },
  { status: 'SUSPENDED', label: 'Suspended' },
  { status: 'REJECTED', label: 'Rejected' },
];
const DOC_LABEL: Record<string, string> = { BUSINESS_LICENSE: 'Business license', OWNER_ID: 'Owner ID', PHOTO: 'Photo' };
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** Super admin: review submitted venues and manage live ones. Every decision is audited and emailed to the owner. */
export function VenueReviewPage() {
  const [status, setStatus] = useState<VenueStatus>('PENDING');
  const [selected, setSelected] = useState<AdminVenue | null>(null);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const venues = useInfiniteQuery({
    queryKey: ['admin-venues', status],
    queryFn: ({ pageParam }) => listAdminVenues(status, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = venues.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Venue status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.status}
            role="tab"
            aria-selected={t.status === status}
            onClick={() => {
              setStatus(t.status);
              setSelected(null);
            }}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${t.status === status ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <Feedback message={message} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Venues" className="rounded-xl border border-slate-200 bg-white p-2">
          {venues.isPending && <p className="p-3 text-sm text-slate-500">Loading…</p>}
          {venues.isError && <Notice tone="error">{venues.error.message}</Notice>}
          {venues.isSuccess && items.length === 0 && (
            <p className="p-3 text-sm text-slate-500">{status === 'PENDING' ? 'No venues are waiting for review.' : 'None.'}</p>
          )}
          <ul>
            {items.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelected(v);
                    setMessage(null);
                  }}
                  aria-current={selected?.id === v.id ? 'true' : undefined}
                  className={`w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 ${selected?.id === v.id ? 'bg-amber-50' : ''}`}
                >
                  <span className="block font-medium">{v.name}</span>
                  <span className="block text-sm text-slate-500">
                    {titleCase(v.venueType)} · {v.city} · {status === 'PENDING' ? `submitted ${date(v.submittedAt)}` : v.owner.fullName}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {venues.hasNextPage && (
            <button type="button" className={`${quietButton} m-2`} disabled={venues.isFetchingNextPage} onClick={() => void venues.fetchNextPage()}>
              {venues.isFetchingNextPage ? 'Loading…' : 'Load more'}
            </button>
          )}
        </section>
        {selected ? (
          <VenueDetail
            key={selected.id}
            venue={selected}
            onDone={(text) => {
              setSelected(null);
              setMessage({ tone: 'ok', text });
            }}
          />
        ) : (
          <p className="self-start rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">Select a venue to see its details.</p>
        )}
      </div>
    </div>
  );
}

function VenueDetail({ venue, onDone }: { venue: AdminVenue; onDone: (message: string) => void }) {
  const missing = REQUIRED_VENUE_DOCUMENTS.filter((k) => !venue.documents.some((d) => d.kind === k));
  return (
    <section aria-label="Venue details" className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <div>
        <h3 className="text-xl font-semibold">{venue.name}</h3>
        <p className="text-slate-500">
          {titleCase(venue.venueType)} · {venue.location}, {venue.city}
        </p>
      </div>
      {venue.description && <p className="text-sm">{venue.description}</p>}
      <dl className="grid grid-cols-2 gap-3 text-sm">
        <Fact label="Owner" value={`${venue.owner.fullName} (${venue.owner.email})`} />
        <Fact label="Venue contact" value={`${venue.phone} · ${venue.email}`} />
        <Fact label="Submitted" value={date(venue.submittedAt)} />
        <Fact label="Commission" value={`${venue.commissionRateBps / 100}%`} />
        {venue.rejectionReason && <Fact label={venue.status === 'SUSPENDED' ? 'Suspension reason' : 'Last rejection reason'} value={venue.rejectionReason} />}
      </dl>
      <Documents venue={venue} />
      {missing.length > 0 && <Notice tone="info">Missing: {missing.map((k) => DOC_LABEL[k]).join(', ')}.</Notice>}
      <Actions venue={venue} onDone={onDone} />
    </section>
  );
}

function Documents({ venue }: { venue: AdminVenue }) {
  const [error, setError] = useState<string | null>(null);
  const open = useMutation({
    mutationFn: (documentId: string) => documentUrl(venue.id, documentId),
    onMutate: () => setError(null),
    onSuccess: (url) => window.open(url, '_blank', 'noopener,noreferrer'),
    onError: (e) => setError(e.message),
  });
  if (venue.documents.length === 0) return <p className="text-sm text-slate-500">No documents uploaded.</p>;
  return (
    <div>
      <h4 className="mb-1 text-sm font-medium text-slate-500">Documents</h4>
      <ul className="flex flex-wrap gap-2">
        {venue.documents.map((d) => (
          <li key={d.id}>
            <button type="button" className={quietButton} disabled={open.isPending} onClick={() => open.mutate(d.id)}>
              View {DOC_LABEL[d.kind] ?? d.kind}
            </button>
          </li>
        ))}
      </ul>
      {error && (
        <p role="alert" className="mt-1 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

const DONE: Record<ReviewAction, string> = {
  approve: 'approved: the owner can now sign in to the admin',
  reject: 'rejected: the owner was emailed the reason',
  suspend: 'suspended and hidden from customers',
  reinstate: 'is live again',
};

function Actions({ venue, onDone }: { venue: AdminVenue; onDone: (message: string) => void }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState<'reject' | 'suspend' | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const act = useMutation({
    mutationFn: ({ action, why }: { action: ReviewAction; why?: string }) => reviewVenue(venue.id, action, why),
    onMutate: () => setError(null),
    onSuccess: async (_v, { action }) => {
      await queryClient.invalidateQueries({ queryKey: ['admin-venues'] });
      onDone(`${venue.name} ${DONE[action]}`);
    },
    onError: (e) => setError(e.message),
  });

  const submitReason = (e: FormEvent) => {
    e.preventDefault();
    const parsed = venueReasonSchema.safeParse({ reason });
    if (!parsed.success) return setError('Give a reason of at least 5 characters; the owner will read it.');
    act.mutate({ action: asking!, why: parsed.data.reason });
  };

  return (
    <div className="space-y-3 border-t border-slate-100 pt-4">
      <div className="flex flex-wrap gap-2">
        {venue.status === 'PENDING' && (
          <>
            <button type="button" className={primaryButton} disabled={act.isPending} onClick={() => act.mutate({ action: 'approve' })}>
              Approve
            </button>
            <button type="button" className={quietButton} disabled={act.isPending} onClick={() => setAsking('reject')}>
              Reject…
            </button>
          </>
        )}
        {venue.status === 'APPROVED' && (
          <button type="button" className={quietButton} disabled={act.isPending} onClick={() => setAsking('suspend')}>
            Suspend…
          </button>
        )}
        {venue.status === 'SUSPENDED' && (
          <button type="button" className={primaryButton} disabled={act.isPending} onClick={() => act.mutate({ action: 'reinstate' })}>
            Reinstate
          </button>
        )}
      </div>
      {asking && (
        <form onSubmit={submitReason} aria-label={asking === 'reject' ? 'Reject venue' : 'Suspend venue'} className="space-y-2">
          <label className="block text-sm font-medium">
            Reason (sent to the owner)
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={500} className={inputClass} />
          </label>
          <div className="flex gap-2">
            <button type="submit" className={primaryButton} disabled={act.isPending}>
              {asking === 'reject' ? 'Reject venue' : 'Suspend venue'}
            </button>
            <button type="button" className={quietButton} onClick={() => setAsking(null)}>
              Back
            </button>
          </div>
        </form>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-slate-500">{label}</dt>
      <dd className="font-medium break-words">{value}</dd>
    </div>
  );
}
