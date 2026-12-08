import { Controller, Get } from '@nestjs/common';
import { ErrorCode, type PublicUser } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { publicUserSelect, toPublicUser } from './user.mapper';

@Controller('users')
export class UsersController {
  constructor(private readonly prisma: PrismaService) {}

  /** The signed-in user's profile. The id comes from the JWT only. */
  @Get('me')
  async me(@CurrentUser() auth: AuthUser): Promise<PublicUser> {
    const user = await this.prisma.user.findFirst({ where: { id: auth.userId, deletedAt: null }, select: publicUserSelect });
    if (!user) throw new AppException(401, ErrorCode.UNAUTHENTICATED, 'Account no longer exists');
    return toPublicUser(user);
  }
}
