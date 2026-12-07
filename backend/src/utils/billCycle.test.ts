import { test } from 'node:test';
import assert from 'node:assert/strict';
import { billCycle, nextDueDate, localDate, isValidTimeZone } from './billCycle.js';

const base = { createdDate: '2026-01-01', dueSoonDays: 3 };

test('next due date clamps to the end of short months', () => {
    assert.equal(nextDueDate('2026-02-10', 31), '2026-02-28');
    assert.equal(nextDueDate('2026-02-28', 31), '2026-02-28');
    assert.equal(nextDueDate('2026-03-01', 31), '2026-03-31');
    assert.equal(nextDueDate('2026-12-16', 15), '2027-01-15');
});

test('a payment before the due date covers it', () => {
    const c = billCycle({ ...base, dueDay: 15, lastPaidDate: '2026-11-10', today: '2026-11-12' });
    assert.equal(c.status, 'paid');
    assert.equal(c.next_due_date, '2026-11-15');
});

test('a payment on the due date covers that bill, not the next one', () => {
    const onDay = billCycle({ ...base, dueDay: 15, lastPaidDate: '2026-11-15', today: '2026-11-15' });
    assert.equal(onDay.status, 'paid');
    const after = billCycle({ ...base, dueDay: 15, lastPaidDate: '2026-11-15', today: '2026-11-16' });
    assert.equal(after.status, 'upcoming');
    assert.equal(after.next_due_date, '2026-12-15');
});

test('due soon within the store window, including the due date itself', () => {
    const paidLastMonth = '2026-10-12'; // covered the Oct 15 bill
    assert.equal(billCycle({ ...base, dueDay: 15, lastPaidDate: paidLastMonth, today: '2026-11-12' }).status, 'due_soon');
    assert.equal(billCycle({ ...base, dueDay: 15, lastPaidDate: paidLastMonth, today: '2026-11-15' }).days_until_due, 0);
    assert.equal(billCycle({ ...base, dueDay: 15, lastPaidDate: paidLastMonth, today: '2026-11-11' }).status, 'upcoming');
});

test('a missed due date is overdue until paid', () => {
    const c = billCycle({ ...base, dueDay: 15, lastPaidDate: '2026-10-01', today: '2026-11-20' });
    assert.equal(c.status, 'overdue');
    assert.equal(c.days_overdue, 5);
    const paidLate = billCycle({ ...base, dueDay: 15, lastPaidDate: '2026-11-20', today: '2026-11-21' });
    assert.equal(paidLate.status, 'paid');
    assert.equal(paidLate.next_due_date, '2026-12-15');
});

test('a new account is not overdue for a bill from before it was added', () => {
    const c = billCycle({ dueDay: 5, lastPaidDate: null, createdDate: '2026-11-20', today: '2026-11-20', dueSoonDays: 3 });
    assert.equal(c.status, 'upcoming');
    assert.equal(billCycle({ dueDay: 5, lastPaidDate: null, createdDate: '2026-09-01', today: '2026-11-20', dueSoonDays: 3 }).status, 'overdue');
});

test('accounts without a due day have no status', () => {
    assert.equal(billCycle({ ...base, dueDay: null, lastPaidDate: null, today: '2026-11-20' }).status, 'no_due_day');
});

test('local date follows the store time zone', () => {
    const at = new Date('2026-11-20T03:00:00Z');
    assert.equal(localDate('America/New_York', at), '2026-11-19');
    assert.equal(localDate('UTC', at), '2026-11-20');
    assert.equal(isValidTimeZone('America/Chicago'), true);
    assert.equal(isValidTimeZone('Mars/Base'), false);
});
