import { z } from 'zod';
import { pageQuerySchema } from './pagination';
import { refundPolicySchema } from './refunds';

/** Product rule: a seat or slot is held for 10 minutes while the customer pays (docs/product.md). */
export const SEAT_LOCK_MINUTES = 10;
export const MAX_SEATS_PER_BOOKING = 10;
/** Header required on booking create/confirm/cancel; retries with the same key replay the first answer. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

const enumOf = <T extends Record<string, string>>(o: T) => z.enum(Object.values(o) as [T[keyof T], ...T[keyof T][]]);
const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const money = z.number().int().min(0).max(100_000_000); // minor units (chhertum)
const instant = z.iso.datetime({ offset: true });

export const SeatType = { STANDARD: 'STANDARD', VIP: 'VIP', PREMIUM: 'PREMIUM' } as const;
export type SeatType = (typeof SeatType)[keyof typeof SeatType];
export const seatTypeSchema = enumOf(SeatType);

/** Customer-facing seat state: green, yellow (someone is paying), grey. Derived from bookings, never stored. */
export const SeatState = { AVAILABLE: 'AVAILABLE', LOCKED: 'LOCKED', BOOKED: 'BOOKED' } as const;
export type SeatState = (typeof SeatState)[keyof typeof SeatState];
export const seatStateSchema = enumOf(SeatState);

export const ScheduleStatus = { UPCOMING: 'UPCOMING', ACTIVE: 'ACTIVE', COMPLETED: 'COMPLETED', CANCELLED: 'CANCELLED' } as const;
export type ScheduleStatus = (typeof ScheduleStatus)[keyof typeof ScheduleStatus];
export const scheduleStatusSchema = enumOf(ScheduleStatus);

export const BookingStatus = {
  PENDING: 'PENDING',
  CONFIRMED: 'CONFIRMED',
  CANCELLED: 'CANCELLED',
  EXPIRED: 'EXPIRED',
  COMPLETED: 'COMPLETED',
} as const;
export type BookingStatus = (typeof BookingStatus)[keyof typeof BookingStatus];
export const bookingStatusSchema = enumOf(BookingStatus);

export const PaymentStatus = { PENDING: 'PENDING', SUCCEEDED: 'SUCCEEDED', FAILED: 'FAILED', REFUNDED: 'REFUNDED' } as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];
export const paymentStatusSchema = enumOf(PaymentStatus);

// ───────────── Resources (halls, courts) ─────────────

export const MAX_SEATS_PER_RESOURCE = 1000;

/** One row of a hall: seats are named label + number (A1..A12). */
export const seatRowSchema = z.object({
  label: z.string().regex(/^[A-Z]{1,2}$/, 'Row labels are 1-2 capital letters'),
  seats: z.number().int().min(1).max(60),
  seatType: seatTypeSchema.default(SeatType.STANDARD),
});
export type SeatRow = z.infer<typeof seatRowSchema>;

export const seatLayoutSchema = z
  .object({ rows: z.array(seatRowSchema).min(1).max(52) })
  .refine((l) => new Set(l.rows.map((r) => r.label)).size === l.rows.length, { message: 'Row labels must be unique', path: ['rows'] })
  .refine((l) => l.rows.reduce((n, r) => n + r.seats, 0) <= MAX_SEATS_PER_RESOURCE, {
    message: `At most ${MAX_SEATS_PER_RESOURCE} seats`,
    path: ['rows'],
  });
export type SeatLayout = z.infer<typeof seatLayoutSchema>;

/** POST /venues/:venueId/resources. seatLayout null (default) = booked whole (court, lane, pitch). */
/** Halls and courts per venue: far above any real venue, and keeps the unpaged resource list bounded. */
export const MAX_RESOURCES_PER_VENUE = 50;

export const createResourceSchema = z.object({ name: text(1, 80), seatLayout: seatLayoutSchema.nullable().default(null) });
export type CreateResourceInput = z.infer<typeof createResourceSchema>;

/** The layout is fixed once created (existing schedules copied it); make a new resource for a new layout. */
export const updateResourceSchema = z.object({ name: text(1, 80) });
export type UpdateResourceInput = z.infer<typeof updateResourceSchema>;

export const resourceSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  name: z.string(),
  seatLayout: seatLayoutSchema.nullable(),
  seatCount: z.number().int(),
  createdAt: z.iso.datetime(),
});
export type Resource = z.infer<typeof resourceSchema>;

// ───────────── Schedules (showtimes, slots) ─────────────

const MAX_SCHEDULE_MS = 24 * 60 * 60 * 1000;
const typePrices = z.object({ VIP: money.optional(), PREMIUM: money.optional() }).default({});

