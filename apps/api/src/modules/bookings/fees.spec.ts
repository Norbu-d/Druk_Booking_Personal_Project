import { splitAmount } from './fees';

describe('splitAmount', () => {
  it('takes 8% and gives the venue the rest', () => {
    expect(splitAmount(50_000, 800)).toEqual({ platformFee: 4_000, venueAmount: 46_000 });
  });

  it('rounds the fee half up and always adds up', () => {
    expect(splitAmount(1_250, 800)).toEqual({ platformFee: 100, venueAmount: 1_150 }); // 100.0
    expect(splitAmount(1_256, 800)).toEqual({ platformFee: 100, venueAmount: 1_156 }); // 100.48
    expect(splitAmount(1_257, 800)).toEqual({ platformFee: 101, venueAmount: 1_156 }); // 100.56
    for (const total of [0, 1, 7, 99, 12_345, 9_999_999]) {
      const { platformFee, venueAmount } = splitAmount(total, 800);
      expect(platformFee + venueAmount).toBe(total);
    }
  });

  it('handles 0% and 100% and rejects bad input', () => {
    expect(splitAmount(1_000, 0)).toEqual({ platformFee: 0, venueAmount: 1_000 });
    expect(splitAmount(1_000, 10_000)).toEqual({ platformFee: 1_000, venueAmount: 0 });
    expect(() => splitAmount(10.5, 800)).toThrow(RangeError);
    expect(() => splitAmount(100, 10_001)).toThrow(RangeError);
  });
});
