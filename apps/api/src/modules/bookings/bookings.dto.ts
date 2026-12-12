import { blockSeatsSchema, createBookingSchema, listMyBookingsQuerySchema, listVenueBookingsQuerySchema, scanTicketSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class CreateBookingDto extends createZodDto(createBookingSchema) {}
export class ListMyBookingsQueryDto extends createZodDto(listMyBookingsQuerySchema) {}
export class ListVenueBookingsQueryDto extends createZodDto(listVenueBookingsQuerySchema) {}
export class ScanTicketDto extends createZodDto(scanTicketSchema) {}
export class BlockSeatsDto extends createZodDto(blockSeatsSchema) {}
