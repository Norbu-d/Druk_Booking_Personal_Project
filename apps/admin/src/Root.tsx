import { App } from './App';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';

/** Minimal path switch until the Phase 5 router: the email-link pages are public, the rest is the admin shell. */
export function Root() {
  switch (window.location.pathname.replace(/\/+$/, '')) {
    case '/verify-email':
      return <VerifyEmailPage />;
    case '/reset-password':
      return <ResetPasswordPage />;
    default:
      return <App />;
  }
}
