import { rad } from './sun.js';

const DISC = 32, THICKNESS = 6, TIP = 29, NOTCH = 8, PEAK = 7, LABEL = 45, SKY = 52;
const MIN_TILT = 0.25;
const f = n => n.toFixed(1);

export function compassView(heading, pitch) {
  const flat = Math.max(MIN_TILT, Math.min(1, Math.sin(-pitch)));
  const upright = Math.sqrt(1 - flat * flat);
  const project = (az, r, z = 0) => {
    const a = rad(az) - heading;
    return [r * Math.sin(a), -r * Math.cos(a) * flat - z * upright];
  };
  const labels = [['N', 0], ['O', 90], ['S', 180], ['W', 270]].map(([text, az]) => {
    const [x, y] = project(az, LABEL);
    return { text, x, y: y * (1 + 0.25 * (1 - flat) / flat) };
  });
  const sky = ({ az, el }) => project(az, SKY * Math.cos(rad(el)), SKY * Math.sin(rad(el)));
  return { flat, upright, project, labels, sky };
}

export function compassSvg(heading, pitch, { path, sun }) {
  const { flat, upright, project, labels, sky } = compassView(heading, pitch);
  const ry = DISC * flat, drop = THICKNESS * upright;
  const point = p => p.map(f).join(',');
  const peak = project(0, 0, PEAK);
  const arms = [0, 90, 180, 270].map(az => ({ az, tip: project(az, TIP) })).sort((a, b) => a.tip[1] - b.tip[1]);
  const facets = arms.map(({ az, tip }) => [[-45, 'lit'], [45, 'dim']].map(([side, shade]) =>
    `<polygon class="${az ? '' : 'north '}${shade}" points="${point(tip)} ${point(project(az + side, NOTCH))} ${point(peak)}"/>`).join('')).join('');
  const arc = path.filter(p => p.el >= 0).map(p => point(sky(p))).join(' ');
  const [sx, sy] = sky(sun).map(f);
  const sunMark = sun.el < 0 ? '' : `<line class="ray" x2="${sx}" y2="${sy}"/><circle class="sun" cx="${sx}" cy="${sy}" r="7"/>`;
  return `<svg viewBox="-62 -62 124 124" aria-hidden="true">
    <path class="rim" d="M${-DISC} 0v${f(drop)}a${DISC} ${f(ry)} 0 0 0 ${2 * DISC} 0v${f(-drop)}z"/>
    <ellipse class="disc" rx="${DISC}" ry="${f(ry)}"/>${facets}
    <polyline class="arc-edge" points="${arc}"/><polyline class="arc" points="${arc}"/>
    ${labels.map(l => `<text class="${l.text === 'N' ? 'north' : ''}" x="${f(l.x)}" y="${f(l.y)}">${l.text}</text>`).join('')}${sunMark}</svg>`;
}

export function initCompass(element, viewer) {
  let shown = '', day = null;
  viewer.scene.postRender.addEventListener(() => {
    const { heading, pitch } = viewer.camera;
    const key = `${heading.toFixed(3)} ${pitch.toFixed(3)}`;
    if (!day || key === shown) return;
    shown = key;
    element.innerHTML = compassSvg(heading, pitch, day);
  });
  return { setSun(path, sun) { day = { path, sun }; shown = ''; } };
}
