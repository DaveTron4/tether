// npm run db:migrate — apply pending migrations (safe to run on production; it never drops data)
import 'dotenv/config';
import { pool } from '../config/database.js';
import { runMigrations } from './migrate.js';

try {
  await runMigrations(pool);
} catch (err) {
  console.error('❌', (err as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
