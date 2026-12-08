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

### Session 2026-12-08 (2)
- railway.json -> Railway builds apps/api/Dockerfile, health check /api/v1/health, restart on failure
- vercel.json -> Vercel builds only @druk/admin (static Vite output, SPA rewrite, security headers)
- .github/dependabot.yml -> ignores planned majors (NestJS, TS, Prisma, Expo SDK), groups patches
- apps/admin/ -> Vite 8 + React 19 + Tailwind 4 + TanStack Query shell; API status card validated with shared schema; Vitest tests
- apps/admin/src/lib/api.ts -> API base from VITE_API_URL, health fetch
- apps/mobile/ -> Expo SDK 58 dev-build app, Expo Router, NativeWind 4, i18n en (dz falls back to en), TanStack Query
- apps/mobile/app/_layout.tsx, app/index.tsx -> root providers and home screen showing API status
- apps/mobile/src/lib/api.ts -> API base from EXPO_PUBLIC_API_URL, health fetch; jest-expo tests
- apps/mobile/src/i18n/ -> i18next setup with device-language detection, en.json, dz.json (empty until translated)
- apps/mobile/eas.json -> development (dev client), preview (APK), production profiles
- apps/mobile/app.json -> name Druk Booking, slug druk-booking, scheme drukbooking, ids bt.drukbooking.app
- Verified: build, lint (incl. mobile tsc), tests in all 5 packages; Android JS bundle exports; expo-doctor 20/20; admin dev server serves @druk/shared; audit high clean
- CI on main green for commit e56cc1d (red X on GitHub came from Dependabot major-bump PRs 5-9)

### Session 2026-12-08 (3): deployments live
- Railway project victorious-vision: services @druk/api, Postgres, Redis; API env vars use service references
- Railway @druk/api service settings set to Dockerfile build, start node dist/main.js, health /api/v1/health, watch apps/api + packages
- API live: https://drukapi-production.up.railway.app/api/v1/health (200, CORS allows the Vercel admin)
- apps/api/src/redis/redis.module.ts -> ioredis family 0 for Railway IPv6 private networking
- Vercel project: root = repo root, framework Vite, Node 22, VITE_API_URL (production) = Railway API URL
- Admin live: https://druk-booking-personal-project.vercel.app (admin shell, SPA deep links work)
- apps/mobile/eas.json -> EXPO_PUBLIC_API_URL = Railway API URL for all profiles
- CI green on main (f98b72e, e37aea4)

## Remaining
- [x] GitHub repo created, first commits pushed to main (Norbu-d/Druk_Booking_Personal_Project)
- [ ] Branch protection on main (CI must pass) once CI is green. Needs the developer in GitHub settings.
- [x] API Docker image builds and runs: health 200, runs as non-root node user
- [ ] Slim the API image (759 MB; @prisma/client peer pulls prisma CLI + react into prod deps). Phase 8 at latest.
- [x] Expo project linked: @norbu_506/drukbookingproject (id 5cef77bf-ac8a-4a3d-bbf3-0413ca285e95), Android keystore created on EAS
- [ ] Expo GitHub settings: base directory apps/mobile (needed for Build from GitHub). Developer, in expo.dev.
- [x] First EAS Android dev build finished (build 049c27bb, APK on expo.dev builds page)
- [ ] Install the dev build on a phone, run the dev server, confirm the home screen shows API online
- [ ] Vercel: add VITE_API_URL for Preview deployments too
- [ ] Migrate railway.json to .railway/railway.ts before 2027-01-01 (railway config migrate, then cutover). Service settings already match, so deploys keep working regardless.
- [ ] Close Dependabot PRs 5-9 (planned majors); merge 1-4 (Actions bumps)
- [ ] Integration test for Redis throttler storage (Testcontainers), see docs/testing.md
- Moved to Phase 2: first Prisma migration (needs the real schema from docs/data-model.md)

## Gotchas
- Expo slug differs from the display name (drukbookingproject vs Druk_Booking_project): link with eas init --id.
- EAS channels need expo-updates; channels removed from eas.json until OTA updates are added.
- Railway service settings (auto-detected pnpm start/Railpack) override railway.json start command: set them on the service (done via railway api serviceInstanceUpdate).
- Railway skips deploys whose commit touches no watched path (apps/api, packages, lockfile, railway.json).
- Vercel project Root Directory was apps/api with NestJS preset: root-level vercel.json is ignored unless Root Directory is the repo root.
- Git Bash rewrites /v9/... API paths into Windows paths: prefix commands with MSYS_NO_PATHCONV=1.
- NativeWind under pnpm: react-native-css-interop must be a direct mobile dependency or Metro cannot resolve its jsx-runtime.
- TS 6 checks side-effect imports: global.css needs a declare module in apps/mobile/nativewind-env.d.ts.
- Mobile React is pinned by Expo (19.3.0); admin uses 19.3.1. The react peer warning from react-dom is web-only, harmless.
- @druk/shared is CommonJS: admin needs optimizeDeps.include for the Vite dev server.
- Expo templates and prisma init add AI-agent files (.claude, AGENTS.md): remove them, the project uses CLAUDE.md.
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
