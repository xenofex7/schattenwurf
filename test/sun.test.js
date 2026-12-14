import { test } from 'node:test';
import assert from 'node:assert/strict';
import SunCalc from 'suncalc';
import { hm, compass, offsetH, toUtc, sunPos, dayTimes, refraction, rad } from '../src/sun.js';

const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} (tol ${tol})`);
const PLACES = [
  ['Bern', 46.9465, 7.444],
  ['Rapperswil-Jona', 47.2267, 8.8183],
  ['Zermatt', 46.0207, 7.7491],
  ['Lugano', 46.0037, 8.9511]
];

test('hm formats and wraps minutes', () => {
  assert.equal(hm(0), '00:00');
  assert.equal(hm(725), '12:05');
  assert.equal(hm(1440 + 61), '01:01');
  assert.equal(hm(-30), '23:30');
});

test('compass points', () => {
  assert.equal(compass(0), 'N');
  assert.equal(compass(180), 'S');
  assert.equal(compass(247), 'WSW');
  assert.equal(compass(359), 'N');
});

test('Swiss time zone switches on the last Sundays of March and October (2026)', () => {
  // DST 2026: 29 March 01:00 UTC to 25 October 01:00 UTC
  assert.equal(offsetH(Date.UTC(2026, 2, 29, 0, 59)), 1);
  assert.equal(offsetH(Date.UTC(2026, 2, 29, 1, 0)), 2);
  assert.equal(offsetH(Date.UTC(2026, 9, 25, 0, 59)), 2);
  assert.equal(offsetH(Date.UTC(2026, 9, 25, 1, 0)), 1);
});

test('toUtc converts Swiss wall-clock time', () => {
  assert.equal(toUtc(2026, 1, 15, 12 * 60), Date.UTC(2026, 0, 15, 11));
  assert.equal(toUtc(2026, 7, 1, 12 * 60), Date.UTC(2026, 6, 1, 10));
  assert.equal(toUtc(2026, 3, 29, 1 * 60), Date.UTC(2026, 2, 29, 0)); // before the switch
  assert.equal(toUtc(2026, 3, 29, 4 * 60), Date.UTC(2026, 2, 29, 2)); // after the switch
});

test('refraction is about half a degree at the horizon and zero at the zenith', () => {
  near(refraction(0), 0.48, 0.05, 'refraction at 0°');
  assert.equal(refraction(89), 0);
});

// SunCalc is a simpler model (about ±0.25° and ±2 min); it serves as an independent cross-check, not as the truth.
test('sun position matches SunCalc over a year at Swiss places', () => {
  for (const [name, lat, lon] of PLACES) {
    for (let day = 0; day < 365; day += 13) {
      for (let h = 5; h <= 19; h += 2) {
        const utc = Date.UTC(2026, 0, 1 + day, h, 17);
        const ref = SunCalc.getPosition(new Date(utc), lat, lon);
        const refEl = ref.altitude * 180 / Math.PI;
        if (refEl < 10) continue; // SunCalc has no refraction; compare where it is small
        const sp = sunPos(utc, lat, lon);
        const refAz = (ref.azimuth * 180 / Math.PI + 180 + 360) % 360;
        near(sp.el - refraction(refEl), refEl, 0.3, `${name} elevation day ${day} ${h}h`);
        near(sp.az, refAz, 0.35, `${name} azimuth day ${day} ${h}h`);
      }
    }
  }
});

test('known values: Bern, 21 June 2026, true solar noon', () => {
  const dt = dayTimes(2026, 6, 21, 46.9465, 7.444);
  const noon = (dt.rise + dt.set) / 2;           // local minutes
  near(noon, 13 * 60 + 32, 3, 'solar noon in CEST');
  const sp = sunPos(toUtc(2026, 6, 21, noon), 46.9465, 7.444);
  near(sp.el, 90 - 46.9465 + 23.44, 0.2, 'noon elevation');
  near(sp.az, 180, 1, 'noon azimuth');
});

test('sunrise and sunset match SunCalc within 3 minutes', () => {
  for (const [name, lat, lon] of PLACES) {
    for (const [mo, d] of [[1, 10], [3, 21], [6, 21], [9, 22], [12, 21]]) {
      const dt = dayTimes(2026, mo, d, lat, lon);
      const ref = SunCalc.getTimes(new Date(Date.UTC(2026, mo - 1, d, 12)), lat, lon);
      const local = date => {
        const ms = date.getTime();
        return (ms - Date.UTC(2026, mo - 1, d)) / 60000 + offsetH(ms) * 60;
      };
      near(dt.rise, local(ref.sunrise), 3, `${name} sunrise ${d}.${mo}.`);
      near(dt.set, local(ref.sunset), 3, `${name} sunset ${d}.${mo}.`);
    }
  }
});

test('equinox day length is roughly 12 hours', () => {
  const dt = dayTimes(2026, 3, 20, 46.9465, 7.444);
  near(dt.len, 12 * 60 + 8, 6, 'day length incl. refraction');
  assert.ok(rad(180) > 3.14);
});
