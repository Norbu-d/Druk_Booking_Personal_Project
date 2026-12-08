import { randomUUID } from 'node:crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import type { Env } from '../../config/env.schema';
import { PrismaService } from '../../prisma/prisma.service';
import { generateOpaqueToken, hashToken } from './opaque-token';

const invalid = () => new AppException(401, ErrorCode.INVALID_TOKEN, 'Invalid or expired refresh token');

/**
 * Refresh tokens: opaque, stored hashed, rotated on every use. A family is one login session.
 * Presenting an already-rotated token means it leaked (or was replayed): the whole family is revoked.
 */
@Injectable()
export class RefreshTokenService {
  private readonly logger = new Logger(RefreshTokenService.name);
  private readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.ttlMs = config.get('REFRESH_TOKEN_TTL_DAYS', { infer: true }) * 24 * 60 * 60 * 1000;
  }

  /** Starts a new session (family) or continues one, returning the raw token once. */
  async issue(userId: string, familyId: string = randomUUID()): Promise<{ token: string; id: string }> {
    const token = generateOpaqueToken();
    const row = await this.prisma.refreshToken.create({
      data: { userId, familyId, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + this.ttlMs) },
      select: { id: true },
    });
    return { token, id: row.id };
  }

  /** Validates and consumes a refresh token, returning a new one in the same family. */
  async rotate(rawToken: string): Promise<{ userId: string; token: string }> {
    const existing = await this.prisma.refreshToken.findUnique({ where: { tokenHash: hashToken(rawToken) } });
    if (!existing) throw invalid();

    if (existing.revokedAt) {
      this.logger.warn({ familyId: existing.familyId, userId: existing.userId }, 'Refresh token reuse detected; revoking family');
      await this.revokeFamily(existing.familyId);
      throw invalid();
    }
    if (existing.expiresAt.getTime() <= Date.now()) throw invalid();

    // Claim atomically: if two requests race with the same token, only one wins; the loser is treated as reuse.
    const claimed = await this.prisma.refreshToken.updateMany({
      where: { id: existing.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (claimed.count !== 1) {
      await this.revokeFamily(existing.familyId);
      throw invalid();
    }

    const user = await this.prisma.user.findFirst({ where: { id: existing.userId, deletedAt: null }, select: { id: true } });
    if (!user) throw invalid();

    const next = await this.issue(existing.userId, existing.familyId);
    await this.prisma.refreshToken.update({ where: { id: existing.id }, data: { replacedById: next.id } });
    return { userId: existing.userId, token: next.token };
  }

  /** Logout: revokes the session the token belongs to. Unknown tokens are ignored (no information leak). */
  async revokeByToken(rawToken: string): Promise<void> {
    const existing = await this.prisma.refreshToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      select: { familyId: true },
    });
    if (existing) await this.revokeFamily(existing.familyId);
  }

  async revokeFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { familyId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  /** Password reset, ban, account deletion: end every session of the user. */
  async revokeAllForUser(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
  }
}
