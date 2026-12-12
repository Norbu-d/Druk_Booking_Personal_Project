import {
  movieDetailSchema,
  movieSchema,
  nowShowingSchema,
  blockSeatsResultSchema,
  paymentMethodsSchema,
  adminSupportTicketDetailSchema,
  adminSupportTicketSchema,
  supportTicketDetailSchema,
  supportTicketSchema,
  adminUserSchema,
  acceptedResponseSchema,
  bookingSchema,
  createSlotsResponseSchema,
  resourceSchema,
  scheduleDetailSchema,
  scheduleSchema,
  ticketScanResultSchema,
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
  paymentSchema,
  payoutSchema,
  paymentMismatchSchema,
  subscriptionRecordSchema,
  venueSubscriptionDetailSchema,
  venueSubscriptionSchema,
  venueBookingSchema,
  revenueReportSchema,
  publicUserSchema,
  publicVenueSchema,
  unreadCountResponseSchema,
  venueDocumentSchema,
  webhookAckSchema,
} from '@druk/shared';
import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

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
export class AdminUserDto extends createZodDto(adminUserSchema) {}
export class AdminUserPageDto extends createZodDto(pageSchema(adminUserSchema)) {}
export class VenueDocumentDto extends createZodDto(venueDocumentSchema) {}
export class DocumentUploadUrlResponseDto extends createZodDto(documentUploadUrlResponseSchema) {}
export class DocumentUrlResponseDto extends createZodDto(documentUrlResponseSchema) {}

export class NotificationPageDto extends createZodDto(pageSchema(notificationSchema)) {}
export class UnreadCountDto extends createZodDto(unreadCountResponseSchema) {}
export class MarkNotificationsReadResponseDto extends createZodDto(markNotificationsReadResponseSchema) {}
export class NotificationPreferenceDto extends createZodDto(notificationPreferenceSchema) {}

/** Body of every error (4xx/5xx). Documented as each operation's default response. */
export class ResourceDto extends createZodDto(resourceSchema) {}
export class ResourceListDto extends createZodDto(z.object({ items: z.array(resourceSchema) })) {}
export class ScheduleDto extends createZodDto(scheduleSchema) {}
export class SchedulePageDto extends createZodDto(pageSchema(scheduleSchema)) {}
export class ScheduleDetailDto extends createZodDto(scheduleDetailSchema) {}
export class CreateSlotsResponseDto extends createZodDto(createSlotsResponseSchema) {}
export class BookingDto extends createZodDto(bookingSchema) {}
export class BookingPageDto extends createZodDto(pageSchema(bookingSchema)) {}
export class VenueBookingPageDto extends createZodDto(pageSchema(venueBookingSchema)) {}
export class PaymentDto extends createZodDto(paymentSchema) {}
export class PaymentMethodsDto extends createZodDto(paymentMethodsSchema) {}
export class WebhookAckDto extends createZodDto(webhookAckSchema) {}
export class RevenueReportDto extends createZodDto(revenueReportSchema) {}
export class PayoutDto extends createZodDto(payoutSchema) {}
export class PayoutPageDto extends createZodDto(pageSchema(payoutSchema)) {}
export class PaymentMismatchPageDto extends createZodDto(pageSchema(paymentMismatchSchema)) {}
export class SubscriptionRecordDto extends createZodDto(subscriptionRecordSchema) {}
export class VenueSubscriptionDetailDto extends createZodDto(venueSubscriptionDetailSchema) {}
export class VenueSubscriptionPageDto extends createZodDto(pageSchema(venueSubscriptionSchema)) {}
export class TicketScanResultDto extends createZodDto(ticketScanResultSchema) {}

export class ErrorResponseDto extends createZodDto(errorResponseSchema) {}
export class SupportTicketDetailDto extends createZodDto(supportTicketDetailSchema) {}
export class SupportTicketPageDto extends createZodDto(pageSchema(supportTicketSchema)) {}
export class AdminSupportTicketDetailDto extends createZodDto(adminSupportTicketDetailSchema) {}
export class AdminSupportTicketPageDto extends createZodDto(pageSchema(adminSupportTicketSchema)) {}
export class BlockSeatsResultDto extends createZodDto(blockSeatsResultSchema) {}
export class MovieDto extends createZodDto(movieSchema) {}
export class MovieListDto extends createZodDto(z.object({ items: z.array(movieSchema) })) {}
export class NowShowingListDto extends createZodDto(z.object({ items: z.array(nowShowingSchema) })) {}
export class MovieDetailDto extends createZodDto(movieDetailSchema) {}
