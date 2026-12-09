import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { verifyEmail } from '../lib/api';
import { AuthCard, buttonClass } from './AuthCard';
import { takeTokenFromUrl } from './token';

/**
 * Opened from the verification email. Confirms only on a click: mail scanners that open links
 * must not use up the token by themselves.
 */
export function VerifyEmailPage() {
  const [token] = useState(takeTokenFromUrl);
  const mutation = useMutation({ mutationFn: (t: string) => verifyEmail(t) });

  if (!token) {
    return (
      <AuthCard title="Link incomplete">
        <p className="text-slate-600">Open the link from your email again, or request a new one in the app.</p>
      </AuthCard>
    );
  }
  if (mutation.isSuccess) {
    return (
      <AuthCard title="Email confirmed">
        <p className="text-slate-600" role="status">
          You can now sign in to the Druk Booking app.
        </p>
      </AuthCard>
    );
  }
  return (
    <AuthCard title="Confirm your email">
      <p className="mb-4 text-slate-600">One step left before you can sign in.</p>
      <button type="button" className={buttonClass} disabled={mutation.isPending} onClick={() => mutation.mutate(token)}>
        {mutation.isPending ? 'Confirming…' : 'Confirm email'}
      </button>
      {mutation.isError && (
        <p className="mt-3 text-sm text-red-700" role="alert">
          This link is invalid or has expired. Request a new one from the app.
        </p>
      )}
    </AuthCard>
  );
}
