import { z } from 'zod';
import { emailSchema, phoneSchema } from './auth';
import { pageQuerySchema } from './pagination';
import { refundPolicySchema } from './refunds';

export const VenueType = {
  CINEMA: 'CINEMA',
  FOOTBALL: 'FOOTBALL',
  FUTSAL: 'FUTSAL',
  BASKETBALL: 'BASKETBALL',
  ARCHERY: 'ARCHERY',
  EVENT: 'EVENT',
  HOTEL: 'HOTEL',
} as const;
export type VenueType = (typeof VenueType)[keyof typeof VenueType];
export const venueTypeSchema = z.enum(Object.values(VenueType) as [VenueType, ...VenueType[]]);

/** PENDING with submittedAt null is a draft the owner is still editing. */
export const VenueStatus = { PENDING: 'PENDING', APPROVED: 'APPROVED', REJECTED: 'REJECTED', SUSPENDED: 'SUSPENDED' } as const;
export type VenueStatus = (typeof VenueStatus)[keyof typeof VenueStatus];
export const venueStatusSchema = z.enum(Object.values(VenueStatus) as [VenueStatus, ...VenueStatus[]]);

export const VenueDocumentKind = { BUSINESS_LICENSE: 'BUSINESS_LICENSE', OWNER_ID: 'OWNER_ID', PHOTO: 'PHOTO' } as const;
export type VenueDocumentKind = (typeof VenueDocumentKind)[keyof typeof VenueDocumentKind];
export const venueDocumentKindSchema = z.enum(Object.values(VenueDocumentKind) as [VenueDocumentKind, ...VenueDocumentKind[]]);

/** Documents a venue must have before it can be submitted for review. */
export const REQUIRED_VENUE_DOCUMENTS: readonly VenueDocumentKind[] = [VenueDocumentKind.BUSINESS_LICENSE, VenueDocumentKind.OWNER_ID];

/** Uploads are images only (docs/security.md): photograph or scan the license and ID. */
export const UPLOAD_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type UploadContentType = (typeof UPLOAD_CONTENT_TYPES)[number];
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_VENUE_DOCUMENTS = 12;

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

/** POST /venues: the signed-in user registers the venue they own. Country, timezone, currency default to Bhutan. */
export const registerVenueSchema = z.object({
  venueType: venueTypeSchema,
  name: text(2, 120),
  description: text(1, 2000).optional(),
  location: text(3, 255),
  city: text(2, 80),
  phone: phoneSchema,
  email: emailSchema,
});
export type RegisterVenueInput = z.infer<typeof registerVenueSchema>;

const atLeastOne = (v: object) => Object.keys(v).length > 0;

/** PATCH /venues/mine: any registration field, while the venue is a draft or was rejected. */
export const updateMyVenueSchema = registerVenueSchema
  .extend({ description: text(1, 2000).nullable() })
  .partial()
  .refine(atLeastOne, 'Provide at least one field to update');
export type UpdateMyVenueInput = z.infer<typeof updateMyVenueSchema>;

/**
 * PATCH /venues/:id (approved venue, its admin): contact details and refund policy (applies to new bookings only).
 * Name, type and city changes go through support.
 */
export const updateVenueSchema = z
  .object({ description: text(1, 2000).nullable(), phone: phoneSchema, email: emailSchema, refundPolicy: refundPolicySchema })
  .partial()
  .refine(atLeastOne, 'Provide at least one field to update');
export type UpdateVenueInput = z.infer<typeof updateVenueSchema>;

/** POST /venues/mine/documents/upload-url: the exact type and size are signed into the upload URL. */
export const documentUploadUrlSchema = z.object({
  kind: venueDocumentKindSchema,
  contentType: z.enum(UPLOAD_CONTENT_TYPES),
  sizeBytes: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
});
export type DocumentUploadUrlInput = z.infer<typeof documentUploadUrlSchema>;

export const documentUploadUrlResponseSchema = z.object({
  key: z.string(),
  uploadUrl: z.url(),
  /** Send these headers with the PUT, unchanged. */
  headers: z.record(z.string(), z.string()),
  expiresAt: z.iso.datetime(),
});
export type DocumentUploadUrlResponse = z.infer<typeof documentUploadUrlResponseSchema>;

/** POST /venues/mine/documents: confirm an upload finished. The API checks the stored file before recording it. */
export const confirmDocumentSchema = z.object({ kind: venueDocumentKindSchema, key: z.string().min(1).max(200) });
export type ConfirmDocumentInput = z.infer<typeof confirmDocumentSchema>;

/** Reject and suspend need a reason; it is emailed to the owner. */
export const venueReasonSchema = z.object({ reason: text(5, 500) });
export type VenueReasonInput = z.infer<typeof venueReasonSchema>;

export const listVenuesQuerySchema = pageQuerySchema.extend({ type: venueTypeSchema.optional(), city: text(2, 80).optional() });
export type ListVenuesQuery = z.infer<typeof listVenuesQuerySchema>;

/** Super admin list. status PENDING lists only venues submitted for review. */
export const adminListVenuesQuerySchema = pageQuerySchema.extend({ status: venueStatusSchema.default(VenueStatus.PENDING) });
export type AdminListVenuesQuery = z.infer<typeof adminListVenuesQuerySchema>;

export const venueDocumentSchema = z.object({
  id: z.uuid(),
  kind: venueDocumentKindSchema,
  contentType: z.string(),
  sizeBytes: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type VenueDocument = z.infer<typeof venueDocumentSchema>;

/** What anyone may see about a live venue. */
export const publicVenueSchema = z.object({
  id: z.uuid(),
  venueType: venueTypeSchema,
  name: z.string(),
  description: z.string().nullable(),
  location: z.string(),
  city: z.string(),
  country: z.string(),
  timezone: z.string(),
  currency: z.string(),
  phone: z.string(),
  email: z.string(),
  coverImageUrl: z.string().nullable(),
  /** Effective policy (the default when the venue has not set one); shown before booking. */
  refundPolicy: refundPolicySchema,
});
export type PublicVenue = z.infer<typeof publicVenueSchema>;

/** The owner's view (GET /venues/mine): registration status and documents. */
export const ownVenueSchema = publicVenueSchema.extend({
  status: venueStatusSchema,
  submittedAt: z.iso.datetime().nullable(),
  rejectionReason: z.string().nullable(),
  approvedAt: z.iso.datetime().nullable(),
  commissionRateBps: z.number().int(),
  documents: z.array(venueDocumentSchema),
  createdAt: z.iso.datetime(),
});
export type OwnVenue = z.infer<typeof ownVenueSchema>;

/** Super admin view: the owner's account too. */
export const adminVenueSchema = ownVenueSchema.extend({
  owner: z.object({ id: z.uuid(), fullName: z.string(), email: z.string() }),
});
export type AdminVenue = z.infer<typeof adminVenueSchema>;

export const documentUrlResponseSchema = z.object({ url: z.url(), expiresAt: z.iso.datetime() });
export type DocumentUrlResponse = z.infer<typeof documentUrlResponseSchema>;
