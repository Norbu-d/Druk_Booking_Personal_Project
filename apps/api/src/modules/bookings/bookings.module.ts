import { type DynamicModule, Module, type Provider } from '@nestjs/common';
import { IdempotencyInterceptor } from '../../common/idempotency/idempotency.interceptor';
import { NotificationsModule } from '../notifications/notifications.module';
import { BookingHoldsService } from './booking-holds.service';
import { BookingSweepProcessor, BookingSweepScheduler } from './booking-sweep.processor';
import { BookingsController, MyBookingsController, TicketsController, VenueBookingsController, VenueSeatsController } from './bookings.controller';
import { BookingsService } from './bookings.service';
import { SeatBlocksService } from './seat-blocks.service';
import { SeatEventsService } from './seat-events.service';
import { SeatLockService } from './seat-lock.service';
import { ScheduleLifecycleService } from './schedule-lifecycle.service';
import { SeatsGateway } from './seats.gateway';
import { TicketSignerService } from './ticket-signer.service';

const providers: Provider[] = [
  BookingsService,
  BookingHoldsService,
  ScheduleLifecycleService,
  SeatLockService,
  SeatEventsService,
  SeatBlocksService,
  TicketSignerService,
  IdempotencyInterceptor,
  BookingSweepScheduler,
  SeatsGateway,
];

/** Holds, confirmations, tickets. The sweep worker runs only where queues exist (not under test). */
@Module({})
export class BookingsModule {
  private static registered?: DynamicModule;

  /** Memoized: AppModule and PaymentsModule import the same instance (one set of routes, one gateway). */
  static register(): DynamicModule {
    if (BookingsModule.registered) return BookingsModule.registered;
    const withQueue = process.env.NODE_ENV !== 'test';
    BookingsModule.registered = {
      module: BookingsModule,
      imports: [NotificationsModule],
      controllers: [BookingsController, MyBookingsController, TicketsController, VenueBookingsController, VenueSeatsController],
      providers: withQueue ? [...providers, BookingSweepProcessor] : providers,
      exports: [BookingsService, BookingHoldsService, SeatEventsService],
    };
    return BookingsModule.registered;
  }
}
