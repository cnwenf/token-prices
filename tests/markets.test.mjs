import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { currencyRates, resolveCurrency } from '../public/markets.mjs';

const market = JSON.parse(readFileSync(new URL('../public/regions.json', import.meta.url)));
const rates = { USD: 1, CNY: 6.6, EUR: .9, GBP: .8, INR: 95, JPY: 160, TWD: 32, CAD: 1.4 };

test('a regional time zone takes precedence over the browser language', () => {
  assert.equal(resolveCurrency('Asia/Tokyo', ['en-US'], market, rates), 'JPY');
  assert.equal(resolveCurrency('Asia/Calcutta', ['fr-FR'], market, rates), 'INR');
  assert.equal(resolveCurrency('Asia/Taipei', ['zh-CN'], market, rates), 'TWD');
  assert.equal(resolveCurrency('America/Toronto', ['en-US'], market, rates), 'CAD');
  assert.equal(resolveCurrency('Europe/Paris', ['ja'], market, rates), 'EUR');
});

test('shared time zones use the browser region, and manual choices take precedence', () => {
  assert.equal(resolveCurrency('UTC', ['en-GB'], market, rates), 'GBP');
  assert.equal(resolveCurrency('UTC', ['zh-Hant'], market, rates), 'TWD');
  assert.equal(resolveCurrency('Atlantic/Reykjavik', ['en-GB'], market, rates), 'USD');
  assert.equal(resolveCurrency('Asia/Tokyo', ['en-US'], market, rates, 'EUR'), 'EUR');
  assert.equal(resolveCurrency('Not/A_Zone', [], market, rates), 'USD');
});

test('recognizes the earlier one-rate data snapshot', () => {
  assert.deepEqual(currencyRates({rate: 6.6}), {USD: 1, CNY: 6.6});
  assert.deepEqual(currencyRates({rates: {EUR: .9}}), {USD: 1, EUR: .9});
  assert.deepEqual(currencyRates(null), {USD: 1});
});
