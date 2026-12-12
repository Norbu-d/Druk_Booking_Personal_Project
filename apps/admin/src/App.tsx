import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { type PublicUser, Role } from '@druk/shared';
import { fetchHealth } from './lib/api';
import { getSessionUser, signOut } from './lib/session';
import { BrandMark } from './pages/Brand';
import { Landing } from './pages/Landing';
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
  if (!session.data) return <SignedOut />;
  return <Shell user={session.data} />;
}

/** Signed out: the landing page, or the sign-in form at #/sign-in (so back returns to the landing page). */
function SignedOut() {
  const hash = useHashPage();
  if (hash === 'sign-in') return <LoginPage onBack={() => (window.location.hash = '/')} />;
  return <Landing onSignIn={() => (window.location.hash = '/sign-in')} />;
}

function Shell({ user }: { user: PublicUser }) {
  const queryClient = useQueryClient();
  const logout = useMutation({
    mutationFn: signOut,
    onSettled: () => queryClient.setQueryData(['session'], null),
  });
  const isAdmin = user.role === Role.SUPER_ADMIN || user.role === Role.VENUE_ADMIN;

  if (!isAdmin) {
    return (
      <main className="min-h-screen bg-mist p-2 sm:p-4">
        <div className="sky rounded-[32px] p-5 text-white sm:px-8">
          <TopBar user={user} onSignOut={() => logout.mutate()} signingOut={logout.isPending} />
        </div>
        <section className="mx-auto max-w-xl p-6">
          <p role="alert" className="glass-milk rounded-[28px] p-6">
            This account has no admin access. Venue owners get access once their venue is approved.
          </p>
        </section>
      </main>
    );
  }
  return <Dashboard user={user} onSignOut={() => logout.mutate()} signingOut={logout.isPending} />;
}

/** The sky band's first row: brand, (optional) section pills, account. */
function TopBar({ user, onSignOut, signingOut, children }: { user: PublicUser; onSignOut: () => void; signingOut: boolean; children?: ReactNode }) {
  const isAdmin = user.role === Role.SUPER_ADMIN || user.role === Role.VENUE_ADMIN;
  return (
    <header className="flex flex-wrap items-center justify-between gap-4">
      <span className="flex items-center gap-3">
        <BrandMark />
        <span className="font-display text-lg font-medium tracking-tight">
          <span className="sr-only">Druk Booking Admin</span>
          <span aria-hidden>Druk Booking</span>
        </span>
      </span>
      {children}
      <div className="flex items-center gap-3 text-sm">
        <span className="hidden text-right leading-tight sm:block">
          <span className="block font-medium">{user.fullName}</span>
          {isAdmin && <span className="block text-xs opacity-70">{ROLE_LABEL[user.role]}</span>}
        </span>
        <button
          type="button"
          onClick={onSignOut}
          disabled={signingOut}
          className="rounded-full bg-white px-5 py-2 text-sm font-semibold text-navy transition hover:bg-mist active:scale-[0.98] disabled:opacity-60"
        >
          Sign out
        </button>
      </div>
    </header>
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

function Dashboard({ user, onSignOut, signingOut }: { user: PublicUser; onSignOut: () => void; signingOut: boolean }) {
  const pages = PAGES[user.role] ?? [];
  const hash = useHashPage();
  const current = pages.find((p) => p.id === hash) ?? pages[0];
  return (
    <main className="min-h-screen bg-mist p-2 pb-16 text-navy sm:p-4 sm:pb-20">
      <div className="sky relative isolate overflow-hidden rounded-[32px] px-5 pb-24 pt-5 text-white sm:rounded-[40px] sm:px-8 sm:pt-6">
        <img src="/img/taktsang.webp" alt="" className="absolute inset-0 -z-10 h-full w-full object-cover object-[50%_30%] opacity-25 mix-blend-luminosity" />
        <TopBar user={user} onSignOut={onSignOut} signingOut={signingOut}>
          <nav aria-label="Sections" className="glass order-last w-full overflow-x-auto rounded-full p-1.5 lg:order-none lg:w-auto">
            <ul className="flex w-max gap-1 text-sm">
              {pages.map((p) => (
                <li key={p.id}>
                  <a
                    href={`#/${p.id}`}
                    aria-current={p.id === current?.id ? 'page' : undefined}
                    className={`block whitespace-nowrap rounded-full px-4 py-2 transition ${p.id === current?.id ? 'bg-white font-semibold text-navy' : 'text-white/85 hover:bg-white/15 hover:text-white'}`}
                  >
                    {p.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </TopBar>
        <h2 key={current?.id} className="animate-rise mt-12 font-display text-[clamp(1.8rem,4vw,3rem)] font-light leading-tight tracking-tight">
          {current?.label}
        </h2>
      </div>
      <section className="relative mx-auto -mt-16 min-w-0 max-w-6xl px-1 sm:px-4">{current?.render()}</section>
    </main>
  );
}

function ApiStatus() {
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => fetchHealth(signal) });
  return (
    <div className="glass-milk rounded-[28px] p-6">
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
  return <main className="flex min-h-screen items-center justify-center bg-mist text-slate-500">{children}</main>;
}
