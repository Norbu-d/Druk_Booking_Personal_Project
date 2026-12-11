import { createPayoutSchema, initiatePaymentSchema, listPayoutsQuerySchema, markPayoutPaidSchema, mockCompleteSchema, revenueQuerySchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class InitiatePaymentDto extends createZodDto(initiatePaymentSchema) {}
export class MockCompleteDto extends createZodDto(mockCompleteSchema) {}
export class RevenueQueryDto extends createZodDto(revenueQuerySchema) {}
export class CreatePayoutDto extends createZodDto(createPayoutSchema) {}
export class MarkPayoutPaidDto extends createZodDto(markPayoutPaidSchema) {}
export class ListPayoutsQueryDto extends createZodDto(listPayoutsQuerySchema) {}
export class VenuePayoutsQueryDto extends createZodDto(listPayoutsQuerySchema.omit({ venueId: true })) {}
