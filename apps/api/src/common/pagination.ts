import type { Page } from '@druk/shared';

/** Query take: one extra row tells whether another page exists. */
export const pageTake = (limit: number) => limit + 1;

/** Turns limit+1 rows into a page; the cursor is the last returned item's id. */
export function toPage<T extends { id: string }, R>(rows: T[], limit: number, map: (row: T) => R): Page<R> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  return { items: items.map(map), nextCursor: hasMore ? (items.at(-1)?.id ?? null) : null };
}
