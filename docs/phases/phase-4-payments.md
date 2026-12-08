# Phase 4: Payments and subscriptions
Status: TODO
Goal: Pluggable payments (mock -> Stripe test -> mBoB), idempotent webhooks, refunds, venue payouts ledger.

## Done
- Nothing yet.

## Remaining
- [ ] PaymentProvider interface + mock provider (apps/api/src/modules/payments/providers/)
- [ ] Payments module: initiate, verify, webhook, get; Idempotency-Key on initiate
- [ ] webhook_events table: signature check, unique event id, silent ack of duplicates
- [ ] Payment-reconcile job: confirm paid-but-unconfirmed bookings after a crash
- [ ] Timeouts (10 s) and circuit breaker on provider calls; friendly error state
- [ ] Stripe adapter in test mode (Connect only if commission splitting needs it; confirm entity path first, see docs/business.md)
- [ ] Refund flow honouring each venue's refund policy
- [ ] Venue payout ledger (weekly/monthly) and super-admin revenue queries
- [ ] Subscription records; manual "mark paid" admin action for Nu 200/month
- [ ] mBoB adapter when API access is granted
- [ ] Tests: duplicate/out-of-order/forged webhooks, crash recovery, refund math, provider down
- [ ] Run Gate A in docs/gates.md

## Gotchas
- Never store card data.
- A duplicate webhook must never create a second booking or charge.
- Test with Stripe CLI webhook replay.
