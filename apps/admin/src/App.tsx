import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type PublicUser, Role } from '@druk/shared';
import { fetchHealth } from './lib/api';
import { getSessionUser, signOut } from './lib/session';
import { LoginPage } from './pages/LoginPage';

const ROLE_LABEL: Record<string, string> = { SUPER_ADMIN: 'Super admin', VENUE_ADMIN: 'Venue admin' };

/** Admin shell: sign-in gate, then the dashboard frame (real pages arrive in Phase 5). */
export function App() {
  const session = useQuery({ queryKey: ['session'], queryFn: getSessionUser, retry: false, staleTime: Infinity });

  if (session.isPending) return <Centered>Loading…</Centered>;
  if (session.isError) return <Centered>Could not reach the server. Please reload.</Centered>;
  if (!session.data) return <LoginPage />;
  return <Shell user={session.data} />;
}

function Shell({ user }: { user: PublicUser }) {
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: signOut,
    onSettled: () => queryClient.setQueryData(['session'], null),
  });
  const isAdmin = user.role === Role.SUPER_ADMIN || user.role === Role.VENUE_ADMIN;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
        <h1 className="text-xl font-semibold">Druk Booking Admin</h1>
        <div className="flex items-center gap-4 text-sm">
          <span>
            {user.fullName}
            {isAdmin && <span className="ml-2 text-slate-500">{ROLE_LABEL[user.role]}</span>}
          </span>
          <button
            type="button"
            onClick={() => logout.mutate()}
            disabled={logout.isPending}
            className="rounded-full border border-slate-300 px-3 py-1 hover:bg-slate-100"
          >
            Sign out
          </button>
        </div>
      </header>
      <section className="mx-auto max-w-xl space-y-4 p-6">
        {isAdmin ? (
          <ApiStatus />
        ) : (
          <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4">
            This account has no admin access. Venue owners get access once their venue is approved.
          </p>
        )}
      </section>
    </main>
  );
}

function ApiStatus() {
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => fetchHealth(signal) });
  return (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <h2 className="text-sm font-medium text-slate-500">API status</h2>
      <p className="mt-1 text-lg" role="status">
        {health.isPending && 'Checking…'}
        {health.isError && <span className="text-red-700">API unreachable</span>}
        {health.isSuccess && <span className="text-emerald-700">API online</span>}
      </p>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <main className="flex min-h-screen items-center justify-center bg-slate-50 text-slate-600">{children}</main>;
}
