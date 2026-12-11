import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../redis/redis.module';

// All-or-nothing: if any seat is held, take none. One script = atomic on the Redis server.
const ACQUIRE = `
for i, key in ipairs(KEYS) do
  if redis.call('EXISTS', key) == 1 then return 0 end
end
for i, key in ipairs(KEYS) do
  redis.call('SET', key, ARGV[1], 'PX', ARGV[2])
end
return 1`;

// Only the holder may release or extend (compare the owner token first).
const RELEASE = `
local n = 0
for i, key in ipairs(KEYS) do
  if redis.call('GET', key) == ARGV[1] then n = n + redis.call('DEL', key) end
end
return n`;

const EXTEND = `
local n = 0
for i, key in ipairs(KEYS) do
  if redis.call('GET', key) == ARGV[1] then n = n + redis.call('PEXPIRE', key, ARGV[2]) end
end
return n`;

const key = (seatId: string) => `seat-lock:${seatId}`;

/**
 * Redis seat holds (SET NX PX). They only make contention cheap: Postgres decides (one active booking per seat
 * index), so if Redis is down or flushed, locking fails open and the database still prevents double booking.
 */
@Injectable()
export class SeatLockService {
  private readonly logger = new Logger(SeatLockService.name);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** True when every seat was free and is now held by owner; false when any seat is held by someone else. */
  async acquire(seatIds: string[], owner: string, ttlMs: number): Promise<boolean> {
    try {
      return (await this.redis.eval(ACQUIRE, seatIds.length, ...seatIds.map(key), owner, ttlMs)) === 1;
    } catch (e) {
      this.logger.warn({ err: e }, 'seat lock unavailable; relying on the database guard');
      return true;
    }
  }

  async release(seatIds: string[], owner: string): Promise<void> {
    if (seatIds.length === 0) return;
    try {
      await this.redis.eval(RELEASE, seatIds.length, ...seatIds.map(key), owner);
    } catch (e) {
      this.logger.warn({ err: e }, 'seat lock release failed; the TTL will free it');
    }
  }

  /** Extends the holder's locks (payment provider slow or down). Returns how many locks were extended. */
  async extend(seatIds: string[], owner: string, ttlMs: number): Promise<number> {
    try {
      return Number(await this.redis.eval(EXTEND, seatIds.length, ...seatIds.map(key), owner, ttlMs));
    } catch (e) {
      this.logger.warn({ err: e }, 'seat lock extend failed');
      return 0;
    }
  }
}
