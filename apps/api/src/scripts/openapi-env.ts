// Imported first by openapi.ts: env must be valid before AppModule loads (ConfigModule validates at import).
// Test mode: no database, Redis or queues are contacted. Placeholders only, never real credentials.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL ??= 'postgresql://localhost:5432/openapi'; // no credentials: nothing connects
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.CORS_ORIGINS ??= 'http://localhost:5173';
process.env.JWT_ACCESS_SECRET ??= 'openapi-generation-only-secret-0123456789';
