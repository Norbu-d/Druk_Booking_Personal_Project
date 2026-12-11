import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiNoContentResponse } from '@nestjs/swagger';
import { type CreateSlotsResponse, type Page, type Resource, Role, type Schedule } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueScoped } from '../../common/decorators/venue-scoped.decorator';
import { CreateSlotsResponseDto, ResourceDto, ResourceListDto, ScheduleDto, SchedulePageDto } from '../../common/dto/responses';
import { ResourcesService } from './resources.service';
import { CreateResourceDto, CreateScheduleDto, CreateSlotsDto, ListSchedulesQueryDto, UpdateResourceDto } from './schedules.dto';
import { SchedulesService } from './schedules.service';

const uuid = new ParseUUIDPipe();

/** Halls, courts and schedules of one venue. Management routes: that venue's admin (JWT vid) or a super admin. */
@Controller('venues/:venueId')
export class VenueSchedulesController {
  constructor(
    private readonly resources: ResourcesService,
    private readonly schedules: SchedulesService,
  ) {}

  /** Public: upcoming showtimes and slots with availability (poll every 10 s for courts). */
  @Get('schedules')
  @Public()
  @ZodResponse({ status: HttpStatus.OK, type: SchedulePageDto })
  list(@Param('venueId', uuid) venueId: string, @Query() query: ListSchedulesQueryDto): Promise<Page<Schedule>> {
    return this.schedules.list(venueId, query);
  }

  @Get('resources')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @ZodResponse({ status: HttpStatus.OK, type: ResourceListDto })
  listResources(@Param('venueId', uuid) venueId: string, @CurrentUser() auth: AuthUser): Promise<{ items: Resource[] }> {
    return this.resources.list(venueId, auth);
  }

  @Post('resources')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @ZodResponse({ status: HttpStatus.CREATED, type: ResourceDto })
  createResource(@Param('venueId', uuid) venueId: string, @CurrentUser() auth: AuthUser, @Body() body: CreateResourceDto): Promise<Resource> {
    return this.resources.create(venueId, auth, body);
  }

  @Patch('resources/:resourceId')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @ZodResponse({ status: HttpStatus.OK, type: ResourceDto })
  renameResource(
    @Param('venueId', uuid) venueId: string,
    @Param('resourceId', uuid) resourceId: string,
    @CurrentUser() auth: AuthUser,
    @Body() body: UpdateResourceDto,
  ): Promise<Resource> {
    return this.resources.rename(venueId, auth, resourceId, body);
  }

  @Delete('resources/:resourceId')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiNoContentResponse()
  removeResource(@Param('venueId', uuid) venueId: string, @Param('resourceId', uuid) resourceId: string, @CurrentUser() auth: AuthUser): Promise<void> {
    return this.resources.remove(venueId, auth, resourceId);
  }

  @Post('schedules')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @ZodResponse({ status: HttpStatus.CREATED, type: ScheduleDto })
  createSchedule(@Param('venueId', uuid) venueId: string, @CurrentUser() auth: AuthUser, @Body() body: CreateScheduleDto): Promise<Schedule> {
    return this.schedules.create(venueId, auth, body);
  }

  @Post('schedules/slots')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @ZodResponse({ status: HttpStatus.CREATED, type: CreateSlotsResponseDto })
  createSlots(@Param('venueId', uuid) venueId: string, @CurrentUser() auth: AuthUser, @Body() body: CreateSlotsDto): Promise<CreateSlotsResponse> {
    return this.schedules.createSlots(venueId, auth, body);
  }

  @Post('schedules/:scheduleId/cancel')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @ZodResponse({ status: HttpStatus.OK, type: ScheduleDto })
  cancelSchedule(@Param('venueId', uuid) venueId: string, @Param('scheduleId', uuid) scheduleId: string, @CurrentUser() auth: AuthUser): Promise<Schedule> {
    return this.schedules.cancel(venueId, auth, scheduleId);
  }
}
