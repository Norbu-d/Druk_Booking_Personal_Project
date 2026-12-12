import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { type AdminUser, Role, suspendUserSchema } from '@druk/shared';
import { type FormEvent, useState } from 'react';
import { listUsers, reactivateUser, suspendUser } from '../lib/adminUsers';
import { Card, Feedback, inputClass, Notice, primaryButton, quietButton } from './ui';

const ROLE_LABEL: Record<Role, string> = { USER: 'Customer', VENUE_ADMIN: 'Venue admin', SUPER_ADMIN: 'Super admin' };
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Thimphu' });

/** Super admin: find accounts and suspend or reactivate them. */
export function UsersPage() {
  const [draft, setDraft] = useState('');
  const [filter, setFilter] = useState<{ q?: string; role?: Role }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const users = useInfiniteQuery({
    queryKey: ['admin-users', filter],
    queryFn: ({ pageParam }) => listUsers(filter, pageParam),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
  });
  const items = users.data?.pages.flatMap((p) => p.items) ?? [];

  const search = (e: FormEvent) => {
    e.preventDefault();
    const q = draft.trim();
    if (q.length === 1) return setFormError('Type at least 2 characters.');
    setFormError(null);
    setFilter((f) => ({ ...f, q: q || undefined }));
  };

  return (
    <Card title="Users" subtitle="Search by name, email or phone. Suspended accounts cannot sign in; their open sessions end at once.">
      <form onSubmit={search} role="search" className="flex flex-wrap items-end gap-2">
        <label className="block grow text-sm font-medium">
          Search
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} placeholder="Name, email or phone" className={inputClass} />
        </label>
        <label className="block text-sm font-medium">
          Role
          <select
            value={filter.role ?? ''}
            onChange={(e) => setFilter((f) => ({ ...f, role: (e.target.value || undefined) as Role | undefined }))}
            className={inputClass}
          >
            <option value="">All roles</option>
            {Object.values(Role).map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className={primaryButton}>
          Search
        </button>
      </form>
      {formError && <Notice tone="error">{formError}</Notice>}
      {users.isPending && <p className="text-sm text-slate-500">Loading…</p>}
      {users.isError && <Notice tone="error">{users.error.message}</Notice>}
      {users.isSuccess && items.length === 0 && <p className="text-sm text-slate-500">No accounts match.</p>}
      <ul className="divide-y divide-slate-100">
        {items.map((u) => (
          <UserRow key={u.id} user={u} />
        ))}
      </ul>
      {users.hasNextPage && (
        <button type="button" className={quietButton} disabled={users.isFetchingNextPage} onClick={() => void users.fetchNextPage()}>
          Load more
        </button>
      )}
    </Card>
  );
}

function UserRow({ user }: { user: AdminUser }) {
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const act = useMutation({
    mutationFn: (why: string | null) => (why === null ? reactivateUser(user.id) : suspendUser(user.id, why)),
    onMutate: () => setMessage(null),
    onSuccess: async (u) => {
      setAsking(false);
      setReason('');
      await queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      setMessage({ tone: 'ok', text: u.suspendedAt ? `${u.fullName} is suspended` : `${u.fullName} can sign in again` });
    },
    onError: (e) => setMessage({ tone: 'error', text: e.message }),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = suspendUserSchema.safeParse({ reason });
    if (!parsed.success) return setMessage({ tone: 'error', text: 'Give a reason of at least 5 characters (kept in the audit log).' });
    act.mutate(parsed.data.reason);
  };

  return (
    <li className="space-y-2 py-3 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium">
            {user.fullName}
            {user.suspendedAt && <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-800">Suspended {day(user.suspendedAt)}</span>}
            {!user.isVerified && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">Email not verified</span>}
          </p>
          <p className="text-slate-500">
            {user.email}
            {user.phone && ` · ${user.phone}`}
          </p>
          <p className="text-slate-500">
            {ROLE_LABEL[user.role]}
            {user.venueName && ` · ${user.venueName}`} · joined {day(user.createdAt)}
          </p>
        </div>
        {user.role !== Role.SUPER_ADMIN &&
          (user.suspendedAt ? (
            <button type="button" className={quietButton} disabled={act.isPending} onClick={() => act.mutate(null)}>
              Reactivate
            </button>
          ) : (
            !asking && (
              <button type="button" className={quietButton} onClick={() => setAsking(true)}>
                Suspend…
              </button>
            )
          ))}
      </div>
      {asking && !user.suspendedAt && (
        <form onSubmit={submit} aria-label={`Suspend ${user.fullName}`} className="space-y-2">
          <label className="block text-sm font-medium">
            Reason (audit log only)
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500} className={inputClass} />
          </label>
          <div className="flex gap-2">
            <button type="submit" className={primaryButton} disabled={act.isPending}>
              Suspend account
            </button>
            <button type="button" className={quietButton} onClick={() => setAsking(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      <Feedback message={message} />
    </li>
  );
}
