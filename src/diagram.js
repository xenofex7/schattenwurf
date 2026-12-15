// Sun path diagram: terrain skyline plus the sun's daily paths, as an SVG string.

import { sunPath, compass } from './sun.js';
import { horizonAt } from './horizon.js';

const W = 720, H = 260, PAD_L = 34, PAD_B = 22, PAD_T = 10;
const EL_MIN = -4, EL_MAX = 72;
const x = az => PAD_L + (az / 360) * (W - PAD_L);
const y = el => PAD_T + (1 - (el - EL_MIN) / (EL_MAX - EL_MIN)) * (H - PAD_T - PAD_B);
const f = n => n.toFixed(1);

function pathD(pts) {
  let d = '', prev = null;
  for (const p of pts) {
    if (p.el < EL_MIN) { prev = null; continue; }
    const px = x(p.az), py = y(Math.min(p.el, EL_MAX));
    d += (prev == null || Math.abs(px - prev) > W / 2 ? 'M' : 'L') + f(px) + ' ' + f(py);
    prev = px;
  }
  return d;
}

/**
 * @param {object} o
 * @param {{step:number, el:Float32Array}|null} o.profile terrain horizon
 * @param {{cells:{az:number, el:number, kind:string}[]}|null} o.shade directions blocked by buildings and trees
 * @param {{y:number, mo:number, d:number}} o.date selected date
 * @param {number} o.lat
 * @param {number} o.lon
 * @param {{az:number, el:number}} o.sun current sun position
 * @param {boolean} o.sunNow whether the point currently has direct sun
 */
export function diagramSvg({ profile, shade, date, lat, lon, sun, sunNow }) {
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Sonnenbahn und Horizont">`;

  // grid
  for (let e = 0; e <= 70; e += 10) {
    s += `<line class="grid${e === 0 ? ' zero' : ''}" x1="${PAD_L}" x2="${W}" y1="${f(y(e))}" y2="${f(y(e))}"/>`;
    s += `<text class="ax" x="${PAD_L - 6}" y="${f(y(e) + 4)}" text-anchor="end">${e}°</text>`;
  }
  for (let a = 0; a <= 360; a += 45) {
    s += `<line class="grid" x1="${f(x(a))}" x2="${f(x(a))}" y1="${PAD_T}" y2="${H - PAD_B}"/>`;
    s += `<text class="ax" x="${f(x(a))}" y="${H - 6}" text-anchor="middle">${compass(a % 360)}</text>`;
  }

  for (const [cls, isKind] of [['tree', k => k === 'Baum'], ['built', k => k !== 'Baum']]) {
    const marks = (shade?.cells ?? []).filter(c => isKind(c.kind) && c.el > 0);
    s += `<path class="${cls}" d="${marks.map(c => `M${f(x(c.az) - 3)} ${f(y(c.el) - 3)}h6v6h-6z`).join('')}"/>`;
  }

  // reference paths: summer and winter solstice
  const ref = [[6, 21, 'Juni'], [12, 21, 'Dez.']];
  for (const [mo, d, lbl] of ref) {
    const pts = sunPath(date.y, mo, d, lat, lon, 5);
    s += `<path class="ref" d="${pathD(pts)}"/>`;
    const top = pts.reduce((a, b) => (b.el > a.el ? b : a));
    s += `<text class="reflbl" x="${f(x(top.az))}" y="${f(y(top.el) - 6)}" text-anchor="middle">21. ${lbl}</text>`;
  }

  // selected day
  const day = sunPath(date.y, date.mo, date.d, lat, lon, 5);
  s += `<path class="day" d="${pathD(day)}"/>`;
  for (const p of day) {
    if (p.m % 60 || p.m === 1440 || p.el < 0.5) continue;
    const hidden = profile && p.el <= horizonAt(profile, p.az);
    s += `<circle class="hr${hidden ? ' off' : ''}" cx="${f(x(p.az))}" cy="${f(y(p.el))}" r="3"/>`;
    s += `<text class="hrl" x="${f(x(p.az))}" y="${f(y(p.el) + 15)}" text-anchor="middle">${p.m / 60}</text>`;
  }

  // terrain skyline, drawn over the paths so hidden parts are covered
  if (profile) {
    let d = `M${PAD_L} ${H - PAD_B}`;
    for (let a = 0; a <= 360; a += profile.step / 2) d += `L${f(x(a))} ${f(y(Math.max(EL_MIN, Math.min(EL_MAX, horizonAt(profile, a)))))}`;
    d += `L${W} ${H - PAD_B}Z`;
    s += `<path class="sky" d="${d}"/>`;
  }

  // sun now
  if (sun && sun.el > EL_MIN) s += `<circle class="sun${sunNow ? '' : ' off'}" cx="${f(x(sun.az))}" cy="${f(y(Math.min(sun.el, EL_MAX)))}" r="8"/>`;
  return s + '</svg>';
}
