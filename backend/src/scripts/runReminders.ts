import 'dotenv/config';
import { pool } from '../config/database.js';
import { runRemindersOnce } from '../services/reminderScheduler.js';

// Sends any reminders that are due now, for every store, then exits.
// For hosts that run cron jobs instead of a long-running server: npm run reminders:run
const totals = await runRemindersOnce();
console.log(totals ? `Reminders: ${totals.sent} sent, ${totals.failed} failed (${totals.stores} stores)` : 'Another run is in progress.');
await pool.end();
