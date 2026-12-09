import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ResetPasswordPage } from './ResetPasswordPage';
import { resetTakenToken } from './token';
import { VerifyEmailPage } from './VerifyEmailPage';

function renderAt(path: string, ui: React.ReactElement) {
  window.history.replaceState(null, '', path);
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

const TOKEN = 'a'.repeat(43);

describe('email link pages', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetTakenToken();
    cleanup();
  });

  it('verify: removes the token from the URL and confirms only on click', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    renderAt(`/verify-email?token=${TOKEN}`, <VerifyEmailPage />);
    expect(window.location.search).toBe('');
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm email' }));
    expect(await screen.findByText('Email confirmed')).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0]?.[1].body)).toEqual({ token: TOKEN });
  });

  it('verify: shows an error for an expired token', async () => {
    const body = { statusCode: 400, message: 'Invalid token', errorCode: 'INVALID_TOKEN', requestId: 'r' };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 400 })));
    renderAt(`/verify-email?token=${TOKEN}`, <VerifyEmailPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Confirm email' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('invalid or has expired');
  });

  it('reset: checks the passwords match before calling the API', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', fetchMock);
    renderAt(`/reset-password?token=${TOKEN}`, <ResetPasswordPage />);
    fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'tashi-delek-2026' } });
    fireEvent.change(screen.getByLabelText('Repeat password'), { target: { value: 'something-else' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('do not match');
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Repeat password'), { target: { value: 'tashi-delek-2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('Password changed')).toBeInTheDocument();
  });

  it('shows "link incomplete" without a token', () => {
    renderAt('/reset-password', <ResetPasswordPage />);
    expect(screen.getByText('Link incomplete')).toBeInTheDocument();
  });
});
