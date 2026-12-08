import { existsSync } from 'node:fs';
import { defineConfig } from 'prisma/config';

// The repo-root .env is the single local env file (CI and deploys set real env vars instead).
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
});
