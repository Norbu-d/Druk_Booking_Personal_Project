// Jest setupFiles: runs before any test file imports AppModule (ConfigModule validates env at import time).
// REDIS_URL is never contacted under test: the client is lazy and the throttler uses in-memory storage.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgresql://druk:druk_local@localhost:5432/druk_booking'; // pool is lazy: unused unless a test queries
process.env.REDIS_URL = 'redis://localhost:6379';
process.env.CORS_ORIGINS = 'http://localhost:5173';
