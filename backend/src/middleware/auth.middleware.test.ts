import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isSuperAdmin } from './auth.middleware.js';

const run = (header?: string) => {
  let status = 200;
  let nextCalled = false;
  const req: any = { headers: header === undefined ? {} : { 'x-super-admin-secret': header } };
  const res: any = { status: (s: number) => ((status = s), res), json: () => res };
  isSuperAdmin(req, res, () => { nextCalled = true; });
  return { status, nextCalled };
};

test('rejects everyone when SUPER_ADMIN_SECRET is not set', () => {
  delete process.env.SUPER_ADMIN_SECRET;
  assert.deepEqual(run(), { status: 403, nextCalled: false });
  assert.deepEqual(run(''), { status: 403, nextCalled: false });
});

test('accepts only the right secret', () => {
  process.env.SUPER_ADMIN_SECRET = 'correct-secret';
  assert.deepEqual(run('wrong'), { status: 403, nextCalled: false });
  assert.deepEqual(run(), { status: 403, nextCalled: false });
  assert.equal(run('correct-secret').nextCalled, true);
});
