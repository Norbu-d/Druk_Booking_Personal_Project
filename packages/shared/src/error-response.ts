import { z } from 'zod';
import { ErrorCode } from './error-codes';

/** The single error body shape every API error uses: {statusCode, message, errorCode, requestId}. */
export const errorResponseSchema = z.object({
  statusCode: z.number().int().min(400).max(599),
  message: z.string(),
  errorCode: z.enum(Object.values(ErrorCode) as [ErrorCode, ...ErrorCode[]]),
  requestId: z.string(),
  /** Field-level validation issues, present only for VALIDATION_FAILED. */
  details: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
