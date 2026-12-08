// ==========================================
// Field encryption for sensitive values
// ==========================================
// Used for values staff need to read back but that must not sit in the database as plain text:
// device passcodes now, carrier account PINs later.
//
// AES-256-GCM with a key from DATA_ENCRYPTION_KEY (32 random bytes, base64).
// Generate one with:  node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
// Losing or changing the key makes existing encrypted values unreadable, so back it up.
//
// Stored format: "enc:v1:<iv>:<auth tag>:<ciphertext>" (all base64).
import crypto from 'node:crypto';

const PREFIX = 'enc:v1:';

const getKey = (): Buffer => {
  const raw = process.env.DATA_ENCRYPTION_KEY;
  if (!raw) throw new Error('DATA_ENCRYPTION_KEY is not set');
  const key = Buffer.from(raw, 'base64');
  if (key.length !== 32) throw new Error('DATA_ENCRYPTION_KEY must be 32 bytes, base64-encoded');
  return key;
};

export const encryptField = (value: string | null | undefined): string | null => {
  if (value === null || value === undefined || value === '') return null;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${ciphertext.toString('base64')}`;
};

export const decryptField = (stored: string | null | undefined): string | null => {
  if (stored === null || stored === undefined || stored === '') return null;
  // Values saved before encryption was added are returned as they are.
  if (!stored.startsWith(PREFIX)) return stored;

  const [ivB64, tagB64, dataB64] = stored.slice(PREFIX.length).split(':');
  if (!ivB64 || !tagB64 || !dataB64) throw new Error('Malformed encrypted value');

  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), Buffer.from(ivB64, 'base64'));
  decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
};

// Fails at startup instead of on the first device save.
export const assertEncryptionConfigured = () => {
  getKey();
};
