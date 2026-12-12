import { Injectable } from '@nestjs/common';
import { type DeleteMeInput, ErrorCode, type PublicUser, type PushTokenInput, type RemovePushTokenInput, type UpdateMeInput } from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { RefreshTokenService } from '../auth/refresh-token.service';
import { publicUserSelect, toPublicUser } from './user.mapper';

const gone = () => new AppException(401, ErrorCode.UNAUTHENTICATED, 'Account no longer exists');
const phoneInUse = () => new AppException(409, ErrorCode.PHONE_IN_USE, 'This phone number is already used by another account');

/** Self-service account operations. userId always comes from the JWT (CurrentUser), never from input. */
@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly passwords: PasswordService,
    private readonly refreshTokens: RefreshTokenService,
  ) {}

  async getMe(userId: string): Promise<PublicUser> {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: publicUserSelect });
    if (!user) throw gone();
    return toPublicUser(user);
  }

  async updateMe(userId: string, input: UpdateMeInput): Promise<PublicUser> {
    await this.getMe(userId); // 401 if deleted
    if (input.phone) {
      const taken = await this.prisma.user.count({ where: { phone: input.phone, deletedAt: null, NOT: { id: userId } } });
      if (taken > 0) throw phoneInUse();
    }
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: { fullName: input.fullName, phone: input.phone },
        select: publicUserSelect,
      });
      return toPublicUser(user);
    } catch (e) {
      // Lost a race for the same phone against the partial unique index.
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw phoneInUse();
      throw e;
    }
  }

  /**
   * Soft delete (records like bookings and payments must survive for accounting).
   * Ends every session and removes push tokens. A venue admin must close or hand over the venue first.
   */
  async deleteMe(userId: string, input: DeleteMeInput): Promise<void> {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
      select: { passwordHash: true, administeredVenue: { select: { id: true, deletedAt: true } } },
    });
    if (!user) throw gone();
    if (!(await this.passwords.verify(user.passwordHash, input.password))) {
      throw new AppException(401, ErrorCode.INVALID_CREDENTIALS, 'Password is incorrect');
    }
    if (user.administeredVenue && !user.administeredVenue.deletedAt) {
      throw new AppException(409, ErrorCode.VENUE_ADMIN_HAS_VENUE, 'Close or hand over your venue before deleting your account');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: userId }, data: { deletedAt: new Date() } }),
      this.prisma.pushToken.deleteMany({ where: { userId } }),
    ]);
    await this.refreshTokens.revokeAllForUser(userId);
  }

  /** Upsert by token: if the device was signed in to another account, the token moves to this one. */
  async registerPushToken(userId: string, input: PushTokenInput): Promise<void> {
    const now = new Date();
    await this.prisma.pushToken.upsert({
      where: { expoToken: input.expoToken },
      create: { userId, expoToken: input.expoToken, platform: input.platform, lastSeenAt: now },
      update: { userId, platform: input.platform, lastSeenAt: now },
    });
  }

  /** Only the caller's own registration of that token; idempotent. */
  async removePushToken(userId: string, input: RemovePushTokenInput): Promise<void> {
    await this.prisma.pushToken.deleteMany({ where: { userId, expoToken: input.expoToken } });
  }
}
