import { Inject, Injectable, Logger } from '@nestjs/common';
import type { SeatState } from '@druk/shared';
import type Redis from 'ioredis';
import { REDIS } from '../../redis/redis.module';

export const SEAT_CHANNEL_PREFIX = 'seats:';

export interface SeatChange {
  seatId: string;
  state: SeatState;
}

/** Publishes seat state changes to Redis pub/sub (channel seats:<scheduleId>); the realtime gateway fans them out. */
@Injectable()
export class SeatEventsService {
  private readonly logger = new Logger(SeatEventsService.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async publish(scheduleId: string, seats: SeatChange[]): Promise<void> {
    if (seats.length === 0) return;
    try {
      await this.redis.publish(`${SEAT_CHANNEL_PREFIX}${scheduleId}`, JSON.stringify({ scheduleId, seats }));
    } catch (e) {
      // Clients re-fetch the seat map on reconnect and before paying; a lost event only delays the colour change.
      this.logger.warn({ err: e }, 'seat event publish failed');
    }
  }
}
