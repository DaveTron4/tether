// ==========================================
// npm run user:reset-password — set someone's password by hand
// ==========================================
// For when nobody at the store can: the only admin forgot their password and has no email on file.
// (Everyone else: "Forgot your password?" on the login page, or an admin under Employees.)
//
//   npm run user:reset-password -- --store-id mainstreet --username owner [--email owner@example.com] [--turn-on]
//   On Render's Shell: cd backend && npm run user:reset-password:prod -- --store-id ... --username ...
//
// Options:
//   --store-id   The store's Store ID (required)
//   --username   The login to reset (required)
//   --email      Also save this email, so next time "Forgot your password?" works
//   --turn-on    Also turn the login back on, if an admin turned it off
//
// The new password is asked for in the terminal (hidden). It logs that person out on every device.
import 'dotenv/config';
import { parseArgs } from 'node:util';
import bcrypt from 'bcrypt';
import { pool } from '../config/database.js';
import { BCRYPT_ROUNDS, optionalEmail, passwordOrThrow } from '../services/account.service.js';
import { askHidden } from './askHidden.js';

const { values } = parseArgs({
  options: {
    'store-id': { type: 'string' },
    username: { type: 'string' },
    email: { type: 'string' },
    'turn-on': { type: 'boolean', default: false },
  },
});

const fail = (msg: string): never => {
  console.error(`❌ ${msg}`);
  process.exit(1);
};

const storeId = values['store-id']?.trim().toLowerCase() || fail('--store-id is required');
const username = values.username?.trim() || fail('--username is required');

try {
  const found = await pool.query(
    `SELECT u.id, u.email, u.disabled_at, t.store_name FROM users u JOIN tenants t ON t.id = u.tenant_id
     WHERE t.subdomain = $1 AND u.username = $2`,
    [storeId, username]
  );
  const user = found.rows[0] ?? fail(`No login "${username}" at store "${storeId}"`);
  const email = values.email !== undefined ? optionalEmail(values.email) : user.email;

  const password = process.env.NEW_PASSWORD || (await askHidden(`New password for "${username}" (not shown as you type): `));
  const again = process.env.NEW_PASSWORD || (await askHidden('Type it again: '));
  if (password !== again) fail('The two passwords are different');
  passwordOrThrow(password);

  await pool.query(
    `UPDATE users SET password_hash = $2, password_changed_at = $5, email = $3,
            disabled_at = CASE WHEN $4 THEN NULL ELSE disabled_at END
     WHERE id = $1`,
    [user.id, await bcrypt.hash(password, BCRYPT_ROUNDS), email, values['turn-on'], new Date()]
  );
  await pool.query('UPDATE password_reset_tokens SET used_at = NOW() WHERE user_id = $1 AND used_at IS NULL', [user.id]);

  console.log(`✅ New password set for "${username}" at ${user.store_name}. They're logged out everywhere else.`);
  if (email) console.log(`   Email on file: ${email}`);
  else console.log('   No email on file: add one with --email so "Forgot your password?" works next time.');
  if (user.disabled_at && !values['turn-on']) console.log('   ⚠️  This login is turned off. Run again with --turn-on to allow it.');
} catch (err) {
  console.error(`❌ ${(err as Error).message}`);
  process.exitCode = 1;
} finally {
  await pool.end();
}
