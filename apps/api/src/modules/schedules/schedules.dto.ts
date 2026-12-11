import { createResourceSchema, createScheduleSchema, createSlotsSchema, listSchedulesQuerySchema, updateResourceSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class CreateResourceDto extends createZodDto(createResourceSchema) {}
export class UpdateResourceDto extends createZodDto(updateResourceSchema) {}
export class CreateScheduleDto extends createZodDto(createScheduleSchema) {}
export class CreateSlotsDto extends createZodDto(createSlotsSchema) {}
export class ListSchedulesQueryDto extends createZodDto(listSchedulesQuerySchema) {}
