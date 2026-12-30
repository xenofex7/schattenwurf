import test from 'node:test';
import assert from 'node:assert/strict';
import { splitTree, skipLostTiles, loadTileset, retryRequest } from '../src/tiles.js';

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

const RAY_PASS = 7, FRAME = 16;
const fakeTileset = ({ ready = false, requested = 0, pending = 0, unpacking = 0 }) => ({
  _requestedTiles: Array(requested), _processingQueue: Array(unpacking), statistics: { numberOfPendingRequests: pending },
  updateForPass(frameState, passState) { passState.ready = ready; }
});
function watch(t, state) {
  t.mock.timers.enable({ apis: ['Date'], now: 1e6 });
  const tileset = fakeTileset(state), skipped = [];
  skipLostTiles(tileset, RAY_PASS, origin => skipped.push(origin));
  const run = (frames = 1, step = FRAME, pass = RAY_PASS) => {
    const passState = { pass, camera: { position: 'origin' } };
    for (let i = 0; i < frames && !passState.ready; i++) { t.mock.timers.tick(step); tileset.updateForPass({}, passState); }
    return passState.ready;
  };
  return { tileset, skipped, run };
}

test('a ray stops waiting when a tile is missing and nothing is loading any more', t => {
  const { run, skipped } = watch(t, {});
  assert.equal(run(), true);
  assert.deepEqual(skipped, ['origin']);
});

test('a ray keeps waiting while tiles are queued or on their way, however long it takes', t => {
  for (const state of [{ requested: 1 }, { pending: 1, unpacking: 1 }]) {
    const { run, skipped } = watch(t, state);
    assert.equal(run(2000), false);
    assert.equal(skipped.length, 0);
    t.mock.timers.reset();
  }
});

test('a ray waits for unpacking, but not for tiles that never get unpacked', t => {
  const { tileset, run, skipped } = watch(t, { unpacking: 3 });
  assert.equal(run(600), false);
  tileset._processingQueue.pop();
  assert.equal(run(600), false);
  assert.equal(run(100), true);
  assert.equal(skipped.length, 1);
});

test('time in a hidden tab does not count as a standstill', t => {
  const { run } = watch(t, { unpacking: 1 });
  assert.equal(run(5, 60000), false);
});

test('complete rays and other passes are left alone', t => {
  const { run, skipped } = watch(t, { ready: true });
  assert.equal(run(), true);
  t.mock.timers.reset();
  const other = watch(t, {});
  assert.equal(other.run(1, FRAME, RAY_PASS + 1), false);
  assert.equal(skipped.length + other.skipped.length, 0);
});

test('an opened tileset repeats downloads of tiles, but not of its own entry file, and releases stuck rays', async () => {
  const skipped = [];
  let resource;
  const C = {
    Resource: class { constructor(options) { Object.assign(this, options); } },
    Cesium3DTilePass: { MOST_DETAILED_PRELOAD: RAY_PASS },
    Cesium3DTileset: { fromUrl: async r => { resource = r; return fakeTileset({}); } }
  };
  const tileset = await loadTileset(C, BASE, {}, origin => skipped.push(origin));
  const failed = url => ({ url, _retryCount: 0, request: {} });
  assert.equal(resource.retryAttempts, 3);
  assert.equal(await resource.retryCallback(failed(BASE), {}), false);
  assert.equal(await resource.retryCallback(failed('https://example.com/1.b3dm'), {}), true);
  tileset.updateForPass({}, { pass: RAY_PASS, camera: { position: 'origin' } });
  assert.deepEqual(skipped, ['origin']);
});

test('interrupted downloads are repeated outside the queue, missing files are not', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const retry = error => {
    const resource = { _retryCount: 0, request: { throttle: true, throttleByServer: true } };
    const result = retryRequest(resource, error).then(again => ({ again, ...resource.request }));
    t.mock.timers.tick(500);
    return result;
  };
  for (const statusCode of [undefined, 429, 503]) assert.deepEqual(await retry({ statusCode }), { again: true, throttle: false, throttleByServer: false });
  assert.equal((await retry({ statusCode: 404 })).again, false);
});
