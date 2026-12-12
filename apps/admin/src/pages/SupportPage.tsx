import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type AdminSupportTicketDetail, supportReplySchema, type SupportTicketStatus } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { getSupportTicket, listSupportTickets, replySupportTicket, setSupportTicketStatus, takeSupportTicket } from '../lib/support';
import { Feedback, inputClass, Notice, primaryButton, quietButton } from './ui';

type Tab = 'ACTIVE' | 'RESOLVED' | 'CLOSED';
const TABS: { id: Tab; label: string }[] = [
  { id: 'ACTIVE', label: 'Open' },
  { id: 'RESOLVED', label: 'Resolved' },
  { id: 'CLOSED', label: 'Closed' },
];
const STATUS_LABEL: Record<SupportTicketStatus, string> = { OPEN: 'New', IN_PROGRESS: 'In progress', RESOLVED: 'Resolved', CLOSED: 'Closed' };
const when = (iso: string) =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Thimphu' });

/** Super admin: customer support queue, ticket thread, take, reply, resolve and close. */
export function SupportPage() {
  const [tab, setTab] = useState<Tab>('ACTIVE');
  const [selected, setSelected] = useState<string | null>(null);
  const tickets = useInfiniteQuery({
    queryKey: ['support-tickets', tab],
    queryFn: ({ pageParam }) => listSupportTickets(tab === 'ACTIVE' ? undefined : tab, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = tickets.data?.pages.flatMap((p) => p.items) ?? [];

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="Ticket status" className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={t.id === tab}
            onClick={() => {
              setTab(t.id);
              setSelected(null);
            }}
            className={`rounded-full px-4 py-1.5 text-sm font-medium ${t.id === tab ? 'bg-slate-900 text-white' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section aria-label="Tickets" className="rounded-xl border border-slate-200 bg-white p-2">
          {tickets.isPending && <p className="p-3 text-sm text-slate-500">Loading…</p>}
          {tickets.isError && <Notice tone="error">{tickets.error.message}</Notice>}
          {tickets.isSuccess && items.length === 0 && <p className="p-3 text-sm text-slate-500">{tab === 'ACTIVE' ? 'No open tickets.' : 'None.'}</p>}
          <ul>
            {items.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  onClick={() => setSelected(t.id)}
                  aria-current={selected === t.id ? 'true' : undefined}
                  className={`w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 ${selected === t.id ? 'bg-amber-50' : ''}`}
                >
                  <span className="block font-medium">{t.subject}</span>
                  <span className="block text-sm text-slate-500">
                    {t.customer.fullName} · {STATUS_LABEL[t.status]}
                    {t.assignedToName && ` · ${t.assignedToName}`} · {when(t.createdAt)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {tickets.hasNextPage && (
            <button type="button" className={`${quietButton} m-2`} disabled={tickets.isFetchingNextPage} onClick={() => void tickets.fetchNextPage()}>
              Load more
            </button>
          )}
        </section>
        {selected ? (
          <TicketDetail key={selected} id={selected} />
        ) : (
          <p className="self-start rounded-xl border border-dashed border-slate-300 p-6 text-sm text-slate-500">Select a ticket to read the conversation.</p>
        )}
      </div>
    </div>
  );
}

function TicketDetail({ id }: { id: string }) {
  const queryClient = useQueryClient();
  const ticket = useQuery({ queryKey: ['support-ticket', id], queryFn: () => getSupportTicket(id) });
  const [reply, setReply] = useState('');
  const [resolve, setResolve] = useState(true);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const act = useMutation({
    mutationFn: (run: () => Promise<AdminSupportTicketDetail>) => run(),
    onMutate: () => setMessage(null),
    onSuccess: async (t) => {
      queryClient.setQueryData(['support-ticket', id], t);
      await queryClient.invalidateQueries({ queryKey: ['support-tickets'] });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });

  if (ticket.isPending) return <p className="text-sm text-slate-500">Loading…</p>;
  if (ticket.isError) return <Notice tone="error">{ticket.error.message}</Notice>;
  const t = ticket.data;
  const closed = t.status === 'CLOSED';

  const send = (e: FormEvent) => {
    e.preventDefault();
    const parsed = supportReplySchema.safeParse({ body: reply, resolve });
    if (!parsed.success) return setMessage({ tone: 'error', text: 'Write a reply first.' });
    act.mutate(() => replySupportTicket(id, parsed.data.body, resolve), {
      onSuccess: () => {
        setReply('');
        setMessage({ tone: 'ok', text: resolve ? 'Reply sent and ticket resolved' : 'Reply sent' });
      },
    });
  };

  return (
    <section aria-label={`Ticket ${t.subject}`} className="space-y-4 rounded-xl border border-slate-200 bg-white p-5">
      <header className="space-y-1">
        <h2 className="text-lg font-semibold">{t.subject}</h2>
        <p className="text-sm text-slate-500">
          {t.customer.fullName} · {t.customer.email}
          {t.customer.phone && ` · ${t.customer.phone}`}
        </p>
        {t.bookingId && (
          <p className="text-sm text-slate-500">
            Booking: {t.bookingTitle ?? t.bookingId}
            {t.venueName && ` at ${t.venueName}`}
          </p>
        )}
        <p className="text-sm">
          {STATUS_LABEL[t.status]}
          {t.assignedToName ? ` · handled by ${t.assignedToName}` : ' · not taken yet'}
        </p>
      </header>
      <ol className="space-y-3 text-sm">
        <li className="rounded-lg bg-slate-50 p-3">
          <p className="text-xs text-slate-500">
            {t.customer.fullName} · {when(t.createdAt)}
          </p>
          <p className="whitespace-pre-wrap">{t.body}</p>
        </li>
        {t.messages.map((m) => (
          <li key={m.id} className={`rounded-lg p-3 ${m.fromSupport ? 'ml-6 bg-amber-50' : 'bg-slate-50'}`}>
            <p className="text-xs text-slate-500">
              {m.fromSupport ? `${m.authorName} (support)` : m.authorName} · {when(m.createdAt)}
            </p>
            <p className="whitespace-pre-wrap">{m.body}</p>
          </li>
        ))}
      </ol>
      {!closed && (
        <form onSubmit={send} aria-label="Reply" className="space-y-2">
          <label className="block text-sm font-medium">
            Reply to the customer
            <textarea value={reply} onChange={(e) => setReply(e.target.value)} rows={4} maxLength={4000} className={inputClass} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={resolve} onChange={(e) => setResolve(e.target.checked)} />
            Mark resolved after sending
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className={primaryButton} disabled={act.isPending}>
              Send reply
            </button>
            {t.status === 'OPEN' && (
              <button type="button" className={quietButton} disabled={act.isPending} onClick={() => act.mutate(() => takeSupportTicket(id))}>
                Take ticket
              </button>
            )}
            <button type="button" className={quietButton} disabled={act.isPending} onClick={() => act.mutate(() => setSupportTicketStatus(id, 'CLOSED'))}>
              Close without reply
            </button>
          </div>
        </form>
      )}
      {closed && (
        <button type="button" className={quietButton} disabled={act.isPending} onClick={() => act.mutate(() => setSupportTicketStatus(id, 'OPEN'))}>
          Reopen
        </button>
      )}
      <Feedback message={message} />
    </section>
  );
}
