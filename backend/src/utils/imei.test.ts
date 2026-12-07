import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkImei, luhnValid } from './imei.js';

test('valid IMEIs pass the check digit, typos do not', () => {
    assert.equal(luhnValid('490154203237518'), true);
    assert.deepEqual(checkImei('49-015420-323751-8'), { imei: '490154203237518' });
    assert.ok('error' in checkImei('490154203237519'));
});

test('MEIDs and serial numbers are accepted', () => {
    assert.deepEqual(checkImei('a0000012345678'), { imei: 'A0000012345678' });
    assert.deepEqual(checkImei('DMPXK2ABCD12'), { imei: 'DMPXK2ABCD12' });
});

test('junk is refused', () => {
    assert.ok('error' in checkImei(''));
    assert.ok('error' in checkImei('12'));
    assert.ok('error' in checkImei('ABC$%^123'));
    assert.ok('error' in checkImei(12345));
});
