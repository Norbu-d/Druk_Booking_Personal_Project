import { ErrorCode, Role } from '@druk/shared';
import type { AuthUser } from '../../common/auth/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import type { PrismaService } from '../../prisma/prisma.service';

export interface ManagedVenue {
  id: string;
  timezone: string;
  currency: string;
}

/**
 * The venue a venue-admin route acts on. VenueScopeGuard already matched the route's venueId to the JWT; this adds
 * the state rule: venue admins manage only APPROVED venues (suspended admins keep role and vid, docs gotcha).
 * Super admins may act on any non-deleted venue.
 */
export async function manageableVenue(prisma: PrismaService, venueId: string, auth: AuthUser): Promise<ManagedVenue> {
  const venue = await prisma.venue.findFirst({
    where: { id: venueId, deletedAt: null },
    select: { id: true, status: true, timezone: true, currency: true },
  });
  if (!venue) throw new AppException(404, ErrorCode.VENUE_NOT_FOUND, 'Venue not found');
  if (auth.role !== Role.SUPER_ADMIN && venue.status !== 'APPROVED') {
    throw new AppException(409, ErrorCode.VENUE_INVALID_STATE, 'The venue is not live');
  }
  return venue;
}
