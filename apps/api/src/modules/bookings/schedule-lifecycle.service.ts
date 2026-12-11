import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export interface LifecycleResult {
  started: number;
  completed: number;
  bookingsCompleted: number;
}

/**
 * Time-driven status changes, run with the hold sweep every 30 s. Each step is one set-based conditional UPDATE,
 * so it is safe to run on several instances at once and to run late.
 * UPCOMING -> ACTIVE at start; UPCOMING/ACTIVE -> COMPLETED at end; CONFIRMED bookings -> COMPLETED at end
 * (completed bookings unlock reviews). Cancelled schedules and bookings are never touched.
 */
@Injectable()
export class ScheduleLifecycleService {
  private readonly logger = new Logger(ScheduleLifecycleService.name);

  constructor(private readonly prisma: PrismaService) {}

  async advance(now = new Date()): Promise<LifecycleResult> {
    const completed = await this.prisma.schedule.updateMany({
      where: { status: { in: ['UPCOMING', 'ACTIVE'] }, endTime: { lte: now } },
      data: { status: 'COMPLETED' },
    });
    const started = await this.prisma.schedule.updateMany({
      where: { status: 'UPCOMING', startTime: { lte: now }, endTime: { gt: now } },
      data: { status: 'ACTIVE' },
    });
    const bookingsCompleted = await this.prisma.booking.updateMany({
      where: { bookingStatus: 'CONFIRMED', schedule: { endTime: { lte: now } } },
      data: { bookingStatus: 'COMPLETED' },
    });
    const result = { started: started.count, completed: completed.count, bookingsCompleted: bookingsCompleted.count };
    if (result.started + result.completed + result.bookingsCompleted > 0) this.logger.log(result, 'schedule lifecycle advanced');
    return result;
  }
}
