import { deleteMeSchema, pushTokenSchema, updateMeSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class UpdateMeDto extends createZodDto(updateMeSchema) {}
export class DeleteMeDto extends createZodDto(deleteMeSchema) {}
export class PushTokenDto extends createZodDto(pushTokenSchema) {}
