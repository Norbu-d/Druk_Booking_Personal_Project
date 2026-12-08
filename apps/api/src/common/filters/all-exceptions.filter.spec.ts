import { BadRequestException, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ThrottlerException } from '@nestjs/throttler';
import { ErrorCode } from '@druk/shared';
import { z } from 'zod';
import { AppException } from '../exceptions/app.exception';
import { toErrorResponse } from './all-exceptions.filter';

describe('toErrorResponse', () => {
  it('maps a ZodError to 400 VALIDATION_FAILED with field details', () => {
    const result = z.object({ name: z.string() }).safeParse({ name: 1 });
    const body = toErrorResponse(result.error, 'r1');
    expect(body).toMatchObject({ statusCode: 400, errorCode: ErrorCode.VALIDATION_FAILED, requestId: 'r1' });
    expect(body.details?.[0]?.path).toBe('name');
  });

  it('keeps the specific code from an AppException', () => {
    const body = toErrorResponse(new AppException(409, ErrorCode.SEAT_LOCKED, 'Seat is held'), 'r2');
    expect(body).toEqual({ statusCode: 409, message: 'Seat is held', errorCode: ErrorCode.SEAT_LOCKED, requestId: 'r2' });
  });

  it('derives the code from the status for plain Nest exceptions', () => {
    expect(toErrorResponse(new NotFoundException('nope'), 'r').errorCode).toBe(ErrorCode.NOT_FOUND);
    expect(toErrorResponse(new BadRequestException(['a', 'b']), 'r').message).toBe('a; b');
  });

  it('maps throttling to 429 RATE_LIMITED', () => {
    expect(toErrorResponse(new ThrottlerException(), 'r')).toMatchObject({ statusCode: 429, errorCode: ErrorCode.RATE_LIMITED });
  });

  it('hides internals for unknown errors and 5xx HttpExceptions', () => {
    const unknown = toErrorResponse(new Error('db password is hunter2'), 'r');
    expect(unknown).toEqual({ statusCode: 500, message: 'Internal server error', errorCode: ErrorCode.INTERNAL_ERROR, requestId: 'r' });
    expect(toErrorResponse(new InternalServerErrorException('stack detail'), 'r').message).toBe('Internal server error');
  });

  it('keeps the 4xx status of exposed Express errors like malformed JSON', () => {
    const parseError = Object.assign(new SyntaxError('Unexpected token'), { status: 400, expose: true });
    expect(toErrorResponse(parseError, 'r')).toMatchObject({ statusCode: 400, message: 'Bad request' });
  });
});
