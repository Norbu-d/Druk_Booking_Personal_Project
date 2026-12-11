import { Body, Controller, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiNoContentResponse } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { ErrorCode, type PublicUser, WEB_SESSION } from '@druk/shared';
import type { Request, Response } from 'express';
import { ZodResponse } from 'nestjs-zod';
import { Public } from '../../common/decorators/public.decorator';
import { PublicUserDto } from '../../common/dto/responses';
import { AppException } from '../../common/exceptions/app.exception';
import type { Env } from '../../config/env.schema';
import { LoginDto } from './auth.dto';
import { AuthService } from './auth.service';
import { assertCsrf, clearSessionCookies, readCookie, setSessionCookies } from './web-session';

const STRICT = { default: { limit: 5, ttl: 60_000 } };
const MODERATE = { default: { limit: 30, ttl: 60_000 } };

/**
 * Browser sessions for the admin site: same credentials and token rotation as /auth, but tokens travel only in
 * httpOnly cookies (never in the body, never readable by JS). Refresh and logout need the CSRF header.
 * The admin reaches the API through its own origin (Vercel rewrite / Vite proxy), so the cookies are first-party.
 */
@Controller('auth/web')
@Public()
export class WebAuthController {
  private readonly refreshTtlDays: number;

  constructor(
    private readonly auth: AuthService,
    config: ConfigService<Env, true>,
  ) {
    this.refreshTtlDays = config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true });
  }

  @Post('login')
  @ZodResponse({ status: HttpStatus.OK, type: PublicUserDto })
  @Throttle(STRICT)
  async login(@Body() body: LoginDto, @Res({ passthrough: true }) res: Response): Promise<PublicUser> {
    const tokens = await this.auth.login(body);
    setSessionCookies(res, tokens, this.refreshTtlDays);
    return tokens.user;
  }

  @Post('refresh')
  @ZodResponse({ status: HttpStatus.OK, type: PublicUserDto })
  @Throttle(MODERATE)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<PublicUser> {
    assertCsrf(req);
    const token = readCookie(req, WEB_SESSION.refreshCookie);
    if (!token) throw new AppException(401, ErrorCode.UNAUTHENTICATED, 'No session');
    try {
      const tokens = await this.auth.refresh(token);
      setSessionCookies(res, tokens, this.refreshTtlDays);
      return tokens.user;
    } catch (e) {
      clearSessionCookies(res); // expired or reused: the browser should not keep a dead session
      throw e;
    }
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  @Throttle(MODERATE)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response): Promise<void> {
    assertCsrf(req);
    const token = readCookie(req, WEB_SESSION.refreshCookie);
    if (token) await this.auth.logout(token);
    clearSessionCookies(res);
  }
}
