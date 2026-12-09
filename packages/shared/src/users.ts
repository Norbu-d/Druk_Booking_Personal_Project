import { z } from 'zod';
import { phoneSchema } from './auth';

/** PATCH /users/me. Email and role are not editable here; phone null removes it. */
export const updateMeSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: phoneSchema.nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
export type UpdateMeInput = z.infer<typeof updateMeSchema>;

/** DELETE /users/me: re-enter the password to confirm. */
export const deleteMeSchema = z.object({ password: z.string().min(1).max(128) });
export type DeleteMeInput = z.infer<typeof deleteMeSchema>;

export const PushPlatform = { IOS: 'IOS', ANDROID: 'ANDROID' } as const;
export type PushPlatform = (typeof PushPlatform)[keyof typeof PushPlatform];

/** POST /users/me/push-token: an Expo push token from expo-notifications. */
export const pushTokenSchema = z.object({
  expoToken: z.string().regex(/^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/, 'Invalid Expo push token'),
  platform: z.enum([PushPlatform.IOS, PushPlatform.ANDROID]),
});
export type PushTokenInput = z.infer<typeof pushTokenSchema>;
