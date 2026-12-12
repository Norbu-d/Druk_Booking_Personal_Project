import { type FormEvent, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, requestPasswordReset, signIn } from '../lib/session';
import { AuthCard, buttonClass } from './AuthCard';
import { inputClass } from './ui';

const linkClass = 'text-sm text-valley underline-offset-4 hover:text-navy hover:underline';

function errorText(error: unknown, wrongCredentials = false): string | null {
  if (!error) return null;
  if (error instanceof ApiError) return wrongCredentials && error.status === 401 ? 'Wrong email or password.' : error.message;
  return 'Could not reach the server. Please try again.';
}

/** Admin sign-in (and the forgot-password request). On success the shell re-reads the session. */
export function LoginPage({ onBack }: { onBack?: () => void }) {
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const login = useMutation({
    mutationFn: () => signIn(email.trim(), password),
    onSuccess: (user) => {
      setPassword('');
      queryClient.setQueryData(['session'], user);
    },
  });
  const forgot = useMutation({ mutationFn: () => requestPasswordReset(email.trim()) });

  const switchTo = (next: 'login' | 'forgot') => {
    login.reset();
    forgot.reset();
    setMode(next);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (mode === 'login') login.mutate();
    else forgot.mutate();
  };

  const emailField = (
    <label className="block text-sm font-medium">
      Email
      <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
    </label>
  );

  if (mode === 'forgot') {
    const message = errorText(forgot.error);
    return (
      <AuthCard title="Reset your password" onBack={onBack}>
        {forgot.isSuccess ? (
          <p role="status" className="text-sm">
            If an account exists for {email.trim()}, we have sent a link to reset the password. Check your inbox.
          </p>
        ) : (
          <form onSubmit={onSubmit} className="space-y-4">
            {emailField}
            {message && (
              <p role="alert" className="text-sm text-red-700">
                {message}
              </p>
            )}
            <button type="submit" disabled={forgot.isPending} className={buttonClass}>
              {forgot.isPending ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}
        <p className="mt-4 text-center">
          <button type="button" className={linkClass} onClick={() => switchTo('login')}>
            Back to sign in
          </button>
        </p>
      </AuthCard>
    );
  }

  const message = errorText(login.error, true);
  return (
    <AuthCard title="Sign in to the dashboard" onBack={onBack}>
      <form onSubmit={onSubmit} className="space-y-4">
        {emailField}
        <label className="block text-sm font-medium">
          Password
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        {message && (
          <p role="alert" className="text-sm text-red-700">
            {message}
          </p>
        )}
        <button type="submit" disabled={login.isPending} className={buttonClass}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="mt-4 text-center">
        <button type="button" className={linkClass} onClick={() => switchTo('forgot')}>
          Forgot password?
        </button>
      </p>
    </AuthCard>
  );
}
