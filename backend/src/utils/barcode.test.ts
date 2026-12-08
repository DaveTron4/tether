import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ean13CheckDigit, isStoreBarcode, isValidEan13, storeBarcode } from './barcode.js';

test('EAN-13 check digit matches real barcodes', () => {
    assert.equal(ean13CheckDigit('400638133393'), 1); // 4006381333931
    assert.equal(ean13CheckDigit('501234567890'), 0); // 5012345678900
    assert.equal(ean13CheckDigit('003600029145'), 2); // UPC-A 036000291452 written as EAN-13
    assert.ok(isValidEan13('4006381333931'));
    assert.ok(!isValidEan13('4006381333932'));
    assert.ok(!isValidEan13('PH-IP12-64'));
});

test('store barcodes start with 20, have 13 digits and a valid check digit', () => {
    assert.equal(storeBarcode(1), '2000000000015');
    assert.equal(storeBarcode(42).length, 13);
    for (const n of [1, 7, 99, 123456, 9_999_999_999]) {
        const code = storeBarcode(n);
        assert.ok(isStoreBarcode(code), code);
    }
    assert.notEqual(storeBarcode(1), storeBarcode(2));
    assert.throws(() => storeBarcode(0));
    assert.throws(() => storeBarcode(10_000_000_000));
    assert.ok(!isStoreBarcode('4006381333931'));
});
