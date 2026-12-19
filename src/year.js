import { pad } from './sun.js';
import { sunWindow } from './horizon.js';
import { daysInMonth } from './calendar.js';

const AXIS_STEP = 100;
const toHours = min => Math.round(min / 60);
export const grouped = h => String(h).replace(/\B(?=(\d{3})+$)/g, "'");
export const clock = min => `${Math.floor(Math.round(min) / 60)}:${pad(Math.round(min) % 60)}`;

export const formatTotal = min => `${grouped(toHours(min))} h`;
export const formatDiff = (a, b) => {
  const h = toHours(a) - toHours(b);
  return `${h > 0 ? '+' : h < 0 ? '-' : ''}${grouped(Math.abs(h))} h`;
};

export function summarize(minutes) {
  const s = [...minutes].sort((a, b) => a - b), mid = s.length >> 1;
  const total = s.reduce((sum, v) => sum + v, 0);
  return {
    min: s[0],
    median: s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2,
    max: s.at(-1),
    mean: total / s.length,
    total
  };
}

export function yearStats(profile, y, lat, lon, blockedBy) {
  const days = Array.from({ length: 12 }, (_, i) =>
    Array.from({ length: daysInMonth(y, i + 1) }, (_, d) => sunWindow(profile, y, i + 1, d + 1, lat, lon, 2, blockedBy)));
  const by = {};
  let aboveTerrain = 0;
  for (const w of days.flat()) {
    aboveTerrain += w.minutes;
    for (const [kind, minutes] of Object.entries(w.by)) by[kind] = (by[kind] ?? 0) + minutes;
  }
  const sun = days.map(month => month.map(w => w.sun));
  return { months: sun.map(summarize), year: summarize(sun.flat()), aboveTerrain, by };
}

const cells = (s, cls) => [clock(s.min), clock(s.median), clock(s.mean), clock(s.max), formatTotal(s.total)]
  .map((v, i) => `<td class="${i ? '' : cls}">${v}</td>`).join('');
const row = (name, a, b) => `<tr><th scope="row">${name}</th>${cells(a, '')}`
  + (b ? `${cells(b, 'block')}<td class="block">${formatDiff(a.total, b.total)}</td>` : '') + '</tr>';

export const yearRows = (months, a, b) => months.map((name, i) => row(name, a.months[i], b?.months[i])).join('');
export const yearFoot = (a, b) => row('Jahr', a.year, b?.year);

export function yearChart(months, a, b) {
  const peak = Math.max(...[a, b].filter(Boolean).flatMap(s => s.months.map(m => m.total))) / 60;
  const top = Math.max(AXIS_STEP, Math.ceil(peak / AXIS_STEP) * AXIS_STEP);
  const ticks = Array.from({ length: top / AXIS_STEP + 1 }, (_, i) => i * AXIS_STEP);
  const bar = (s, i, cls) => `<i class="${cls}" style="height:${s.months[i].total / 60 / top * 100}%"></i>`;
  return ticks.map(t => `<span class="tick" style="bottom:${t / top * 100}%">${t}</span>`).join('')
    + '<div class="cols">' + months.map((name, i) =>
      `<div class="col" data-month="${i}">${bar(a, i, 'a')}${b ? bar(b, i, 'b') : ''}<span>${name.slice(0, 3)}</span></div>`).join('') + '</div>';
}
