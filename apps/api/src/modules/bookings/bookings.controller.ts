import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { type BlockSeatsResult, type Booking, type Page, Role, type TicketScanResult, type VenueBooking } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueScoped } from '../../common/decorators/venue-scoped.decorator';
import { BlockSeatsResultDto, BookingDto, BookingPageDto, TicketScanResultDto, VenueBookingPageDto } from '../../common/dto/responses';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { BlockSeatsDto, CreateBookingDto, ListMyBookingsQueryDto, ListVenueBookingsQueryDto, ScanTicketDto } from './bookings.dto';
import { BookingsService } from './bookings.service';
import { SeatBlocksService } from './seat-blocks.service';

@Controller('bookings')
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  /** Hold seats for 10 minutes (PENDING). 409 SEAT_LOCKED = just taken: send the customer back to the seat map. */
  @Post()
  @Idempotent()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ZodResponse({ status: HttpStatus.CREATED, type: BookingDto })
  create(@CurrentUser() auth: AuthUser, @Body() body: CreateBookingDto): Promise<Booking> {
    return this.bookings.create(auth.userId, body);
  }

  @Get(':id')
  @ZodResponse({ status: HttpStatus.OK, type: BookingDto })
  get(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<Booking> {
    return this.bookings.get(auth.userId, id);
  }
}

@Controller('users/me/bookings')
export class MyBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: BookingPageDto })
  list(@CurrentUser() auth: AuthUser, @Query() query: ListMyBookingsQueryDto): Promise<Page<Booking>> {
    return this.bookings.listMine(auth.userId, query);
  }
}

@Controller('tickets')
export class TicketsController {
  constructor(private readonly bookings: BookingsService) {}

  /** Venue staff: validate and use a QR ticket for their venue (single use). */
  @Post('scan')
  @Roles(Role.VENUE_ADMIN)
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @ZodResponse({ status: HttpStatus.OK, type: TicketScanResultDto })
  scan(@CurrentUser() auth: AuthUser, @Body() body: ScanTicketDto): Promise<TicketScanResult> {
    return this.bookings.scan(auth, body.token);
  }
}

/** A venue's bookings for its own admin (or a super admin): customer name only, never QR tokens. */
@Controller('venues/:venueId/bookings')
@Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
@VenueScoped()
export class VenueBookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: VenueBookingPageDto })
  list(@Param('venueId', ParseUUIDPipe) venueId: string, @CurrentUser() auth: AuthUser, @Query() query: ListVenueBookingsQueryDto): Promise<Page<VenueBooking>> {
    return this.bookings.listForVenue(venueId, auth, query);
  }
}

/** A venue takes seats of one upcoming schedule out of sale, or puts them back (its own admin or a super admin). */
@Controller('venues/:venueId/schedules/:scheduleId/seats')
@Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
@VenueScoped()
export class VenueSeatsController {
  constructor(private readonly blocks: SeatBlocksService) {}

  @Patch()
  @ZodResponse({ status: HttpStatus.OK, type: BlockSeatsResultDto })
  setBlocked(
    @Param('venueId', ParseUUIDPipe) venueId: string,
    @Param('scheduleId', ParseUUIDPipe) scheduleId: string,
    @CurrentUser() auth: AuthUser,
    @Body() body: BlockSeatsDto,
  ): Promise<BlockSeatsResult> {
    return this.blocks.setBlocked(venueId, auth, scheduleId, body);
  }
}
