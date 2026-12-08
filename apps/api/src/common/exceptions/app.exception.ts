import { HttpException } from '@nestjs/common';
import type { ErrorCode } from '@druk/shared';

/**
 * Throw this for expected business errors so clients get a specific errorCode, e.g.
 * new AppException(409, ErrorCode.SEAT_LOCKED, 'Seat is held by another user').
 */
export class AppException extends HttpException {
  constructor(status: number, errorCode: ErrorCode, message: string) {
    super({ message, errorCode }, status);
  }
}
