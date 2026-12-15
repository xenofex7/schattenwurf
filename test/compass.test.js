import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compassView } from '../src/compass.js';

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
