/** BullMQ queue names. One place so producers and processors cannot drift. */
export const QUEUE = {
  MAIL: 'mail',
  PUSH: 'push',
  BOOKINGS: 'bookings',
  PAYMENTS: 'payments',
} as const;
