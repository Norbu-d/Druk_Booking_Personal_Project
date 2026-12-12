import { z } from 'zod';
import { pageQuerySchema } from './pagination';

export const SupportTicketStatus = { OPEN: 'OPEN', IN_PROGRESS: 'IN_PROGRESS', RESOLVED: 'RESOLVED', CLOSED: 'CLOSED' } as const;
export type SupportTicketStatus = (typeof SupportTicketStatus)[keyof typeof SupportTicketStatus];
export const supportTicketStatusSchema = z.enum(Object.values(SupportTicketStatus) as [SupportTicketStatus, ...SupportTicketStatus[]]);

/** POST /support-tickets: a customer's question, optionally about one of their bookings. */
export const createSupportTicketSchema = z.object({
  subject: z.string().trim().min(3).max(160),
  body: z.string().trim().min(10).max(4000),
  bookingId: z.uuid().optional(),
});
export type CreateSupportTicketInput = z.infer<typeof createSupportTicketSchema>;

/** POST /support-tickets/:id/replies and /admin/support-tickets/:id/replies. Support may resolve in the same step. */
export const supportReplySchema = z.object({ body: z.string().trim().min(1).max(4000), resolve: z.boolean().optional() });
export type SupportReplyInput = z.infer<typeof supportReplySchema>;

/** PATCH /admin/support-tickets/:id/status. */
export const supportStatusSchema = z.object({ status: supportTicketStatusSchema });
export type SupportStatusInput = z.infer<typeof supportStatusSchema>;

export const listSupportTicketsQuerySchema = pageQuerySchema;
export type ListSupportTicketsQuery = z.infer<typeof listSupportTicketsQuerySchema>;

/** GET /admin/support-tickets: without status, the active queue (OPEN and IN_PROGRESS), oldest first. */
export const adminListSupportTicketsQuerySchema = pageQuerySchema.extend({ status: supportTicketStatusSchema.optional() });
export type AdminListSupportTicketsQuery = z.infer<typeof adminListSupportTicketsQuerySchema>;

export const supportMessageSchema = z.object({
  id: z.uuid(),
  /** true when written by Druk Booking support; the customer never sees which staff member. */
  fromSupport: z.boolean(),
  body: z.string(),
  createdAt: z.iso.datetime(),
});
export type SupportMessage = z.infer<typeof supportMessageSchema>;

export const supportTicketSchema = z.object({
  id: z.uuid(),
  subject: z.string(),
  status: supportTicketStatusSchema,
  bookingId: z.uuid().nullable(),
  /** The booked show or slot title, when the ticket is about a booking. */
  bookingTitle: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});
export type SupportTicket = z.infer<typeof supportTicketSchema>;

export const supportTicketDetailSchema = supportTicketSchema.extend({ body: z.string(), messages: z.array(supportMessageSchema) });
export type SupportTicketDetail = z.infer<typeof supportTicketDetailSchema>;

const customerSchema = z.object({ id: z.uuid(), fullName: z.string(), email: z.string(), phone: z.string().nullable() });

export const adminSupportTicketSchema = supportTicketSchema.extend({
  customer: customerSchema,
  assignedToName: z.string().nullable(),
  venueName: z.string().nullable(),
});
export type AdminSupportTicket = z.infer<typeof adminSupportTicketSchema>;

export const adminSupportTicketDetailSchema = adminSupportTicketSchema.extend({
  body: z.string(),
  /** Staff names are shown to super admins only. */
  messages: z.array(supportMessageSchema.extend({ authorName: z.string() })),
});
export type AdminSupportTicketDetail = z.infer<typeof adminSupportTicketDetailSchema>;
