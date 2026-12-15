import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addMonths, daysInMonth, monthWeeks } from '../src/calendar.js';

test('daysInMonth handles leap years', () => {
  assert.equal(daysInMonth(2027, 2), 28);
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(daysInMonth(2026, 12), 31);
});

test('monthWeeks starts weeks on Monday', () => {
  const june = monthWeeks(2027, 6);
  assert.deepEqual(june[0], [null, 1, 2, 3, 4, 5, 6]);
  assert.deepEqual(june.at(-1), [28, 29, 30, null, null, null, null]);
  assert.deepEqual(monthWeeks(2027, 2).length, 4);
  assert.deepEqual(monthWeeks(2027, 8)[0], [null, null, null, null, null, null, 1]);
});

test('addDays crosses month and year boundaries', () => {
  assert.deepEqual(addDays({ y: 2026, mo: 12, d: 31 }, 1), { y: 2027, mo: 1, d: 1 });
  assert.deepEqual(addDays({ y: 2028, mo: 3, d: 1 }, -1), { y: 2028, mo: 2, d: 29 });
});

test('addMonths crosses years and clamps the day', () => {
  assert.deepEqual(addMonths({ y: 2027, mo: 1, d: 31 }, 1), { y: 2027, mo: 2, d: 28 });
  assert.deepEqual(addMonths({ y: 2027, mo: 1, d: 15 }, -1), { y: 2026, mo: 12, d: 15 });
  assert.deepEqual(addMonths({ y: 2028, mo: 2, d: 29 }, 12), { y: 2029, mo: 2, d: 28 });
});
