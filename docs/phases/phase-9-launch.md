# Phase 9: Launch and AWS migration
Status: TODO
Goal: Production on AWS, apps in both stores, first public venues live.

## Done
- Nothing yet.

## Remaining
- [ ] infra/: Terraform or CDK for VPC, ECS Fargate, RDS Multi-AZ, ElastiCache, S3, CloudFront, WAF, Secrets Manager
- [ ] Zero-downtime rolling deploys; rehearse rollback
- [ ] Container scan, non-root image, pinned versions
- [ ] Staging mirrors production; smoke E2E gates every deploy
- [ ] Complete Gate C in docs/gates.md
- [ ] Google Play and App Store submissions (privacy policy, account deletion in app)
- [ ] Migrate data from Railway; DNS cutover plan
- [ ] Marketing in Bhutan, onboard more venues, monitor and scale

## Gotchas
- Do not add read replicas or multi-region until metrics justify it.
- Keep Railway until AWS has passed a full week of real traffic.
