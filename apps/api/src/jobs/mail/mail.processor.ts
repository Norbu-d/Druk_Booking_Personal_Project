import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { maskEmail, type OutgoingMail } from '../../modules/mail/mail.service';
import { QUEUE } from '../queues';
import { ResendClient } from './resend.client';
import { renderMail } from './templates';

/** Sends queued mail. Failures retry with backoff (queue defaults); exhausted jobs stay in the failed set. */
@Processor(QUEUE.MAIL)
export class MailProcessor extends WorkerHost {
  private readonly logger = new Logger(MailProcessor.name);

  constructor(private readonly resend: ResendClient) {
    super();
  }

  async process(job: Job<OutgoingMail>): Promise<void> {
    await this.resend.send(job.data.to, renderMail(job.data), `mail-${job.id}`);
    this.logger.log({ jobId: job.id, to: maskEmail(job.data.to), template: job.data.template }, 'Mail sent');
  }
}
