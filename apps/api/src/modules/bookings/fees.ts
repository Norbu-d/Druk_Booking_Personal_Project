/**
 * Splits a booking total (integer minor units) into platform fee and venue amount. The fee is the commission
 * (basis points) rounded half up to a whole minor unit; the venue gets the rest, so the parts always add up.
 */
export function splitAmount(total: number, commissionBps: number): { platformFee: number; venueAmount: number } {
  if (!Number.isInteger(total) || total < 0) throw new RangeError('total must be a non-negative integer');
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10_000) throw new RangeError('commissionBps must be 0..10000');
  const platformFee = Math.floor((total * commissionBps + 5_000) / 10_000);
  return { platformFee, venueAmount: total - platformFee };
}
