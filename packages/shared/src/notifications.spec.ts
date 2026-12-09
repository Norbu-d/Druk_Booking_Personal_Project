import {
  isConfigurableNotificationType,
  listNotificationsQuerySchema,
  markNotificationsReadSchema,
  updateNotificationPreferencesSchema,
} from './notifications';

const id = '019ae2b4-7c1a-7000-8000-000000000001';

describe('notification schemas', () => {
  it('mark-read takes ids or all, not both or neither', () => {
    expect(markNotificationsReadSchema.safeParse({ ids: [id] }).success).toBe(true);
    expect(markNotificationsReadSchema.safeParse({ all: true }).success).toBe(true);
    expect(markNotificationsReadSchema.safeParse({ ids: [id], all: true }).success).toBe(false);
    expect(markNotificationsReadSchema.safeParse({}).success).toBe(false);
    expect(markNotificationsReadSchema.safeParse({ ids: [] }).success).toBe(false);
  });

  it('transactional types cannot be switched off', () => {
    expect(isConfigurableNotificationType('PROMOTION')).toBe(true);
    expect(isConfigurableNotificationType('BOOKING_CONFIRMED')).toBe(false);
    expect(updateNotificationPreferencesSchema.safeParse({ preferences: [{ type: 'SYSTEM', enabled: false }] }).success).toBe(false);
  });

  it('rejects duplicate types in one update', () => {
    const dup = { preferences: [{ type: 'PROMOTION', enabled: false }, { type: 'PROMOTION', enabled: true }] };
    expect(updateNotificationPreferencesSchema.safeParse(dup).success).toBe(false);
  });

  it('parses unreadOnly from the query string', () => {
    expect(listNotificationsQuerySchema.parse({ unreadOnly: 'true' }).unreadOnly).toBe(true);
    expect(listNotificationsQuerySchema.parse({}).unreadOnly).toBe(false);
  });
});
