import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { PaymentMethod } from '@druk/shared';
import type Redis from 'ioredis';
import { z } from 'zod';
import { REDIS } from '../../../redis/redis.module';
import {
  type CreatePaymentInput,
  type PaymentProvider,
  type ProviderEvent,
  type ProviderPayment,
  WebhookSignatureError,
} from './payment-provider';

const SIGNATURE_HEADER = 'x-mock-signature';
const stateKey = (ref: string) => `mock-pay:${ref}`;
const eventSchema = z.object({
  id: z.string().min(1),
  type: z.string(),
  ref: z.string().min(1),
  amount: z.number().int(),
  currency: z.string().length(3),
});

/**
 * Fake provider for development and tests (only registered when MOCK_PAYMENTS=true). Keeps payment state in
 * Redis and "sends" HMAC-signed webhooks through the same pipeline a real provider uses, so the whole flow
 * (webhook verification, dedup, settlement, refunds) is exercised without money.
 */
@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  readonly method = PaymentMethod.MOCK;
  readonly name = 'mock';
  private readonly secret = randomBytes(32);

  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  async create(input: CreatePaymentInput): Promise<{ providerRef: string; nextAction: { type: 'mock'; completePath: string } }> {
    const providerRef = `mock_${input.paymentId}`;
    await this.save(providerRef, { status: 'pending', amount: input.amount, currency: input.currency });
    return { providerRef, nextAction: { type: 'mock', completePath: `/api/v1/payments/${input.paymentId}/mock-complete` } };
  }

  async fetch(providerRef: string): Promise<ProviderPayment> {
    const raw = await this.redis.get(stateKey(providerRef));
    return raw ? (JSON.parse(raw) as ProviderPayment) : { status: 'unknown', amount: 0, currency: 'BTN' };
  }

  async refund(providerRef: string): Promise<{ refundRef: string }> {
    const state = await this.fetch(providerRef);
    await this.save(providerRef, { ...state, status: 'refunded' });
    return { refundRef: `mockrf_${randomUUID()}` };
  }

  /** Settles the payment "at the provider" and returns the signed webhook the provider would send. */
  async settle(providerRef: string, outcome: 'succeeded' | 'failed'): Promise<{ rawBody: Buffer; headers: Record<string, string> }> {
    const state = await this.fetch(providerRef);
    await this.save(providerRef, { ...state, status: outcome });
    const event = { id: `evt_${randomUUID()}`, type: `payment.${outcome}`, ref: providerRef, amount: state.amount, currency: state.currency };
    return this.signedEvent(event);
  }

  /** Signs any event body (tests use it to replay or reorder webhooks). */
  signedEvent(event: object): { rawBody: Buffer; headers: Record<string, string> } {
    const rawBody = Buffer.from(JSON.stringify(event));
    return { rawBody, headers: { [SIGNATURE_HEADER]: this.sign(rawBody) } };
  }

  parseWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): ProviderEvent {
    const given = headers[SIGNATURE_HEADER];
    const expected = Buffer.from(this.sign(rawBody));
    if (typeof given !== 'string' || given.length !== expected.length || !timingSafeEqual(Buffer.from(given), expected)) {
      throw new WebhookSignatureError('bad mock signature');
    }
    const e = eventSchema.parse(JSON.parse(rawBody.toString('utf8')));
    const kind = e.type === 'payment.succeeded' || e.type === 'payment.failed' ? e.type : 'other';
    return { eventId: e.id, kind, providerRef: e.ref, amount: e.amount, currency: e.currency };
  }

  private sign(body: Buffer): string {
    return createHmac('sha256', this.secret).update(body).digest('base64url');
  }

  private async save(ref: string, state: ProviderPayment): Promise<void> {
    await this.redis.set(stateKey(ref), JSON.stringify(state), 'EX', 7 * 24 * 3600);
  }
}
