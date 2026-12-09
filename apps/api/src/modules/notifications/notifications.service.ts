import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, Optional } from '@nestjs/common';
import {
  CONFIGURABLE_NOTIFICATION_TYPES,
  isConfigurableNotificationType,
  type ListNotificationsQuery,
  type MarkNotificationsReadInput,
  type Notification,
  type NotificationData,
  type NotificationPreference,
  type NotificationType,
  type Page,
  type UpdateNotificationPreferencesInput,
} from '@druk/shared';
import type { Queue } from 'bullmq';
import { pageTake, toPage } from '../../common/pagination';
import type { PushJob } from '../../jobs/push/push.processor';
import { QUEUE } from '../../jobs/queues';
import { PrismaService } from '../../prisma/prisma.service';

export interface OutgoingNotification {
  type: NotificationType;
  title: string;
  body: string;
  data?: NotificationData;
}

const notificationSelect = { id: true, type: true, title: true, body: true, data: true, isRead: true, createdAt: true } as const;

/**
 * In-app inbox + push. notify() writes inbox rows and queues one push job; the push is sent by PushProcessor
 * (retried 3 times). Users who switched a configurable type off get neither row nor push.
 * Under test there is no queue: pushes land in pushOutbox.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  /** Test-only: inspect queued pushes in integration tests. */
  readonly pushOutbox: PushJob[] = [];

  constructor(
    private readonly prisma: PrismaService,
    @Optional() @InjectQueue(QUEUE.PUSH) private readonly queue?: Queue<PushJob>,
  ) {}

  /** Never throws for delivery problems: a failed notification must not fail the action that caused it. */
  async notify(userIds: string[], n: OutgoingNotification): Promise<void> {
    try {
      const recipients = await this.recipients(userIds, n.type);
      if (recipients.length === 0) return;
      await this.prisma.notification.createMany({
        data: recipients.map((userId) => ({ userId, type: n.type, title: n.title, body: n.body, data: n.data })),
      });
      const job: PushJob = { userIds: recipients, title: n.title, body: n.body, data: { ...n.data, type: n.type } };
      if (this.queue) await this.queue.add(n.type, job);
      else this.pushOutbox.push(job);
    } catch (e) {
      this.logger.error({ err: e, type: n.type, recipients: userIds.length }, 'Notification failed');
    }
  }

  async list(userId: string, query: ListNotificationsQuery): Promise<Page<Notification>> {
    const rows = await this.prisma.notification.findMany({
      where: { userId, isRead: query.unreadOnly ? false : undefined, id: query.cursor ? { lt: query.cursor } : undefined },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: notificationSelect,
    });
    return toPage(rows, query.limit, (r) => ({
      id: r.id,
      type: r.type,
      title: r.title,
      body: r.body,
      data: (r.data as NotificationData | null) ?? null,
      isRead: r.isRead,
      createdAt: r.createdAt.toISOString(),
    }));
  }

  async unreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({ where: { userId, isRead: false } });
  }

  /** Only the caller's own notifications can change: other ids simply do not match. */
  async markRead(userId: string, input: MarkNotificationsReadInput): Promise<number> {
    const { count } = await this.prisma.notification.updateMany({
      where: { userId, isRead: false, ...(input.ids ? { id: { in: input.ids } } : {}) },
      data: { isRead: true },
    });
    return count;
  }

  /** Every configurable type with its current setting (no row = enabled). */
  async getPreferences(userId: string): Promise<NotificationPreference[]> {
    const rows = await this.prisma.notificationPreference.findMany({ where: { userId }, select: { type: true, enabled: true } });
    const off = new Set(rows.filter((r) => !r.enabled).map((r) => r.type));
    return CONFIGURABLE_NOTIFICATION_TYPES.map((type) => ({ type, enabled: !off.has(type) }));
  }

  async updatePreferences(userId: string, input: UpdateNotificationPreferencesInput): Promise<NotificationPreference[]> {
    await this.prisma.$transaction(
      input.preferences.map((p) =>
        this.prisma.notificationPreference.upsert({
          where: { userId_type: { userId, type: p.type } },
          create: { userId, type: p.type, enabled: p.enabled },
          update: { enabled: p.enabled },
        }),
      ),
    );
    return this.getPreferences(userId);
  }

  /** Live accounts that have not switched this type off. */
  private async recipients(userIds: string[], type: NotificationType): Promise<string[]> {
    const unique = [...new Set(userIds)];
    const live = await this.prisma.user.findMany({ where: { id: { in: unique }, deletedAt: null }, select: { id: true } });
    let ids = live.map((u) => u.id);
    if (isConfigurableNotificationType(type) && ids.length > 0) {
      const off = await this.prisma.notificationPreference.findMany({
        where: { userId: { in: ids }, type, enabled: false },
        select: { userId: true },
      });
      const blocked = new Set(off.map((o) => o.userId));
      ids = ids.filter((id) => !blocked.has(id));
    }
    return ids;
  }
}
