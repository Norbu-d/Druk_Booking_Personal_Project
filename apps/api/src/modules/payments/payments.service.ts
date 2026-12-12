import { Inject, Injectable, Logger } from '@nestjs/common';
import { ErrorCode, type InitiatePaymentInput, type Page, type PageQuery, type Payment, type PaymentMethod, type PaymentMethods, type PaymentMismatch, type PaymentNextAction } from '@druk/shared';
import { pageTake, toPage } from '../../common/pagination';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { BookingsService } from '../bookings/bookings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { MockPaymentProvider } from './providers/mock.provider';
import {
  PAYMENT_PROVIDERS,
  type PaymentProvider,
  type ProviderPayment,
  ProviderUnavailableError,
  WebhookSignatureError,
} from './providers/payment-provider';
import { ProviderGuard } from './providers/provider-guard';

const paymentSelect = {
  id: true,
  bookingId: true,
  userId: true,
  amount: true,
  currency: true,
  method: true,
  status: true,
  transactionRef: true,
  paidAt: true,
  createdAt: true,
} as const;
type PaymentRow = { id: string; bookingId: string; userId: string; amount: number; currency: string; method: PaymentMethod } & {
  status: Payment['status'];
  transactionRef: string | null;
  paidAt: Date | null;
  createdAt: Date;
};

const paymentNotFound = () => new AppException(404, ErrorCode.PAYMENT_NOT_FOUND, 'Payment not found');
const unavailable = (detail: string) => new AppException(503, ErrorCode.PAYMENT_PROVIDER_UNAVAILABLE, detail);
const RECONCILE_AFTER_MS = 60_000;
const RECONCILE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Payments: the provider is the source of truth for "paid", the database for "booked". A payment settles from a
 * verified webhook, from verify (customer back from the provider) or from the reconcile job, all through settle(),
 * whose conditional updates make duplicates and out-of-order events no-ops. Money that arrives after the hold
 * ended is refunded in full.
 */
