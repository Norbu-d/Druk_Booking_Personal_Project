import { listNotificationsQuerySchema, markNotificationsReadSchema, updateNotificationPreferencesSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class ListNotificationsQueryDto extends createZodDto(listNotificationsQuerySchema) {}
export class MarkNotificationsReadDto extends createZodDto(markNotificationsReadSchema) {}
export class UpdateNotificationPreferencesDto extends createZodDto(updateNotificationPreferencesSchema) {}
