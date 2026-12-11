import { Prisma } from '../generated/prisma/client';

/** A unique index (incl. partial unique indexes) rejected the write. */
export const isUniqueViolation = (e: unknown): boolean => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

/**
 * True when the error came from the named constraint (CHECK or EXCLUDE). Prisma has no code for exclusion
 * violations, and the driver adapter nests the Postgres error differently per version, so search the error
 * (message, cause, meta) for the constraint name.
 */
export function isConstraintViolation(e: unknown, constraint: string): boolean {
  const seen = new Set<unknown>();
  const visit = (v: unknown, depth: number): boolean => {
    if (depth > 5 || v === null || v === undefined || seen.has(v)) return false;
    if (typeof v === 'string') return v.includes(constraint);
    if (typeof v !== 'object') return false;
    seen.add(v);
    const o = v as Record<string, unknown>;
    if (typeof o.message === 'string' && o.message.includes(constraint)) return true;
    return Object.keys(o).concat('cause').some((k) => visit(o[k], depth + 1));
  };
  return visit(e, 0);
}
