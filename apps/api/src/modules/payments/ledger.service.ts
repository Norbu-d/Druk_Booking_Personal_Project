import { Injectable } from '@nestjs/common';
import {
  type CreatePayoutInput,
  ErrorCode,
  type ListPayoutsQuery,
  type Page,
  type Payout,
  type RevenueLine,
  type RevenueQuery,
  type RevenueReport,
  type VenueRevenue,
} from '@druk/shared';
import { isConstraintViolation } from '../../common/db-errors';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const payoutNotFound = () => new AppException(404, ErrorCode.PAYOUT_NOT_FOUND, 'Payout not found');

const payoutSelect = {
  id: true,
  venueId: true,
  periodStart: true,
  periodEnd: true,
  currency: true,
  gross: true,
  refunds: true,
  platformFee: true,
  netAmount: true,
  paymentCount: true,
  status: true,
  reference: true,
  paidAt: true,
  createdAt: true,
  venue: { select: { name: true } },
} as const;
type PayoutRow = Prisma.PayoutGetPayload<{ select: typeof payoutSelect }>;

interface LedgerRow {
  venue_id: string;
  venue_name: string;
  currency: string;
  gross: bigint | number;
  refunds: bigint | number;
  platform_fee: bigint | number;
  payment_count: bigint | number;
}

/**
 * Venue money from payments, never stored twice: a sale counts when it was paid (paid_at), a refund when it was
 * sent (refunded_at), so a closed period never changes. The platform keeps its fee on sales and gives back the
 * refunded share of it (fee x refund / amount, rounded half up). venueNet = gross - refunds - platformFee.
 * A payout freezes one venue's statement for a currency and period; periods never overlap (DB constraint).
 */
