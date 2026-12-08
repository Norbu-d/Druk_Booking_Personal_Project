# Phase 8: Hardening (security, performance, beta)
Status: TODO
Goal: Pass Gate B with real users in a controlled beta.

## Done
- Nothing yet.

## Remaining
- [ ] Slim the API image (759 MB; @prisma/client peer pulls prisma CLI + react into prod deps) (from Phase 1)
- [ ] Integration test for Redis throttler storage with Testcontainers (from Phase 1)
- [ ] Rate limit unmatched routes too (throttler guard only runs on matched routes) (from Phase 1)
- [ ] ASVS L2 self-audit using docs/security.md; fix findings
- [ ] External penetration test; fix findings
- [ ] Performance: indexes, N+1 review, slow-query log, gzip, p95 < 200 ms
- [ ] Load tests (k6) at 10,000 users/day profile
- [ ] Reviews and ratings, full notification set with preferences
- [ ] Support tickets + runbook for payment/booking mismatches
- [ ] Alerts and dashboards (Sentry, CloudWatch/Grafana)
- [ ] Backup restore drill
- [ ] Account deletion + data export; privacy policy and terms live
- [ ] Beta with real users; triage and fix
- [ ] Complete Gate B in docs/gates.md

## Gotchas
- A backup that was never restored is not a backup.
- Fix pentest findings before real money flows.
