import { IDEMPOTENCY_HEADER, type Payment, type PaymentMethod } from '@druk/shared';
import { api, toApiError, withRefresh } from './session';

/** Methods the server takes right now; the checkout shows only these (CASH is paid at the venue, not here). */
export async function getPaymentMethods(): Promise<PaymentMethod[]> {
  const { data, error, response } = await withRefresh(() => api.GET('/api/v1/payments/methods'));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data.methods.filter((m) => m !== 'CASH');
}

/** Starts paying for a held booking (Idempotency-Key reused on retry of the same attempt). */
export async function initiatePayment(bookingId: string, method: PaymentMethod, key: string): Promise<Payment> {
  const { data, error, response } = await withRefresh(() =>
    api.POST('/api/v1/payments/initiate', { params: { header: { [IDEMPOTENCY_HEADER]: key } }, body: { bookingId, method } }),
  );
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** Test mode only (MOCK_PAYMENTS on the server): the fake provider reports the payment as paid. */
export async function completeMockPayment(paymentId: string): Promise<Payment> {
  const { data, error, response } = await withRefresh(() =>
    api.POST('/api/v1/payments/{id}/mock-complete', { params: { path: { id: paymentId } }, body: { outcome: 'succeeded' } }),
  );
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}

/** Back from the provider page: the API asks the provider and confirms the booking if paid. */
export async function verifyPayment(paymentId: string): Promise<Payment> {
  const { data, error, response } = await withRefresh(() => api.POST('/api/v1/payments/{id}/verify', { params: { path: { id: paymentId } } }));
  if (!response.ok || !data) throw toApiError(error, response.status);
  return data;
}
