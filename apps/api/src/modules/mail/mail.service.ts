import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Queue } from 'bullmq';
import type { Env } from '../../config/env.schema';
import { QUEUE } from '../../jobs/queues';

export type MailTemplate =
  | 'verify-email'
  | 'reset-password'
  | 'account-exists'
  | 'venue-submitted'
  | 'venue-approved'
  | 'venue-rejected'
  | 'venue-suspended'
  | 'venue-reinstated'
  | 'subscription-due'
  | 'subscription-past-due';

export interface OutgoingMail {
  to: string;
  template: MailTemplate;
  link?: string;
  /** Venue mails: the venue's name (owner-supplied text, escaped when rendered). */
  venueName?: string;
  /** venue-rejected / venue-suspended: the super admin's reason. */
  reason?: string;
  /** subscription-*: the paid-until date, already formatted for people. */
  date?: string;
}

/** p***@example.bt: logs must never contain full emails. */
export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

/**
 * Outgoing email entry point. Never sends inline: mail is queued (BullMQ) and sent by MailProcessor via Resend,
 * so a slow provider cannot slow down sign-up. Test: in-memory outbox. No RESEND_API_KEY: development logs the
 * link, production drops with a warning.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly env: Env['NODE_ENV'];
  private readonly hasTransport: boolean;
  /** Test-only: inspect sent mails in integration tests. */
  readonly outbox: OutgoingMail[] = [];

  constructor(
    config: ConfigService<Env, true>,
    @Optional() @InjectQueue(QUEUE.MAIL) private readonly queue?: Queue<OutgoingMail>,
  ) {
    this.env = config.get('NODE_ENV', { infer: true });
    this.hasTransport = Boolean(config.get('RESEND_API_KEY', { infer: true })) && Boolean(queue);
  }

  async send(mail: OutgoingMail): Promise<void> {
    if (this.env === 'test') {
      this.outbox.push(mail);
      return;
    }
    if (this.hasTransport && this.queue) {
      await this.queue.add(mail.template, mail);
      return;
    }
    if (this.env === 'development') {
      this.logger.log({ to: maskEmail(mail.to), template: mail.template, link: mail.link }, 'DEV mail (no RESEND_API_KEY, not sent)');
      return;
    }
    this.logger.warn({ to: maskEmail(mail.to), template: mail.template }, 'RESEND_API_KEY not set; mail dropped');
  }
}
