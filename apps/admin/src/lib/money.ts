/** Prices travel as integer minor units (100 chhertum = Nu 1); people type and read whole currency units. */
const SYMBOL: Record<string, string> = { BTN: 'Nu' };

export function formatMoney(minor: number, currency: string): string {
  const major = minor / 100;
  const amount = Number.isInteger(major) ? major.toLocaleString('en-IN') : major.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${SYMBOL[currency] ?? currency} ${amount}`;
}

/** '300' or '300.50' -> 30050; null when not a non-negative amount with at most 2 decimals. */
export function parseMoney(input: string): number | null {
  const s = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}
