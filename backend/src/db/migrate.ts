// ==========================================
// Database migrations
// ==========================================
// Applies every .sql file in backend/migrations that has not run yet, in filename order,
// each inside its own transaction. Applied files are recorded in the schema_migrations table.
//
// Rules:
//  - Never edit a migration that has already run on a real database. Add a new numbered file.
//  - Name files NNN_short_description.sql (e.g. 003_bill_payments.sql).
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type pg from 'pg';

// Works from both src/db (tsx) and dist/db (compiled): migrations/ sits two levels up.
const MIGRATIONS_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

export const runMigrations = async (pool: pg.Pool, log: (msg: string) => void = console.log) => {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const files = (await fs.readdir(MIGRATIONS_DIR)).filter((f) => f.endsWith('.sql')).sort();
  const applied = new Set(
    (await pool.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name)
  );

  const pending = files.filter((f) => !applied.has(f));
  if (pending.length === 0) {
    log('✅ Database is up to date');
    return;
  }

  for (const file of pending) {
    const sql = await fs.readFile(path.join(MIGRATIONS_DIR, file), 'utf8');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(sql);
      await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
      await client.query('COMMIT');
      log(`🏗️  Applied ${file}`);
    } catch (err) {
      await client.query('ROLLBACK');
      throw new Error(`Migration ${file} failed: ${(err as Error).message}`);
    } finally {
      client.release();
    }
  }
};
