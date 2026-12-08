import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { App } from './App';

function renderApp() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

describe('App', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('shows API online when health returns the shared shape', async () => {
    const body = { status: 'ok', uptimeSeconds: 5, timestamp: new Date().toISOString() };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 })));
    renderApp();
    expect(await screen.findByText('API online')).toBeInTheDocument();
  });

  it('shows API unreachable when the response is malformed', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ status: 'nope' }), { status: 200 })));
    renderApp();
    expect(await screen.findByText('API unreachable')).toBeInTheDocument();
  });
});
