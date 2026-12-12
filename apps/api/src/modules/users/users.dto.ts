import { adminListUsersQuerySchema, deleteMeSchema, pushTokenSchema, removePushTokenSchema, suspendUserSchema, updateMeSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class UpdateMeDto extends createZodDto(updateMeSchema) {}
export class DeleteMeDto extends createZodDto(deleteMeSchema) {}
export class PushTokenDto extends createZodDto(pushTokenSchema) {}
export class AdminListUsersQueryDto extends createZodDto(adminListUsersQuerySchema) {}
export class SuspendUserDto extends createZodDto(suspendUserSchema) {}
export class RemovePushTokenDto extends createZodDto(removePushTokenSchema) {}
