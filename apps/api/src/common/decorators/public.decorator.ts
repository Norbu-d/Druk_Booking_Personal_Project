import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/** Marks a route as reachable without a JWT. The global auth guard (Phase 2) must honour this; everything else is protected. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
