# Phase 2: Core backend
Status: IN PROGRESS
Goal: Auth with three roles, venue registration/approval, full Prisma schema, notification and email plumbing.

## Done
- Nothing yet.

## Remaining
- [ ] Migrate railway.json to .railway/railway.ts before 2027-01-01 (railway config migrate, then cutover) (from Phase 1)
- [ ] First Prisma migration (moved from Phase 1): models in apps/api/prisma/schema.prisma, run db:migrate from apps/api
- [ ] apps/api/prisma/schema.prisma: all tables in docs/data-model.md (incl. refresh_tokens, push_tokens, idempotency_keys, webhook_events, audit_logs, support_tickets)
- [ ] Hand-written SQL migration for constraints/indexes listed in docs/data-model.md
- [ ] Auth module: register, login, logout, refresh (rotation + reuse detection), verify-email, forgot/reset password, argon2id
- [ ] Guards: JwtGuard, RolesGuard, VenueScopeGuard; @Public() decorator; routes private by default
- [ ] Users module: /users/me endpoints, push-token registration
- [ ] Venues module: registration, document upload (S3), pending -> approved/suspended, audit logging
- [ ] Super admin approval endpoints + emails (Resend via BullMQ)
- [ ] Redis module + BullMQ queues scaffold
- [ ] Notifications module (rows + Expo push sender, preferences)
- [ ] Seed script (super admin, sample venues)
- [ ] Tests: auth flows, rotation/reuse, role escalation, venue-isolation 403s
- [ ] Swagger docs generated; OpenAPI -> packages/shared client generation wired

## Gotchas
- userId/venueId only from JWT. Test this explicitly.
- Rate-limit auth endpoints separately and strictly.
- Do not return password_hash or token hashes anywhere.
