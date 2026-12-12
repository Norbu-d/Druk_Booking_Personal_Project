import {
  adminListSupportTicketsQuerySchema,
  createSupportTicketSchema,
  listSupportTicketsQuerySchema,
  supportReplySchema,
  supportStatusSchema,
} from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class CreateSupportTicketDto extends createZodDto(createSupportTicketSchema) {}
export class SupportReplyDto extends createZodDto(supportReplySchema) {}
export class SupportStatusDto extends createZodDto(supportStatusSchema) {}
export class ListSupportTicketsQueryDto extends createZodDto(listSupportTicketsQuerySchema) {}
export class AdminListSupportTicketsQueryDto extends createZodDto(adminListSupportTicketsQuerySchema) {}
