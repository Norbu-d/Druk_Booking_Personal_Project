import { Injectable } from '@nestjs/common';
import {
  ErrorCode,
  type ListSubscriptionsQuery,
  type Page,
  type RecordSubscriptionPaymentInput,
  type SubscriptionRecord,
  type SubscriptionState,
  type VenueSubscription,
  type VenueSubscriptionDetail,
} from '@druk/shared';
import { isConstraintViolation } from '../../common/db-errors';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { addMonths } from './months';

const venueNotFound = () => new AppException(404, ErrorCode.VENUE_NOT_FOUND, 'Venue not found');

const recordSelect = {
  id: true,
  venueId: true,
  currentPeriodStart: true,
  currentPeriodEnd: true,
  amount: true,
  currency: true,
  reference: true,
  status: true,
  paidAt: true,
} as const;
type RecordRow = Prisma.SubscriptionGetPayload<{ select: typeof recordSelect }>;

interface StateRow {
  id: string;
  name: string;
  subscription_fee: number;
  paid_until: Date | null;
  state: SubscriptionState;
}

/**
 * Manual venue subscriptions: a super admin records each payment as a paid period (never overlapping, DB
 * constraint) and can void a mistaken record. Nothing is blocked automatically when a venue is past due.
 */
@Injectable()
export class SubscriptionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** A paid period starts where the last one ended, or now if that is later (an unpaid gap is not billed). */
  async recordPayment(actorId: string, venueId: string, input: RecordSubscriptionPaymentInput): Promise<SubscriptionRecord> {
    const venue = await this.prisma.venue.findFirst({ where: { id: venueId, deletedAt: null }, select: { subscriptionFee: true } });
    if (!venue) throw venueNotFound();
    const last = await this.prisma.subscription.findFirst({
      where: { venueId, status: { not: 'CANCELLED' } },
      orderBy: { currentPeriodEnd: 'desc' },
      select: { currentPeriodEnd: true },
    });
    const now = new Date();
    const start = input.periodStart ? new Date(input.periodStart) : last && last.currentPeriodEnd > now ? last.currentPeriodEnd : now;
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.subscription.create({
          data: {
            venueId,
            status: 'ACTIVE',
            currentPeriodStart: start,
            currentPeriodEnd: addMonths(start, input.months),
            amount: input.amount ?? venue.subscriptionFee * input.months,
            reference: input.reference,
            paidAt: now,
            recordedById: actorId,
          },
          select: recordSelect,
        });
        await this.audit.record(
          { actorId, action: 'subscription.record', targetType: 'venue', targetId: venueId, metadata: { subscriptionId: created.id, months: input.months, amount: created.amount } },
          tx,
        );
        return created;
      });
      return toRecord(row);
    } catch (e) {
      if (isConstraintViolation(e, 'subscriptions_venue_period_no_overlap')) {
        throw new AppException(409, ErrorCode.SUBSCRIPTION_OVERLAP, 'This venue already has a paid period overlapping these dates');
      }
      throw e;
    }
  }

  /** Voids a record entered by mistake; its period stops counting. */
  async void(actorId: string, id: string, reason: string): Promise<SubscriptionRecord> {
    const row = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.subscription.updateMany({ where: { id, status: { not: 'CANCELLED' } }, data: { status: 'CANCELLED' } });
      if (count === 0) {
        const exists = await tx.subscription.findUnique({ where: { id }, select: { id: true } });
        throw exists
          ? new AppException(409, ErrorCode.SUBSCRIPTION_INVALID_STATE, 'This record is already void')
          : new AppException(404, ErrorCode.SUBSCRIPTION_NOT_FOUND, 'Subscription record not found');
      }
      const updated = await tx.subscription.findUniqueOrThrow({ where: { id }, select: recordSelect });
      await this.audit.record(
        { actorId, action: 'subscription.void', targetType: 'venue', targetId: updated.venueId, metadata: { subscriptionId: id, reason } },
        tx,
      );
      return updated;
    });
    return toRecord(row);
  }

  async venueDetail(venueId: string): Promise<VenueSubscriptionDetail> {
    const [state] = await this.states({ venueId, limit: 1 });
    if (!state) throw venueNotFound();
    const records = await this.prisma.subscription.findMany({ where: { venueId }, orderBy: { currentPeriodEnd: 'desc' }, take: 12, select: recordSelect });
    return { ...toVenueSubscription(state), records: records.map(toRecord) };
  }

  /** Approved venues with their state, newest venue first. */
  async list(query: ListSubscriptionsQuery): Promise<Page<VenueSubscription>> {
    const rows = await this.states({ state: query.state, cursor: query.cursor, limit: pageTake(query.limit), approvedOnly: true });
    return toPage(rows, query.limit, toVenueSubscription);
  }

  private states(f: { venueId?: string; state?: SubscriptionState; cursor?: string; limit: number; approvedOnly?: boolean }): Promise<StateRow[]> {
    const where = [
      Prisma.sql`v.deleted_at IS NULL`,
      ...(f.approvedOnly ? [Prisma.sql`v.status = 'APPROVED'`] : []),
      ...(f.venueId ? [Prisma.sql`v.id = ${f.venueId}::uuid`] : []),
      ...(f.cursor ? [Prisma.sql`v.id < ${f.cursor}::uuid`] : []),
    ];
    return this.prisma.$queryRaw<StateRow[]>`
      SELECT * FROM (
        SELECT v.id::text AS id, v.name, v.subscription_fee, paid.until AS paid_until,
               CASE WHEN paid.covered THEN 'ACTIVE' WHEN paid.until IS NOT NULL THEN 'PAST_DUE' ELSE 'NONE' END AS state
        FROM venues v
        CROSS JOIN LATERAL (
          SELECT MAX(s.current_period_end) AS until,
                 COALESCE(BOOL_OR(s.current_period_start <= now() AND s.current_period_end > now()), false) AS covered
          FROM subscriptions s WHERE s.venue_id = v.id AND s.status <> 'CANCELLED'
        ) paid
        WHERE ${Prisma.join(where, ' AND ')}
      ) x
      ${f.state ? Prisma.sql`WHERE x.state = ${f.state}` : Prisma.empty}
      ORDER BY x.id DESC
      LIMIT ${f.limit}`;
  }
}

function toVenueSubscription(r: StateRow): VenueSubscription {
  return { venueId: r.id, venueName: r.name, state: r.state, paidUntil: r.paid_until ? r.paid_until.toISOString() : null, monthlyFee: Number(r.subscription_fee) };
}

function toRecord(r: RecordRow): SubscriptionRecord {
  return {
    id: r.id,
    venueId: r.venueId,
    periodStart: r.currentPeriodStart.toISOString(),
    periodEnd: r.currentPeriodEnd.toISOString(),
    amount: r.amount,
    currency: r.currency,
    reference: r.reference,
    status: r.status === 'CANCELLED' ? 'CANCELLED' : 'ACTIVE',
    paidAt: r.paidAt.toISOString(),
  };
}
