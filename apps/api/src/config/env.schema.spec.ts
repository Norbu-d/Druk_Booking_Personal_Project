import { validateEnv } from './env.schema';

const base = { JWT_ACCESS_SECRET: 'x'.repeat(32), DATABASE_URL: 'postgresql://u:p@localhost:5432/db', REDIS_URL: 'redis://localhost:6379', CORS_ORIGINS: 'http://localhost:5173' };

describe('validateEnv', () => {
  it('applies defaults and parses CORS origins into a list', () => {
    const env = validateEnv({ ...base, CORS_ORIGINS: 'http://localhost:5173, https://admin.drukbooking.bt' });
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.CORS_ORIGINS).toEqual(['http://localhost:5173', 'https://admin.drukbooking.bt']);
  });

  it('treats a blank SENTRY_DSN as unset', () => {
    expect(validateEnv({ ...base, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
  });

  it('rejects a wildcard CORS origin', () => {
    expect(() => validateEnv({ ...base, CORS_ORIGINS: '*' })).toThrow(/CORS_ORIGINS/);
  });

  it('fails when a required var is missing, without echoing values', () => {
    const secretish = 'redis://:super-secret@host:6379';
    expect(() => validateEnv({ CORS_ORIGINS: base.CORS_ORIGINS, PORT: 'abc', SENTRY_DSN: secretish + ' bad' })).toThrow(
      /REDIS_URL/,
    );
    try {
      validateEnv({ CORS_ORIGINS: base.CORS_ORIGINS, SENTRY_DSN: secretish + ' bad' });
    } catch (e) {
      expect((e as Error).message).not.toContain('super-secret');
    }
  });
});
