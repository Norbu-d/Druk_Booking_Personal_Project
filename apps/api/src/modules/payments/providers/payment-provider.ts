import type { PaymentMethod, PaymentNextAction } from '@druk/shared';

/** A provider's view of one payment. 'unknown' = the provider has no record (treat as not paid). */
export type ProviderPaymentStatus = 'pending' | 'succeeded' | 'failed' | 'refunded' | 'unknown';

export interface ProviderPayment {
  status: ProviderPaymentStatus;
  amount: number;
  currency: string;
}

/** A verified webhook, normalised. eventId is the provider's own id (dedup key with the provider name). */
export interface ProviderEvent {
  eventId: string;
  kind: 'payment.succeeded' | 'payment.failed' | 'other';
  providerRef: string;
  amount: number;
  currency: string;
}

export interface CreatePaymentInput {
  paymentId: string;
  bookingId: string;
  amount: number;
  currency: string;
  description: string;
}

/**
 * One payment provider (mock, Stripe, mBoB...). Implementations never see card data: the customer pays on the
 * provider's page or SDK. Every call may be slow or fail; PaymentsService wraps them in ProviderGuard.
 */
export interface PaymentProvider {
  readonly method: PaymentMethod;
  /** Webhook path segment: POST /payments/webhooks/<name>. */
  readonly name: string;
  create(input: CreatePaymentInput, signal: AbortSignal): Promise<{ providerRef: string; nextAction: PaymentNextAction }>;
  fetch(providerRef: string, signal: AbortSignal): Promise<ProviderPayment>;
  refund(providerRef: string, amount: number, signal: AbortSignal): Promise<{ refundRef: string }>;
  /** Verifies the signature over the raw body; throws WebhookSignatureError when it does not match. */
  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): ProviderEvent;
}

export class WebhookSignatureError extends Error {}

/** Thrown when the provider timed out, failed, or the circuit is open. */
export class ProviderUnavailableError extends Error {}

export const PAYMENT_PROVIDERS = Symbol('PAYMENT_PROVIDERS');
