import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  distances, levelFor, destination, elevationAngle, buildProfile, horizonAt, sunAboveHorizon, sunWindow, EARTH_R
} from '../src/horizon.js';
import { dayTimes } from '../src/sun.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (tol ${tol})`);

test('distances grow geometrically from 20 m to 25 km', () => {
  const d = distances();
  assert.equal(d[0], 20);
  assert.ok(d.at(-1) <= 25000 && d.at(-1) > 23000);
  for (let i = 1; i < d.length; i++) near(d[i] / d[i - 1], 1.025, 1e-9, 'ratio');
});

test('tile level gets coarser with distance', () => {
  assert.equal(levelFor(100), 16);
  assert.equal(levelFor(2000), 14);
  assert.equal(levelFor(6000), 12);
  assert.equal(levelFor(20000), 11);
});

test('destination moves the right way and the right distance', () => {
  const [la, lo] = destination(47, 8, 0, 1000);
  near((la - 47) * Math.PI / 180 * EARTH_R, 1000, 0.5, 'north 1 km');
  near(lo, 8, 1e-9, 'longitude unchanged going north');
  const [la2, lo2] = destination(47, 8, 90, 1000);
  near(la2, 47, 1e-4, 'latitude ~unchanged going east');
  assert.ok(lo2 > 8);
});

test('elevation angle includes curvature and refraction', () => {
  near(elevationAngle(100, 100), 45, 0.01, '45° nearby');
  // a peak 2000 m higher at 20 km: atan((2000 - 27.3) / 20000)
  near(elevationAngle(2000, 20000), Math.atan((2000 - 20000 ** 2 / (2 * EARTH_R) * 0.87) / 20000) * 180 / Math.PI, 1e-9, 'far peak');
  assert.ok(elevationAngle(0, 20000) < 0, 'flat ground far away lies below the horizontal');
});

test('buildProfile takes the highest angle per azimuth and skips unknown heights', () => {
  const dists = [100, 1000, 10000];
  const heights = [
    [500, 550, 2500],  // azimuth 0: far mountain dominates
    [550, NaN, 500],   // azimuth 90: near bump dominates
    [NaN, NaN, NaN],   // azimuth 180: no data
    [500, 500, 500]    // azimuth 270: flat
  ];
  const p = buildProfile(heights, dists, 500, 90);
  near(p.el[0], elevationAngle(2000, 10000), 1e-6, 'far mountain');
  assert.equal(p.dist[0], 10000);
  near(p.el[1], elevationAngle(50, 100), 1e-6, 'near bump');
  assert.equal(p.el[2], -90);
  near(p.el[3], elevationAngle(0, 100), 1e-6, 'flat');
});

test('horizonAt interpolates and wraps around north', () => {
  const p = { step: 90, el: Float32Array.from([10, 20, 30, 40]) };
  near(horizonAt(p, 45), 15, 1e-6, 'between N and E');
  near(horizonAt(p, 315), 25, 1e-6, 'between W and N');
  near(horizonAt(p, -45), 25, 1e-6, 'negative azimuth');
  near(horizonAt(p, 720), 10, 1e-6, 'full turns');
});

test('sun window: a flat horizon gives the astronomical day, a wall to the east delays sunrise', () => {
  const lat = 46.9465, lon = 7.444;
  const flat = { step: 2, el: new Float32Array(180).fill(0) };
  const dt = dayTimes(2026, 6, 21, lat, lon);
  const w = sunWindow(flat, 2026, 6, 21, lat, lon);
  near(w.first, dt.rise, 6, 'first sun ~ sunrise');
  near(w.last, dt.set, 6, 'last sun ~ sunset');

  const east = { step: 2, el: new Float32Array(180).map((_, i) => (i * 2 > 30 && i * 2 < 150 ? 25 : 0)) };
  const w2 = sunWindow(east, 2026, 6, 21, lat, lon);
  assert.ok(w2.first > w.first + 120, 'sun clears the eastern ridge more than 2 h later');
  near(w2.last, w.last, 4, 'evening unchanged');
  assert.equal(sunAboveHorizon(flat, { az: 180, el: -2 }), false, 'night stays night');
});

test('a high ridge to the south keeps the point in shade on 21 December', () => {
  const south = { step: 2, el: new Float32Array(180).map((_, i) => (i * 2 > 100 && i * 2 < 260 ? 25 : 0)) };
  const w = sunWindow(south, 2026, 12, 21, 46.9465, 7.444);
  assert.equal(w.first, null);
  assert.equal(w.minutes, 0);
});

test('a peak in the south splits the sun into 2 spans', () => {
  const peak = { step: 2, el: new Float32Array(180).map((_, i) => (i * 2 > 170 && i * 2 < 190 ? 40 : 0)) };
  const w = sunWindow(peak, 2026, 12, 21, 46.9465, 7.444);
  assert.equal(w.spans.length, 2);
  assert.ok(w.spans[1][0] - w.spans[0][1] > 60, 'gap longer than 1 h');
  assert.equal(w.first, w.spans[0][0]);
  assert.equal(w.last, w.spans[1][1]);
  assert.equal(w.minutes, w.spans.reduce((sum, [a, b]) => sum + b - a, 0));
});
