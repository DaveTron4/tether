// Money is handled in whole cents so totals never pick up floating-point errors (0.1 + 0.2).
// Postgres DECIMAL values arrive as strings ("15.00"); both forms are accepted.

export const toCents = (value: string | number | null | undefined): number => Math.round(Number(value ?? 0) * 100);

export const fromCents = (cents: number): number => Number((cents / 100).toFixed(2));

export const formatMoney = (cents: number): string => `$${(cents / 100).toFixed(2)}`;

// Parses an amount typed by a user. Returns cents, or null if it isn't a valid amount >= 0.
export const parseAmountCents = (value: unknown): number | null => {
  if (value === null || value === undefined || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || n > 1_000_000) return null;
  return Math.round(n * 100);
};
