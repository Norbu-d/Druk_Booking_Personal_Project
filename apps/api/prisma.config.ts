import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// The repo-root .env is the single local env file (CI and deploys set real env vars instead).
// Only when DATABASE_URL is not already set, so tests (Testcontainers) and deploys can never be redirected to it.
if (!process.env.DATABASE_URL && existsSync('../../.env')) process.loadEnvFile('../../.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
