import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap, Optional } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { QUEUE } from '../../jobs/queues';
import { BookingHoldsService } from './booking-holds.service';

export const SWEEP_EVERY_MS = 30_000;

/** Runs the hold-expiry sweep every 30 s (one repeatable job, safe with several API instances). */
@Processor(QUEUE.BOOKINGS)
export class BookingSweepProcessor extends WorkerHost {
  constructor(private readonly holds: BookingHoldsService) {
    super();
  }

  async process(): Promise<{ expired: number }> {
    return { expired: await this.holds.sweep() };
  }
}

/** Registers the repeatable sweep at boot. No queue under test: tests call BookingHoldsService.sweep() directly. */
@Injectable()
export class BookingSweepScheduler implements OnApplicationBootstrap {
  constructor(@Optional() @InjectQueue(QUEUE.BOOKINGS) private readonly queue?: Queue) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.queue?.upsertJobScheduler('expire-booking-holds', { every: SWEEP_EVERY_MS }, { name: 'sweep' });
  }
}
