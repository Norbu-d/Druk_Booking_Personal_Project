import {
  acceptedResponseSchema,
  adminVenueSchema,
  authTokensSchema,
  documentUploadUrlResponseSchema,
  documentUrlResponseSchema,
  errorResponseSchema,
  healthResponseSchema,
  markNotificationsReadResponseSchema,
  notificationPreferenceSchema,
  notificationSchema,
  ownVenueSchema,
  pageSchema,
  publicUserSchema,
  publicVenueSchema,
  unreadCountResponseSchema,
  venueDocumentSchema,
} from '@druk/shared';
import { createZodDto } from 'nestjs-zod';

/**
 * Response DTOs for @ZodResponse: one schema drives the OpenAPI docs, the compile-time return type, and run-time
 * output validation (ZodSerializerInterceptor strips any field not in the schema, so internals cannot leak).
 * All in one file because the class name becomes the OpenAPI schema name and must be unique.
 */
export class HealthResponseDto extends createZodDto(healthResponseSchema) {}
export class AcceptedResponseDto extends createZodDto(acceptedResponseSchema) {}
export class AuthTokensDto extends createZodDto(authTokensSchema) {}
export class PublicUserDto extends createZodDto(publicUserSchema) {}

export class PublicVenueDto extends createZodDto(publicVenueSchema) {}
export class PublicVenuePageDto extends createZodDto(pageSchema(publicVenueSchema)) {}
export class OwnVenueDto extends createZodDto(ownVenueSchema) {}
export class AdminVenueDto extends createZodDto(adminVenueSchema) {}
export class AdminVenuePageDto extends createZodDto(pageSchema(adminVenueSchema)) {}
export class VenueDocumentDto extends createZodDto(venueDocumentSchema) {}
export class DocumentUploadUrlResponseDto extends createZodDto(documentUploadUrlResponseSchema) {}
export class DocumentUrlResponseDto extends createZodDto(documentUrlResponseSchema) {}

export class NotificationPageDto extends createZodDto(pageSchema(notificationSchema)) {}
export class UnreadCountDto extends createZodDto(unreadCountResponseSchema) {}
export class MarkNotificationsReadResponseDto extends createZodDto(markNotificationsReadResponseSchema) {}
export class NotificationPreferenceDto extends createZodDto(notificationPreferenceSchema) {}

/** Body of every error (4xx/5xx). Documented as each operation's default response. */
export class ErrorResponseDto extends createZodDto(errorResponseSchema) {}