/** POST /venues/:venueId/schedules: one showtime or slot. Seats come from the resource layout. */
export const createScheduleSchema = z
  .object({
    resourceId: z.uuid(),
    /** A saved film: its title, synopsis and poster are copied onto the showtime. */
    movieId: z.uuid().optional(),
    /** Required without movieId; ignored with it. */
    title: text(1, 160).optional(),
    description: text(1, 2000).optional(),
    startTime: instant,
    endTime: instant,
    /** Standard seat price (or the whole-unit price), minor units. */
    price: money,
    /** Optional prices for VIP/PREMIUM rows; default to price. */
    seatTypePrices: typePrices,
  })
  .refine((s) => s.movieId !== undefined || s.title !== undefined, { message: 'Give a title or pick a movie', path: ['title'] })
  .refine((s) => Date.parse(s.endTime) > Date.parse(s.startTime), { message: 'endTime must be after startTime', path: ['endTime'] })
  .refine((s) => Date.parse(s.endTime) - Date.parse(s.startTime) <= MAX_SCHEDULE_MS, {
    message: 'A schedule lasts at most 24 hours',
    path: ['endTime'],
  });
export type CreateScheduleInput = z.infer<typeof createScheduleSchema>;

const localDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const localTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24h)');
export const MAX_SLOT_DAYS = 31;
export const MAX_SLOTS_PER_REQUEST = 500;

/** POST /venues/:venueId/schedules/slots: generate court slots for a date range, in the venue's timezone. */
export const createSlotsSchema = z
  .object({
    resourceId: z.uuid(),
    title: text(1, 160),
    fromDate: localDate,
    toDate: localDate,
    dailyStart: localTime,
    dailyEnd: localTime,
    slotMinutes: z.number().int().min(15).max(480),
    price: money,
  })
  .refine((s) => s.toDate >= s.fromDate, { message: 'toDate must not be before fromDate', path: ['toDate'] })
  .refine((s) => (Date.parse(s.toDate) - Date.parse(s.fromDate)) / 86_400_000 < MAX_SLOT_DAYS, {
    message: `At most ${MAX_SLOT_DAYS} days per request`,
    path: ['toDate'],
  })
  .refine((s) => s.dailyEnd > s.dailyStart, { message: 'dailyEnd must be after dailyStart', path: ['dailyEnd'] });
export type CreateSlotsInput = z.infer<typeof createSlotsSchema>;

export const createSlotsResponseSchema = z.object({ created: z.number().int() });
export type CreateSlotsResponse = z.infer<typeof createSlotsResponseSchema>;

/** GET /venues/:venueId/schedules: upcoming, ordered by start time. from defaults to now; window max 31 days. */
export const listSchedulesQuerySchema = pageQuerySchema.extend({
  from: instant.optional(),
  to: instant.optional(),
  resourceId: z.uuid().optional(),
});
export type ListSchedulesQuery = z.infer<typeof listSchedulesQuerySchema>;

export const scheduleSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  resourceId: z.uuid(),
  resourceName: z.string(),
  /** The saved film this showtime screens, if any. */
  movieId: z.uuid().nullable(),
  title: z.string(),
  description: z.string().nullable(),
  posterUrl: z.string().nullable(),
  startTime: z.iso.datetime(),
  endTime: z.iso.datetime(),
  price: z.number().int(),
  currency: z.string(),
  status: scheduleStatusSchema,
  totalCapacity: z.number().int(),
  availableCount: z.number().int(),
});
export type Schedule = z.infer<typeof scheduleSchema>;

export const seatSchema = z.object({
  id: z.uuid(),
  identifier: z.string(),
  seatType: seatTypeSchema,
  price: z.number().int(),
  state: seatStateSchema,
  /** Taken out of sale by the venue (broken seat, house seats): customers see it as BOOKED. */
  blocked: z.boolean(),
});
export type Seat = z.infer<typeof seatSchema>;

/**
 * PATCH /venues/:venueId/schedules/:scheduleId/seats: block or unblock many seats of one upcoming schedule.
 * Partial: seats someone holds or bought are skipped (and listed); already-matching seats are left alone.
 */
export const blockSeatsSchema = z.object({
  seatIds: z
    .array(z.uuid())
    .min(1)
    .max(MAX_SEATS_PER_RESOURCE)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Seats must be unique' }),
  blocked: z.boolean(),
});
export type BlockSeatsInput = z.infer<typeof blockSeatsSchema>;

export const blockSeatsResultSchema = z.object({
  /** Seats whose blocked flag changed. */
  changed: z.number().int(),
  /** Identifiers left as they were because a customer holds or bought them. */
  skipped: z.array(z.string()),
});
export type BlockSeatsResult = z.infer<typeof blockSeatsResultSchema>;

/** GET /schedules/:id: the schedule with its live seat map (poll or subscribe for changes). */
export const scheduleDetailSchema = scheduleSchema.extend({ seats: z.array(seatSchema) });
export type ScheduleDetail = z.infer<typeof scheduleDetailSchema>;

