import { z } from 'zod';

/** Treat empty strings from .env files as "not set" so optional vars can be left blank. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((v) => (v === '' ? undefined : v), schema.optional());

const corsOrigins = z
  .string()
  .transform((s) => s.split(',').map((o) => o.trim()).filter(Boolean))
  .pipe(
    z
      .array(z.url().refine((o) => !o.includes('*'), 'wildcards are not allowed; list each origin'))
      .min(1, 'at least one origin is required'),
  );

/**
 * Every env var the API reads. Validated once at startup: the app refuses to boot on bad config.
 * Add a var here when code starts using it (and to .env.example), not before.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  /** Kill switch for the HTTP rate limiter (integration tests only; keep true everywhere else). */
  RATE_LIMIT_ENABLED: z.stringbool().default(true),
  /** Number of reverse proxies in front of the app (Railway/ALB = 1). Needed so rate limits key on the real client IP. */
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).default(0),
  DATABASE_URL: z.url(),
  /** node-postgres pool size per API instance. */
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  REDIS_URL: z.url(),
  CORS_ORIGINS: corsOrigins,
  SENTRY_DSN: optional(z.url()),
  /** HS256 signing secret for access tokens. At least 32 random characters; never reuse across environments. */
  JWT_ACCESS_SECRET: z.string().min(32, 'must be at least 32 characters'),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(90).default(7),
  /** Base for links in emails (verify, reset): the public web pages on the admin site, which call the API. */
  APP_LINK_BASE_URL: z.url({ protocol: /^https?$/ }).default('http://localhost:5173'),
  /** Resend API key. Unset: mails are logged (development) or dropped with a warning (production). */
  RESEND_API_KEY: optional(z.string().startsWith('re_', 'RESEND_API_KEY must start with re_')),
  /** Sender. Resend's onboarding@resend.dev only delivers to the Resend account owner until a domain is verified. */
  MAIL_FROM: z.string().min(3).default('Druk Booking <onboarding@resend.dev>'),
  /** Expo push access token (only if enhanced push security is enabled on the Expo project). Unset is fine. */
  EXPO_ACCESS_TOKEN: optional(z.string().min(10)),
  /**
   * S3-compatible private bucket for venue documents (AWS S3, MinIO locally, R2, B2...). Unset: upload endpoints
   * answer 503 STORAGE_UNAVAILABLE. Clients upload straight to the bucket with presigned URLs; the API never proxies files.
   */
  S3_BUCKET: optional(z.string().min(3).max(63)),
  S3_REGION: z.string().min(1).default('us-east-1'),
  /** Custom endpoint for non-AWS providers, e.g. http://localhost:9000 for MinIO. Unset on AWS. */
  S3_ENDPOINT: optional(z.url({ protocol: /^https?$/ })),
  /** Path-style URLs (bucket in the path). MinIO needs true. */
  S3_FORCE_PATH_STYLE: z.stringbool().default(false),
  /** Static credentials. Leave both unset on AWS to use the task's IAM role. */
  S3_ACCESS_KEY_ID: optional(z.string().min(1)),
  S3_SECRET_ACCESS_KEY: optional(z.string().min(1)),
  /**
   * QR ticket signing keys, "kid:secret" comma-separated (secret 32+ chars, kid [a-z0-9]{1,8}). The first key signs,
   * all keys verify (rotate by prepending a new key, drop the old one after its tickets are used). Required in
   * production; elsewhere unset means a random key per process (tickets stop verifying after a restart).
   */
  QR_SIGNING_KEYS: optional(
    z
      .string()
      .transform((s) => s.split(',').map((p) => p.trim()).filter(Boolean))
      .pipe(z.array(z.string().regex(/^[a-z0-9]{1,8}:.{32,}$/, 'each entry is kid:secret, secret 32+ characters')).min(1)),
  ),
  /** Enables the mock payment provider (method MOCK, POST /payments/:id/mock-complete). Never true where real users pay. */
  MOCK_PAYMENTS: z.stringbool().default(false),
}).refine((e) => e.NODE_ENV !== 'production' || e.QR_SIGNING_KEYS !== undefined, {
  path: ['QR_SIGNING_KEYS'],
  message: 'required in production',
}).refine((e) => Boolean(e.S3_ACCESS_KEY_ID) === Boolean(e.S3_SECRET_ACCESS_KEY), {
  path: ['S3_SECRET_ACCESS_KEY'],
  message: 'set S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY together, or neither',
});

export type Env = z.infer<typeof envSchema>;

/** Used by ConfigModule. Error lists variable names and problems only, never the values (they may be secrets). */
export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`Invalid environment configuration:\n${lines.join('\n')}`);
  }
  return result.data;
}
