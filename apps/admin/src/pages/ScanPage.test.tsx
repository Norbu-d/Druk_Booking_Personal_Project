import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ScanPage } from './ScanPage';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
const RESULT = {
  bookingId: '01936b2c-0000-7000-8000-0000000000d1',
  title: 'Chang Khorlo',
  startTime: '2027-01-10T12:30:00.000Z',
  seats: ['A1', 'A2'],
  customerName: 'Karma Wangmo',
  scannedAt: '2027-01-10T12:20:00.000Z',
};

/** Answers scans by token: 'good' admits, 'used' was scanned before, anything else is invalid. */
function stub(): string[] {
  const tokens: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      const req = input as Request;
      const path = new URL(req.url).pathname;
      if (path === '/api/v1/venues/mine') return json({ statusCode: 404, message: 'x', errorCode: 'VENUE_NOT_FOUND', requestId: 'r' }, 404);
      if (path === '/api/v1/tickets/scan') {
        const { token } = JSON.parse(await req.text()) as { token: string };
        tokens.push(token);
        if (token === 'good-ticket-token') return json(RESULT);
        if (token === 'used-ticket-token')
          return json({ statusCode: 409, message: 'Already scanned at 18:20', errorCode: 'TICKET_ALREADY_USED', requestId: 'r' }, 409);
        return json({ statusCode: 400, message: 'This ticket is not valid', errorCode: 'TICKET_INVALID', requestId: 'r' }, 400);
      }
      return json({}, 404);
    }),
  );
  return tokens;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ScanPage />
    </QueryClientProvider>,
  );
}

/** What a USB QR scanner does: type the code into the focused field and press Enter. */
function scanWithReader(token: string) {
  const field = screen.getByLabelText('Ticket code');
  expect(field).toHaveFocus();
  fireEvent.change(field, { target: { value: token } });
  fireEvent.submit(field.closest('form')!);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ScanPage', () => {
  it('admits a valid ticket with the name, seats and show, then is ready for the next', async () => {
    const tokens = stub();
    renderPage();
    scanWithReader('  good-ticket-token  ');
    const result = within(await screen.findByRole('status', { name: 'Scan result' }));
    expect(result.getByText('✓ Admit')).toBeInTheDocument();
    expect(result.getByText('Karma Wangmo')).toBeInTheDocument();
    expect(result.getByText('Seats A1, A2')).toBeInTheDocument();
    expect(result.getByText('Chang Khorlo · 18:30')).toBeInTheDocument();
    expect(tokens).toEqual(['good-ticket-token']);
    expect(screen.getByLabelText('Ticket code')).toHaveValue('');
    expect(screen.getByLabelText('Ticket code')).toHaveFocus();
  });

  it('refuses used and invalid tickets with the reason, and keeps a short history', async () => {
    stub();
    renderPage();
    scanWithReader('used-ticket-token');
    const used = within(await screen.findByRole('alert', { name: 'Scan result' }));
    expect(used.getByText('✗ Already used')).toBeInTheDocument();
    expect(used.getByText('Already scanned at 18:20')).toBeInTheDocument();

    scanWithReader('forged-ticket-token');
    expect(await screen.findByText('✗ Not valid here')).toBeInTheDocument();
    const recent = within(screen.getByRole('region', { name: 'Recent scans' }));
    expect(recent.getByText('Already used')).toBeInTheDocument();
    expect(recent.getByText('Refused')).toBeInTheDocument();
  });

  it('offers the camera only where the browser can read QR codes', () => {
    stub();
    renderPage();
    expect(screen.queryByRole('button', { name: 'Use camera' })).not.toBeInTheDocument();
    cleanup();
    vi.stubGlobal('BarcodeDetector', class {});
    renderPage();
    expect(screen.getByRole('button', { name: 'Use camera' })).toBeInTheDocument();
  });
});
