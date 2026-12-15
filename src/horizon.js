// Terrain horizon ("skyline") around a point, and when the sun clears it.
// The geometry is pure and tested; computeHorizon() fetches heights through Cesium.

import { rad, deg, sunPos, toUtc, dayTimes } from './sun.js';

export const EARTH_R = 6371000;
/** Coefficient of terrestrial refraction (standard value used in Swiss surveying). */
export const REFRACTION_K = 0.13;

/** Sample distances in metres, geometric spacing: dense near the point, sparse far away. */
export function distances(min = 20, max = 25000, factor = 1.025) {
  const out = [];
  for (let d = min; d <= max; d *= factor) out.push(d);
  return out;
}

/** Terrain tile level used for a sample distance: fine near, coarse far (keeps the request count low). */
export function levelFor(d) {
  return d < 800 ? 16 : d < 4000 ? 14 : d < 10000 ? 12 : 11;
}

/** Point at distance d (m) and azimuth az (deg) from lat/lon, on a sphere. Returns [lat, lon]. */
export function destination(lat, lon, az, d) {
  const dl = d / EARTH_R, th = rad(az), p1 = rad(lat), l1 = rad(lon);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(dl) + Math.cos(p1) * Math.sin(dl) * Math.cos(th));
  const l2 = l1 + Math.atan2(Math.sin(th) * Math.sin(dl) * Math.cos(p1), Math.cos(dl) - Math.sin(p1) * Math.sin(p2));
  return [deg(p2), deg(l2)];
}

/**
 * Apparent elevation angle (deg) of a point dh metres above the observer at horizontal distance d,
 * corrected for earth curvature and terrestrial refraction.
 */
export function elevationAngle(dh, d) {
  const drop = (d * d) / (2 * EARTH_R) * (1 - REFRACTION_K);
  return deg(Math.atan2(dh - drop, d));
}

/**
 * Build a horizon profile from sampled heights.
 * @param {number[][]} heights heights[i][j] for azimuth i*step and distance dists[j] (NaN = unknown)
 * @returns {{step:number, el:Float32Array, dist:Float32Array}} horizon elevation (deg) and distance of the
 *   blocking point (m) per azimuth
 */
export function buildProfile(heights, dists, hObs, step) {
  const n = heights.length, el = new Float32Array(n), dist = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let best = -90, bd = 0;
    const row = heights[i];
    for (let j = 0; j < dists.length; j++) {
      const h = row[j];
      if (!Number.isFinite(h)) continue;
      const a = elevationAngle(h - hObs, dists[j]);
      if (a > best) { best = a; bd = dists[j]; }
    }
    el[i] = best; dist[i] = bd;
  }
  return { step, el, dist };
}

/** Horizon elevation at any azimuth, linearly interpolated. */
export function horizonAt(profile, az) {
  const n = profile.el.length;
  const x = ((((az % 360) + 360) % 360) / profile.step);
  const i = Math.floor(x) % n, f = x - Math.floor(x);
  return profile.el[i] * (1 - f) + profile.el[(i + 1) % n] * f;
}

/** True if the sun at {az, el} is above the terrain horizon (and above -1°, i.e. not night). */
export function sunAboveHorizon(profile, sp) {
  return sp.el > -1 && sp.el > horizonAt(profile, sp.az);
}

/**
 * When does the sun clear the terrain on a given day?
 * @returns {{first:number|null, last:number|null, minutes:number, spans:[number, number][],
 *   sun:number, shaded:[number, number, string][], by:Object<string, number>}} local minutes of first/last sun,
 *   total minutes and time spans above the skyline; sun, shaded and by account for what blockedBy reports
 */
export function sunWindow(profile, y, mo, d, lat, lon, step = 2, blockedBy = () => null) {
  const dt = dayTimes(y, mo, d, lat, lon);
  if (dt.rise == null) return { first: null, last: null, minutes: 0, spans: [], sun: 0, shaded: [], by: {} };
  const spans = [], shaded = [], by = {};
  let minutes = 0, sun = 0;
  const extend = (list, m, kind) => {
    const open = list.at(-1);
    if (open && open[1] === m && open[2] === kind) open[1] = m + step;
    else list.push(kind ? [m, m + step, kind] : [m, m + step]);
  };
  const a = Math.max(0, Math.floor(dt.rise) - 30), b = Math.min(1440, Math.ceil(dt.set) + 30);
  for (let m = a; m < b; m += step) {
    const sp = sunPos(toUtc(y, mo, d, m + step / 2), lat, lon);
    if (!sunAboveHorizon(profile, sp)) continue;
    extend(spans, m);
    minutes += step;
    const kind = blockedBy(sp);
    if (kind) { extend(shaded, m, kind); by[kind] = (by[kind] ?? 0) + step; } else sun += step;
  }
  return { first: spans[0]?.[0] ?? null, last: spans.at(-1)?.[1] ?? null, minutes, spans, sun, shaded, by };
}

/**
 * Sample the terrain all around a point and build its horizon profile.
 * @param {object} C Cesium namespace
 * @param {object} terrain Cesium terrain provider
 * @param {number} hObs observer height (ellipsoidal, same datum as the terrain)
 * @param {{step?:number, maxDist?:number, onProgress?:(f:number)=>void}} [opt]
 */
export async function computeHorizon(C, terrain, lat, lon, hObs, opt = {}) {
  const step = opt.step ?? 2, n = Math.round(360 / step);
  const dists = distances(20, opt.maxDist ?? 25000);
  const heights = Array.from({ length: n }, () => new Float64Array(dists.length).fill(NaN));

  // group sample points by tile level, one sampleTerrain call per level
  const groups = new Map();
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < dists.length; j++) {
      const lv = levelFor(dists[j]);
      const [la, lo] = destination(lat, lon, i * step, dists[j]);
      if (!groups.has(lv)) groups.set(lv, { pts: [], idx: [] });
      const g = groups.get(lv);
      g.pts.push(C.Cartographic.fromDegrees(lo, la));
      g.idx.push(i, j);
    }
  }
  const levels = [...groups.keys()].sort((a, b) => b - a);
  let done = 0;
  for (const lv of levels) {
    const g = groups.get(lv);
    const res = await C.sampleTerrain(terrain, lv, g.pts, false);
    for (let k = 0; k < res.length; k++) {
      const h = res[k].height;
      if (Number.isFinite(h)) heights[g.idx[2 * k]][g.idx[2 * k + 1]] = h;
    }
    done++;
    opt.onProgress?.(done / levels.length);
  }
  return buildProfile(heights, dists, hObs, step);
}
