import { applyDecorators, UseInterceptors } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { IDEMPOTENCY_HEADER } from '@druk/shared';
import { IdempotencyInterceptor } from './idempotency.interceptor';

/** Requires an Idempotency-Key header and replays the stored answer on retries (see IdempotencyInterceptor). */
export const Idempotent = () =>
  applyDecorators(
    UseInterceptors(IdempotencyInterceptor),
    ApiHeader({ name: IDEMPOTENCY_HEADER, required: true, description: 'Unique per attempt (8-128 chars); reuse it only to retry the same request' }),
  );
