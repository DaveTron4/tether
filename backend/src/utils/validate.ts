import { HttpError } from './httpError.js';
import { parseAmountCents } from './money.js';

// Input checks shared by the services. Each one returns the clean value or throws a 400.


export const optionalText = (value: unknown, field: string, max: number): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be text`);
  const trimmed = value.trim();
  if (trimmed.length > max) throw new HttpError(400, `${field} must be at most ${max} characters`);
  return trimmed === '' ? null : trimmed;
};

export const requiredText = (value: unknown, field: string, max: number): string => {
  const text = optionalText(value, field, max);
  if (!text) throw new HttpError(400, `${field} is required`);
  return text;
};

export const optionalDate = (value: unknown, field: string): Date | null => {
  if (value === undefined || value === null || value === '') return null;
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) throw new HttpError(400, `${field} is not a valid date`);
  return date;
};

export const amountOrThrow = (value: unknown, field: string): number => {
  const cents = parseAmountCents(value);
  if (cents === null) throw new HttpError(400, `${field} must be an amount of 0 or more`);
  return cents;
};

/** Amount strictly greater than 0, in cents. */
export const positiveAmountOrThrow = (value: unknown, field: string): number => {
  const cents = parseAmountCents(value);
  if (cents === null || cents === 0) throw new HttpError(400, `${field} must be more than 0`);
  return cents;
};

/** A 'YYYY-MM-DD' date, or null when not given. */
export const optionalDay = (value: unknown, field: string): string | null => {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new HttpError(400, `${field} must be a date like 2026-01-31`);
  }
  return value;
};

/** Optional id from the request: a positive whole number, or null. */
export const optionalId = (value: unknown, field: string): number | null => {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `${field} is not valid`);
  return n;
};
