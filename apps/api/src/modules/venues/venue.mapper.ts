import { type AdminVenue, DEFAULT_REFUND_POLICY, type OwnVenue, type PublicVenue, type RefundPolicy, refundPolicySchema, type VenueDocument } from '@druk/shared';
import type { Prisma } from '../../generated/prisma/client';

/** Explicit selects: commission, owner id and review fields never leak into public responses. */
export const publicVenueSelect = {
  id: true,
  venueType: true,
  name: true,
  description: true,
  location: true,
  city: true,
  country: true,
  timezone: true,
  currency: true,
  phone: true,
  email: true,
  coverImageUrl: true,
  refundPolicy: true,
} as const satisfies Prisma.VenueSelect;

export const venueDocumentSelect = {
  id: true,
  kind: true,
  contentType: true,
  sizeBytes: true,
  createdAt: true,
} as const satisfies Prisma.VenueDocumentSelect;

export const ownVenueSelect = {
  ...publicVenueSelect,
  status: true,
  submittedAt: true,
  rejectionReason: true,
  approvedAt: true,
  commissionRateBps: true,
  createdAt: true,
  documents: { select: venueDocumentSelect, orderBy: { id: 'asc' } },
} as const satisfies Prisma.VenueSelect;

export const adminVenueSelect = {
  ...ownVenueSelect,
  admin: { select: { id: true, fullName: true, email: true } },
} as const satisfies Prisma.VenueSelect;

type PublicRow = Prisma.VenueGetPayload<{ select: typeof publicVenueSelect }>;
type DocumentRow = Prisma.VenueDocumentGetPayload<{ select: typeof venueDocumentSelect }>;
type OwnRow = Prisma.VenueGetPayload<{ select: typeof ownVenueSelect }>;
type AdminRow = Prisma.VenueGetPayload<{ select: typeof adminVenueSelect }>;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

export function toPublicVenue(v: PublicRow): PublicVenue {
  return {
    id: v.id,
    venueType: v.venueType,
    name: v.name,
    description: v.description,
    location: v.location,
    city: v.city,
    country: v.country,
    timezone: v.timezone,
    currency: v.currency,
    phone: v.phone,
    email: v.email,
    coverImageUrl: v.coverImageUrl,
    refundPolicy: effectiveRefundPolicy(v.refundPolicy),
  };
}

/** A stored policy (venue or booking snapshot), or the default when unset or unreadable. */
export function effectiveRefundPolicy(stored: Prisma.JsonValue | null): RefundPolicy {
  const parsed = refundPolicySchema.safeParse(stored);
  return parsed.success ? parsed.data : DEFAULT_REFUND_POLICY;
}

export function toVenueDocument(d: DocumentRow): VenueDocument {
  return { id: d.id, kind: d.kind, contentType: d.contentType, sizeBytes: d.sizeBytes, createdAt: d.createdAt.toISOString() };
}

export function toOwnVenue(v: OwnRow): OwnVenue {
  return {
    ...toPublicVenue(v),
    status: v.status,
    submittedAt: iso(v.submittedAt),
    rejectionReason: v.rejectionReason,
    approvedAt: iso(v.approvedAt),
    commissionRateBps: v.commissionRateBps,
    documents: v.documents.map(toVenueDocument),
    createdAt: v.createdAt.toISOString(),
  };
}

export function toAdminVenue(v: AdminRow): AdminVenue {
  return { ...toOwnVenue(v), owner: { id: v.admin.id, fullName: v.admin.fullName, email: v.admin.email } };
}

/** Draft (never submitted) or rejected: the owner may still edit details and documents. */
export function isOwnerEditable(v: { status: string; submittedAt: Date | null }): boolean {
  return (v.status === 'PENDING' && v.submittedAt === null) || v.status === 'REJECTED';
}

/** The same rule as a Prisma filter, for atomic conditional updates. */
export const ownerEditableWhere = {
  OR: [{ status: 'PENDING', submittedAt: null }, { status: 'REJECTED' }],
} as const satisfies Prisma.VenueWhereInput;
