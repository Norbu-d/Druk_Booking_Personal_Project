# Phase 4: Payments and subscriptions
Status: IN PROGRESS
Goal: Pluggable payments (mock -> Stripe test -> mBoB), idempotent webhooks, refunds, venue payouts ledger.

## Done
- packages/shared/src/payments.ts -> PaymentMethod, initiate/mock-complete inputs, payment with nextAction (redirect | mock | none), webhook ack; payment error codes
- apps/api/src/modules/payments/providers/payment-provider.ts -> PaymentProvider interface (create, fetch, refund, parseWebhook), never sees card data
- apps/api/src/modules/payments/providers/provider-guard.ts -> 10 s timeout + circuit breaker (unit tested)
- apps/api/src/modules/payments/providers/mock.provider.ts -> mock provider (Redis state, HMAC-signed webhooks); registered only with MOCK_PAYMENTS=true
- apps/api/src/modules/payments/ -> initiate (Idempotency-Key, one payment row per attempt, hold +5 min once when the provider is down), get, verify, webhook (raw body signature, webhook_events dedup), settle (conditional, late money refunded), mock-complete
- apps/api/src/modules/payments/payment-reconcile.processor.ts -> every minute: lost webhooks settled via the provider, failed late refunds retried
- apps/api/src/modules/bookings/bookings.service.ts -> confirmPaid / announceConfirmed / extendHold; POST /bookings/:id/confirm removed (payments confirm bookings)
- apps/api/prisma/migrations/*_refunds -> venues.refund_policy, bookings.refund_policy snapshot, payments.refund_amount/refunded_at + CHECKs
- packages/shared/src/refunds.ts -> refund rule/policy schemas, DEFAULT_REFUND_POLICY, refundFor() (unit tested)
- apps/api/src/modules/payments/cancellations.service.ts + controller -> customer cancel (hold, or paid with policy refund before start/scan), venue schedule cancel (full refunds, notifications)
- apps/api/src/modules/payments/payments.service.ts executeRefund -> durable refund send, retried by reconcile
- apps/api/test/integration/refunds.int.spec.ts -> 5 tests: full/half/none, scanned and started refused, policy snapshot, provider failure + reconcile, venue cancel (74 integration total)
- apps/api/prisma/migrations/*_payouts -> payouts table (frozen venue statements), no-overlap exclusion per venue+currency, amount and paid CHECKs
- packages/shared/src/payments.ts (revenue/payout part) -> revenue query and report, payout create/mark-paid/list schemas; PAYOUT_* error codes
- apps/api/src/modules/payments/ledger.service.ts -> revenue from payments (SQL aggregate), create payout (ended period, overlap 409, audited), mark paid once (audited), list
- apps/api/src/modules/payments/ledger.controller.ts -> /admin/revenue, /admin/payouts (super admin); /venues/:venueId/revenue and /payouts (venue scoped)
- apps/api/test/integration/ledger.int.spec.ts -> 5 tests: sale and refund periods with fee give-back, venue isolation, bad windows, overlap/future/unknown venue, mark paid once + audit, listing (79 integration total)
- apps/api/prisma/migrations/*_subscriptions -> subscription payment fields, venues.subscription_fee, no-overlap exclusion (voided rows excluded), CHECKs
- packages/shared/src/subscriptions.ts -> subscription state, record payment/void inputs, record and venue state schemas; SUBSCRIPTION_* error codes
- apps/api/src/modules/payments/subscriptions.service.ts + controller -> record payment (continues from last paid end or now), void, venue detail, admin list by state (SQL)
- apps/api/src/modules/payments/subscriptions.service.ts sendReminders -> latest paid period of approved venues: in-app + email 3 days before the end and once when past due (30-day window), claimed by conditional update
- apps/api/src/modules/payments/payment-reconcile.processor.ts -> one payments-queue worker dispatching by job name: reconcile every minute, subscription reminders every 6 h
- apps/api/src/jobs/mail/templates.ts -> subscription-due and subscription-past-due mails
- apps/api/test/jest-integration.json -> github-actions reporter: failing tests show as public check-run annotations
- apps/api/src/modules/payments/months.ts -> calendar month addition in UTC with day clamping (unit tested)
- apps/api/test/integration/subscriptions.int.spec.ts -> 3 tests: default state, back-to-back periods, overlap, roles, past due list, void and re-record, audit (82 integration total)
- apps/api/prisma/migrations/*_payment_mismatch -> payments.mismatch_amount/currency/at + all-or-none CHECK
- apps/api/src/modules/payments/payments.service.ts flagMismatch/listMismatches -> mismatch stored once, super admins notified once; GET /admin/payments/mismatches (ledger.controller.ts)
- apps/api/test/integration/payments.int.spec.ts -> 9 tests: end to end, duplicate + out-of-order webhooks, forged/tampered/unknown, amount mismatch, retry after failure, late payment refund, provider down + hold extension, verify, reconcile, privacy (69 integration total)

## Remaining
- [ ] Stripe adapter in test mode (Connect only if commission splitting needs it; confirm entity path first, see docs/business.md). Developer: free Stripe test account and keys first
- [x] Refund flow honouring each venue's refund policy (customer cancel, venue schedule cancel)
- [x] Venue payout ledger (weekly/monthly) and super-admin revenue queries (bank transfer itself stays manual)
- [x] Subscription records; manual "mark paid" admin action for Nu 200/month
- [x] Subscription reminders: notify venue admins 3 days before paidUntil and when past due (every 6 h)
- [ ] Super admin can change a venue subscription_fee (now DB only)
- [ ] mBoB adapter when API access is granted
- [x] Payment amount mismatch: surface to super admin (stored + notified + admin list)
- [ ] Mismatch resolution action (refund the reported amount, or confirm by hand)
- [ ] Run Gate A in docs/gates.md
- [ ] SonarCloud gate: pin actions in .github/workflows/ci.yml to SHAs; duplication on new code (17%) mostly from generated packages/shared/src/api/schema.ts: exclude generated files in SonarCloud settings

## Gotchas
- Never store card data.
- A duplicate webhook must never create a second booking or charge.
- Test with Stripe CLI webhook replay.
- Webhook signatures need the exact bytes: the app is created with rawBody: true (main.ts and the integration test helper).
- BookingsModule.register() is memoized: it is imported by AppModule and PaymentsModule and must stay one instance.
- Refund money first, notify second: the notification says 'on its way'; refundPending on the booking shows when the provider has not confirmed yet.
- The circuit breaker is per process: with several instances each opens on its own.
- CI integration tests failed on 448f9ad, 266fe6b, 7b9c47e but never locally (4 clean runs, also TZ=UTC), with no failed-test annotation: likely outside a test (container start, suite setup, teardown). .github/workflows/ci.yml now posts the filtered tail of the test:int output as a public annotation on failure; read it via the check-runs annotations API, fix the cause, do not just add retries.
- Only one @Processor per BullMQ queue: a second one would also receive the other job names. Dispatch by job.name.
- Revenue reads payments by paid_at/refunded_at: tests that check totals must move their money into a window no other suite uses (ledger test uses 2020).
- Changing an applied migration locally: drop its objects and its _prisma_migrations row, then migrate deploy (integration tests use fresh Testcontainers DBs).
