import { logError } from '../config/errorReporting.js';
import { pool } from '../config/database.js';
import { runAll } from './reminder.service.js';

// Runs the reminders every few minutes inside the API server, so there's nothing extra to deploy.
//   REMINDERS_SCHEDULER=off            don't run here (e.g. run `npm run reminders:run` from a cron job instead)
//   REMINDER_INTERVAL_MINUTES=5        how often to check
// With more than one server, a Postgres advisory lock lets only one of them run at a time
// (and the notifications table stops duplicates anyway).

const LOCK_ID = 7_310_906;   // any fixed number, the same on every server
let running = false;

export const runRemindersOnce = async () => {
    if (running) return null;
    running = true;
    const db = await pool.connect();
    try {
        const lock = await db.query('SELECT pg_try_advisory_lock($1) AS locked', [LOCK_ID]);
        if (!lock.rows[0].locked) return null;
        try {
            const totals = await runAll();
            if (totals.sent || totals.failed) {
                console.log(`📧 Reminders: ${totals.sent} sent, ${totals.failed} failed (${totals.stores} stores)`);
            }
            return totals;
        } finally {
            await db.query('SELECT pg_advisory_unlock($1)', [LOCK_ID]);
        }
    } catch (err) {
        logError('Reminder run failed:', err, { source: 'scheduler' });
        return null;
    } finally {
        db.release();
        running = false;
    }
};

export const startReminderScheduler = () => {
    if (process.env.REMINDERS_SCHEDULER === 'off') return;
    const minutes = Math.max(1, Number(process.env.REMINDER_INTERVAL_MINUTES) || 5);
    // First run shortly after startup, then on the interval
    setTimeout(runRemindersOnce, 20_000).unref();
    setInterval(runRemindersOnce, minutes * 60_000).unref();
    console.log(`⏰ Reminders checked every ${minutes} min`);
};
