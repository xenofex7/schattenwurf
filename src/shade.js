import { rad, deg } from './sun.js';
import { horizonAt } from './horizon.js';

export const KINDS = ['Gebäude', 'Baum', 'Bauwerk'];
const DECL_MAX = 24, DECL_STEP = 1.5, ROWS = 2 * DECL_MAX / DECL_STEP + 1;
const HOUR_MAX = 135, HOUR_STEP = 2.5, COLS = 2 * HOUR_MAX / HOUR_STEP + 1;
const HORIZON_MARGIN = 1.5;

export function toHorizontal(decl, hour, lat) {
  const d = rad(decl), t = rad(hour), p = rad(lat);
  const up = Math.sin(p) * Math.sin(d) + Math.cos(p) * Math.cos(d) * Math.cos(t);
  const north = Math.cos(p) * Math.sin(d) - Math.sin(p) * Math.cos(d) * Math.cos(t);
  const east = -Math.cos(d) * Math.sin(t);
  return { az: (deg(Math.atan2(east, north)) + 360) % 360, el: deg(Math.asin(up)) };
}

export function toEquatorial({ az, el }, lat) {
  const a = rad(az), e = rad(el), p = rad(lat);
  const pole = Math.sin(p) * Math.sin(e) + Math.cos(p) * Math.cos(e) * Math.cos(a);
  const south = Math.cos(p) * Math.sin(e) - Math.sin(p) * Math.cos(e) * Math.cos(a);
  const west = -Math.cos(e) * Math.sin(a);
  return { decl: deg(Math.asin(pole)), hour: deg(Math.atan2(west, south)) };
}

export function shadeCells(profile, lat) {
  const cells = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const sp = toHorizontal(r * DECL_STEP - DECL_MAX, c * HOUR_STEP - HOUR_MAX, lat);
      if (sp.el > -1 && sp.el > horizonAt(profile, sp.az) - HORIZON_MARGIN) cells.push({ i: r * COLS + c, ...sp });
    }
  }
  return cells;
}

export const emptyShade = lat => ({ lat, kind: new Uint8Array(ROWS * COLS), cells: [] });

export function addShade(shade, cell, kind) {
  shade.kind[cell.i] = KINDS.indexOf(kind) + 1;
  shade.cells.push({ az: cell.az, el: cell.el, kind });
}

export function shadeAt(shade, sp) {
  const { decl, hour } = toEquatorial(sp, shade.lat);
  const r = Math.round((decl + DECL_MAX) / DECL_STEP), c = Math.round((hour + HOUR_MAX) / HOUR_STEP);
  if (r < 0 || r >= ROWS || c < 0 || c >= COLS) return null;
  return KINDS[shade.kind[r * COLS + c] - 1] ?? null;
}
