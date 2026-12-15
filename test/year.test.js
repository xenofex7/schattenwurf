import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDiff, formatTotal, summarize, yearStats } from '../src/year.js';
import { dayTimes } from '../src/sun.js';

const LAT = 46.9465, LON = 7.444;
const ring = el => ({ step: 2, el: new Float32Array(180).fill(el) });

test('summarize returns min, median, max and total', () => {
  assert.deepEqual(summarize([30, 10, 20]), { min: 10, median: 20, max: 30, mean: 20, total: 60 });
  assert.deepEqual(summarize([40, 10, 20, 50]), { min: 10, median: 30, max: 50, mean: 30, total: 120 });
});

test('yearStats on a flat horizon adds up to the day lengths', () => {
  const s = yearStats(ring(0), 2026, LAT, LON);
  let expected = 0;
  for (let d = 1; d <= 30; d++) expected += dayTimes(2026, 6, d, LAT, LON).len;
  assert.ok(Math.abs(s.months[5].total - expected) / expected < 0.02);
  assert.equal(s.year.total, s.months.reduce((sum, m) => sum + m.total, 0));
  assert.equal(s.year.min, Math.min(...s.months.map(m => m.min)));
  assert.ok(s.months[5].median > s.months[11].median);
});

test('yearStats gives no December sun below a high skyline', () => {
  const s = yearStats(ring(25), 2026, LAT, LON);
  assert.equal(s.months[11].total, 0);
  assert.ok(s.months[5].total > 0);
});

test('yearStats subtracts object shade from the terrain total', () => {
  const s = yearStats(ring(0), 2026, LAT, LON, sp => (sp.az < 180 ? 'Baum' : null));
  assert.equal(s.year.total + s.by.Baum, s.aboveTerrain);
  assert.ok(Math.abs(s.year.total / s.aboveTerrain - 0.5) < 0.03);
});

test('totals use Swiss thousands separators and signed differences', () => {
  assert.equal(formatTotal(3444 * 60), "3'444 h");
  assert.equal(formatDiff(3444 * 60, 4313 * 60), '-869 h');
  assert.equal(formatDiff(1300 * 60, 100 * 60), "+1'200 h");
  assert.equal(formatDiff(60, 60), '0 h');
  assert.equal(formatDiff(181.6 * 60, 264.4 * 60), '-82 h', 'matches the rounded totals');
});
