import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Injectable, type OnApplicationBootstrap, Optional } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { QUEUE } from '../../jobs/queues';
import { BookingHoldsService } from './booking-holds.service';
import { type LifecycleResult, ScheduleLifecycleService } from './schedule-lifecycle.service';

export const SWEEP_EVERY_MS = 30_000;

/** Every 30 s: expire overdue holds, then advance schedule/booking statuses (one repeatable job, safe on several instances). */
@Processor(QUEUE.BOOKINGS)
export class BookingSweepProcessor extends WorkerHost {
  constructor(
    private readonly holds: BookingHoldsService,
    private readonly lifecycle: ScheduleLifecycleService,
  ) {
    super();
  }

  async process(): Promise<{ expired: number } & LifecycleResult> {
    const expired = await this.holds.sweep();
    return { expired, ...(await this.lifecycle.advance()) };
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
