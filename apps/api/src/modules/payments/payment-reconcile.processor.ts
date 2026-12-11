import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap, Optional } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { QUEUE } from '../../jobs/queues';
import { PaymentsService } from './payments.service';

/** Every minute: settle payments whose webhook never came, retry failed late-payment refunds. */
@Processor(QUEUE.PAYMENTS)
export class PaymentReconcileProcessor extends WorkerHost {
  constructor(private readonly payments: PaymentsService) {
    super();
  }

  async process(): Promise<{ settled: number }> {
    return { settled: await this.payments.reconcile() };
  }
}

@Injectable()
export class PaymentReconcileScheduler implements OnApplicationBootstrap {
  constructor(@Optional() @InjectQueue(QUEUE.PAYMENTS) private readonly queue?: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue?.upsertJobScheduler('reconcile-payments', { every: 60_000 }, { name: 'reconcile' });
  }
}
