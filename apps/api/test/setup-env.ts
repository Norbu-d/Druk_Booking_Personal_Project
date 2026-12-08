// Jest setupFiles: runs before any test file imports AppModule (ConfigModule validates env at import time).
// Integration tests (Testcontainers) set DATABASE_URL and REDIS_URL in global setup; keep theirs when present.
// For unit/e2e tests the pools are lazy and never contacted.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://druk:druk_local@localhost:5432/druk_booking';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.CORS_ORIGINS = 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET = 'test-only-secret-test-only-secret-0123456789';
