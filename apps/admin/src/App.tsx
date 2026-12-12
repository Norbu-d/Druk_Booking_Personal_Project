import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type PublicUser, Role } from '@druk/shared';
import { fetchHealth } from './lib/api';
import { getSessionUser, signOut } from './lib/session';
import { LoginPage } from './pages/LoginPage';
import { MoviesPage } from './pages/MoviesPage';
import { RevenuePage } from './pages/RevenuePage';
import { ScanPage } from './pages/ScanPage';
import { SchedulesPage } from './pages/SchedulesPage';
import { SubscriptionsPage } from './pages/SubscriptionsPage';
import { SupportPage } from './pages/SupportPage';
import { UsersPage } from './pages/UsersPage';
import { VenueProfilePage } from './pages/VenueProfilePage';
import { VenueReviewPage } from './pages/VenueReviewPage';
import { VenueSalesPage } from './pages/VenueSalesPage';
import { type ReactNode, useEffect, useState } from 'react';

const ROLE_LABEL: Record<string, string> = { SUPER_ADMIN: 'Super admin', VENUE_ADMIN: 'Venue admin' };

/** Admin shell: sign-in gate, then the dashboard with the pages of the user's role. */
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
      {isAdmin ? (
        <Dashboard role={user.role} />
      ) : (
        <section className="mx-auto max-w-xl p-6">
          <p role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-4">
            This account has no admin access. Venue owners get access once their venue is approved.
          </p>
        </section>
      )}
    </main>
  );
}

interface NavPage {
  id: string;
  label: string;
  render: () => ReactNode;
}

/** Pages per role, first one is the landing page. New pages are added here. */
const PAGES: Record<string, NavPage[]> = {
  [Role.VENUE_ADMIN]: [
    { id: 'venue', label: 'My venue', render: () => <VenueProfilePage /> },
    { id: 'schedules', label: 'Schedules', render: () => <SchedulesPage /> },
    { id: 'movies', label: 'Movies', render: () => <MoviesPage /> },
    { id: 'sales', label: 'Bookings and sales', render: () => <VenueSalesPage /> },
    { id: 'scan', label: 'Scan tickets', render: () => <ScanPage /> },
    { id: 'status', label: 'System status', render: () => <ApiStatus /> },
  ],
  [Role.SUPER_ADMIN]: [
    { id: 'venues', label: 'Venues', render: () => <VenueReviewPage /> },
    { id: 'revenue', label: 'Revenue and payouts', render: () => <RevenuePage /> },
    { id: 'subscriptions', label: 'Subscriptions', render: () => <SubscriptionsPage /> },
    { id: 'users', label: 'Users', render: () => <UsersPage /> },
    { id: 'support', label: 'Support', render: () => <SupportPage /> },
    { id: 'status', label: 'System status', render: () => <ApiStatus /> },
  ],
};

/** The page id in the URL hash (#/venue), kept in sync with back/forward. */
function useHashPage(): string {
  const read = () => window.location.hash.replace(/^#\/?/, '');
  const [page, setPage] = useState(read);
  useEffect(() => {
    const onChange = () => setPage(read());
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return page;
}

function Dashboard({ role }: { role: string }) {
  const pages = PAGES[role] ?? [];
  const hash = useHashPage();
  const current = pages.find((p) => p.id === hash) ?? pages[0];
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 p-6 md:flex-row">
      <nav aria-label="Sections" className="md:w-48 md:shrink-0">
        <ul className="flex gap-2 md:flex-col">
          {pages.map((p) => (
            <li key={p.id}>
              <a
                href={`#/${p.id}`}
                aria-current={p.id === current?.id ? 'page' : undefined}
                className={`block rounded-full px-4 py-2 text-sm font-medium ${p.id === current?.id ? 'bg-amber-100 text-amber-900' : 'text-slate-600 hover:bg-slate-100'}`}
              >
                {p.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
      <section className="min-w-0 flex-1">{current?.render()}</section>
    </div>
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
