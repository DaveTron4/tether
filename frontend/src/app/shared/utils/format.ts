// Small display helpers shared by the repair screens.

/** "$129.00" from a number or an API money string ("129.00") */
export const money = (value: string | number | null | undefined): string => {
  const n = Number(value ?? 0);
  const sign = n < 0 ? '-' : '';
  return `${sign}$${Math.abs(n).toFixed(2)}`;
};

/** Value for an <input type="datetime-local"> in the browser's time zone */
export const toDateTimeLocal = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** ISO string from an <input type="datetime-local"> value (or null when empty) */
export const fromDateTimeLocal = (value: string | null | undefined): string | null =>
  value ? new Date(value).toISOString() : null;

/** The server's error message, or a fallback */
export const apiError = (err: { error?: { error?: string; message?: string } } | null | undefined, fallback: string): string =>
  err?.error?.message || err?.error?.error || fallback;

/** True when a promised date has passed and the repair isn't finished */
export const isOverdue = (promisedAt: string | null, status: string): boolean =>
  !!promisedAt && ['Intake', 'In Progress', 'Waiting for Parts'].includes(status) && new Date(promisedAt).getTime() < Date.now();