@Injectable()
export class LedgerService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /** Platform-wide report, or one venue's when venueId is given (venue admins get only their own). */
  async report(query: RevenueQuery, venueId?: string): Promise<RevenueReport> {
    const from = new Date(query.from);
    const to = new Date(query.to);
    const venues = await this.ledger(from, to, venueId);
    const totals = new Map<string, RevenueLine>();
    for (const v of venues) {
      const t = totals.get(v.currency) ?? { currency: v.currency, gross: 0, refunds: 0, platformFee: 0, venueNet: 0, paymentCount: 0 };
      t.gross += v.gross;
      t.refunds += v.refunds;
      t.platformFee += v.platformFee;
      t.venueNet += v.venueNet;
      t.paymentCount += v.paymentCount;
      totals.set(v.currency, t);
    }
    return { from: from.toISOString(), to: to.toISOString(), totals: [...totals.values()], venues };
  }

  /** Computes and freezes a venue's statement. Only for a period that has ended, so no sale can still land in it. */
  async createPayout(actorId: string, input: CreatePayoutInput): Promise<Payout> {
    const periodStart = new Date(input.periodStart);
    const periodEnd = new Date(input.periodEnd);
    if (periodEnd.getTime() > Date.now()) throw new AppException(400, ErrorCode.BAD_REQUEST, 'The period has not ended yet');
    const venue = await this.prisma.venue.findUnique({ where: { id: input.venueId }, select: { id: true } });
    if (!venue) throw new AppException(404, ErrorCode.VENUE_NOT_FOUND, 'Venue not found');

    const line = (await this.ledger(periodStart, periodEnd, input.venueId)).find((l) => l.currency === input.currency);
    try {
      const row = await this.prisma.$transaction(async (tx) => {
        const created = await tx.payout.create({
          data: {
            venueId: input.venueId,
            currency: input.currency,
            periodStart,
            periodEnd,
            gross: line?.gross ?? 0,
            refunds: line?.refunds ?? 0,
            platformFee: line?.platformFee ?? 0,
            netAmount: line?.venueNet ?? 0,
            paymentCount: line?.paymentCount ?? 0,
            createdById: actorId,
          },
          select: payoutSelect,
        });
        await this.audit.record(
          { actorId, action: 'payout.create', targetType: 'payout', targetId: created.id, metadata: { venueId: input.venueId, netAmount: created.netAmount } },
          tx,
        );
        return created;
      });
      return toPayout(row);
    } catch (e) {
      if (isConstraintViolation(e, 'payouts_venue_period_no_overlap')) {
        throw new AppException(409, ErrorCode.PAYOUT_OVERLAP, 'A payout already covers part of this period');
      }
      throw e;
    }
  }

  /** Records the bank transfer. Once only: a paid payout is final. */
  async markPaid(actorId: string, id: string, reference: string): Promise<Payout> {
    const row = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payout.updateMany({ where: { id, status: 'PENDING' }, data: { status: 'PAID', reference, paidAt: new Date() } });
      if (count === 0) {
        const exists = await tx.payout.count({ where: { id } });
        throw exists ? new AppException(409, ErrorCode.PAYOUT_ALREADY_PAID, 'This payout is already paid') : payoutNotFound();
      }
      await this.audit.record({ actorId, action: 'payout.paid', targetType: 'payout', targetId: id, metadata: { reference } }, tx);
      return tx.payout.findUniqueOrThrow({ where: { id }, select: payoutSelect });
    });
    return toPayout(row);
  }

  /** Newest first. A venue admin's venueId comes from the route, checked against the JWT by VenueScopeGuard. */
  async list(query: ListPayoutsQuery): Promise<Page<Payout>> {
    const rows = await this.prisma.payout.findMany({
      where: { venueId: query.venueId, status: query.status, id: query.cursor ? { lt: query.cursor } : undefined },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: payoutSelect,
    });
    return toPage(rows, query.limit, toPayout);
  }

  private async ledger(from: Date, to: Date, venueId?: string): Promise<VenueRevenue[]> {
    const venueFilter = venueId ? Prisma.sql`AND b.venue_id = ${venueId}::uuid` : Prisma.empty;
    const rows = await this.prisma.$queryRaw<LedgerRow[]>`
      WITH sales AS (
        SELECT b.venue_id, p.currency, SUM(p.amount)::bigint AS gross, SUM(b.platform_fee)::bigint AS fee, COUNT(*)::bigint AS cnt
        FROM payments p JOIN bookings b ON b.id = p.booking_id
        WHERE p.paid_at >= ${from} AND p.paid_at < ${to} ${venueFilter}
        GROUP BY b.venue_id, p.currency
      ), refunds AS (
        SELECT b.venue_id, p.currency, SUM(p.refund_amount)::bigint AS refunds,
               SUM(ROUND(b.platform_fee::numeric * p.refund_amount / p.amount))::bigint AS fee_back
        FROM payments p JOIN bookings b ON b.id = p.booking_id
        WHERE p.refunded_at >= ${from} AND p.refunded_at < ${to} AND p.refund_amount > 0 AND p.amount > 0 ${venueFilter}
        GROUP BY b.venue_id, p.currency
      )
      SELECT k.venue_id::text AS venue_id, v.name AS venue_name, k.currency,
             COALESCE(s.gross, 0) AS gross, COALESCE(r.refunds, 0) AS refunds,
             COALESCE(s.fee, 0) - COALESCE(r.fee_back, 0) AS platform_fee, COALESCE(s.cnt, 0) AS payment_count
      FROM (SELECT venue_id, currency FROM sales UNION SELECT venue_id, currency FROM refunds) k
      JOIN venues v ON v.id = k.venue_id
      LEFT JOIN sales s ON s.venue_id = k.venue_id AND s.currency = k.currency
      LEFT JOIN refunds r ON r.venue_id = k.venue_id AND r.currency = k.currency
      ORDER BY v.name, k.currency`;
    return rows.map((r) => {
      const gross = Number(r.gross);
      const refunds = Number(r.refunds);
      const platformFee = Number(r.platform_fee);
      return {
        venueId: r.venue_id,
        venueName: r.venue_name,
        currency: r.currency,
        gross,
        refunds,
        platformFee,
        venueNet: gross - refunds - platformFee,
        paymentCount: Number(r.payment_count),
      };
    });
  }
}

function toPayout(row: PayoutRow): Payout {
  return {
    id: row.id,
    venueId: row.venueId,
    venueName: row.venue.name,
    periodStart: row.periodStart.toISOString(),
    periodEnd: row.periodEnd.toISOString(),
    currency: row.currency,
    gross: row.gross,
    refunds: row.refunds,
    platformFee: row.platformFee,
    netAmount: row.netAmount,
    paymentCount: row.paymentCount,
    status: row.status,
    reference: row.reference,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}
