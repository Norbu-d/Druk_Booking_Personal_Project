import { z } from 'zod';

/** "Cancel at least hoursBefore hours before the start and get percent back." */
export const refundRuleSchema = z.object({
  hoursBefore: z.number().int().min(0).max(720),
  percent: z.number().int().min(0).max(100),
});
export type RefundRule = z.infer<typeof refundRuleSchema>;

/** A venue's refund policy: 1-6 rules, strictly fewer hours each (e.g. 24 h 100%, 2 h 50%; later = nothing). */
export const refundPolicySchema = z
  .array(refundRuleSchema)
  .min(1)
  .max(6)
  .refine((rules) => rules.every((r, i) => i === 0 || r.hoursBefore < rules[i - 1]!.hoursBefore), {
    message: 'List rules from the most hours before the start to the fewest, without repeats',
  });
export type RefundPolicy = z.infer<typeof refundPolicySchema>;

/** Used when a venue has not set its own (docs/product.md example). */
export const DEFAULT_REFUND_POLICY: RefundPolicy = [
  { hoursBefore: 24, percent: 100 },
  { hoursBefore: 2, percent: 50 },
];

/**
 * Refund for cancelling msBeforeStart before the start: the first rule whose hours are met, rounded down to a
 * whole minor unit; nothing once no rule applies or the start has passed. Shared so the app can show it first.
 */
export function refundFor(policy: RefundPolicy, total: number, msBeforeStart: number): number {
  if (msBeforeStart <= 0) return 0;
  const hours = msBeforeStart / 3_600_000;
  const rule = policy.find((r) => hours >= r.hoursBefore);
  return rule ? Math.floor((total * rule.percent) / 100) : 0;
}
