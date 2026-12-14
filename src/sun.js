// Solar position and Swiss local time. Pure functions, no dependencies.
// Algorithm: NOAA Solar Calculator (Meeus), incl. atmospheric refraction.

export const rad = d => d * Math.PI / 180;
export const deg = r => r * 180 / Math.PI;
export const pad = n => String(n).padStart(2, '0');

/** Minutes since midnight -> "HH:MM" (wraps around 24 h). */
export const hm = m => {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return pad(Math.floor(m / 60)) + ':' + pad(m % 60);
};

const DIRS = ['N', 'NNO', 'NO', 'ONO', 'O', 'OSO', 'SO', 'SSO', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
/** Azimuth in degrees -> German compass point (N, NNO, ... ). */
export const compass = az => DIRS[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];

/* ---------- Swiss time zone (CET/CEST, EU rules) ---------- */

function lastSunday(y, m) {
  const d = new Date(Date.UTC(y, m + 1, 0));
  return d.getUTCDate() - d.getUTCDay();
}

/** UTC offset of Swiss local time in hours (1 = CET, 2 = CEST) at a UTC instant. */
export function offsetH(utcMs) {
  const y = new Date(utcMs).getUTCFullYear();
  const a = Date.UTC(y, 2, lastSunday(y, 2), 1);
  const b = Date.UTC(y, 9, lastSunday(y, 9), 1);
  return utcMs >= a && utcMs < b ? 2 : 1;
}

/** Swiss local wall-clock time (date + minutes since midnight) -> UTC milliseconds. */
export function toUtc(y, mo, d, min) {
  const g = Date.UTC(y, mo - 1, d) + min * 60000;
  const u = g - offsetH(g - 3600000) * 3600000;
  return g - offsetH(u) * 3600000;
}

/* ---------- NOAA solar position ---------- */

function solar(utcMs) {
  const jd = utcMs / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const L0 = (280.46646 + T * (36000.76983 + T * 0.0003032)) % 360;
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = Math.sin(rad(M)) * (1.914602 - T * (0.004817 + 0.000014 * T))
    + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * T)
    + Math.sin(rad(3 * M)) * 0.000289;
  const om = 125.04 - 1934.136 * T;
  const lam = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(om));
  const eps0 = 23 + (26 + (21.448 - T * (46.815 + T * (0.00059 - T * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(om));
  const decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lam))));
  const yy = Math.tan(rad(eps / 2)) ** 2;
  const eot = 4 * deg(yy * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M))
    + 4 * e * yy * Math.sin(rad(M)) * Math.cos(2 * rad(L0))
    - 0.5 * yy * yy * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { decl, eot };
}

/** Atmospheric refraction correction in degrees for an apparent geometric elevation. */
export function refraction(el) {
  if (el > 85) return 0;
  const te = Math.tan(rad(el));
  const s = el > 5 ? 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5
    : el > -0.575 ? 1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711)))
    : -20.772 / te;
  return s / 3600;
}

/**
 * Sun position for a UTC instant and location.
 * @returns {{az:number, el:number}} azimuth (0 = north, clockwise) and elevation in degrees, refraction included
 */
export function sunPos(utcMs, lat, lon) {
  const { decl, eot } = solar(utcMs);
  const dt = new Date(utcMs);
  const utcMin = dt.getUTCHours() * 60 + dt.getUTCMinutes() + dt.getUTCSeconds() / 60;
  const tst = ((utcMin + eot + 4 * lon) % 1440 + 1440) % 1440;
  const ha = tst / 4 - 180;
  const cz = Math.sin(rad(lat)) * Math.sin(rad(decl)) + Math.cos(rad(lat)) * Math.cos(rad(decl)) * Math.cos(rad(ha));
  const el0 = 90 - deg(Math.acos(Math.max(-1, Math.min(1, cz))));
  const az = (deg(Math.atan2(Math.sin(rad(ha)),
    Math.cos(rad(ha)) * Math.sin(rad(lat)) - Math.tan(rad(decl)) * Math.cos(rad(lat)))) + 180 + 360) % 360;
  return { az, el: el0 + refraction(el0) };
}

/**
 * Sunrise, sunset (flat horizon) and day length for a date at a location.
 * Times are minutes since local midnight (Swiss time).
 * @returns {{rise:number|null, set:number|null, len:number}}
 */
export function dayTimes(y, mo, d, lat, lon) {
  const day = Date.UTC(y, mo - 1, d);
  let noon = 720 - 4 * lon;
  for (let i = 0; i < 2; i++) noon = 720 - 4 * lon - solar(day + noon * 60000).eot;
  const { decl } = solar(day + noon * 60000);
  const x = Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(rad(decl))) - Math.tan(rad(lat)) * Math.tan(rad(decl));
  const off = offsetH(Date.UTC(y, mo - 1, d, 12)) * 60;
  if (x > 1) return { rise: null, set: null, len: 0 };
  if (x < -1) return { rise: 0, set: 1440, len: 1440 };
  const ha = deg(Math.acos(x));
  return { rise: noon - 4 * ha + off, set: noon + 4 * ha + off, len: 8 * ha };
}

/** Sun path over one local day: [{m, az, el}] every `step` minutes. */
export function sunPath(y, mo, d, lat, lon, step = 10) {
  const out = [];
  for (let m = 0; m <= 1440; m += step) out.push({ m, ...sunPos(toUtc(y, mo, d, m), lat, lon) });
  return out;
}
