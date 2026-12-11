import { Body, Controller, Get, HttpStatus, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { type Page, type PaymentMismatch, type Payout, type RevenueReport, Role } from '@druk/shared';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { VenueScoped } from '../../common/decorators/venue-scoped.decorator';
import { PaymentMismatchPageDto, PayoutDto, PayoutPageDto, RevenueReportDto } from '../../common/dto/responses';
import { LedgerService } from './ledger.service';
import { CreatePayoutDto, ListPayoutsQueryDto, MarkPayoutPaidDto, PageQueryDto, RevenueQueryDto, VenuePayoutsQueryDto } from './payments.dto';
import { PaymentsService } from './payments.service';

const uuid = new ParseUUIDPipe();

/** Super admin: platform revenue, venue payouts (statements frozen per period, then marked paid), payment issues. */
@Controller('admin')
@Roles(Role.SUPER_ADMIN)
export class AdminLedgerController {
  constructor(
    private readonly ledger: LedgerService,
    private readonly payments: PaymentsService,
  ) {}

  /** Payments a provider reported with another amount or currency (never confirmed): settle them by hand. */
  @Get('payments/mismatches')
  @ZodResponse({ status: HttpStatus.OK, type: PaymentMismatchPageDto })
  mismatches(@Query() query: PageQueryDto): Promise<Page<PaymentMismatch>> {
    return this.payments.listMismatches(query);
  }

  @Get('revenue')
  @ZodResponse({ status: HttpStatus.OK, type: RevenueReportDto })
  revenue(@Query() query: RevenueQueryDto): Promise<RevenueReport> {
    return this.ledger.report(query);
  }

  @Get('payouts')
  @ZodResponse({ status: HttpStatus.OK, type: PayoutPageDto })
  listPayouts(@Query() query: ListPayoutsQueryDto): Promise<Page<Payout>> {
    return this.ledger.list(query);
  }

  @Post('payouts')
  @ZodResponse({ status: HttpStatus.CREATED, type: PayoutDto })
  createPayout(@CurrentUser() auth: AuthUser, @Body() body: CreatePayoutDto): Promise<Payout> {
    return this.ledger.createPayout(auth.userId, body);
  }

  @Patch('payouts/:id/paid')
  @ZodResponse({ status: HttpStatus.OK, type: PayoutDto })
  markPaid(@CurrentUser() auth: AuthUser, @Param('id', uuid) id: string, @Body() body: MarkPayoutPaidDto): Promise<Payout> {
    return this.ledger.markPaid(auth.userId, id, body.reference);
  }
}

/** Venue admin: their own revenue and payouts. The venueId is checked against the JWT by VenueScopeGuard. */
@Controller('venues/:venueId')
@Roles(Role.VENUE_ADMIN, Role.SUPER_ADMIN)
@VenueScoped()
export class VenueLedgerController {
  constructor(private readonly ledger: LedgerService) {}

  @Get('revenue')
  @ZodResponse({ status: HttpStatus.OK, type: RevenueReportDto })
  revenue(@Param('venueId', uuid) venueId: string, @Query() query: RevenueQueryDto): Promise<RevenueReport> {
    return this.ledger.report(query, venueId);
  }

  @Get('payouts')
  @ZodResponse({ status: HttpStatus.OK, type: PayoutPageDto })
  payouts(@Param('venueId', uuid) venueId: string, @Query() query: VenuePayoutsQueryDto): Promise<Page<Payout>> {
    return this.ledger.list({ ...query, venueId });
  }
}
