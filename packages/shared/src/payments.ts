import { z } from 'zod';
import { paymentStatusSchema } from './bookings';

export const PaymentMethod = { MOCK: 'MOCK', STRIPE: 'STRIPE', MBOB: 'MBOB', BNB: 'BNB', PAY2GO: 'PAY2GO', CASH: 'CASH' } as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];
export const paymentMethodSchema = z.enum(Object.values(PaymentMethod) as [PaymentMethod, ...PaymentMethod[]]);

/** Extra minutes a hold gets (once) when the payment provider is down at initiate. */
export const HOLD_EXTENSION_MINUTES = 5;

/** POST /payments/initiate (Idempotency-Key required): start paying for a PENDING booking. */
export const initiatePaymentSchema = z.object({ bookingId: z.uuid(), method: paymentMethodSchema });
export type InitiatePaymentInput = z.infer<typeof initiatePaymentSchema>;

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
