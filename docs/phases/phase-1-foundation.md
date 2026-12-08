# Phase 1: Foundation
Status: IN PROGRESS
Goal: Working monorepo with local infra, CI, health endpoint and observability baseline. Includes learning TypeScript, NestJS, Prisma and Expo basics via small practice projects.

## Done
### Kit (pre-existing)
- pnpm-workspace.yaml -> declares apps/* and packages/*
- turbo.json -> build/dev/lint/test task graph
- .env.example -> every env var name, placeholders only
- .gitignore -> node_modules, dist, .env, .expo, coverage, apps/api/src/generated
- .github/workflows/ci.yml -> install, lint, test, build, audit, gitleaks
- .github/dependabot.yml -> weekly npm and Actions updates
- CLAUDE.md, .claude/commands/start.md and wrapup.md -> session system

### Session 2026-12-08
- package.json -> packageManager pnpm@9.15.9, turbo 2.11.14 pinned, pnpm override pins effect >=3.22.1 (audit high fix)
- docker-compose.yml -> Postgres host port configurable via POSTGRES_HOST_PORT (default 5432)
- .dockerignore -> keeps node_modules, dist, .env, .git, docs out of image builds
- git init (local only, branch main, no commits yet)
- packages/config/tsconfig.base.json, tsconfig.node.json -> strict TS 6 bases (nodenext, explicit types)
- packages/config/eslint.config.mjs -> shared ESLint 10 flat config (typescript-eslint)
- packages/shared/src/error-codes.ts -> ErrorCode list + status-to-code default mapping
- packages/shared/src/error-response.ts -> Zod schema for the API error body
- packages/shared/src/health.ts -> Zod schema for the health response
- apps/api/src/main.ts, app.module.ts -> NestJS 11 bootstrap and root module
- apps/api/src/app.setup.ts -> /api/v1 prefix, Helmet, CORS whitelist, trust proxy, pino logger (shared with e2e tests)
- apps/api/src/instrument.ts -> Sentry init only when SENTRY_DSN set; user info, cookies, bodies, auth headers not collected
- apps/api/src/config/env.schema.ts -> Zod-validated env; app refuses to boot on bad config; errors never echo values
- apps/api/src/config/logger.config.ts -> pino-http config: redaction of tokens/passwords/emails, health probes not logged
- apps/api/src/common/middleware/request-id.ts -> reuse safe X-Request-Id or mint UUID; echoed in response header
- apps/api/src/common/filters/all-exceptions.filter.ts -> the one global error filter, {statusCode, message, errorCode, requestId}; 5xx details hidden
- apps/api/src/common/exceptions/app.exception.ts -> throw business errors with a specific ErrorCode
- apps/api/src/common/decorators/public.decorator.ts -> @Public() marker for the Phase 2 auth guard
- apps/api/src/health/ -> GET /api/v1/health (public, never throttled, liveness only)
- apps/api/src/redis/redis.module.ts -> shared lazy ioredis client (REDIS token)
- apps/api/src/app.module.ts -> global ThrottlerGuard 100 req/min, Redis storage (in-memory under test)
- apps/api/prisma.config.ts, prisma/schema.prisma -> Prisma 7.10 setup, CJS client generated to src/generated (gitignored)
- apps/api/src/prisma/ -> PrismaService over pg pool (DATABASE_POOL_MAX, connect/idle timeouts), lazy connect
- apps/api/Dockerfile -> multi-stage, pnpm deploy, non-root node user, HEALTHCHECK on /health
- apps/api/test/ -> e2e: health, error shape, request id, Helmet, CORS, 429 RATE_LIMITED; setup-env.ts for test env
- Verified: build, lint, 28 tests green (11 shared, 17 api); live run against Docker Redis/Postgres; pnpm audit --audit-level=high passes

## Remaining
- [ ] Create GitHub repo, first commit, push, branch protection (CI must pass). Needs the developer.
- [ ] Confirm `docker build -f apps/api/Dockerfile .` completes (started 2026-12-08, slow network, result unknown)
- [ ] Scaffold apps/admin (Vite + React + TS + Tailwind) with lint/test/build scripts (NEXT ACTION)
- [ ] Scaffold apps/mobile (Expo + TypeScript, Expo Router, NativeWind), first EAS dev build
- [ ] Deploy apps/api to Railway staging (set TRUST_PROXY_HOPS=1); admin to Vercel. Needs accounts.
- [ ] CI goes green on a PR
- [ ] Integration test for Redis throttler storage (Testcontainers), see docs/testing.md
- Moved to Phase 2: first Prisma migration (needs the real schema from docs/data-model.md)

## Gotchas
- Pin every dependency version; no "latest". New native library = new dev build (30-40 min, use EAS cloud build).
- Never commit .env. Root .env is the only env file; apps/api reads ../../.env, Prisma config loads it too.
- NestJS 12 is ESM-only and ts-jest does not support TypeScript 7: stay on Nest 11 + TS 6 (docs/decisions.md).
- TS 6 no longer auto-includes @types: every tsconfig lists "types" explicitly (node, jest).
- Imports used in decorated signatures must be `import type` (isolatedModules + emitDecoratorMetadata).
- Jest needs moduleNameMapper stripping .js from relative imports (Prisma 7 generated client uses .js paths).
- ConfigModule validates env at import time: test env vars go in apps/api/test/setup-env.ts, not in beforeAll.
- Throttler guards run only on matched routes; 404 spam is not rate limited (revisit in Phase 8).
- This Windows machine has a native PostgreSQL service on 5432: local .env uses POSTGRES_HOST_PORT=5433.
- `prisma init` adds AI-agent skill folders and its own .env/.gitignore: delete them if re-run.
- Backslashes in JSON written via bash heredocs get mangled: use [.] in regexes or write JSON with node.
- Sentry v11 replaced sendDefaultPii with dataCollection.
