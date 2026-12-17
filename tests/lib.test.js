import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  prepare, filterHighlights, countByCategory, sortHighlights, groupByCategory, compareNames, readState, writeState,
} from '../lib.js';

const L = 'https://www.instagram.com/s/x';
const sample = prepare({
  shop: { name: 'Test' },
  categories: [
    { key: 'food', label: 'อาหาร', keywords: ['food'] },
    { key: 'restaurants', label: 'ร้านอาหาร' },
    { key: 'travel', label: 'เที่ยว' },
  ],
  highlights: [
    { name: 'Food#1', category: 'food', link: L },
    { name: 'Food#2', category: 'food', link: L },
    { name: 'Food#3', category: 'food', link: L },
    { name: 'Restaurants#1', category: 'restaurants', link: L },
    { name: 'Restaurants#2', category: 'restaurants', link: L },
    { name: 'Cafe', category: 'restaurants', link: L },
    { name: 'Tokyo', category: 'travel', link: L, keywords: ['โตเกียว'] },
    { name: 'Bangkok', category: 'travel', link: L },
  ],
});
const names = (list) => list.map((i) => i.name);

test('AC-01 all 8 items, grouped in config order', () => {
  const sorted = sortHighlights(filterHighlights(sample.items, {}), 'cat', sample.categories);
  assert.equal(sorted.length, 8);
  assert.deepEqual(groupByCategory(sorted).map((g) => g.label), ['อาหาร', 'ร้านอาหาร', 'เที่ยว']);
});

test('AC-02 search ignores case', () => {
  assert.deepEqual(names(filterHighlights(sample.items, { q: 'FOOD' })), ['Food#1', 'Food#2', 'Food#3']);
});

test('AC-03 Thai keyword', () => {
  assert.deepEqual(names(filterHighlights(sample.items, { q: 'โตเกียว' })), ['Tokyo']);
});

test('AC-04 several words must all match', () => {
  assert.deepEqual(names(filterHighlights(sample.items, { q: '  food 2 ' })), ['Food#2']);
});

test('AC-05 category filter', () => {
  const r = sortHighlights(filterHighlights(sample.items, { cat: 'restaurants' }), 'az');
  assert.deepEqual(names(r), ['Cafe', 'Restaurants#1', 'Restaurants#2']);
});

test('AC-06 search + category together, counts ignore the chosen category', () => {
  assert.equal(filterHighlights(sample.items, { q: 'food', cat: 'travel' }).length, 0);
  assert.equal(countByCategory(sample.items, 'food').food, 3);
});

test('AC-09 sort A→Z and Z→A', () => {
  const az = names(sortHighlights(sample.items, 'az'));
  assert.equal(az[0], 'Bangkok');
  assert.equal(az.at(-1), 'Tokyo');
  const za = names(sortHighlights(sample.items, 'za'));
  assert.equal(za[0], 'Tokyo');
  assert.equal(za.at(-1), 'Bangkok');
});

test('AC-10 digits → English → Thai, numbers in natural order', () => {
  const list = ['กรุงเทพ', 'Food#10', '2429 Set', 'Food#2', 'Bangkok'].sort(compareNames);
  assert.deepEqual(list, ['2429 Set', 'Bangkok', 'Food#2', 'Food#10', 'กรุงเทพ']);
});

test('AC-13 bad entries are skipped with a warning', () => {
  const r = prepare({
    categories: [{ key: 'a', label: 'A' }],
    highlights: [
      { name: 'ok', category: 'a', link: L },
      { name: 'no link', category: 'a' },
      { name: 'http', category: 'a', link: 'http://x' },
      { name: 'no cat', category: 'zzz', link: L },
      { name: 'hidden', category: 'a', link: L, hidden: true },
    ],
  });
  assert.deepEqual(names(r.items), ['ok']);
  assert.equal(r.warnings.length, 3);
});

test('AC-14 removing a category drops its chip and its items', () => {
  const r = prepare({
    categories: [{ key: 'food', label: 'อาหาร' }, { key: 'gift', label: 'ของฝาก' }],
    highlights: [
      { name: 'Food#1', category: 'food', link: L },
      { name: 'Tokyo', category: 'travel', link: L },
    ],
  });
  assert.deepEqual(r.categories.map((c) => c.label), ['อาหาร', 'ของฝาก']);
  assert.deepEqual(names(r.items), ['Food#1']);
});

test('URL state round trip and bad values fall back', () => {
  const s = { q: 'food', cat: 'food', sort: 'az' };
  assert.deepEqual(readState(writeState(s), sample.categories), s);
  assert.deepEqual(readState('?cat=nope&sort=bad', sample.categories), { q: '', cat: 'all', sort: 'cat' });
  assert.equal(writeState({ q: ' ', cat: 'all', sort: 'cat' }), '');
});

test('the real config file has no mistakes', () => {
  const raw = readFileSync(new URL('../data/highlights.json', import.meta.url), 'utf8');
  const r = prepare(JSON.parse(raw));
  assert.deepEqual(r.warnings, [], `แก้ data/highlights.json:\n${r.warnings.join('\n')}`);
  assert.ok(r.items.length > 0);
});
