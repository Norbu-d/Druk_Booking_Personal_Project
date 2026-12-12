import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ZodResponse } from 'nestjs-zod';
import { type AdminUser, type Page, Role } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AdminUserDto, AdminUserPageDto } from '../../common/dto/responses';
import { AdminUsersService } from './admin-users.service';
import { AdminListUsersQueryDto, SuspendUserDto } from './users.dto';

/** Super admin account management. Suspensions and reactivations are audited. */
@Controller('admin/users')
@Roles(Role.SUPER_ADMIN)
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: AdminUserPageDto })
  list(@Query() query: AdminListUsersQueryDto): Promise<Page<AdminUser>> {
    return this.users.list(query);
  }

  @Post(':id/suspend')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: AdminUserDto })
  suspend(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: SuspendUserDto): Promise<AdminUser> {
    return this.users.suspend(auth.userId, id, body);
  }

  @Post(':id/reactivate')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: AdminUserDto })
  reactivate(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminUser> {
    return this.users.reactivate(auth.userId, id);
  }
}
