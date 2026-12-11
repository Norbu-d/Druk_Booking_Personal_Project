import { Module } from '@nestjs/common';
import { ResourcesService } from './resources.service';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';
import { VenueSchedulesController } from './venue-schedules.controller';

@Module({
  controllers: [VenueSchedulesController, SchedulesController],
  providers: [ResourcesService, SchedulesService],
  exports: [SchedulesService],
})
export class SchedulesModule {}
