import {
  emailOnlySchema,
  loginSchema,
  refreshSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

// DTO classes wrap the shared Zod schemas: the global ZodValidationPipe validates bodies with them,
// and Swagger reads them for docs. The schemas themselves live in packages/shared.
export class RegisterDto extends createZodDto(registerSchema) {}
export class LoginDto extends createZodDto(loginSchema) {}
export class RefreshDto extends createZodDto(refreshSchema) {}
export class EmailOnlyDto extends createZodDto(emailOnlySchema) {}
export class VerifyEmailDto extends createZodDto(verifyEmailSchema) {}
export class ResetPasswordDto extends createZodDto(resetPasswordSchema) {}