// ───────────── Bookings and tickets ─────────────

/** POST /bookings (Idempotency-Key header required): holds the seats for SEAT_LOCK_MINUTES. */
export const createBookingSchema = z.object({
  scheduleId: z.uuid(),
  seatIds: z
    .array(z.uuid())
    .min(1)
    .max(MAX_SEATS_PER_BOOKING)
    .refine((ids) => new Set(ids).size === ids.length, { message: 'Seats must be unique' }),
});
export type CreateBookingInput = z.infer<typeof createBookingSchema>;

export const listMyBookingsQuerySchema = pageQuerySchema.extend({ status: bookingStatusSchema.optional() });
export type ListMyBookingsQuery = z.infer<typeof listMyBookingsQuerySchema>;

export const bookingSchema = z.object({
  id: z.uuid(),
  venueId: z.uuid(),
  venueName: z.string(),
  scheduleId: z.uuid(),
  title: z.string(),
  startTime: z.iso.datetime(),
  endTime: z.iso.datetime(),
  seats: z.array(z.object({ seatId: z.uuid(), identifier: z.string(), price: z.number().int() })),
  totalAmount: z.number().int(),
  platformFee: z.number().int(),
  venueAmount: z.number().int(),
  currency: z.string(),
  bookingStatus: bookingStatusSchema,
  paymentStatus: paymentStatusSchema,
  /** While PENDING: when the hold ends. */
  expiresAt: z.iso.datetime().nullable(),
  /** Signed ticket for the QR code; only on CONFIRMED bookings. */
  qrToken: z.string().nullable(),
  qrUsedAt: z.iso.datetime().nullable(),
  cancelledAt: z.iso.datetime().nullable(),
  /** The rules accepted at booking time; the app previews refundFor() before cancelling. */
  refundPolicy: refundPolicySchema,
  /** Refund decided for this booking (minor units); refundPending while the provider has not confirmed it. */
  refundAmount: z.number().int(),
  refundPending: z.boolean(),
  createdAt: z.iso.datetime(),
});
export type Booking = z.infer<typeof bookingSchema>;

/**
 * GET /venues/:venueId/bookings: what the venue sees of a booking. The customer's name only (no contact details,
 * never the QR token). Defaults to CONFIRMED, COMPLETED and CANCELLED (live holds and expired ones are noise).
 */
export const listVenueBookingsQuerySchema = pageQuerySchema.extend({
  scheduleId: z.uuid().optional(),
  status: bookingStatusSchema.optional(),
});
export type ListVenueBookingsQuery = z.infer<typeof listVenueBookingsQuerySchema>;

export const venueBookingSchema = z.object({
  id: z.uuid(),
  scheduleId: z.uuid(),
  title: z.string(),
  startTime: z.iso.datetime(),
  seats: z.array(z.string()),
  customerName: z.string(),
  bookingStatus: bookingStatusSchema,
  paymentStatus: paymentStatusSchema,
  totalAmount: z.number().int(),
  venueAmount: z.number().int(),
  refundAmount: z.number().int(),
  currency: z.string(),
  /** When the ticket was scanned at the door. */
  qrUsedAt: z.iso.datetime().nullable(),
  createdAt: z.iso.datetime(),
});
export type VenueBooking = z.infer<typeof venueBookingSchema>;

/** POST /tickets/scan (venue staff): the QR payload as scanned. */
export const scanTicketSchema = z.object({ token: z.string().min(10).max(512) });
export type ScanTicketInput = z.infer<typeof scanTicketSchema>;

export const ticketScanResultSchema = z.object({
  bookingId: z.uuid(),
  title: z.string(),
  startTime: z.iso.datetime(),
  seats: z.array(z.string()),
  customerName: z.string(),
  scannedAt: z.iso.datetime(),
});
export type TicketScanResult = z.infer<typeof ticketScanResultSchema>;

// ───────────── Realtime seat map (Socket.io) ─────────────

/**
 * Seat map updates: connect to namespace /seats (websocket transport), emit `join` {scheduleId} (ack {ok}), then
 * fetch GET /schedules/:id once; afterwards `seats` events carry changes. Disconnect when the screen closes.
 * Courts and general admission poll GET /venues/:venueId/schedules every 10 s instead.
 */
export const SEAT_SOCKET = { namespace: '/seats', join: 'join', leave: 'leave', update: 'seats' } as const;

export const seatSocketJoinSchema = z.object({ scheduleId: z.uuid() });
export type SeatSocketJoin = z.infer<typeof seatSocketJoinSchema>;

export const seatUpdateSchema = z.object({
  scheduleId: z.uuid(),
  seats: z.array(z.object({ seatId: z.uuid(), state: seatStateSchema })),
});
export type SeatUpdate = z.infer<typeof seatUpdateSchema>;
