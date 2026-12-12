import { z } from 'zod';
import { phoneSchema, roleSchema } from './auth';
import { pageQuerySchema } from './pagination';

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

/** DELETE /users/me/push-token: the device stops getting this account's pushes (sent on sign-out). */
export const removePushTokenSchema = pushTokenSchema.pick({ expoToken: true });
export type RemovePushTokenInput = z.infer<typeof removePushTokenSchema>;

// ───────────── Super admin: users ─────────────

/** GET /admin/users: newest first; q matches name, email or phone (at least 2 characters). */
export const adminListUsersQuerySchema = pageQuerySchema.extend({
  q: z.string().trim().min(2).max(120).optional(),
  role: roleSchema.optional(),
});
export type AdminListUsersQuery = z.infer<typeof adminListUsersQuerySchema>;

export const adminUserSchema = z.object({
  id: z.uuid(),
  fullName: z.string(),
  email: z.string(),
  phone: z.string().nullable(),
  role: roleSchema,
  isVerified: z.boolean(),
  /** Set while the account is suspended: no sign-in, no token refresh. */
  suspendedAt: z.iso.datetime().nullable(),
  /** The venue a venue admin runs (or applied for). */
  venueName: z.string().nullable(),
  createdAt: z.iso.datetime(),
});
export type AdminUser = z.infer<typeof adminUserSchema>;

/** POST /admin/users/:id/suspend: the reason is audited, never shown to other users. */
export const suspendUserSchema = z.object({ reason: z.string().trim().min(5).max(500) });
export type SuspendUserInput = z.infer<typeof suspendUserSchema>;
