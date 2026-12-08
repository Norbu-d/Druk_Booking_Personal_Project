import { useQuery } from '@tanstack/react-query';
import { API_URL, fetchHealth } from './lib/api';

/** Phase 1 shell: proves the admin builds, deploys and can reach the API. Real pages arrive in Phase 5. */
export function App() {
  const health = useQuery({ queryKey: ['health'], queryFn: ({ signal }) => fetchHealth(signal) });

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white px-6 py-4">
        <h1 className="text-xl font-semibold">Druk Booking Admin</h1>
      </header>
      <section className="mx-auto max-w-xl p-6">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <h2 className="text-sm font-medium text-slate-500">API status</h2>
          <p className="mt-1 text-lg" role="status">
            {health.isPending && 'Checking…'}
            {health.isError && <span className="text-red-700">API unreachable</span>}
            {health.isSuccess && <span className="text-emerald-700">API online</span>}
          </p>
          <p className="mt-2 break-all text-xs text-slate-400">{API_URL}</p>
        </div>
      </section>
    </main>
  );
}
