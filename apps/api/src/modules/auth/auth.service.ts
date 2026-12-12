import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  type AcceptedResponse,
  type AuthTokens,
  ErrorCode,
  type LoginInput,
  type RegisterInput,
  type ResetPasswordInput,
} from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import type { Env } from '../../config/env.schema';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../mail/mail.service';
import { publicUserSelect, toPublicUser } from '../users/user.mapper';
import { AccessTokenService } from './access-token.service';
import { LoginAttemptsService } from './login-attempts.service';
import { OneTimeTokenService } from './one-time-token.service';
import { PasswordService } from './password.service';
import { RefreshTokenService } from './refresh-token.service';

const REGISTER_ACCEPTED: AcceptedResponse = {
  message: 'If the details are valid, we have sent an email to finish setting up your account.',
};
const EMAIL_ACCEPTED: AcceptedResponse = { message: 'If an account exists for that email, we have sent instructions.' };

@Injectable()
export class AuthService {
  private readonly linkBase: string;

  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly accessTokens: AccessTokenService,
    private readonly refreshTokens: RefreshTokenService,
    private readonly oneTimeTokens: OneTimeTokenService,
    private readonly loginAttempts: LoginAttemptsService,
    private readonly mail: MailService,
    config: ConfigService<Env, true>,
  ) {
    this.linkBase = config.get('APP_LINK_BASE_URL', { infer: true });
  }

  /** Same reply whether or not the email is taken (no account enumeration). New users are always role USER. */
  async register(input: RegisterInput): Promise<AcceptedResponse> {
    this.assertStrongPassword(input.password);

    const existing = await this.prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
      select: { id: true, isVerified: true },
    });
    if (existing) {
      if (existing.isVerified) await this.mail.send({ to: input.email, template: 'account-exists' });
      else await this.sendVerification(existing.id, input.email);
      return REGISTER_ACCEPTED;
    }

    // A phone already on another live account is dropped rather than reported (no enumeration via phone).
    const phoneTaken = input.phone
      ? (await this.prisma.user.count({ where: { phone: input.phone, deletedAt: null } })) > 0
      : false;

    try {
      const user = await this.prisma.user.create({
        data: {
          fullName: input.fullName,
          email: input.email,
          phone: phoneTaken ? null : (input.phone ?? null),
          passwordHash: await this.passwords.hash(input.password),
        },
        select: { id: true },
      });
      await this.sendVerification(user.id, input.email);
    } catch (e) {
      // Concurrent registration with the same email/phone hit the partial unique index: same generic reply.
      if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
    }
    return REGISTER_ACCEPTED;
  }

  async login(input: LoginInput): Promise<AuthTokens> {
    if (await this.loginAttempts.isLocked(input.email)) {
      throw new AppException(429, ErrorCode.RATE_LIMITED, 'Too many failed attempts. Try again later.');
    }

    const user = await this.prisma.user.findFirst({
      where: { email: input.email, deletedAt: null },
      select: { ...publicUserSelect, passwordHash: true, suspendedAt: true },
    });
    const ok = await this.passwords.verify(user?.passwordHash, input.password);
    if (!user || !ok) {
      await this.loginAttempts.recordFailure(input.email);
      throw new AppException(401, ErrorCode.INVALID_CREDENTIALS, 'Invalid email or password');
    }
    // Only reachable with the right password, so this does not reveal whether an email is registered.
    if (!user.isVerified) {
      throw new AppException(403, ErrorCode.EMAIL_NOT_VERIFIED, 'Verify your email before signing in');
    }
    if (user.suspendedAt) {
      throw new AppException(403, ErrorCode.ACCOUNT_SUSPENDED, 'This account is suspended. Contact Druk Booking support.');
    }

    await this.loginAttempts.reset(input.email);
    if (this.passwords.needsRehash(user.passwordHash)) {
      await this.prisma.user.update({ where: { id: user.id }, data: { passwordHash: await this.passwords.hash(input.password) } });
    }
    const refresh = await this.refreshTokens.issue(user.id);
    return this.buildTokens(user.id, refresh.token);
  }

  async refresh(rawToken: string): Promise<AuthTokens> {
    const { userId, token } = await this.refreshTokens.rotate(rawToken);
    return this.buildTokens(userId, token);
  }

  async logout(rawToken: string): Promise<void> {
    await this.refreshTokens.revokeByToken(rawToken);
  }

  async verifyEmail(rawToken: string): Promise<void> {
    const userId = await this.oneTimeTokens.consume(rawToken, 'VERIFY_EMAIL');
    if (!userId) throw new AppException(400, ErrorCode.INVALID_TOKEN, 'This link is invalid or has expired');
    await this.prisma.user.update({ where: { id: userId }, data: { isVerified: true } });
  }

  async resendVerification(email: string): Promise<AcceptedResponse> {
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null, isVerified: false }, select: { id: true } });
    if (user) await this.sendVerification(user.id, email);
    return EMAIL_ACCEPTED;
  }

  async forgotPassword(email: string): Promise<AcceptedResponse> {
    const user = await this.prisma.user.findFirst({ where: { email, deletedAt: null }, select: { id: true } });
    if (user) {
      const token = await this.oneTimeTokens.create(user.id, 'RESET_PASSWORD');
      await this.mail.send({ to: email, template: 'reset-password', link: this.link('reset-password', token) });
    }
    return EMAIL_ACCEPTED;
  }

  /** Sets a new password and ends every existing session. Also verifies the email (the user proved inbox access). */
  async resetPassword(input: ResetPasswordInput): Promise<void> {
    this.assertStrongPassword(input.password);
    const userId = await this.oneTimeTokens.consume(input.token, 'RESET_PASSWORD');
    if (!userId) throw new AppException(400, ErrorCode.INVALID_TOKEN, 'This link is invalid or has expired');
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await this.passwords.hash(input.password), isVerified: true },
    });
    await this.refreshTokens.revokeAllForUser(userId);
  }

  private async buildTokens(userId: string, refreshToken: string): Promise<AuthTokens> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null, suspendedAt: null },
      select: { ...publicUserSelect, administeredVenue: { select: { id: true, deletedAt: true } } },
    });
    if (!user) throw new AppException(401, ErrorCode.INVALID_TOKEN, 'Invalid or expired refresh token');
    const venue = user.administeredVenue;
    const venueId = user.role === 'VENUE_ADMIN' && venue && !venue.deletedAt ? venue.id : null;
    const accessToken = await this.accessTokens.sign({ userId: user.id, role: user.role, venueId });
    return { accessToken, expiresIn: this.accessTokens.ttlSeconds, refreshToken, user: toPublicUser(user) };
  }

  private async sendVerification(userId: string, email: string): Promise<void> {
    const token = await this.oneTimeTokens.create(userId, 'VERIFY_EMAIL');
    await this.mail.send({ to: email, template: 'verify-email', link: this.link('verify-email', token) });
  }

  private link(path: string, token: string): string {
    // https://x.bt + verify-email -> https://x.bt/verify-email (a public page on the admin site that calls the API)
    const base = this.linkBase.endsWith('/') ? this.linkBase : `${this.linkBase}/`;
    return `${base}${path}?token=${encodeURIComponent(token)}`;
  }

  private assertStrongPassword(password: string): void {
    if (this.passwords.isCommon(password)) {
      throw new AppException(400, ErrorCode.WEAK_PASSWORD, 'This password is too common. Choose a less predictable one.');
    }
  }
}
