import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthUser } from '../auth/auth-user';
import { RolesGuard } from './roles.guard';
import { VenueScopeGuard } from './venue-scope.guard';

const VENUE_A = '0190f0b0-0000-7000-8000-00000000000a';
const VENUE_B = '0190f0b0-0000-7000-8000-00000000000b';

function ctx(user: AuthUser | undefined, params: Record<string, string> = {}): ExecutionContext {
  return {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ user, params }) }),
  } as unknown as ExecutionContext;
}

function reflectorReturning(value: unknown): Reflector {
  return { getAllAndOverride: () => value } as unknown as Reflector;
}

describe('VenueScopeGuard', () => {
  const guard = new VenueScopeGuard(reflectorReturning('venueId'));

  it('lets a venue admin access their own venue', () => {
    expect(guard.canActivate(ctx({ userId: 'u', role: 'VENUE_ADMIN', venueId: VENUE_A }, { venueId: VENUE_A }))).toBe(true);
  });

  it("forbids a venue admin from another venue (403)", () => {
    expect(() => guard.canActivate(ctx({ userId: 'u', role: 'VENUE_ADMIN', venueId: VENUE_A }, { venueId: VENUE_B }))).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it('forbids regular users and allows super admins', () => {
    expect(() => guard.canActivate(ctx({ userId: 'u', role: 'USER', venueId: null }, { venueId: VENUE_A }))).toThrow();
    expect(guard.canActivate(ctx({ userId: 'u', role: 'SUPER_ADMIN', venueId: null }, { venueId: VENUE_B }))).toBe(true);
  });

  it('does nothing on routes without @VenueScoped', () => {
    expect(new VenueScopeGuard(reflectorReturning(undefined)).canActivate(ctx(undefined))).toBe(true);
  });
});

describe('RolesGuard', () => {
  it('blocks roles not listed and allows listed ones', () => {
    const guard = new RolesGuard(reflectorReturning(['SUPER_ADMIN']));
    expect(() => guard.canActivate(ctx({ userId: 'u', role: 'VENUE_ADMIN', venueId: VENUE_A }))).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    expect(guard.canActivate(ctx({ userId: 'u', role: 'SUPER_ADMIN', venueId: null }))).toBe(true);
  });
});
