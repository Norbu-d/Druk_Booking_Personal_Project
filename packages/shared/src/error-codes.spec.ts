import { ErrorCode, errorCodeForStatus } from './error-codes';
import { errorResponseSchema } from './error-response';

describe('errorCodeForStatus', () => {
  it.each([
    [400, ErrorCode.BAD_REQUEST],
    [401, ErrorCode.UNAUTHENTICATED],
    [403, ErrorCode.FORBIDDEN],
    [404, ErrorCode.NOT_FOUND],
    [409, ErrorCode.CONFLICT],
    [429, ErrorCode.RATE_LIMITED],
    [500, ErrorCode.INTERNAL_ERROR],
    [503, ErrorCode.INTERNAL_ERROR],
    [418, ErrorCode.BAD_REQUEST],
  ])('maps %i to %s', (status, code) => {
    expect(errorCodeForStatus(status)).toBe(code);
  });
});

describe('errorResponseSchema', () => {
  it('accepts a valid body', () => {
    const body = { statusCode: 409, message: 'Seat is locked', errorCode: 'SEAT_LOCKED', requestId: 'r1' };
    expect(errorResponseSchema.parse(body)).toEqual(body);
  });

  it('rejects an unknown errorCode', () => {
    const body = { statusCode: 400, message: 'x', errorCode: 'NOPE', requestId: 'r1' };
    expect(errorResponseSchema.safeParse(body).success).toBe(false);
  });
});
