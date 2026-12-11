import {
  pageQuerySchema,
  listSubscriptionsQuerySchema,
  recordSubscriptionPaymentSchema,
  voidSubscriptionSchema, createPayoutSchema, initiatePaymentSchema, listPayoutsQuerySchema, markPayoutPaidSchema, mockCompleteSchema, revenueQuerySchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class InitiatePaymentDto extends createZodDto(initiatePaymentSchema) {}
export class MockCompleteDto extends createZodDto(mockCompleteSchema) {}
export class RevenueQueryDto extends createZodDto(revenueQuerySchema) {}
export class CreatePayoutDto extends createZodDto(createPayoutSchema) {}
export class MarkPayoutPaidDto extends createZodDto(markPayoutPaidSchema) {}
export class ListPayoutsQueryDto extends createZodDto(listPayoutsQuerySchema) {}
export class VenuePayoutsQueryDto extends createZodDto(listPayoutsQuerySchema.omit({ venueId: true })) {}
export class RecordSubscriptionPaymentDto extends createZodDto(recordSubscriptionPaymentSchema) {}
export class VoidSubscriptionDto extends createZodDto(voidSubscriptionSchema) {}
export class ListSubscriptionsQueryDto extends createZodDto(listSubscriptionsQuerySchema) {}
export class PageQueryDto extends createZodDto(pageQuerySchema) {}
