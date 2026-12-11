import { BullModule } from '@nestjs/bullmq';
import { type DynamicModule, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.schema';
import { MailProcessor } from './mail/mail.processor';
import { ResendClient } from './mail/resend.client';
import { ExpoPushClient } from './push/expo-push.client';
import { PushProcessor } from './push/push.processor';
import { QUEUE } from './queues';

const RETRY_3 = {
  attempts: 3,
  backoff: { type: 'exponential', delay: 5_000 },
  removeOnComplete: 1_000,
  removeOnFail: 5_000, // kept as the dead-letter record
} as const;

/**
 * BullMQ queues and processors (run in the API process for now: modular monolith).
 * Not registered under test: unit/e2e tests have no Redis, and integration tests read the mail outbox instead.
 */
@Module({})
export class JobsModule {
  static register(): DynamicModule {
    if (process.env.NODE_ENV === 'test') return { module: JobsModule, global: true };
    return {
      module: JobsModule,
      global: true,
      imports: [
        BullModule.forRootAsync({
          inject: [ConfigService],
          useFactory: (config: ConfigService<Env, true>) => ({
            // BullMQ needs its own connections with maxRetriesPerRequest null; family 0 for Railway IPv6.
            connection: { url: config.get('REDIS_URL', { infer: true }), maxRetriesPerRequest: null, family: 0 },
          }),
        }),
        BullModule.registerQueue(
          { name: QUEUE.MAIL, defaultJobOptions: RETRY_3 },
          // Product rule: pushes retry 3 times, then stay in the failed set (dead letter).
          { name: QUEUE.PUSH, defaultJobOptions: RETRY_3 },
          // Repeatable maintenance (hold-expiry sweep): no retries, the next run comes in 30 s anyway.
          { name: QUEUE.BOOKINGS, defaultJobOptions: { removeOnComplete: 100, removeOnFail: 1_000 } },
          { name: QUEUE.PAYMENTS, defaultJobOptions: { removeOnComplete: 100, removeOnFail: 1_000 } },
        ),
      ],
      providers: [ResendClient, MailProcessor, ExpoPushClient, PushProcessor],
      exports: [BullModule],
    };
  }
}
