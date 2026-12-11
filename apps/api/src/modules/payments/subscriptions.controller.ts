import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { type Page, Role, type SubscriptionRecord, type VenueSubscription, type VenueSubscriptionDetail } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueScoped } from '../../common/decorators/venue-scoped.decorator';
import { SubscriptionRecordDto, VenueSubscriptionDetailDto, VenueSubscriptionPageDto } from '../../common/dto/responses';
import { ListSubscriptionsQueryDto, RecordSubscriptionPaymentDto, VoidSubscriptionDto } from './payments.dto';
import { SubscriptionsService } from './subscriptions.service';

const uuid = new ParseUUIDPipe();

/** Super admin: venue subscription states, payments recorded by hand, mistaken records voided. */
@Controller('admin')
@Roles(Role.SUPER_ADMIN)
export class AdminSubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get('subscriptions')
  @ZodResponse({ status: HttpStatus.OK, type: VenueSubscriptionPageDto })
  list(@Query() query: ListSubscriptionsQueryDto): Promise<Page<VenueSubscription>> {
    return this.subscriptions.list(query);
  }

  @Get('venues/:id/subscription')
  @ZodResponse({ status: HttpStatus.OK, type: VenueSubscriptionDetailDto })
  detail(@Param('id', uuid) id: string): Promise<VenueSubscriptionDetail> {
    return this.subscriptions.venueDetail(id);
  }

  @Post('venues/:id/subscription/payments')
  @ZodResponse({ status: HttpStatus.CREATED, type: SubscriptionRecordDto })
  record(@CurrentUser() auth: AuthUser, @Param('id', uuid) id: string, @Body() body: RecordSubscriptionPaymentDto): Promise<SubscriptionRecord> {
    return this.subscriptions.recordPayment(auth.userId, id, body);
  }

  @Patch('subscriptions/:id/void')
  @ZodResponse({ status: HttpStatus.OK, type: SubscriptionRecordDto })
  void(@CurrentUser() auth: AuthUser, @Param('id', uuid) id: string, @Body() body: VoidSubscriptionDto): Promise<SubscriptionRecord> {
    return this.subscriptions.void(auth.userId, id, body.reason);
  }
}

/** Venue admin: their own subscription state and payment history. */
@Controller('venues/:venueId/subscription')
@Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
@VenueScoped()
export class VenueSubscriptionController {
  constructor(private readonly subscriptions: SubscriptionsService) {}

  @Get()
  @ZodResponse({ status: HttpStatus.OK, type: VenueSubscriptionDetailDto })
  get(@Param('venueId', uuid) venueId: string): Promise<VenueSubscriptionDetail> {
    return this.subscriptions.venueDetail(venueId);
  }
}
