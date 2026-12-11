import { Controller, Get, HttpStatus, Param, ParseUUIDPipe } from '@nestjs/common';
import type { ScheduleDetail } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import { Public } from '../../common/decorators/public.decorator';
import { ScheduleDetailDto } from '../../common/dto/responses';
import { SchedulesService } from './schedules.service';

@Controller('schedules')
export class SchedulesController {
  constructor(private readonly schedules: SchedulesService) {}

  /** Public: a schedule with its live seat map (AVAILABLE / LOCKED / BOOKED). */
  @Get(':id')
  @Public()
  @ZodResponse({ status: HttpStatus.OK, type: ScheduleDetailDto })
  detail(@Param('id', ParseUUIDPipe) id: string): Promise<ScheduleDetail> {
    return this.schedules.detail(id);
  }
}
