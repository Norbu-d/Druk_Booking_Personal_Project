import { adminListUsersQuerySchema, deleteMeSchema, pushTokenSchema, suspendUserSchema, updateMeSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class UpdateMeDto extends createZodDto(updateMeSchema) {}
export class DeleteMeDto extends createZodDto(deleteMeSchema) {}
export class PushTokenDto extends createZodDto(pushTokenSchema) {}
export class AdminListUsersQueryDto extends createZodDto(adminListUsersQuerySchema) {}
export class SuspendUserDto extends createZodDto(suspendUserSchema) {}
