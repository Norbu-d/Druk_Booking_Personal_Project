import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ErrorCode, WEB_SESSION } from '@druk/shared';
import type { Request } from 'express';
import { AccessTokenService } from '../../modules/auth/access-token.service';
import { assertCsrf, readCookie } from '../../modules/auth/web-session';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { AppException } from '../exceptions/app.exception';

/**
 * Global guard: every route needs a valid access token unless marked @Public().
 * Mobile sends it as a Bearer header; the admin site sends it as an httpOnly cookie, and then unsafe methods
 * must also carry the double-submit CSRF header (a Bearer header cannot be forged cross-site, so it needs none).
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly accessTokens: AccessTokenService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [context.getHandler(), context.getClass()]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest<Request>();
    const header = req.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
      req.user = await this.accessTokens.verify(header.slice('Bearer '.length).trim());
      return true;
    }

    const cookie = readCookie(req, WEB_SESSION.accessCookie);
    if (!cookie) throw new AppException(401, ErrorCode.UNAUTHENTICATED, 'Authentication required');
    req.user = await this.accessTokens.verify(cookie);
    assertCsrf(req);
    return true;
  }
}
