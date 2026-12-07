import { test } from 'node:test';
import assert from 'node:assert/strict';
import { amount, estimate, ranked, formatPrice } from '../public/pricing.mjs';

const prices = { input: 2, output: 8, read: 0.2, write: null };
const usd = { currency: 'USD', prices };
const cny = { currency: 'CNY', prices: { input: 12, output: 24, read: 0, write: 0 } };

test('conversion preserves zero and treats unpublished rates as unknown', () => {
  assert.equal(amount(cny, 'input', 'USD', 6), 2);
  assert.equal(amount(cny, 'read', 'USD', 6), 0);
  assert.equal(amount(usd, 'write', 'CNY', 6), null);
  assert.equal(amount(usd, 'input', 'CNY', 6), 12);
  assert.equal(amount(usd, 'input', 'CNY', null), null);
});

test('converts between arbitrary supported currencies through the USD base', () => {
  const rates = { CNY: 6, JPY: 150, EUR: .8 };
  assert.equal(amount(cny, 'input', 'JPY', rates), 300);
  assert.equal(amount(usd, 'input', 'EUR', rates), 1.6);
  assert.equal(amount(cny, 'read', 'JPY', rates), 0);
  assert.equal(amount(cny, 'input', 'GBP', rates), null);
  assert.equal(amount(cny, 'input', 'USD', { CNY: 0 }), null);
  assert.match(formatPrice(1.25, 'EUR', 'de'), /1,25.*€/);
  assert.match(formatPrice(.000001, 'JPY', 'ja'), /[1-9]/);
});

test('estimate allocates each input token to one billing category', () => {
  assert.equal(estimate(usd, { input: 1, output: .25, read: 50, write: 0 }, 'USD', 6), 3.1);
  assert.equal(estimate(usd, { input: 1, output: 0, read: 0, write: 10 }, 'USD', 6), null);
  assert.equal(estimate(cny, { input: 1, output: 0, read: 100, write: 0 }, 'USD', 6), 0);
  assert.equal(estimate(cny, { input: 1, output: 0, read: 100, write: 20 }, 'USD', 6), null);
});

test('ranking keeps missing prices at the end in either direction', () => {
  assert.deepEqual(ranked([usd, cny], row => row.prices.write), [cny, usd]);
  assert.deepEqual(ranked([usd, cny], row => row.prices.write, true), [cny, usd]);
  assert.match(formatPrice(0.000001, 'USD'), /[1-9]/);
});
