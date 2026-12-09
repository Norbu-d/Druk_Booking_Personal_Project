import { pushTokenSchema, updateMeSchema } from './users';

describe('users schemas', () => {
  it('requires at least one field and allows clearing the phone', () => {
    expect(updateMeSchema.safeParse({}).success).toBe(false);
    expect(updateMeSchema.parse({ phone: null })).toEqual({ phone: null });
  });

  it('accepts only Expo push tokens', () => {
    expect(pushTokenSchema.safeParse({ expoToken: 'ExponentPushToken[abcDEF123456]', platform: 'ANDROID' }).success).toBe(true);
    expect(pushTokenSchema.safeParse({ expoToken: 'fcm-token-123', platform: 'ANDROID' }).success).toBe(false);
  });
});
