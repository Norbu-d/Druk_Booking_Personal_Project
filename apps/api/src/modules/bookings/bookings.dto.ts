import { createBookingSchema, listMyBookingsQuerySchema, scanTicketSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class CreateBookingDto extends createZodDto(createBookingSchema) {}
export class ListMyBookingsQueryDto extends createZodDto(listMyBookingsQuerySchema) {}
export class ScanTicketDto extends createZodDto(scanTicketSchema) {}
