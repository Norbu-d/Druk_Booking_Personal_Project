import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS } from '../../redis/redis.module';

const MAX_FAILURES = 10;
const WINDOW_SECONDS = 15 * 60;

/** Per-account failed-login counter (complements the per-IP throttle). Keys hold an email hash, never the email. */
@Injectable()
export class LoginAttemptsService {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  private key(email: string): string {
    return `login:fail:${createHash('sha256').update(email).digest('hex')}`;
  }

  async isLocked(email: string): Promise<boolean> {
    const count = Number((await this.redis.get(this.key(email))) ?? 0);
    return count >= MAX_FAILURES;
  }

  async recordFailure(email: string): Promise<void> {
    const key = this.key(email);
    await this.redis.multi().incr(key).expire(key, WINDOW_SECONDS, 'NX').exec();
  }

  async reset(email: string): Promise<void> {
    await this.redis.del(this.key(email));
  }
}
