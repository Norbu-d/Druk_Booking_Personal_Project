import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap, Optional } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { QUEUE } from '../../jobs/queues';
import { PaymentsService } from './payments.service';
import { SubscriptionsService } from './subscriptions.service';

const SUBSCRIPTION_REMINDERS = 'subscription-reminders';

/**
 * One worker for the payments queue, dispatching by job name: every minute settle payments whose webhook never
 * came and retry unsent refunds; every 6 hours remind venue admins about subscriptions.
 */
@Processor(QUEUE.PAYMENTS)
export class PaymentReconcileProcessor extends WorkerHost {
  constructor(
    private readonly payments: PaymentsService,
    private readonly subscriptions: SubscriptionsService,
  ) {
    super();
  }

  async process(job: Job): Promise<{ settled?: number; reminded?: number }> {
    if (job.name === SUBSCRIPTION_REMINDERS) return { reminded: await this.subscriptions.sendReminders() };
    return { settled: await this.payments.reconcile() };
  }
}

@Injectable()
export class PaymentReconcileScheduler implements OnApplicationBootstrap {
  constructor(@Optional() @InjectQueue(QUEUE.PAYMENTS) private readonly queue?: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue?.upsertJobScheduler('reconcile-payments', { every: 60_000 }, { name: 'reconcile' });
    await this.queue?.upsertJobScheduler(SUBSCRIPTION_REMINDERS, { every: 6 * 3_600_000 }, { name: SUBSCRIPTION_REMINDERS });
  }
}
