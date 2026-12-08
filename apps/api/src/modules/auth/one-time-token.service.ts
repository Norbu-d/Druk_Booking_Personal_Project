import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { OneTimeTokenPurpose } from '../../generated/prisma/client';
import { generateOpaqueToken, hashToken } from './opaque-token';

const TTL_MS: Record<OneTimeTokenPurpose, number> = {
  VERIFY_EMAIL: 24 * 60 * 60 * 1000,
  RESET_PASSWORD: 30 * 60 * 1000,
};

/** Email verification and password reset tokens: hashed, single use, newest one wins. */
@Injectable()
export class OneTimeTokenService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, purpose: OneTimeTokenPurpose): Promise<string> {
    const token = generateOpaqueToken();
    const now = new Date();
    await this.prisma.$transaction([
      // Older unused tokens of the same purpose stop working.
      this.prisma.oneTimeToken.updateMany({ where: { userId, purpose, usedAt: null }, data: { usedAt: now } }),
      this.prisma.oneTimeToken.create({
        data: { userId, purpose, tokenHash: hashToken(token), expiresAt: new Date(now.getTime() + TTL_MS[purpose]) },
      }),
    ]);
    return token;
  }

  /** Atomically marks the token used. Returns the userId, or null if missing, used, expired or wrong purpose. */
  async consume(rawToken: string, purpose: OneTimeTokenPurpose): Promise<string | null> {
    const row = await this.prisma.oneTimeToken.findUnique({
      where: { tokenHash: hashToken(rawToken) },
      select: { id: true, userId: true, purpose: true },
    });
    if (!row || row.purpose !== purpose) return null;
    const claimed = await this.prisma.oneTimeToken.updateMany({
      where: { id: row.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    return claimed.count === 1 ? row.userId : null;
  }
}
