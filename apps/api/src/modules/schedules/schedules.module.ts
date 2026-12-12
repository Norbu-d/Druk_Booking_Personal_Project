import { Module } from '@nestjs/common';
import { MoviesController, VenueMoviesController } from './movies.controller';
import { MoviesService } from './movies.service';
import { ResourcesService } from './resources.service';
import { SchedulesController } from './schedules.controller';
import { SchedulesService } from './schedules.service';
import { VenueSchedulesController } from './venue-schedules.controller';

@Module({
  controllers: [VenueSchedulesController, SchedulesController, VenueMoviesController, MoviesController],
  providers: [ResourcesService, SchedulesService, MoviesService],
  exports: [SchedulesService],
})
export class SchedulesModule {}
