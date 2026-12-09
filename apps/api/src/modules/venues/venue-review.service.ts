import { Injectable } from '@nestjs/common';
import {
  type AdminListVenuesQuery,
  type AdminVenue,
  ErrorCode,
  type Page,
  REQUIRED_VENUE_DOCUMENTS,
  type VenueReasonInput,
} from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { type MailTemplate, MailService } from '../mail/mail.service';
import { NotificationsService } from '../notifications/notifications.service';
import { adminVenueSelect, toAdminVenue } from './venue.mapper';
import { venueNotFound } from './venues.service';

const invalidState = (message: string) => new AppException(409, ErrorCode.VENUE_INVALID_STATE, message);

/** The one "submitted for review" condition, shared by the queue and the decisions. */
const awaitingReview = { status: 'PENDING', submittedAt: { not: null }, deletedAt: null } as const satisfies Prisma.VenueWhereInput;

interface Transition {
  /** Rows matching this (plus the id) may move; anything else is a 409. */
  from: Prisma.VenueWhereInput;
  data: Prisma.VenueUpdateManyMutationInput;
  action: string;
  mail: MailTemplate;
  /** In-app + push to the owner (SYSTEM type: always delivered). */
  notice: { title: string; body: (venueName: string) => string };
  reason?: string;
  /** Extra writes in the same transaction (e.g. promote the owner). */
  also?: (tx: Prisma.TransactionClient, venue: { id: string; adminUserId: string }) => Promise<unknown>;
}

/**
 * Super admin review: pending -> approved | rejected; approved <-> suspended. Each decision is a conditional
 * update (no double approvals under concurrency), audited in the same transaction, then emailed to the owner.
 */
@Injectable()
export class VenueReviewService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
  ) {}

  /** PENDING lists only submitted venues, oldest first (a queue); other statuses newest first. */
  async list(query: AdminListVenuesQuery): Promise<Page<AdminVenue>> {
    const queue = query.status === 'PENDING';
    const rows = await this.prisma.venue.findMany({
      where: {
        ...(queue ? awaitingReview : { status: query.status, deletedAt: null }),
        id: query.cursor ? (queue ? { gt: query.cursor } : { lt: query.cursor }) : undefined,
      },
      orderBy: { id: queue ? 'asc' : 'desc' },
      take: pageTake(query.limit),
      select: adminVenueSelect,
    });
    return toPage(rows, query.limit, toAdminVenue);
  }

  async get(venueId: string): Promise<AdminVenue> {
    return toAdminVenue(await this.find(venueId));
  }

  async approve(actorId: string, venueId: string): Promise<AdminVenue> {
    const venue = await this.find(venueId);
    const kinds = new Set(venue.documents.map((d) => d.kind));
    if (!REQUIRED_VENUE_DOCUMENTS.every((k) => kinds.has(k))) {
      throw new AppException(409, ErrorCode.VENUE_DOCUMENTS_MISSING, 'Required documents are missing');
    }
    return this.transition(actorId, venueId, {
      from: awaitingReview,
      data: { status: 'APPROVED', approvedAt: new Date(), rejectionReason: null },
      action: 'venue.approve',
      mail: 'venue-approved',
      notice: { title: 'Your venue is approved', body: (n) => `${n} is approved. Sign in again to set up slots and prices.` },
      // The owner becomes VENUE_ADMIN; their next token refresh carries the role and venueId.
      also: (tx, v) => tx.user.update({ where: { id: v.adminUserId }, data: { role: 'VENUE_ADMIN' } }),
    });
  }

  async reject(actorId: string, venueId: string, input: VenueReasonInput): Promise<AdminVenue> {
    return this.transition(actorId, venueId, {
      from: awaitingReview,
      data: { status: 'REJECTED', rejectionReason: input.reason },
      action: 'venue.reject',
      mail: 'venue-rejected',
      notice: { title: 'Your venue needs changes', body: (n) => `${n} was not approved yet. See the reason and resubmit.` },
      reason: input.reason,
    });
  }

  /** Hidden from customers. The owner keeps the VENUE_ADMIN role; venue-admin routes must check status APPROVED. */
  async suspend(actorId: string, venueId: string, input: VenueReasonInput): Promise<AdminVenue> {
    return this.transition(actorId, venueId, {
      from: { status: 'APPROVED', deletedAt: null },
      data: { status: 'SUSPENDED' },
      action: 'venue.suspend',
      mail: 'venue-suspended',
      notice: { title: 'Your venue is suspended', body: (n) => `${n} is hidden from customers. Check your email for the reason.` },
      reason: input.reason,
    });
  }

  async reinstate(actorId: string, venueId: string): Promise<AdminVenue> {
    return this.transition(actorId, venueId, {
      from: { status: 'SUSPENDED', deletedAt: null },
      data: { status: 'APPROVED' },
      action: 'venue.reinstate',
      mail: 'venue-reinstated',
      notice: { title: 'Your venue is active again', body: (n) => `${n} is visible to customers again.` },
    });
  }

  private async transition(actorId: string, venueId: string, t: Transition): Promise<AdminVenue> {
    const before = await this.find(venueId);
    const state = before.status === 'PENDING' && !before.submittedAt ? 'a draft' : before.status.toLowerCase();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.venue.updateMany({ where: { id: venueId, ...t.from }, data: t.data });
      if (count === 0) throw invalidState(`Cannot ${t.action.replace('venue.', '')} this venue: it is ${state}`);
      await t.also?.(tx, { id: venueId, adminUserId: before.admin.id });
      await this.audit.record(
        {
          actorId,
          action: t.action,
          targetType: 'venue',
          targetId: venueId,
          metadata: { from: before.status, ...(t.reason ? { reason: t.reason } : {}) },
        },
        tx,
      );
    });
    await this.mail.send({ to: before.admin.email, template: t.mail, venueName: before.name, reason: t.reason });
    await this.notifications.notify([before.admin.id], {
      type: 'SYSTEM',
      title: t.notice.title,
      body: t.notice.body(before.name),
      data: { screen: 'my-venue', venueId },
    });
    return this.get(venueId);
  }

  private async find(venueId: string) {
    const venue = await this.prisma.venue.findFirst({ where: { id: venueId, deletedAt: null }, select: adminVenueSelect });
    if (!venue) throw venueNotFound();
    return venue;
  }
}
