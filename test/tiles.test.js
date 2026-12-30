import test from 'node:test';
import assert from 'node:assert/strict';
import { splitTree } from '../src/tiles.js';

const BASE = 'https://example.com/v1/a/tileset.json';
const leaf = uri => ({ boundingVolume: { region: [uri] }, geometricError: 0, content: { uri } });
const branch = (name, count) => ({
  boundingVolume: { region: [name] }, geometricError: 9, children: Array.from({ length: count }, (_, i) => leaf(`${name}/${i}.b3dm`))
});
const nodes = tile => 1 + (tile.children ?? []).reduce((n, c) => n + nodes(c), 0);

function split(root) {
  const store = new Map();
  splitTree(root, BASE, tile => { store.set(`blob:${store.size}`, tile); return `blob:${store.size - 1}`; });
  return store;
}
function contents(tile, store) {
  const own = tile.content ? (store.has(tile.content.uri) ? contents(store.get(tile.content.uri), store) : [tile.content.uri]) : [];
  return [...own, ...(tile.children ?? []).flatMap(c => contents(c, store))];
}

test('large branches move into their own tileset and keep bounds and error', () => {
  const root = { boundingVolume: {}, geometricError: 50, children: [branch('big', 1000), branch('small', 5)] };
  const store = split(root);
  assert.equal(store.size, 1);
  assert.deepEqual(root.children[0], { boundingVolume: { region: ['big'] }, geometricError: 9, content: { uri: 'blob:0' } });
  assert.equal(root.children[1].children.length, 5);
  assert.equal(nodes(root), 8);
});

test('no content is lost, in nested branches either', () => {
  const nested = name => ({ boundingVolume: {}, geometricError: 20, children: [branch(`${name}1`, 400), branch(`${name}2`, 350), branch(`${name}3`, 10)] });
  const root = { boundingVolume: {}, geometricError: 50, children: Array.from({ length: 200 }, (_, i) => nested(`n${i}-`)) };
  const before = contents(root, new Map()).map(uri => new URL(uri, BASE).href);
  const store = split(root);
  assert.deepEqual(contents(root, store), before);
  assert.ok(nodes(root) < 5000);
});

test('content addresses become absolute, because a moved branch loses its base address', () => {
  const root = { boundingVolume: {}, geometricError: 1, children: [leaf('../b/1.b3dm')] };
  split(root);
  assert.equal(root.children[0].content.uri, 'https://example.com/v1/b/1.b3dm');
});
