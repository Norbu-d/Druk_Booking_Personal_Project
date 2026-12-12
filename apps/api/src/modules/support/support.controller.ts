import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ZodResponse } from 'nestjs-zod';
import { type AdminSupportTicket, type AdminSupportTicketDetail, type Page, Role, type SupportTicket, type SupportTicketDetail } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AdminSupportTicketDetailDto, AdminSupportTicketPageDto, SupportTicketDetailDto, SupportTicketPageDto } from '../../common/dto/responses';
import { AdminListSupportTicketsQueryDto, CreateSupportTicketDto, ListSupportTicketsQueryDto, SupportReplyDto, SupportStatusDto } from './support.dto';
import { SupportService } from './support.service';

/** A signed-in customer's own support tickets (the user id always comes from the token). */
@Controller('support-tickets')
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ZodResponse({ status: HttpStatus.CREATED, type: SupportTicketDetailDto })
  create(@CurrentUser() auth: AuthUser, @Body() body: CreateSupportTicketDto): Promise<SupportTicketDetail> {
    return this.support.create(auth.userId, body);
  }

  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: SupportTicketPageDto })
  list(@CurrentUser() auth: AuthUser, @Query() query: ListSupportTicketsQueryDto): Promise<Page<SupportTicket>> {
    return this.support.listMine(auth.userId, query);
  }

  @Get(':id')
  @ZodResponse({ status: HttpStatus.OK, type: SupportTicketDetailDto })
  get(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<SupportTicketDetail> {
    return this.support.getMine(auth.userId, id);
  }

  @Post(':id/replies')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ZodResponse({ status: HttpStatus.OK, type: SupportTicketDetailDto })
  reply(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: SupportReplyDto): Promise<SupportTicketDetail> {
    return this.support.replyMine(auth.userId, id, body);
  }
}

/** Super admin support queue. */
@Controller('admin/support-tickets')
@Roles(Role.SUPER_ADMIN)
export class AdminSupportController {
  constructor(private readonly support: SupportService) {}

  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: AdminSupportTicketPageDto })
  list(@Query() query: AdminListSupportTicketsQueryDto): Promise<Page<AdminSupportTicket>> {
    return this.support.list(query);
  }

  @Get(':id')
  @ZodResponse({ status: HttpStatus.OK, type: AdminSupportTicketDetailDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<AdminSupportTicketDetail> {
    return this.support.get(id);
  }

  @Post(':id/assign')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: AdminSupportTicketDetailDto })
  assign(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<AdminSupportTicketDetail> {
    return this.support.assign(auth.userId, id);
  }

  @Post(':id/replies')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: AdminSupportTicketDetailDto })
  reply(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: SupportReplyDto): Promise<AdminSupportTicketDetail> {
    return this.support.reply(auth.userId, id, body);
  }

  @Patch(':id/status')
  @ZodResponse({ status: HttpStatus.OK, type: AdminSupportTicketDetailDto })
  setStatus(@Param('id', ParseUUIDPipe) id: string, @Body() body: SupportStatusDto): Promise<AdminSupportTicketDetail> {
    return this.support.setStatus(id, body.status);
  }
}
