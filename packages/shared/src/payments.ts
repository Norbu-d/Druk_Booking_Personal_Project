import { z } from 'zod';
import { paymentStatusSchema } from './bookings';
import { pageQuerySchema } from './pagination';

export const PaymentMethod = { MOCK: 'MOCK', STRIPE: 'STRIPE', MBOB: 'MBOB', BNB: 'BNB', PAY2GO: 'PAY2GO', CASH: 'CASH' } as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];
export const paymentMethodSchema = z.enum(Object.values(PaymentMethod) as [PaymentMethod, ...PaymentMethod[]]);

/** Extra minutes a hold gets (once) when the payment provider is down at initiate. */
export const HOLD_EXTENSION_MINUTES = 5;

/** POST /payments/initiate (Idempotency-Key required): start paying for a PENDING booking. */
export const initiatePaymentSchema = z.object({ bookingId: z.uuid(), method: paymentMethodSchema });
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;

/** GET /payments/methods: the methods this server can take right now (the app shows only these). */
export const paymentMethodsSchema = z.object({ methods: z.array(paymentMethodSchema) });
export type PaymentMethods = z.infer<typeof paymentMethodsSchema>;

/** POST /payments/:id/mock-complete (only where the mock provider is on): what the fake provider should report. */
export const mockCompleteSchema = z.object({ outcome: z.enum(['succeeded', 'failed']).default('succeeded') });
export type MockCompleteInput = z.infer<typeof mockCompleteSchema>;

/** What the app does next: open the provider page, call the mock completion, or nothing (already settled). */
export const paymentNextActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('redirect'), url: z.url() }),
  z.object({ type: z.literal('mock'), completePath: z.string() }),
  z.object({ type: z.literal('none') }),
]);
export type PaymentNextAction = z.infer<typeof paymentNextActionSchema>;

export const paymentSchema = z.object({
  id: z.uuid(),
  bookingId: z.uuid(),
  amount: z.number().int(),
  currency: z.string(),
  method: paymentMethodSchema,
  status: paymentStatusSchema,
  paidAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
  nextAction: paymentNextActionSchema,
});
export type Payment = z.infer<typeof paymentSchema>;

export const webhookAckSchema = z.object({ received: z.literal(true) });
export type WebhookAck = z.infer<typeof webhookAckSchema>;

// ───────────── Revenue and venue payouts ─────────────

const instant = z.iso.datetime({ offset: true });
const MAX_REPORT_DAYS = 366;

/** A reporting window [from, to): at most a year. */
export const revenueQuerySchema = z
  .object({ from: instant, to: instant })
  .refine((q) => Date.parse(q.to) > Date.parse(q.from), { message: 'to must be after from', path: ['to'] })
  .refine((q) => Date.parse(q.to) - Date.parse(q.from) <= MAX_REPORT_DAYS * 86_400_000, { message: `At most ${MAX_REPORT_DAYS} days`, path: ['to'] });
export type RevenueQuery = z.infer<typeof revenueQuerySchema>;

/** Money of one venue (or one currency) in a window: sales when paid, refunds when sent, fee net of reversals. */
export const revenueLineSchema = z.object({
  currency: z.string(),
  gross: z.number().int(),
  refunds: z.number().int(),
  platformFee: z.number().int(),
  venueNet: z.number().int(),
  paymentCount: z.number().int(),
});
export type RevenueLine = z.infer<typeof revenueLineSchema>;

export const venueRevenueSchema = revenueLineSchema.extend({ venueId: z.uuid(), venueName: z.string() });
export type VenueRevenue = z.infer<typeof venueRevenueSchema>;

/** GET /admin/revenue: platform totals per currency and every venue with money in the window. */
export const revenueReportSchema = z.object({
  from: z.iso.datetime(),
  to: z.iso.datetime(),
  totals: z.array(revenueLineSchema),
  venues: z.array(venueRevenueSchema),
});
export type RevenueReport = z.infer<typeof revenueReportSchema>;

export const PayoutStatus = { PENDING: 'PENDING', PAID: 'PAID' } as const;
export type PayoutStatus = (typeof PayoutStatus)[keyof typeof PayoutStatus];
export const payoutStatusSchema = z.enum(Object.values(PayoutStatus) as [PayoutStatus, ...PayoutStatus[]]);

/** POST /admin/payouts: freeze a venue's statement for one currency and period (periods never overlap). */
export const createPayoutSchema = z
  .object({ venueId: z.uuid(), currency: z.string().length(3).toUpperCase().default('BTN'), periodStart: instant, periodEnd: instant })
  .refine((p) => Date.parse(p.periodEnd) > Date.parse(p.periodStart), { message: 'periodEnd must be after periodStart', path: ['periodEnd'] })
  .refine((p) => Date.parse(p.periodEnd) - Date.parse(p.periodStart) <= 31 * 86_400_000, { message: 'At most 31 days per payout', path: ['periodEnd'] });
export type CreatePayoutInput = z.infer<typeof createPayoutSchema>;

/** PATCH /admin/payouts/:id/paid: the bank transfer reference. */
export const markPayoutPaidSchema = z.object({ reference: z.string().trim().min(1).max(120) });
export type MarkPayoutPaidInput = z.infer<typeof markPayoutPaidSchema>;

export const listPayoutsQuerySchema = pageQuerySchema.extend({ venueId: z.uuid().optional(), status: payoutStatusSchema.optional() });
export type ListPayoutsQuery = z.infer<typeof listPayoutsQuerySchema>;

export const payoutSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  venueName: z.string(),
  periodStart: z.iso.datetime(),
  periodEnd: z.iso.datetime(),
  currency: z.string(),
  gross: z.number().int(),
  refunds: z.number().int(),
  platformFee: z.number().int(),
  netAmount: z.number().int(),
  paymentCount: z.number().int(),
  status: payoutStatusSchema,
  reference: z.string().nullable(),
  paidAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type Payout = z.infer<typeof payoutSchema>;

// ───────────── Amount mismatches ─────────────

/** A payment the provider reported with another amount or currency: never confirmed, needs a human. */
export const paymentMismatchSchema = z.object({
  paymentId: z.uuid(),
  bookingId: z.uuid(),
  venueId: z.uuid(),
  venueName: z.string(),
  method: paymentMethodSchema,
  status: paymentStatusSchema,
  expectedAmount: z.number().int(),
  expectedCurrency: z.string(),
  reportedAmount: z.number().int(),
  reportedCurrency: z.string(),
  transactionRef: z.string().nullable(),
  detectedAt: z.iso.datetime(),
});
export type PaymentMismatch = z.infer<typeof paymentMismatchSchema>;
