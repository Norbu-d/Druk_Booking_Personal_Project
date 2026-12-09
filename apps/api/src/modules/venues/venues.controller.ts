import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ZodResponse } from 'nestjs-zod';
import { type OwnVenue, type Page, type PublicVenue, Role } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { OwnVenueDto, PublicVenueDto, PublicVenuePageDto } from '../../common/dto/responses';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueScoped } from '../../common/decorators/venue-scoped.decorator';
import { ListVenuesQueryDto, RegisterVenueDto, UpdateVenueDto } from './venues.dto';
import { VenuesService } from './venues.service';

@Controller('venues')
export class VenuesController {
  constructor(private readonly venues: VenuesService) {}

  /** Browse live venues (no sign-in needed). */
  @Get()
  @Public()
  @ZodResponse({ status: HttpStatus.OK, type: PublicVenuePageDto })
  list(@Query() query: ListVenuesQueryDto): Promise<Page<PublicVenue>> {
    return this.venues.list(query);
  }

  @Get(':id')
  @Public()
  @ZodResponse({ status: HttpStatus.OK, type: PublicVenueDto })
  get(@Param('id', ParseUUIDPipe) id: string): Promise<PublicVenue> {
    return this.venues.getPublic(id);
  }

  /** Register the venue you own (starts as a draft). Customers only: admins cannot register venues. */
  @Post()
  @ZodResponse({ status: HttpStatus.CREATED, type: OwnVenueDto })
  @Roles(Role.USER)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  register(@CurrentUser() auth: AuthUser, @Body() body: RegisterVenueDto): Promise<OwnVenue> {
    return this.venues.register(auth.userId, body);
  }

  /** Contact details of a live venue: its own VENUE_ADMIN (JWT venueId must match) or a SUPER_ADMIN. */
  @Patch(':id')
  @ZodResponse({ status: HttpStatus.OK, type: OwnVenueDto })
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped('id')
  update(
    @CurrentUser() auth: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVenueDto,
  ): Promise<OwnVenue> {
    return this.venues.updateLive(id, auth.userId, body);
  }
}
