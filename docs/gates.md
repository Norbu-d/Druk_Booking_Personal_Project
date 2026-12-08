# Pre-launch gates (check items off in the active phase file, not here)

## Gate A: before the first venue partner is onboarded (after Phase 4)
- [ ] Venue isolation tests pass (403 across every endpoint)
- [ ] Seat-lock concurrency + k6 test pass; DB constraints verified without Redis
- [ ] Webhook idempotency + signature tests pass
- [ ] Global error handler, request IDs, Sentry live
- [ ] Health endpoint, graceful shutdown, auto-restart
- [ ] CORS whitelist, Helmet, rate limits, no secrets in repo (gitleaks clean)
- [ ] Cursor pagination on all lists; indexes on all foreign keys

## Gate B: before beta (real users book)
- [ ] Smoke E2E gates deploys; CI blocks merge on failure
- [ ] Backups automated AND a restore has been tested
- [ ] Alerts: error-rate spike, latency breach, queue backlog, failed payments
- [ ] Support ticket flow + paid-but-no-ticket runbook
- [ ] Privacy policy, terms, refund policy, account deletion
- [ ] EN + Dzongkha key flows; poor-network behaviour verified
- [ ] External penetration test fixed

## Gate C: before moving Railway -> AWS production
- [ ] Terraform/CDK reproduces the environment from scratch
- [ ] Multi-AZ RDS, ElastiCache, S3 + CloudFront, WAF, Secrets Manager
- [ ] Rolling/blue-green deploy tested with zero downtime; rollback documented and rehearsed
- [ ] Container scan clean, non-root image, pinned versions
- [ ] Load test at 10,000 users/day profile meets p95 < 200 ms
- [ ] Data retention policy defined; encryption at rest on
