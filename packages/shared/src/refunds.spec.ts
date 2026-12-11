import { DEFAULT_REFUND_POLICY, refundFor, refundPolicySchema } from './refunds';

const H = 3_600_000;

describe('refunds', () => {
  it('applies the first rule whose hours are met', () => {
    expect(refundFor(DEFAULT_REFUND_POLICY, 30_000, 48 * H)).toBe(30_000);
    expect(refundFor(DEFAULT_REFUND_POLICY, 30_000, 24 * H)).toBe(30_000);
    expect(refundFor(DEFAULT_REFUND_POLICY, 30_000, 5 * H)).toBe(15_000);
    expect(refundFor(DEFAULT_REFUND_POLICY, 30_001, 5 * H)).toBe(15_000); // rounded down
    expect(refundFor(DEFAULT_REFUND_POLICY, 30_000, H)).toBe(0);
    expect(refundFor(DEFAULT_REFUND_POLICY, 30_000, -H)).toBe(0);
    expect(refundFor([{ hoursBefore: 0, percent: 100 }], 500, 1)).toBe(500);
  });

  it('accepts only ordered, bounded policies', () => {
    expect(refundPolicySchema.safeParse(DEFAULT_REFUND_POLICY).success).toBe(true);
    expect(refundPolicySchema.safeParse([{ hoursBefore: 2, percent: 50 }, { hoursBefore: 24, percent: 100 }]).success).toBe(false);
    expect(refundPolicySchema.safeParse([{ hoursBefore: 2, percent: 50 }, { hoursBefore: 2, percent: 10 }]).success).toBe(false);
    expect(refundPolicySchema.safeParse([{ hoursBefore: 2, percent: 101 }]).success).toBe(false);
    expect(refundPolicySchema.safeParse([]).success).toBe(false);
  });
});
