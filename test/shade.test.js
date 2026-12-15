import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addShade, emptyShade, shadeAt, shadeCells, toEquatorial, toHorizontal } from '../src/shade.js';
import { sunWindow } from '../src/horizon.js';
import { sunPos, toUtc } from '../src/sun.js';

const LAT = 46.7, LON = 8.83;
const flat = { step: 2, el: new Float32Array(180) };
const near = (a, b, tol) => assert.ok(Math.abs(a - b) <= tol, `${a} vs ${b}`);
const shadeWhere = (kind, test) => {
  const shade = emptyShade(LAT);
  for (const cell of shadeCells(flat, LAT)) if (test(cell)) addShade(shade, cell, kind);
  return shade;
};

test('horizontal and equatorial coordinates round-trip', () => {
  for (const [decl, hour] of [[-23, -40], [0, 30], [23, 110], [10, -75]]) {
    const back = toEquatorial(toHorizontal(decl, hour, LAT), LAT);
    near(back.decl, decl, 1e-6);
    near(back.hour, hour, 1e-6);
  }
});

test('the sun at noon on 21 June sits at 23.4 degrees declination in the south', () => {
  const noon = toHorizontal(23.4, 0, LAT);
  near(noon.az, 180, 1e-6);
  near(noon.el, 90 - LAT + 23.4, 1e-6);
});

test('shadeAt finds what blocks the sun and nothing elsewhere', () => {
  const shade = shadeWhere('Baum', c => c.az > 150 && c.az < 180);
  assert.equal(shadeAt(shade, { az: 165, el: 22 }), 'Baum');
  assert.equal(shadeAt(shade, { az: 200, el: 22 }), null);
});

test('sunWindow subtracts object shade and reports its cause', () => {
  const shade = shadeWhere('Gebäude', c => c.az > 180);
  const w = sunWindow(flat, 2026, 1, 21, LAT, LON, 2, sp => shadeAt(shade, sp));
  near(w.sun, w.minutes / 2, 15);
  assert.equal(w.sun + w.by['Gebäude'], w.minutes);
  assert.equal(w.shaded.length, 1);
  const start = sunPos(toUtc(2026, 1, 21, w.shaded[0][0]), LAT, LON);
  near(start.az, 180, 3);
});

test('sunWindow without object shade counts all minutes as sun', () => {
  const w = sunWindow(flat, 2026, 1, 21, LAT, LON);
  assert.equal(w.sun, w.minutes);
  assert.deepEqual(w.shaded, []);
});
