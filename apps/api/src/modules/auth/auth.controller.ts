import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AcceptedResponse, AuthTokens } from '@druk/shared';
import { Public } from '../../common/decorators/public.decorator';
import { EmailOnlyDto, LoginDto, RefreshDto, RegisterDto, ResetPasswordDto, VerifyEmailDto } from './auth.dto';
import { AuthService } from './auth.service';

/** Strict per-IP limits on credential endpoints (per-account login lockout lives in LoginAttemptsService). */
const STRICT = { default: { limit: 5, ttl: 60_000 } };
const MODERATE = { default: { limit: 30, ttl: 60_000 } };

@Controller('auth')
@Public()
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle(STRICT)
  register(@Body() body: RegisterDto): Promise<AcceptedResponse> {
    return this.auth.register(body);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle(STRICT)
  login(@Body() body: LoginDto): Promise<AuthTokens> {
    return this.auth.login(body);
  }

  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @Throttle(MODERATE)
  refresh(@Body() body: RefreshDto): Promise<AuthTokens> {
    return this.auth.refresh(body.refreshToken);
  }

  /** Public: holding the refresh token is the proof. Always 204 so it cannot be used to probe tokens. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(MODERATE)
  async logout(@Body() body: RefreshDto): Promise<void> {
    await this.auth.logout(body.refreshToken);
  }

  @Post('verify-email')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(MODERATE)
  async verifyEmail(@Body() body: VerifyEmailDto): Promise<void> {
    await this.auth.verifyEmail(body.token);
  }

  @Post('resend-verification')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle(STRICT)
  resendVerification(@Body() body: EmailOnlyDto): Promise<AcceptedResponse> {
    return this.auth.resendVerification(body.email);
  }

  @Post('forgot-password')
  @HttpCode(HttpStatus.ACCEPTED)
  @Throttle(STRICT)
  forgotPassword(@Body() body: EmailOnlyDto): Promise<AcceptedResponse> {
    return this.auth.forgotPassword(body.email);
  }

  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle(STRICT)
  async resetPassword(@Body() body: ResetPasswordDto): Promise<void> {
    await this.auth.resetPassword(body);
  }
}
