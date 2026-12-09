import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import type { Env } from '../../config/env.schema';
import type { RenderedMail } from './templates';

/** Minimal Resend HTTP client (no SDK). Retryable failures throw Error; permanent ones throw UnrecoverableError. */
@Injectable()
export class ResendClient {
  private readonly apiKey: string | undefined;
  private readonly from: string;

  constructor(config: ConfigService<Env, true>) {
    this.apiKey = config.get('RESEND_API_KEY', { infer: true });
    this.from = config.get('MAIL_FROM', { infer: true });
  }

  get configured(): boolean {
    return Boolean(this.apiKey);
  }

  async send(to: string, mail: RenderedMail, idempotencyKey: string): Promise<void> {
    if (!this.apiKey) throw new UnrecoverableError('RESEND_API_KEY not configured');
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': idempotencyKey, // a retried job never sends the same mail twice
      },
      body: JSON.stringify({ from: this.from, to: [to], subject: mail.subject, text: mail.text, html: mail.html }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return;
    const message = `Resend responded ${res.status}`;
    // 429 and 5xx are temporary; other 4xx (bad sender, invalid address) will not succeed on retry.
    if (res.status === 429 || res.status >= 500) throw new Error(message);
    throw new UnrecoverableError(message);
  }
}
