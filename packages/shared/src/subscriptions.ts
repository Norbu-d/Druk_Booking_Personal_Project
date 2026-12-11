import { z } from 'zod';
import { pageQuerySchema } from './pagination';

/**
 * Venue subscriptions are recorded by hand for now (bank transfer or cash): each record is one paid period.
 * A venue's state is read from its records: ACTIVE while a paid period covers now, PAST_DUE once the last one
 * ended, NONE before its first payment.
 */
export const SubscriptionState = { ACTIVE: 'ACTIVE', PAST_DUE: 'PAST_DUE', NONE: 'NONE' } as const;
export type SubscriptionState = (typeof SubscriptionState)[keyof typeof SubscriptionState];
export const subscriptionStateSchema = z.enum(Object.values(SubscriptionState) as [SubscriptionState, ...SubscriptionState[]]);

export const subscriptionRecordStatusSchema = z.enum(['ACTIVE', 'CANCELLED']);

/** POST /admin/venues/:id/subscription/payments: months paid; periodStart defaults to the end of the last paid period (or now). */
export const recordSubscriptionPaymentSchema = z.object({
  months: z.number().int().min(1).max(12),
  reference: z.string().trim().min(1).max(120),
  /** Minor units; defaults to the venue's monthly fee x months. */
  amount: z.number().int().min(0).optional(),
  periodStart: z.iso.datetime({ offset: true }).optional(),
});
export type RecordSubscriptionPaymentInput = z.infer<typeof recordSubscriptionPaymentSchema>;

/** PATCH /admin/subscriptions/:id/void: a record entered by mistake. */
export const voidSubscriptionSchema = z.object({ reason: z.string().trim().min(1).max(500) });
export type VoidSubscriptionInput = z.infer<typeof voidSubscriptionSchema>;

export const subscriptionRecordSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  periodStart: z.iso.datetime(),
  periodEnd: z.iso.datetime(),
  amount: z.number().int(),
  currency: z.string(),
  reference: z.string(),
  status: subscriptionRecordStatusSchema,
  paidAt: z.iso.datetime(),
});
export type SubscriptionRecord = z.infer<typeof subscriptionRecordSchema>;

export const venueSubscriptionSchema = z.object({
  venueId: z.uuid(),
  venueName: z.string(),
  state: subscriptionStateSchema,
  /** End of the latest paid period, null before the first payment. */
  paidUntil: z.iso.datetime().nullable(),
  monthlyFee: z.number().int(),
});
export type VenueSubscription = z.infer<typeof venueSubscriptionSchema>;

/** GET /venues/:venueId/subscription: the state and the last 12 records, newest first. */
export const venueSubscriptionDetailSchema = venueSubscriptionSchema.extend({ records: z.array(subscriptionRecordSchema) });
export type VenueSubscriptionDetail = z.infer<typeof venueSubscriptionDetailSchema>;

/** GET /admin/subscriptions: approved venues with their state (filter PAST_DUE to chase payments). */
export const listSubscriptionsQuerySchema = pageQuerySchema.extend({ state: subscriptionStateSchema.optional() });
export type ListSubscriptionsQuery = z.infer<typeof listSubscriptionsQuerySchema>;
