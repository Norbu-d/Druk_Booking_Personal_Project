import { passwordSchema } from '@druk/shared';
import { useMutation } from '@tanstack/react-query';
import { type FormEvent, useState } from 'react';
import { ApiError, resetPassword } from '../lib/api';
import { AuthCard, buttonClass } from './AuthCard';
import { takeTokenFromUrl } from './token';

/** Opened from the reset email. On success every session is signed out by the API. */
export function ResetPasswordPage() {
  const [token] = useState(takeTokenFromUrl);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const mutation = useMutation({ mutationFn: (p: string) => resetPassword(token ?? '', p) });

  if (!token) {
    return (
      <AuthCard title="Link incomplete">
        <p className="text-slate-600">Open the link from your email again, or request a new one in the app.</p>
      </AuthCard>
    );
  }
  if (mutation.isSuccess) {
    return (
      <AuthCard title="Password changed">
        <p className="text-slate-600" role="status">
          Sign in to the app with your new password. You were signed out on every device.
        </p>
      </AuthCard>
    );
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const checked = passwordSchema.safeParse(password);
    if (!checked.success) return setFormError(checked.error.issues[0]?.message ?? 'Invalid password');
    if (password !== confirm) return setFormError('Passwords do not match');
    setFormError(null);
    mutation.mutate(password);
  };

  const apiError =
    mutation.error instanceof ApiError && mutation.error.errorCode === 'WEAK_PASSWORD'
      ? mutation.error.message
      : mutation.isError
        ? 'This link is invalid or has expired. Request a new one from the app.'
        : null;
  const error = formError ?? apiError;

  return (
    <AuthCard title="Choose a new password">
      <form onSubmit={onSubmit} className="space-y-3" noValidate>
        <label className="block text-sm font-medium">
          New password
          <input
            type="password"
            autoComplete="new-password"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <label className="block text-sm font-medium">
          Repeat password
          <input
            type="password"
            autoComplete="new-password"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
        </label>
        {error && (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className={buttonClass} disabled={mutation.isPending}>
          {mutation.isPending ? 'Saving…' : 'Save password'}
        </button>
      </form>
    </AuthCard>
  );
}
