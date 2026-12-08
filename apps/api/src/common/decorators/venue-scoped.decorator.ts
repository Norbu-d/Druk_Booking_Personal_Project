import { SetMetadata } from '@nestjs/common';

export const VENUE_SCOPE_PARAM_KEY = 'venueScopeParam';

/**
 * Marks a route whose route param (default 'venueId') names a venue. VenueScopeGuard then lets through
 * SUPER_ADMIN, or a VENUE_ADMIN whose JWT venueId matches; everyone else gets 403.
 */
export const VenueScoped = (param = 'venueId') => SetMetadata(VENUE_SCOPE_PARAM_KEY, param);
