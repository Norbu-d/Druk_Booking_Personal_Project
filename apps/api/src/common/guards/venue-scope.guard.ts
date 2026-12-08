import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode, Role } from '@druk/shared';
import type { Request } from 'express';
import { VENUE_SCOPE_PARAM_KEY } from '../decorators/venue-scoped.decorator';
import { AppException } from '../exceptions/app.exception';

/**
 * Global guard: on @VenueScoped routes, a VENUE_ADMIN may only touch the venue in their JWT.
 * The venue id compared against comes from the token, never from the body.
 */
@Injectable()
export class VenueScopeGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const param = this.reflector.getAllAndOverride<string | undefined>(VENUE_SCOPE_PARAM_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!param) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const user = req.user;
    if (user?.role === Role.SUPER_ADMIN) return true;
    const requested = req.params[param];
    if (user?.role === Role.VENUE_ADMIN && user.venueId !== null && requested === user.venueId) return true;
    throw new AppException(403, ErrorCode.FORBIDDEN, 'You do not have access to this venue');
  }
}
