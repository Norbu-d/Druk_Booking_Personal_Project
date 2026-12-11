import { initiatePaymentSchema, mockCompleteSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class InitiatePaymentDto extends createZodDto(initiatePaymentSchema) {}
export class MockCompleteDto extends createZodDto(mockCompleteSchema) {}
