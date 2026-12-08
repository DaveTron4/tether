import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { encryptField, decryptField } from './crypto.js';

process.env.DATA_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');

test('encrypts and decrypts a value', () => {
  const stored = encryptField('2580');
  assert.ok(stored?.startsWith('enc:v1:'));
  assert.ok(!stored?.includes('2580'));
  assert.equal(decryptField(stored), '2580');
});

test('same value encrypts differently each time', () => {
  assert.notEqual(encryptField('1234'), encryptField('1234'));
});

test('empty values stay empty', () => {
  assert.equal(encryptField(''), null);
  assert.equal(encryptField(null), null);
  assert.equal(decryptField(null), null);
});

test('values saved before encryption are returned unchanged', () => {
  assert.equal(decryptField('123456'), '123456');
});

test('tampered values are rejected', () => {
  const stored = encryptField('2580')!;
  const tampered = stored.slice(0, -2) + (stored.endsWith('A') ? 'B' : 'A') + '=';
  assert.throws(() => decryptField(tampered));
});
