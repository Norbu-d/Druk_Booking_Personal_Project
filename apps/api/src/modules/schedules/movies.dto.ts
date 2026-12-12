import { createMovieSchema, nowShowingQuerySchema, updateMovieSchema } from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

export class CreateMovieDto extends createZodDto(createMovieSchema) {}
export class UpdateMovieDto extends createZodDto(updateMovieSchema) {}
export class NowShowingQueryDto extends createZodDto(nowShowingQuerySchema) {}
