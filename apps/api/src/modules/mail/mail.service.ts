import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';

export interface OutgoingMail {
  to: string;
  template: 'verify-email' | 'reset-password' | 'account-exists';
  link?: string;
}

/** p***@example.bt: logs must never contain full emails. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

/**
 * Outgoing email. For now a stub transport: development logs the link (so you can verify accounts locally),
 * test keeps an in-memory outbox, production only logs that a mail was queued.
 * Replaced by Resend behind a BullMQ queue later in Phase 2.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly env: Env['NODE_ENV'];
  /** Test-only: inspect sent mails in integration tests. */
  readonly outbox: OutgoingMail[] = [];

  constructor(config: ConfigService<Env, true>) {
    this.env = config.get('NODE_ENV', { infer: true });
  }

  async send(mail: OutgoingMail): Promise<void> {
    if (this.env === 'test') {
      this.outbox.push(mail);
      return;
    }
    if (this.env === 'development') {
      this.logger.log({ to: maskEmail(mail.to), template: mail.template, link: mail.link }, 'DEV mail (not sent)');
      return;
    }
    this.logger.warn({ to: maskEmail(mail.to), template: mail.template }, 'Mail transport not configured yet; mail dropped');
  }
}
