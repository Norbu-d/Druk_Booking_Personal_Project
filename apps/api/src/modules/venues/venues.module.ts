import { Module } from '@nestjs/common';
import { AdminVenuesController } from './admin-venues.controller';
import { MyVenueController } from './my-venue.controller';
import { VenueDocumentsService } from './venue-documents.service';
import { VenueReviewService } from './venue-review.service';
import { VenuesController } from './venues.controller';
import { VenuesService } from './venues.service';

@Module({
  // Order matters: /venues/mine must register before /venues/:id.
  controllers: [MyVenueController, VenuesController, AdminVenuesController],
  providers: [VenuesService, VenueDocumentsService, VenueReviewService],
})
export class VenuesModule {}
