import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { QUEUE } from '../queues';
import { EXPO_BATCH_SIZE, type ExpoMessage, ExpoPushClient } from './expo-push.client';

/** One queued push: the same message to every device of these users (tokens are read at send time). */
export interface PushJob {
  userIds: string[];
  title: string;
  body: string;
  data?: Record<string, string>;
}

/**
 * Sends queued pushes through Expo. Tokens Expo reports as DeviceNotRegistered are deleted.
 * A retried job may resend batches that already went out (Expo has no idempotency key); acceptable for pushes.
 */
@Processor(QUEUE.PUSH)
export class PushProcessor extends WorkerHost {
  private readonly logger = new Logger(PushProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly expo: ExpoPushClient,
  ) {
    super();
  }

  async process(job: Job<PushJob>): Promise<void> {
    const { userIds, title, body, data } = job.data;
    const tokens = await this.prisma.pushToken.findMany({ where: { userId: { in: userIds } }, select: { expoToken: true } });
    if (tokens.length === 0) return;

    const messages: ExpoMessage[] = tokens.map((t) => ({ to: t.expoToken, title, body, data, sound: 'default', channelId: 'default' }));
    const dead: string[] = [];
    let sent = 0;
    for (let i = 0; i < messages.length; i += EXPO_BATCH_SIZE) {
      const batch = messages.slice(i, i + EXPO_BATCH_SIZE);
      const tickets = await this.expo.send(batch);
      tickets.forEach((ticket, j) => {
        if (ticket.status === 'ok') sent += 1;
        else if (ticket.details?.error === 'DeviceNotRegistered') dead.push(batch[j]!.to);
      });
    }
    if (dead.length > 0) await this.prisma.pushToken.deleteMany({ where: { expoToken: { in: dead } } });
    this.logger.log({ jobId: job.id, devices: messages.length, sent, removedTokens: dead.length }, 'Push sent');
  }
}
