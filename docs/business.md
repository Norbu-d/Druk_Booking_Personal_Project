# Business, legal, support, global readiness

## Revenue
8% commission per booking (e.g. Nu 200 ticket: platform Nu 16, venue Nu 184) + Nu 200/month venue subscription. Later: featured placement, local ads. Original estimate: ~500 bookings/day at Nu 150 average is ~Nu 180,000/month commission (unvalidated).
Subscription collection in MVP is manual (bank transfer, super admin marks paid). Automate only after payments are stable.

## Validation (largest open risk)
Talk to one cinema owner and one futsal owner before more build: will they list, pay Nu 200/month plus 8%? Record answers in docs/phases/phase-0-validation.md.

## Legal and business (before public launch)
- Business structure in Bhutan (sole proprietorship vs company): affects collecting commission and subscriptions.
- Privacy policy, terms of service, refund/cancellation policy (app stores require them).
- Tax treatment of commission and subscription revenue.
- Account deletion in-app (required by app stores) and data export (GDPR-style) before any non-Bhutan users.

## Payments and entity
Stripe requires the business to be registered in a supported country; verify Bhutan on Stripe's official list. If unsupported, options are a US entity (Stripe Atlas) or mBoB / local providers only. Stripe Connect (not plain Stripe) is needed to split commission to venues. Keep the PaymentProvider interface so this decision stays reversible.

## Customer support (before real payments)
support_tickets table + admin view; escalation venue -> super admin; documented runbook for "paid but no ticket" using the payment-reconcile job and transaction_ref.

## Localization
English + Dzongkha from the first screen (i18next). Key flows and push notifications bilingual at launch; rest follows. Keep strings out of components.

## Network resilience
Idempotency keys cover timeouts mid-payment. Cache recently viewed venues/schedules locally. Show calm "retrying" UI instead of generic errors.

## Global readiness (build portable, do not build global yet)
UTC + venue timezone, integer money + currency, country/region on venues, per-region tax/fee config, provider-per-country payments, i18n. Do not build multi-region infrastructure until real traffic needs it. Decide global expansion after Bhutan proves demand.