@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);
  private readonly guards = new Map<string, ProviderGuard>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly bookings: BookingsService,
    private readonly notifications: NotificationsService,
    @Inject(PAYMENT_PROVIDERS) private readonly providers: PaymentProvider[],
  ) {}

  methods(): PaymentMethods {
    return { methods: this.providers.map((p) => p.method) };
  }

  /** Starts paying for a PENDING booking. Provider down: the hold gets +5 minutes once and the client retries. */
  async initiate(userId: string, input: InitiatePaymentInput): Promise<Payment> {
    const provider = this.providers.find((p) => p.method === input.method);
    if (!provider) throw new AppException(400, ErrorCode.PAYMENT_METHOD_UNAVAILABLE, 'This payment method is not available');
    const booking = await this.prisma.booking.findFirst({
      where: { id: input.bookingId, userId, scheduleId: { not: null } },
      select: { id: true, bookingStatus: true, expiresAt: true, totalAmount: true, currency: true, venue: { select: { name: true } }, schedule: { select: { title: true } } },
    });
    if (!booking) throw new AppException(404, ErrorCode.BOOKING_NOT_FOUND, 'Booking not found');
    const holdOver = booking.bookingStatus === 'EXPIRED' || (booking.bookingStatus === 'PENDING' && (!booking.expiresAt || booking.expiresAt <= new Date()));
    if (holdOver) throw new AppException(409, ErrorCode.BOOKING_EXPIRED, 'The hold ran out; choose your seats again');
    if (booking.bookingStatus !== 'PENDING') throw new AppException(409, ErrorCode.BOOKING_INVALID_STATE, `The booking is ${booking.bookingStatus.toLowerCase()}`);

    const payment = await this.prisma.payment.create({
      data: { bookingId: booking.id, userId, amount: booking.totalAmount, currency: booking.currency, method: provider.method },
      select: paymentSelect,
    });
    try {
      const created = await this.guard(provider).call((signal) =>
        provider.create(
          { paymentId: payment.id, bookingId: booking.id, amount: payment.amount, currency: payment.currency, description: `${booking.schedule?.title ?? 'Booking'} at ${booking.venue.name}` },
          signal,
        ),
      );
      const row = await this.prisma.payment.update({ where: { id: payment.id }, data: { transactionRef: created.providerRef }, select: paymentSelect });
      return toPayment(row, created.nextAction);
    } catch (e) {
      if (!(e instanceof ProviderUnavailableError)) throw e;
      this.logger.warn({ err: e, provider: provider.name }, 'payment provider unavailable at initiate');
      await this.prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
      const until = await this.bookings.extendHold(booking.id);
      throw unavailable(
        until
          ? `The payment service is not responding. Your seats are held until ${until.toISOString()}; try again in 30 seconds.`
          : 'The payment service is not responding; try again in 30 seconds.',
      );
    }
  }

  async get(userId: string, paymentId: string): Promise<Payment> {
    const row = await this.prisma.payment.findFirst({ where: { id: paymentId, userId }, select: paymentSelect });
    if (!row) throw paymentNotFound();
    return toPayment(row, resumeAction(row));
  }

  /** The customer is back from the provider: ask the provider (never trust the client), settle, report. */
  async verify(userId: string, paymentId: string): Promise<Payment> {
    const row = await this.prisma.payment.findFirst({ where: { id: paymentId, userId }, select: paymentSelect });
    if (!row) throw paymentNotFound();
    if (row.status === 'PENDING' && row.transactionRef) {
      const provider = this.providerFor(row.method);
      if (provider) {
        const ref = row.transactionRef;
        const remote = await this.guard(provider)
          .call((signal) => provider.fetch(ref, signal))
          .catch((e: unknown) => {
            throw e instanceof ProviderUnavailableError ? unavailable('The payment service is not responding; we will confirm automatically.') : e;
          });
        await this.settle(provider, ref, remote);
      }
    }
    return this.get(userId, paymentId);
  }

  /**
   * Provider webhook. Signature first; then (provider, event id) is recorded once: a duplicate delivery of a
   * processed event is acknowledged without doing anything. A failure leaves it unprocessed so the retry runs it.
   */
  async handleWebhook(providerName: string, rawBody: Buffer | undefined, headers: Record<string, string | string[] | undefined>): Promise<void> {
    const provider = this.providers.find((p) => p.name === providerName);
    if (!provider) throw new AppException(404, ErrorCode.NOT_FOUND, 'Unknown payment provider');
    if (!rawBody) throw new AppException(400, ErrorCode.WEBHOOK_INVALID, 'Empty webhook');
    let event;
    try {
      event = provider.parseWebhook(rawBody, headers);
    } catch (e) {
      if (!(e instanceof WebhookSignatureError)) this.logger.warn({ err: e, provider: providerName }, 'unreadable webhook');
      throw new AppException(400, ErrorCode.WEBHOOK_INVALID, 'Invalid webhook signature or body');
    }
    const record = await this.prisma.webhookEvent.upsert({
      where: { provider_eventId: { provider: providerName, eventId: event.eventId } },
      create: { provider: providerName, eventId: event.eventId, payload: JSON.parse(rawBody.toString('utf8')) },
      update: {},
      select: { id: true, processedAt: true },
    });
    if (record.processedAt) return;
    if (event.kind !== 'other') {
      const status = event.kind === 'payment.succeeded' ? 'succeeded' : 'failed';
      await this.settle(provider, event.providerRef, { status, amount: event.amount, currency: event.currency });
    }
    await this.prisma.webhookEvent.update({ where: { id: record.id }, data: { processedAt: new Date() } });
  }

  /** Development only (mock provider): settle the payment at the fake provider, which then sends its webhook. */
  async mockComplete(userId: string, paymentId: string, outcome: 'succeeded' | 'failed'): Promise<Payment> {
    const mock = this.providers.find((p): p is MockPaymentProvider => p instanceof MockPaymentProvider);
    if (!mock) throw new AppException(404, ErrorCode.NOT_FOUND, 'Not found');
    const row = await this.prisma.payment.findFirst({ where: { id: paymentId, userId, method: 'MOCK' }, select: paymentSelect });
    if (!row?.transactionRef) throw paymentNotFound();
    const webhook = await mock.settle(row.transactionRef, outcome);
    await this.handleWebhook(mock.name, webhook.rawBody, webhook.headers);
    return this.get(userId, paymentId);
  }

  /**
   * Safety net for lost webhooks and crashes, every minute: PENDING payments older than a minute are checked with
   * the provider; decided refunds that did not reach the provider yet are sent again.
   */
  async reconcile(): Promise<number> {
    const now = Date.now();
    const pending = await this.prisma.payment.findMany({
      where: { status: 'PENDING', transactionRef: { not: null }, createdAt: { lte: new Date(now - RECONCILE_AFTER_MS), gte: new Date(now - RECONCILE_WINDOW_MS) } },
      select: paymentSelect,
      take: 100,
    });
    let settled = 0;
    for (const row of pending) {
      const provider = this.providerFor(row.method);
      const ref = row.transactionRef;
      if (!provider || !ref) continue;
      try {
        await this.settle(provider, ref, await this.guard(provider).call((signal) => provider.fetch(ref, signal)));
        settled++;
      } catch (e) {
        this.logger.warn({ err: e, paymentId: row.id }, 'reconcile: provider check failed, next run retries');
      }
    }
    const unsent = await this.prisma.payment.findMany({ where: { refundAmount: { gt: 0 }, refundedAt: null }, select: { id: true }, take: 100 });
    for (const { id } of unsent) await this.executeRefund(id);
    return settled;
  }

  /** The single place a provider outcome changes our data. Every step is conditional, so repeats are harmless. */
  private async settle(provider: PaymentProvider, providerRef: string, remote: ProviderPayment): Promise<void> {
    const payment = await this.prisma.payment.findUnique({ where: { transactionRef: providerRef }, select: paymentSelect });
    if (!payment || payment.method !== provider.method) {
      this.logger.warn({ provider: provider.name, providerRef }, 'provider event for an unknown payment');
      return;
    }
    if (remote.status === 'failed') {
      await this.prisma.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'FAILED' } });
      return;
    }
    if (remote.status !== 'succeeded') return;
    if (remote.amount !== payment.amount || remote.currency !== payment.currency) {
      // Never confirm on a different amount; this needs a human (super admin) and stays visible as PENDING.
      this.logger.error({ paymentId: payment.id, expected: payment.amount, got: remote.amount }, 'payment amount mismatch');
      await this.flagMismatch(payment.id, remote.amount, remote.currency);
      return;
    }
    const outcome = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.payment.updateMany({
        where: { id: payment.id, status: { in: ['PENDING', 'FAILED'] } }, // FAILED: we gave up, the provider did not
        data: { status: 'SUCCEEDED', paidAt: new Date() },
      });
      if (count === 0) return 'already-settled' as const;
      if (await this.bookings.confirmPaid(tx, payment.bookingId)) return 'confirmed' as const;
      // Hold ended or already paid: decide the full refund in the same transaction (durable before the provider call).
      await tx.payment.update({ where: { id: payment.id }, data: { refundAmount: payment.amount } });
      return 'refund' as const;
    });
    if (outcome === 'confirmed') await this.bookings.announceConfirmed(payment.bookingId);
    if (outcome === 'refund') {
      await this.notifications.notify([payment.userId], {
        type: 'CANCELLATION',
        title: 'Payment refunded',
        body: 'Your seats were released before the payment arrived, so we are refunding it in full.',
        data: { screen: 'booking', bookingId: payment.bookingId },
      });
      await this.executeRefund(payment.id);
    }
  }

  /** Records what the provider reported, once (reconcile sees it every minute), and tells the super admins. */
  private async flagMismatch(paymentId: string, amount: number, currency: string): Promise<void> {
    const { count } = await this.prisma.payment.updateMany({
      where: { id: paymentId, mismatchAt: null },
      data: { mismatchAmount: amount, mismatchCurrency: currency, mismatchAt: new Date() },
    });
    if (count === 0) return;
    const admins = await this.prisma.user.findMany({ where: { role: 'SUPER_ADMIN', deletedAt: null }, select: { id: true } });
    await this.notifications.notify(
      admins.map((a) => a.id),
      { type: 'SYSTEM', title: 'Payment amount mismatch', body: 'A provider reported a different amount; the booking was not confirmed.', data: { screen: 'payment-mismatches', paymentId } },
    );
  }

  /** Super admin: payments the provider reported with another amount, newest first. */
  async listMismatches(query: PageQuery): Promise<Page<PaymentMismatch>> {
    const rows = await this.prisma.payment.findMany({
      where: { mismatchAt: { not: null }, id: query.cursor ? { lt: query.cursor } : undefined },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: {
        id: true,
        bookingId: true,
        method: true,
        status: true,
        amount: true,
        currency: true,
        transactionRef: true,
        mismatchAmount: true,
        mismatchCurrency: true,
        mismatchAt: true,
        booking: { select: { venueId: true, venue: { select: { name: true } } } },
      },
    });
    return toPage(rows, query.limit, (r) => ({
      paymentId: r.id,
      bookingId: r.bookingId,
      venueId: r.booking.venueId,
      venueName: r.booking.venue.name,
      method: r.method,
      status: r.status,
      expectedAmount: r.amount,
      expectedCurrency: r.currency,
      reportedAmount: r.mismatchAmount ?? 0,
      reportedCurrency: r.mismatchCurrency ?? r.currency,
      transactionRef: r.transactionRef,
      detectedAt: (r.mismatchAt ?? new Date(0)).toISOString(),
    }));
  }

  /**
   * Sends a decided refund (payments.refund_amount) to the provider and marks it done. Safe to repeat: only an
   * unsent refund is sent, and the mark is conditional. A failure leaves it for the reconcile job.
   */
  async executeRefund(paymentId: string): Promise<boolean> {
    const p = await this.prisma.payment.findUnique({ where: { id: paymentId }, select: { ...paymentSelect, refundAmount: true, refundedAt: true } });
    if (!p || p.refundAmount <= 0 || p.refundedAt || !p.transactionRef) return false;
    const provider = this.providerFor(p.method);
    if (!provider) {
      this.logger.error({ paymentId }, 'refund for a provider that is not enabled');
      return false;
    }
    const ref = p.transactionRef;
    try {
      await this.guard(provider).call((signal) => provider.refund(ref, p.refundAmount, signal));
    } catch (e) {
      this.logger.error({ err: e, paymentId }, 'refund failed; reconcile retries');
      return false;
    }
    const { count } = await this.prisma.payment.updateMany({ where: { id: paymentId, refundedAt: null }, data: { refundedAt: new Date(), status: 'REFUNDED' } });
    return count === 1;
  }

  private providerFor(method: PaymentMethod): PaymentProvider | undefined {
    return this.providers.find((p) => p.method === method);
  }

  private guard(provider: PaymentProvider): ProviderGuard {
    let g = this.guards.get(provider.name);
    if (!g) {
      g = new ProviderGuard(provider.name);
      this.guards.set(provider.name, g);
    }
    return g;
  }
}

/** What a client resuming a PENDING mock payment should do; real providers resume from their own page. */
function resumeAction(row: PaymentRow): PaymentNextAction {
  if (row.status === 'PENDING' && row.method === 'MOCK') return { type: 'mock', completePath: `/api/v1/payments/${row.id}/mock-complete` };
  return { type: 'none' };
}

function toPayment(row: PaymentRow, nextAction: PaymentNextAction): Payment {
  return {
    id: row.id,
    bookingId: row.bookingId,
    amount: row.amount,
    currency: row.currency,
    method: row.method,
    status: row.status,
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
    nextAction,
  };
}
