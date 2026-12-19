import { test } from 'node:test';
import assert from 'node:assert/strict';
import { samePlace, withPlace, withoutPlace } from '../src/favorites.js';

const garden = { lat: 46.9465, lon: 7.444, h: null, label: 'Garten' };
const balcony = { lat: 46.95, lon: 7.45, h: 560, label: 'Balkon' };

test('favorites are sorted by name', () => {
  assert.deepEqual(withPlace(withPlace([], garden), balcony).map(f => f.label), ['Balkon', 'Garten']);
});

test('saving a place again renames it', () => {
  const list = withPlace([garden, balcony], { ...garden, label: 'Terrasse' });
  assert.deepEqual(list.map(f => f.label), ['Balkon', 'Terrasse']);
});

test('a place still matches after its coordinates were rounded for the link', () => {
  const clicked = { lat: 46.94650012345, lon: 7.44400012345, h: 540, label: 'Dach' };
  const [saved] = withPlace([], clicked);
  assert.equal(saved.lat, 46.9465);
  assert.ok(samePlace(saved, clicked));
  assert.ok(!samePlace(saved, balcony));
});

test('removing leaves the other favorites alone', () => {
  assert.deepEqual(withoutPlace([garden, balcony], garden), [balcony]);
});
