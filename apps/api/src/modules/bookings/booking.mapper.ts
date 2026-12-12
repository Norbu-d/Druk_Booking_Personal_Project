import type { Booking, VenueBooking } from '@druk/shared';
import type { Prisma } from '../../generated/prisma/client';
import { compareSeats } from '../schedules/schedule.mapper';
import { effectiveRefundPolicy } from '../venues/venue.mapper';

export const bookingSelect = {
  id: true,
  venueId: true,
  scheduleId: true,
  totalAmount: true,
  platformFee: true,
  venueAmount: true,
  currency: true,
  bookingStatus: true,
  paymentStatus: true,
  expiresAt: true,
  qrToken: true,
  qrUsedAt: true,
  cancelledAt: true,
  createdAt: true,
  refundPolicy: true,
  payments: { where: { refundAmount: { gt: 0 } }, select: { refundAmount: true, refundedAt: true } },
  venue: { select: { name: true } },
  schedule: { select: { title: true, startTime: true, endTime: true } },
  seats: { select: { seatId: true, price: true, seat: { select: { identifier: true } } } },
} as const;
type BookingRow = Prisma.BookingGetPayload<{ select: typeof bookingSelect }>;

const iso = (d: Date | null) => (d ? d.toISOString() : null);

/** Schedule bookings only (event tickets arrive in Phase 7 with their own shape). */
export function toBooking(b: BookingRow): Booking {
  if (!b.scheduleId || !b.schedule) throw new Error(`booking ${b.id} has no schedule`);
  const ticketVisible = b.bookingStatus === 'CONFIRMED' || b.bookingStatus === 'COMPLETED';
  return {
    id: b.id,
    venueId: b.venueId,
    venueName: b.venue.name,
    scheduleId: b.scheduleId,
    title: b.schedule.title,
    startTime: b.schedule.startTime.toISOString(),
    endTime: b.schedule.endTime.toISOString(),
    seats: b.seats
      .map((s) => ({ seatId: s.seatId, identifier: s.seat.identifier, price: s.price }))
      .sort(compareSeats),
    totalAmount: b.totalAmount,
    platformFee: b.platformFee,
    venueAmount: b.venueAmount,
    currency: b.currency,
    bookingStatus: b.bookingStatus,
    paymentStatus: b.paymentStatus,
    expiresAt: b.bookingStatus === 'PENDING' ? iso(b.expiresAt) : null,
    qrToken: ticketVisible ? b.qrToken : null,
    qrUsedAt: iso(b.qrUsedAt),
    cancelledAt: iso(b.cancelledAt),
    refundPolicy: effectiveRefundPolicy(b.refundPolicy),
    refundAmount: b.payments.reduce((sum, p) => sum + p.refundAmount, 0),
    refundPending: b.payments.some((p) => p.refundedAt === null),
    createdAt: b.createdAt.toISOString(),
  };
}

/** The venue's view: no QR token, no contact details; the customer's name to greet them at the door. */
export const venueBookingSelect = {
  id: true,
  scheduleId: true,
  totalAmount: true,
  venueAmount: true,
  currency: true,
  bookingStatus: true,
  paymentStatus: true,
  qrUsedAt: true,
  createdAt: true,
  user: { select: { fullName: true } },
  payments: { where: { refundAmount: { gt: 0 } }, select: { refundAmount: true } },
  schedule: { select: { title: true, startTime: true } },
  seats: { select: { seatId: true, price: true, seat: { select: { identifier: true } } } },
} as const;
type VenueBookingRow = Prisma.BookingGetPayload<{ select: typeof venueBookingSelect }>;

export function toVenueBooking(b: VenueBookingRow): VenueBooking {
  if (!b.scheduleId || !b.schedule) throw new Error(`booking ${b.id} has no schedule`);
  return {
    id: b.id,
    scheduleId: b.scheduleId,
    title: b.schedule.title,
    startTime: b.schedule.startTime.toISOString(),
    seats: b.seats
      .map((s) => ({ seatId: s.seatId, identifier: s.seat.identifier, price: s.price }))
      .sort(compareSeats)
      .map((s) => s.identifier),
    customerName: b.user.fullName,
    bookingStatus: b.bookingStatus,
    paymentStatus: b.paymentStatus,
    totalAmount: b.totalAmount,
    venueAmount: b.venueAmount,
    refundAmount: b.payments.reduce((sum, p) => sum + p.refundAmount, 0),
    currency: b.currency,
    qrUsedAt: iso(b.qrUsedAt),
    createdAt: b.createdAt.toISOString(),
  };
}
