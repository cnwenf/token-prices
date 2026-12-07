import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { languages, resolveLocale, translate, translateSource } from '../public/i18n.mjs';

test('uses the first supported browser language and respects Chinese script and region', () => {
  assert.equal(resolveLocale(['fr-FR', 'zh-HK', 'en']), 'fr');
  assert.equal(resolveLocale(['xx-AA', 'zh-HK', 'en']), 'zh-Hant');
  assert.equal(resolveLocale(['zh-TW', 'zh-CN']), 'zh-Hant');
  assert.equal(resolveLocale(['zh-Hans-SG']), 'zh-Hans');
  assert.equal(resolveLocale(['zh-Hans-HK']), 'zh-Hans');
  assert.equal(resolveLocale(['zh-Hant-CN']), 'zh-Hant');
  assert.equal(resolveLocale(['zh-CN']), 'zh-Hans');
  assert.equal(resolveLocale(['en-GB', 'zh-TW']), 'en');
  assert.equal(resolveLocale(['de-DE', 'ja-JP']), 'de');
  assert.equal(resolveLocale(['ja-JP']), 'ja');
  assert.equal(resolveLocale(['ar-SA']), 'ar');
  assert.equal(resolveLocale(['no-NO']), 'nb');
  assert.equal(resolveLocale([]), 'en');
});

test('a valid manual preference wins, and automatic mode follows the browser', () => {
  assert.equal(resolveLocale(['en-US'], 'zh-Hant'), 'zh-Hant');
  assert.equal(resolveLocale(['zh-TW'], 'auto'), 'zh-Hant');
  assert.equal(resolveLocale(['zh-CN'], 'unsupported'), 'zh-Hans');
});

test('interpolates translated content and keeps model IDs and original quote values intact', () => {
  assert.equal(translate('en', 'pageStatus', { page: 2, last: 5 }), 'Page 2 of 5');
  assert.equal(translate('zh-Hant', 'pageStatus', { page: 2, last: 5 }), '第 2 / 5 頁');
  assert.equal(translateSource('en', 'deepseek-v4.1-flash-1017'), 'deepseek-v4.1-flash-1017');
  assert.equal(translateSource('en', '空闲时段'), 'Off-peak hours');
});

test('every Chinese provider name and current source annotation has an English translation', () => {
  const readJson = path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const { providers } = readJson('../scripts/providers.json');
  const { offers, sources } = readJson('../public/prices.json');
  const copy = [
    ...Object.values(providers).map(([name]) => name),
    ...sources.map(source => source.name),
    ...offers.flatMap(offer => [offer.note, offer.source, ...(offer.options || []).map(option => option.label)]),
  ];
  for (const phrase of new Set(copy.filter(value => value && /\p{Script=Han}/u.test(value)))) {
    assert.doesNotMatch(translateSource('en', phrase), /\p{Script=Han}/u, phrase);
  }
});

test('all marked HTML labels have a translation in every supported locale', () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const keys = [...html.matchAll(/\bdata-i18n(?:-[\w-]+)?="(\w+)"/g)].map(match => match[1]);
  assert.ok(keys.length >= 60);
  assert.ok(languages.length >= 30);
  for (const locale of languages) {
    for (const key of keys) assert.ok(translate(locale, key), `${locale} ${key}`);
  }
});
