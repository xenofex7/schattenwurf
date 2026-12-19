import { test } from 'node:test';
import assert from 'node:assert/strict';
import { skyPoints } from '../src/sky.js';

test('the sky line follows azimuth and elevation', () => {
  const [[ex, ny, up], [wx]] = skyPoints([{ az: 180, el: 45 }, { az: 270, el: 0 }]);
  assert.ok(Math.abs(ex) < 1e-6 && ny < 0 && Math.abs(up + ny) < 1e-6, 'south, halfway up');
  assert.ok(wx < 0, 'west is on the negative east axis');
});

test('the sky line stops at the horizon', () => {
  assert.equal(skyPoints([{ az: 100, el: -3 }, { az: 120, el: 0 }, { az: 180, el: 20 }, { az: 260, el: -1 }]).length, 2);
});
