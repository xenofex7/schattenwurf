import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compassSvg, compassView } from '../src/compass.js';

const RIGHT_ANGLE = Math.PI / 2;
const top = labels => labels.reduce((a, b) => (b.y < a.y ? b : a)).text;
const right = labels => labels.reduce((a, b) => (b.x > a.x ? b : a)).text;

test('the direction the camera looks at is on top', () => {
  for (const [heading, up, side] of [[0, 'N', 'O'], [1, 'O', 'S'], [2, 'S', 'W'], [3, 'W', 'N']]) {
    const { labels } = compassView(heading * RIGHT_ANGLE, -Math.PI / 4);
    assert.equal(top(labels), up);
    assert.equal(right(labels), side);
  }
});

test('the rose is round from above and flattens towards the horizon', () => {
  assert.equal(compassView(0, -RIGHT_ANGLE).flat, 1);
  assert.ok(Math.abs(compassView(0, -Math.PI / 6).flat - 0.5) < 1e-9);
  assert.ok(compassView(0, 0.2).flat > 0, 'stays readable when looking up');
});

test('the sun dome stands upright on the rose', () => {
  const side = compassView(0, 0);
  const [zx, zy] = side.sky({ az: 123, el: 90 });
  assert.ok(Math.abs(zx) < 1e-9 && zy < -45, 'zenith is straight above the centre');
  const above = compassView(0, -RIGHT_ANGLE);
  assert.ok(Math.abs(above.sky({ az: 180, el: 90 })[1]) < 1e-9, 'zenith is in the centre when seen from above');
  assert.ok(above.sky({ az: 90, el: 0 })[0] > 45, 'sunrise is on the right with north on top');
});

test('the sun is only drawn while it is up', () => {
  const path = [{ az: 120, el: -5 }, { az: 180, el: 20 }, { az: 240, el: 3 }];
  assert.match(compassSvg(0, -0.6, { path, sun: { az: 180, el: 20 } }), /class="sun"/);
  assert.doesNotMatch(compassSvg(0, -0.6, { path, sun: { az: 280, el: -5 } }), /class="sun"/);
});
