import { Injectable } from '@nestjs/common';
import { type AdminListUsersQuery, type AdminUser, ErrorCode, type Page, Role, type SuspendUserInput } from '@druk/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { pageTake, toPage } from '../../common/pagination';
import type { Prisma } from '../../generated/prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

const adminUserSelect = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  isVerified: true,
  suspendedAt: true,
  createdAt: true,
  administeredVenue: { select: { name: true, deletedAt: true } },
} satisfies Prisma.UserSelect;

type AdminUserRow = Prisma.UserGetPayload<{ select: typeof adminUserSelect }>;

function toAdminUser(u: AdminUserRow): AdminUser {
  const venue = u.administeredVenue && !u.administeredVenue.deletedAt ? u.administeredVenue.name : null;
  return {
    id: u.id,
    fullName: u.fullName,
    email: u.email,
    phone: u.phone,
    role: u.role,
    isVerified: u.isVerified,
    suspendedAt: u.suspendedAt?.toISOString() ?? null,
    venueName: venue,
    createdAt: u.createdAt.toISOString(),
  };
}

const userNotFound = () => new AppException(404, ErrorCode.NOT_FOUND, 'User not found');

/** Super admin: find accounts, suspend and reactivate them. Super admins themselves cannot be suspended here. */
@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(query: AdminListUsersQuery): Promise<Page<AdminUser>> {
    const q = query.q;
    const rows = await this.prisma.user.findMany({
      where: {
        deletedAt: null,
        role: query.role,
        id: query.cursor ? { lt: query.cursor } : undefined,
        ...(q
          ? {
              OR: [
                { fullName: { contains: q, mode: 'insensitive' } },
                { email: { contains: q.toLowerCase() } },
                { phone: { contains: q.replace(/\s+/g, '') } },
              ],
            }
          : {}),
      },
      orderBy: { id: 'desc' },
      take: pageTake(query.limit),
      select: adminUserSelect,
    });
    return toPage(rows, query.limit, toAdminUser);
  }

  /** Ends every session now (refresh tokens revoked); an access token already issued lapses within its short TTL. */
  async suspend(actorId: string, userId: string, input: SuspendUserInput): Promise<AdminUser> {
    if (userId === actorId) throw new AppException(409, ErrorCode.USER_PROTECTED, 'You cannot suspend your own account');
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, deletedAt: null, suspendedAt: null, role: { not: Role.SUPER_ADMIN } },
        data: { suspendedAt: new Date() },
      });
      if (count === 0) await this.explainNoChange(tx, userId, 'suspend');
      await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit.record({ actorId, action: 'user.suspend', targetType: 'user', targetId: userId, metadata: { reason: input.reason } }, tx);
    });
    return this.get(userId);
  }

  async reactivate(actorId: string, userId: string): Promise<AdminUser> {
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({ where: { id: userId, deletedAt: null, suspendedAt: { not: null } }, data: { suspendedAt: null } });
      if (count === 0) await this.explainNoChange(tx, userId, 'reactivate');
      await this.audit.record({ actorId, action: 'user.reactivate', targetType: 'user', targetId: userId }, tx);
    });
    return this.get(userId);
  }

  private async get(userId: string): Promise<AdminUser> {
    const user = await this.prisma.user.findFirst({ where: { id: userId, deletedAt: null }, select: adminUserSelect });
    if (!user) throw userNotFound();
    return toAdminUser(user);
  }

  private async explainNoChange(tx: Prisma.TransactionClient, userId: string, verb: 'suspend' | 'reactivate'): Promise<never> {
    const user = await tx.user.findFirst({ where: { id: userId, deletedAt: null }, select: { role: true, suspendedAt: true } });
    if (!user) throw userNotFound();
    if (user.role === Role.SUPER_ADMIN) throw new AppException(403, ErrorCode.USER_PROTECTED, 'Super admin accounts cannot be suspended');
    throw new AppException(409, ErrorCode.CONFLICT, verb === 'suspend' ? 'This account is already suspended' : 'This account is not suspended');
  }
}
