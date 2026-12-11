import { Controller, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { type Booking, Role, type Schedule } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueScoped } from '../../common/decorators/venue-scoped.decorator';
import { BookingDto, ScheduleDto } from '../../common/dto/responses';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { CancellationsService } from './cancellations.service';

const uuid = new ParseUUIDPipe();

/** Cancellations live with payments because they can refund money. */
@Controller()
export class CancellationsController {
  constructor(private readonly cancellations: CancellationsService) {}

  /** Give up a hold, or cancel a paid booking before its start with the refund its policy allows. */
  @Post('bookings/:id/cancel')
  @Idempotent()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: BookingDto })
  cancelBooking(@CurrentUser() auth: AuthUser, @Param('id', uuid) id: string): Promise<Booking> {
    return this.cancellations.cancelBooking(auth.userId, id);
  }

  /** Venue cancels a showtime or slot: holds end and every paid booking is refunded in full. */
  @Post('venues/:venueId/schedules/:scheduleId/cancel')
  @Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
  @VenueScoped()
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: ScheduleDto })
  cancelSchedule(@Param('venueId', uuid) venueId: string, @Param('scheduleId', uuid) scheduleId: string, @CurrentUser() auth: AuthUser): Promise<Schedule> {
    return this.cancellations.cancelSchedule(venueId, auth, scheduleId);
  }
}
