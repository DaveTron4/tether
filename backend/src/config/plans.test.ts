import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.STRIPE_PRICE_PRO_MONTHLY = 'price_pro_monthly';
const { isKnownPriceId, getTierFromPriceId } = await import('./plans.js');

test('configured Stripe prices are accepted and mapped to their tier', () => {
  assert.equal(isKnownPriceId('price_pro_monthly'), true);
  assert.equal(getTierFromPriceId('price_pro_monthly'), 'pro');
});

test('unknown, empty and non-string price IDs are rejected', () => {
  assert.equal(isKnownPriceId('price_made_up'), false);
  assert.equal(isKnownPriceId(''), false);
  assert.equal(isKnownPriceId(undefined), false);
  assert.equal(isKnownPriceId('toString'), false);
});
