// Small display helpers shared by the screens.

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

/** Today's date in a time zone (the store's), as 'YYYY-MM-DD' */
export const todayIn = (timeZone: string | undefined): string => {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  } catch {
    return new Intl.DateTimeFormat('en-CA').format(new Date());
  }
};

/** "Nov 15" from 'YYYY-MM-DD' (no time zone shift) */
export const shortDate = (day: string | null | undefined): string => {
  if (!day) return '';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

/** "(404) 555-0199" for 10-digit US numbers; anything else as stored */
export const phone = (value: string | null | undefined): string => {
  if (!value) return '';
  const digits = value.replace(/\D/g, '');
  if (digits.length === 10) return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  if (digits.length === 11 && digits.startsWith('1')) return `(${digits.slice(1, 4)}) ${digits.slice(4, 7)}-${digits.slice(7)}`;
  return value;
};
