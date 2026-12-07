// ==========================================
// Monthly bill cycle
// ==========================================
// A carrier account is due on the same day every month (clamped to the month's last day, so "31" means
// the last day of short months). All dates are the store's local dates as 'YYYY-MM-DD' strings.
//
// A payment made after the previous due date counts for the next one. So with a due day of 15:
//   paid Nov 10 → covers Nov 15;  paid Nov 15 → covers Nov 15;  paid Nov 16 → covers Dec 15.

export type BillStatus = 'paid' | 'due_soon' | 'overdue' | 'upcoming' | 'no_due_day';

export interface BillCycleInput {
    dueDay: number | null;
    lastPaidDate: string | null;   // most recent (not voided) payment
    createdDate: string;           // when the account was added
    today: string;
    dueSoonDays: number;
}

export interface BillCycle {
    status: BillStatus;
    next_due_date: string | null;
    days_until_due: number | null;   // 0 = due today
    days_overdue: number | null;     // days since the missed due date
}

const DAY_MS = 24 * 60 * 60 * 1000;

const toUtc = (date: string): number => {
    const [y, m, d] = date.split('-').map(Number);
    return Date.UTC(y!, m! - 1, d!);
};

const fromParts = (year: number, month0: number, day: number): string => {
    const lastDay = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
    const date = new Date(Date.UTC(year, month0, Math.min(day, lastDay)));
    return date.toISOString().slice(0, 10);
};

const daysBetween = (from: string, to: string): number => Math.round((toUtc(to) - toUtc(from)) / DAY_MS);

/** The due date in the month `offset` months away from the month of `date`. */
const dueDateInMonth = (date: string, offset: number, dueDay: number): string => {
    const [y, m] = date.split('-').map(Number);
    return fromParts(y!, m! - 1 + offset, dueDay);
};

/** First due date on or after `today`. */
export const nextDueDate = (today: string, dueDay: number): string => {
    const thisMonth = dueDateInMonth(today, 0, dueDay);
    return thisMonth >= today ? thisMonth : dueDateInMonth(today, 1, dueDay);
};

export const billCycle = ({ dueDay, lastPaidDate, createdDate, today, dueSoonDays }: BillCycleInput): BillCycle => {
    if (!dueDay || dueDay < 1 || dueDay > 31) {
        return { status: 'no_due_day', next_due_date: null, days_until_due: null, days_overdue: null };
    }

    const next = nextDueDate(today, dueDay);
    const previous = dueDateInMonth(next, -1, dueDay);
    const beforePrevious = dueDateInMonth(next, -2, dueDay);
    const daysUntil = daysBetween(today, next);

    const result = (status: BillStatus, daysOverdue: number | null = null): BillCycle =>
        ({ status, next_due_date: next, days_until_due: daysUntil, days_overdue: daysOverdue });

    // Paid since the last due date: this payment covers the next one
    if (lastPaidDate && lastPaidDate > previous) return result('paid');

    // The previous bill was missed: no payment for it, and the account existed before it was due
    const paidPrevious = !!lastPaidDate && lastPaidDate > beforePrevious && lastPaidDate <= previous;
    if (!paidPrevious && createdDate < previous) return result('overdue', daysBetween(previous, today));

    return result(daysUntil <= dueSoonDays ? 'due_soon' : 'upcoming');
};

/** Today's date in a time zone, as 'YYYY-MM-DD'. */
export const localDate = (timeZone: string, at: Date = new Date()): string =>
    new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);

export const isValidTimeZone = (timeZone: unknown): timeZone is string => {
    if (typeof timeZone !== 'string' || !timeZone) return false;
    try {
        new Intl.DateTimeFormat('en-US', { timeZone });
        return true;
    } catch {
        return false;
    }
};
