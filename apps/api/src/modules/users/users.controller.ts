import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Patch, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { PublicUser } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { DeleteMeDto, PushTokenDto, UpdateMeDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('users/me')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  me(@CurrentUser() auth: AuthUser): Promise<PublicUser> {
    return this.users.getMe(auth.userId);
  }

  @Patch()
  update(@CurrentUser() auth: AuthUser, @Body() body: UpdateMeDto): Promise<PublicUser> {
    return this.users.updateMe(auth.userId, body);
  }

  /** Password re-entry required; strict limit because it verifies a password. */
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async remove(@CurrentUser() auth: AuthUser, @Body() body: DeleteMeDto): Promise<void> {
    await this.users.deleteMe(auth.userId, body);
  }

  @Post('push-token')
  @HttpCode(HttpStatus.NO_CONTENT)
  async pushToken(@CurrentUser() auth: AuthUser, @Body() body: PushTokenDto): Promise<void> {
    await this.users.registerPushToken(auth.userId, body);
  }
}
