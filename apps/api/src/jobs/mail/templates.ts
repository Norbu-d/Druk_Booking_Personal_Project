import type { OutgoingMail } from '../../modules/mail/mail.service';

export interface RenderedMail {
  subject: string;
  text: string;
  html: string;
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

const AUTH_FOOTER = 'If you did not request this, you can ignore this email.';
const VENUE_FOOTER = 'Questions? Contact Druk Booking support from the app.';

function layout(title: string, paragraphs: string[], action?: { label: string; href: string }, footer = AUTH_FOOTER): string {
  const body = paragraphs.map((p) => `<p style="margin:0 0 16px">${escapeHtml(p)}</p>`).join('');
  const button = action
    ? `<p style="margin:24px 0"><a href="${escapeHtml(action.href)}" style="background:#F5B400;color:#111;padding:12px 20px;border-radius:999px;text-decoration:none;font-weight:600">${escapeHtml(action.label)}</a></p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#0B0B0B;font-family:Arial,sans-serif;color:#EDEDED">
<div style="max-width:520px;margin:0 auto;padding:32px 24px">
<h1 style="font-size:20px;margin:0 0 24px;color:#F5B400">Druk Booking</h1>
<h2 style="font-size:18px;margin:0 0 16px">${escapeHtml(title)}</h2>${body}${button}
<p style="margin:32px 0 0;font-size:12px;color:#8A8A8A">${escapeHtml(footer)}</p>
</div></body></html>`;
}

/** Plain text + HTML for every template. Links are passed in; no user-controlled HTML is ever rendered unescaped. */
export function renderMail(mail: OutgoingMail): RenderedMail {
  switch (mail.template) {
    case 'verify-email': {
      const lines = ['Welcome to Druk Booking. Confirm your email address to start booking.', 'This link expires in 24 hours.'];
      return {
        subject: 'Confirm your email',
        text: `${lines.join('\n')}\n\n${mail.link ?? ''}`,
        html: layout('Confirm your email', lines, mail.link ? { label: 'Confirm email', href: mail.link } : undefined),
      };
    }
    case 'reset-password': {
      const lines = ['We received a request to reset your Druk Booking password.', 'This link expires in 30 minutes and works once.'];
      return {
        subject: 'Reset your password',
        text: `${lines.join('\n')}\n\n${mail.link ?? ''}`,
        html: layout('Reset your password', lines, mail.link ? { label: 'Choose a new password', href: mail.link } : undefined),
      };
    }
    case 'account-exists': {
      const lines = [
        'Someone tried to create a Druk Booking account with this email, but you already have one.',
        'If it was you, sign in or use "Forgot password" in the app.',
      ];
      return { subject: 'You already have an account', text: lines.join('\n'), html: layout('You already have an account', lines) };
    }
    case 'venue-submitted': {
      const lines = [`A venue registration is waiting for review: ${mail.venueName ?? 'a venue'}.`, 'Review its documents in the admin panel.'];
      return venueMail('New venue to review', lines);
    }
    case 'venue-approved': {
      const lines = [
        `Good news: ${mail.venueName ?? 'your venue'} is approved on Druk Booking.`,
        'Sign in again to open your venue tools, then set up opening hours, slots and prices to go live.',
      ];
      return venueMail('Your venue is approved', lines);
    }
    case 'venue-rejected': {
      const lines = [
        `We could not approve ${mail.venueName ?? 'your venue'} yet.`,
        `Reason: ${mail.reason ?? 'not given'}`,
        'You can update the details or documents in the app and submit again.',
      ];
      return venueMail('Your venue registration needs changes', lines);
    }
    case 'venue-suspended': {
      const lines = [
        `${mail.venueName ?? 'Your venue'} has been suspended and is hidden from customers.`,
        `Reason: ${mail.reason ?? 'not given'}`,
      ];
      return venueMail('Your venue is suspended', lines);
    }
    case 'venue-reinstated': {
      const lines = [`${mail.venueName ?? 'Your venue'} is active again and visible to customers.`];
      return venueMail('Your venue is active again', lines);
    }
    case 'subscription-due': {
      const lines = [
        `The subscription for ${mail.venueName ?? 'your venue'} is paid until ${mail.date ?? 'soon'}.`,
        'Please pay the monthly fee before then and send us the transfer reference so we can record it.',
      ];
      return venueMail('Your subscription ends soon', lines);
    }
    case 'subscription-past-due': {
      const lines = [
        `The subscription for ${mail.venueName ?? 'your venue'} ended on ${mail.date ?? 'its last paid day'}.`,
        'Please pay the monthly fee and send us the transfer reference so we can record it.',
      ];
      return venueMail('Your subscription payment is due', lines);
    }
  }
}

function venueMail(subject: string, lines: string[]): RenderedMail {
  return { subject, text: lines.join('\n'), html: layout(subject, lines, undefined, VENUE_FOOTER) };
}
