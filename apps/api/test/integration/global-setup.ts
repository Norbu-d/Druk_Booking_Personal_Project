import { execSync } from 'node:child_process';
import path from 'node:path';
import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { RedisContainer, type StartedRedisContainer } from '@testcontainers/redis';

declare global {
  var __INTEGRATION_CONTAINERS__: [StartedPostgreSqlContainer, StartedRedisContainer] | undefined;
}

/** Starts throwaway Postgres + Redis, applies all migrations, and exposes their URLs to the test workers. */
export default async function globalSetup(): Promise<void> {
  const [postgres, redis] = await Promise.all([
    new PostgreSqlContainer('postgres:16').start(),
    new RedisContainer('redis:7').start(),
  ]);
  process.env.DATABASE_URL = postgres.getConnectionUri();
  process.env.REDIS_URL = redis.getConnectionUrl();
  process.env.RATE_LIMIT_ENABLED = 'false';
  process.env.MOCK_PAYMENTS = 'true';

  execSync('npx prisma migrate deploy', { cwd: path.resolve(__dirname, '../..'), env: process.env, stdio: 'pipe' });
  globalThis.__INTEGRATION_CONTAINERS__ = [postgres, redis];
}
