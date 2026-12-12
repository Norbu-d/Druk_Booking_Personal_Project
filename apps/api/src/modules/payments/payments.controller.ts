import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post, type RawBodyRequest, Req } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Payment, PaymentMethods, WebhookAck } from '@druk/shared';
import type { Request } from 'express';
import { ZodResponse } from 'nestjs-zod';
import type { AuthUser } from '../../common/auth/auth-user';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { PaymentDto, PaymentMethodsDto, WebhookAckDto } from '../../common/dto/responses';
import { Idempotent } from '../../common/idempotency/idempotent.decorator';
import { InitiatePaymentDto, MockCompleteDto } from './payments.dto';
import { PaymentsService } from './payments.service';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  /** Start paying for your PENDING booking. 503 PAYMENT_PROVIDER_UNAVAILABLE: retry in 30 s (hold extended once). */
  @Post('initiate')
  @Idempotent()
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ZodResponse({ status: HttpStatus.CREATED, type: PaymentDto })
  initiate(@CurrentUser() auth: AuthUser, @Body() body: InitiatePaymentDto): Promise<Payment> {
    return this.payments.initiate(auth.userId, body);
  }

  /** Enabled methods, for the checkout screen (public: no secrets, only method names). */
  @Get('methods')
  @Public()
  @ZodResponse({ status: HttpStatus.OK, type: PaymentMethodsDto })
  methods(): PaymentMethods {
    return this.payments.methods();
  }

  @Get(':id')
  @ZodResponse({ status: HttpStatus.OK, type: PaymentDto })
  get(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<Payment> {
    return this.payments.get(auth.userId, id);
  }

  /** Back from the provider: the API checks with the provider and confirms the booking if paid. */
  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: PaymentDto })
  verify(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string): Promise<Payment> {
    return this.payments.verify(auth.userId, id);
  }

  /** Development only (MOCK_PAYMENTS=true, else 404): make the fake provider report the payment as paid or failed. */
  @Post(':id/mock-complete')
  @HttpCode(HttpStatus.OK)
  @ZodResponse({ status: HttpStatus.OK, type: PaymentDto })
  mockComplete(@CurrentUser() auth: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() body: MockCompleteDto): Promise<Payment> {
    return this.payments.mockComplete(auth.userId, id, body.outcome);
  }

  /** Provider webhooks (signature checked over the raw body; duplicates acknowledged without effect). */
  @Post('webhooks/:provider')
  @Public()
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 600, ttl: 60_000 } })
  @ZodResponse({ status: HttpStatus.OK, type: WebhookAckDto })
  async webhook(@Param('provider') provider: string, @Req() req: RawBodyRequest<Request>): Promise<WebhookAck> {
    await this.payments.handleWebhook(provider, req.rawBody, req.headers);
    return { received: true };
  }
}
