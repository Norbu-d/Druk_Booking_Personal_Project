import { z } from 'zod';
import { pageQuerySchema } from './pagination';

export const NotificationType = {
  BOOKING_CONFIRMED: 'BOOKING_CONFIRMED',
  REMINDER: 'REMINDER',
  CANCELLATION: 'CANCELLATION',
  PROMOTION: 'PROMOTION',
  NEW_VENUE: 'NEW_VENUE',
  EVENT_TICKETS_OPEN: 'EVENT_TICKETS_OPEN',
  SYSTEM: 'SYSTEM',
} as const;
export type NotificationType = (typeof NotificationType)[keyof typeof NotificationType];
export const notificationTypeSchema = z.enum(Object.values(NotificationType) as [NotificationType, ...NotificationType[]]);

/**
 * Types the user may switch off (no inbox row, no push). Transactional types (booking confirmed, cancellation,
 * system) always go out: the user needs them to use what they paid for.
 */
export const CONFIGURABLE_NOTIFICATION_TYPES = [
  NotificationType.REMINDER,
  NotificationType.PROMOTION,
  NotificationType.NEW_VENUE,
  NotificationType.EVENT_TICKETS_OPEN,
] as const;
export type ConfigurableNotificationType = (typeof CONFIGURABLE_NOTIFICATION_TYPES)[number];
export const configurableNotificationTypeSchema = z.enum(CONFIGURABLE_NOTIFICATION_TYPES);

export const isConfigurableNotificationType = (t: NotificationType): t is ConfigurableNotificationType =>
  (CONFIGURABLE_NOTIFICATION_TYPES as readonly NotificationType[]).includes(t);

/** Deep-link data the app uses to open the right screen, e.g. { screen: 'venue', venueId }. Flat strings only. */
export const notificationDataSchema = z.record(z.string(), z.string());
export type NotificationData = z.infer<typeof notificationDataSchema>;

export const notificationSchema = z.object({
  id: z.uuid(),
  type: notificationTypeSchema,
  title: z.string(),
  body: z.string(),
  data: notificationDataSchema.nullable(),
  isRead: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Notification = z.infer<typeof notificationSchema>;

/** GET /users/me/notifications (newest first). */
export const listNotificationsQuerySchema = pageQuerySchema.extend({ unreadOnly: z.stringbool().default(false) });
export type ListNotificationsQuery = z.infer<typeof listNotificationsQuerySchema>;

/** PATCH /users/me/notifications/read: either specific ids or everything. */
export const markNotificationsReadSchema = z
  .object({ ids: z.array(z.uuid()).min(1).max(100).optional(), all: z.literal(true).optional() })
  .strict()
  .refine((v) => (v.ids ? 1 : 0) + (v.all ? 1 : 0) === 1, 'Provide either ids or all: true');
export type MarkNotificationsReadInput = z.infer<typeof markNotificationsReadSchema>;

export const markNotificationsReadResponseSchema = z.object({ updated: z.number().int() });
export const unreadCountResponseSchema = z.object({ unread: z.number().int() });

export const notificationPreferenceSchema = z.object({ type: configurableNotificationTypeSchema, enabled: z.boolean() });
export type NotificationPreference = z.infer<typeof notificationPreferenceSchema>;

/** PATCH /users/me/notification-preferences: only the types listed change. */
export const updateNotificationPreferencesSchema = z.object({
  preferences: z
    .array(notificationPreferenceSchema)
    .min(1)
    .max(CONFIGURABLE_NOTIFICATION_TYPES.length)
    .refine((list) => new Set(list.map((p) => p.type)).size === list.length, 'Each type may appear once'),
});
export type UpdateNotificationPreferencesInput = z.infer<typeof updateNotificationPreferencesSchema>;
