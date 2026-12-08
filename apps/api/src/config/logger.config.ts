import type { Params } from 'nestjs-pino';
import { genRequestId } from '../common/middleware/request-id';
import type { Env } from './env.schema';

/** Never log tokens, passwords, cookies or full emails (progress.md conventions). */
const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.token',
  '*.accessToken',
  '*.refreshToken',
  '*.email',
];

export function loggerConfig(env: Pick<Env, 'NODE_ENV' | 'LOG_LEVEL'>): Params {
  return {
    pinoHttp: {
      level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
      genReqId: genRequestId,
      redact: { paths: REDACT_PATHS, censor: '[redacted]' },
      // Health probes every few seconds would drown real traffic in the logs.
      autoLogging: { ignore: (req) => req.url === '/api/v1/health' },
      transport: env.NODE_ENV === 'development' ? { target: 'pino-pretty', options: { singleLine: true } } : undefined,
    },
  };
}
