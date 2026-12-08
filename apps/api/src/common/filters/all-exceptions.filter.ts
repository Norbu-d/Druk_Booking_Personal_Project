import { type ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { SentryExceptionCaptured } from '@sentry/nestjs';
import { ErrorCode, errorCodeForStatus, type ErrorResponse } from '@druk/shared';
import type { Request, Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';

const KNOWN_CODES = new Set<string>(Object.values(ErrorCode));

/**
 * The one global error filter. Every error leaves the API as {statusCode, message, errorCode, requestId}.
 * 5xx details are logged (and sent to Sentry) but never returned to the client.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  @SentryExceptionCaptured()
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const req = ctx.getRequest<Request & { id?: unknown }>();
    const res = ctx.getResponse<Response>();

    const body = toErrorResponse(exception, req.id == null ? 'unknown' : String(req.id));
    if (body.statusCode >= 500) {
      this.logger.error({ err: exception, requestId: body.requestId }, 'Unhandled exception');
    }
    res.status(body.statusCode).json(body);
  }
}

/** Pure mapping from any thrown value to the public error body. Exported for unit tests. */
export function toErrorResponse(exception: unknown, requestId: string): ErrorResponse {
  // nestjs-zod's pipe wraps the ZodError in a 400 HttpException: unwrap it so clients get field details.
  if (exception instanceof ZodValidationException) {
    const inner = exception.getZodError();
    if (inner instanceof ZodError) exception = inner;
  }
  if (exception instanceof ZodError) {
    return {
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Validation failed',
      errorCode: ErrorCode.VALIDATION_FAILED,
      requestId,
      details: exception.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }

  if (exception instanceof HttpException) {
    const statusCode = exception.getStatus();
    const response = exception.getResponse();
    const fields = typeof response === 'object' && response !== null ? (response as Record<string, unknown>) : {};
    const rawMessage = typeof response === 'string' ? response : fields.message;
    const message = Array.isArray(rawMessage) ? rawMessage.join('; ') : String(rawMessage ?? exception.message);
    const errorCode =
      typeof fields.errorCode === 'string' && KNOWN_CODES.has(fields.errorCode)
        ? (fields.errorCode as ErrorCode)
        : errorCodeForStatus(statusCode);
    return { statusCode, message: statusCode >= 500 ? 'Internal server error' : message, errorCode, requestId };
  }

  // Errors raised by Express middleware before Nest routing (e.g. malformed JSON body) carry a 4xx status
  // and `expose: true`. Keep their status but use a generic message.
  const status = (exception as { status?: unknown } | null)?.status;
  if ((exception as { expose?: unknown } | null)?.expose === true && typeof status === 'number' && status >= 400 && status < 500) {
    return { statusCode: status, message: 'Bad request', errorCode: errorCodeForStatus(status), requestId };
  }

  return {
    statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
    message: 'Internal server error',
    errorCode: ErrorCode.INTERNAL_ERROR,
    requestId,
  };
}
