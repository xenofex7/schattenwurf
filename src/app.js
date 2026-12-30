// Schattenwurf – UI, Cesium scene and shadow checks.
import { rad, deg, pad, hm, compass, toUtc, sunPos, sunPath, dayTimes } from './sun.js';
import { computeHorizon, horizonAt, sunWindow } from './horizon.js';
import { KINDS, addShade, emptyShade, shadeAt, shadeCells } from './shade.js';
import { diagramSvg } from './diagram.js';
import { initCalendar } from './calendar.js';
import { initSearch } from './search.js';
import { initCompass } from './compass.js';
import { initSky } from './sky.js';
import { initFavorites } from './favorites.js';
import { initTheme } from './theme.js';
import { loadTreesLazily, loadTileset } from './tiles.js';
import { yearStats, yearRows, yearFoot, yearChart, clock, grouped, formatTotal, formatDiff } from './year.js';

const $ = id => document.getElementById(id);
const C = window.Cesium;

const TILES = 'https://3d.geo.admin.ch';
const URLS = {
  terrain: `${TILES}/ch.swisstopo.terrain.3d/v1/`,
  // first entry is the current release (same URL map.geo.admin.ch uses); the dated ones are fallbacks
  buildings: ['', '20260520/', '20251121/'].map(t => `${TILES}/ch.swisstopo.swissbuildings3d.3d/v1/${t}tileset.json`),
  tlm: `${TILES}/ch.swisstopo.swisstlm3d.3d/v1/tileset.json`,
  trees: `${TILES}/ch.swisstopo.vegetation.3d/v1/tileset.json`,
  wmts: l => `https://wmts.geo.admin.ch/1.0.0/${l}/default/current/3857/{z}/{x}/{y}.jpeg`
};
const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const EYE = 1.5;           // observer height above ground or roof, metres
const PIN_MIN_GAP = 5;
const PROFILE_STEP = 10;   // minutes between checks in the day profile
const THUMB = 12;
const PROBE_HEIGHT = 150;
const PICK_WIDTH = 0.2;
const WARM_UP_RAYS = 100;
const RAY_LENGTH = 5000;
const SHADE_FRAME_MS = 40;
const TOUCH = matchMedia('(pointer: coarse)').matches;
const PLURAL = { 'Gebäude': 'Gebäude', Baum: 'Bäume', Bauwerk: 'Bauwerke' };
const dur = m => `${Math.floor(m / 60)} h ${pad(Math.round(m % 60))} min`;
const msg = t => { $('msg').textContent = t || ''; };
const INCOMPLETE = 'Einige 3D-Daten konnten nicht geladen werden. Die Sonnenstunden sind deshalb Höchstwerte. Bitte die Seite neu laden.';
const NO_HEIGHT = 'Einige 3D-Daten am Messpunkt konnten nicht geladen werden. Der Schatten lässt sich deshalb nicht berechnen. Bitte die Seite neu laden.';
const endMsg = () => msg(st.heightLost ? NO_HEIGHT : st.shade?.incomplete || st.compare?.shade?.incomplete ? INCOMPLETE : '');

/* ---------- state ---------- */
const today = () => { const n = new Date(); return { y: n.getFullYear(), mo: n.getMonth() + 1, d: n.getDate() }; };
const minuteNow = () => { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };
const st = {
  lat: 46.94650, lon: 7.44400, h: null, heightLost: false, ground: null, label: 'Bundesplatz, Bern',
  ...today(), t: 720,
  profile: null, horizon: null, shade: null, compare: null, view: 'day'
};
try {
  const p = new URLSearchParams(location.search);
  if (p.get('lat') && p.get('lon')) { st.lat = +p.get('lat'); st.lon = +p.get('lon'); st.label = p.get('q') || 'Gewählter Punkt'; }
  if (p.get('clat') && p.get('clon')) st.compare = { lat: +p.get('clat'), lon: +p.get('clon'), label: p.get('cq') || 'Vergleichspunkt' };
  if (p.get('view') === 'year') st.view = 'year';
  if (/^\d{4}-\d{2}-\d{2}$/.test(p.get('d') || '')) { const [a, b, c] = p.get('d').split('-').map(Number); st.y = a; st.mo = b; st.d = c; }
  if (/^\d{1,2}:\d{2}$/.test(p.get('t') || '')) { const [a, b] = p.get('t').split(':').map(Number); st.t = Math.min(1435, a * 60 + b); }
} catch (e) { /* ignore malformed links */ }

/* ---------- viewer ---------- */
let viewer, scene, terrain, marker, rose, sky, trees = null, treesLoading = null, daylight = 1;
const SUN_INTENSITY = 2;
const lostOrigins = new Set();
const openTileset = (url, options) => loadTileset(C, url, options, origin => lostOrigins.add(String(origin)));
const ready = {}, missing = { buildings: false, structures: false };
if (!C) msg('Die 3D-Bibliothek konnte nicht geladen werden. Internetverbindung prüfen.');
else {
  loadTreesLazily(C);
  try {
    viewer = new C.Viewer('map', {
      baseLayer: false, animation: false, timeline: false, baseLayerPicker: false, geocoder: false,
      homeButton: false, sceneModePicker: false, navigationHelpButton: false, fullscreenButton: true,
      infoBox: false, selectionIndicator: false, requestRenderMode: true, shadows: true, terrainShadows: C.ShadowMode.RECEIVE_ONLY
    });
  } catch (e) { msg('3D-Ansicht nicht möglich: Der Browser unterstützt kein WebGL.'); }
}
if (viewer) {
  scene = viewer.scene;
  viewer.clock.shouldAnimate = false;
  scene.canvas.style.imageRendering = 'auto';
  scene.canvas.addEventListener('webglcontextlost', stopView);
  scene.preUpdate.addEventListener(restoreCamera);
  scene._picking._pickOffscreenView.camera.frustum.far = RAY_LENGTH;
  scene.globe.enableLighting = true;
  scene.globe.depthTestAgainstTerrain = true;
  scene.globe.baseColor = C.Color.fromCssColorString('#d6d0c2');
  viewer.camera.setView({
    destination: C.Cartesian3.fromDegrees(st.lon, st.lat - 0.03, 4500),
    orientation: { heading: 0, pitch: rad(-40), roll: 0 }
  });
  const sm = viewer.shadowMap;
  sm.softShadows = true; sm.size = TOUCH ? 2048 : 4096; sm.darkness = 0.38; sm.maximumDistance = 4000;
  scene.primitives.primitiveAdded.addEventListener(paintDaylight);
  viewer.imageryLayers.layerAdded.addEventListener(paintDaylight);
  setBase($('base').value);

  ready.terrain = C.CesiumTerrainProvider.fromUrl(URLS.terrain)
    .then(tp => { terrain = tp; viewer.terrainProvider = tp; return tp; })
    .catch(() => { msg('Geländemodell nicht erreichbar.'); });
  ready.tiles = (async () => {
    for (const u of URLS.buildings) {
      try {
        const ts = await openTileset(u, { maximumScreenSpaceError: 8 });
        ts.shadows = C.ShadowMode.ENABLED;
        return scene.primitives.add(ts);
      } catch (e) { /* try the next release */ }
    }
    missing.buildings = true;
    msg('3D-Gebäude nicht erreichbar.');
  })();
  ready.structures = openTileset(URLS.tlm, { maximumScreenSpaceError: 8 })
    .then(ts => { ts.shadows = C.ShadowMode.ENABLED; scene.primitives.add(ts); }).catch(() => { missing.structures = true; });
  ready.trees = setTrees($('trees').getAttribute('aria-pressed') === 'true');
  Promise.all([ready.terrain, ready.tiles]).then(() => { if ($('msg').textContent.startsWith('3D-Daten')) msg(''); });

  marker = viewer.entities.add({
    position: C.Cartesian3.fromDegrees(st.lon, st.lat),
    point: {
      pixelSize: 14, color: C.Color.fromCssColorString('#1f3a2c'), outlineColor: C.Color.WHITE, outlineWidth: 3,
      heightReference: C.HeightReference.CLAMP_TO_GROUND, disableDepthTestDistance: Number.POSITIVE_INFINITY
    }
  });

  rose = initCompass($('compass'), viewer);
  sky = initSky(C, viewer);

  const handler = new C.ScreenSpaceEventHandler(scene.canvas);
  handler.setInputAction(ev => {
    if (!scene.pickPositionSupported || scene.pick(ev.position)?.collection === sky.sunLayer) return;
    const p = scene.pickPosition(ev.position);
    if (!C.defined(p)) return;
    const c = C.Cartographic.fromCartesian(p);
    setPoint(deg(c.longitude), deg(c.latitude), 'Gewählter Punkt', c.height, false);
  }, C.ScreenSpaceEventType.LEFT_CLICK);
}

function restoreCamera() {
  const { camera, frameState } = scene;
  frameState.camera = camera;
  frameState.cullingVolume = camera.frustum.computeCullingVolume(camera.positionWC, camera.directionWC, camera.upWC);
}

function stopView() {
  viewer.useDefaultRenderLoop = false;
  viewer = null;
  horTok++; cmpTok++; calcTok++; hereTok++;
  stopPlay();
  msg('Der Browser hat die 3D-Ansicht beendet. Bitte die Seite neu laden.');
}

function setDaylight(sp) {
  const behindMountain = st.horizon != null && sp.el <= horizonAt(st.horizon, sp.az);
  daylight = Math.min(1, Math.max(0, (sp.el + 12) / 18), behindMountain ? 0.5 : 1);
  const shadowsReturn = !viewer.shadows && !behindMountain;
  viewer.shadows = !behindMountain;
  paintDaylight();
  if (shadowsReturn) requestAnimationFrame(() => scene.requestRender());
}

function tilesets() {
  return Array.from({ length: scene.primitives.length }, (_, i) => scene.primitives.get(i)).filter(p => p instanceof C.Cesium3DTileset);
}

function paintDaylight() {
  if (!viewer) return;
  const f = daylight;
  for (let i = 0; i < viewer.imageryLayers.length; i++) {
    const layer = viewer.imageryLayers.get(i);
    layer.brightness = 0.45 + 0.55 * f;
    layer.saturation = 0.5 + 0.5 * f;
  }
  scene.light.intensity = SUN_INTENSITY * (0.3 + 0.7 * f);
  for (const ts of tilesets()) ts.imageBasedLighting.imageBasedLightingFactor = new C.Cartesian2(0.35 + 0.65 * f, 0.35 + 0.65 * f);
  scene.requestRender();
}

const treesOn = () => $('trees').getAttribute('aria-pressed') === 'true';
async function loadTrees() {
  try { trees = scene.primitives.add(await openTileset(URLS.trees)); trees.shadows = C.ShadowMode.ENABLED; }
  catch (err) { msg('Vegetationsdaten nicht erreichbar.'); }
  treesLoading = null;
}
async function setTrees(on) {
  $('trees').setAttribute('aria-pressed', on);
  if (!viewer) return;
  if (!trees && on) await (treesLoading ??= loadTrees());
  if (trees) trees.show = treesOn();
}

function setBase(v) {
  if (!viewer) return;
  const [layer, max] = v.split('|');
  viewer.imageryLayers.removeAll();
  viewer.imageryLayers.addImageryProvider(new C.UrlTemplateImageryProvider({
    url: URLS.wmts(layer), tilingScheme: new C.WebMercatorTilingScheme(), maximumLevel: +max,
    rectangle: C.Rectangle.fromDegrees(5.7, 45.6, 10.7, 48.0), credit: new C.Credit('© swisstopo')
  }));
}

async function setPoint(lon, lat, label, h, fly) {
  stopPlay();
  horTok++;
  Object.assign(st, { lon, lat, label, h: h ?? null, heightLost: false, ground: null, profile: null, horizon: null, shade: null });
  if (marker) marker.position = C.Cartesian3.fromDegrees(lon, lat, h ?? 0);
  update(); drawProfile(); saveUrl();
  if (!viewer) return;
  if (!fly) { refreshHorizon(); return; }
  for (const ts of tilesets()) ts.trimLoadedTiles();
  let gh = 500;
  try { const g = await groundHeight(); if (Number.isFinite(g)) gh = g; } catch (e) { /* keep default */ }
  if (!viewer) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  viewer.camera.flyToBoundingSphere(new C.BoundingSphere(C.Cartesian3.fromDegrees(lon, lat, gh), 60), {
    offset: new C.HeadingPitchRange(0, rad(-35), 480), duration: still ? 0 : 1.8,
    complete: () => setTimeout(refreshHorizon, 1500)
  });
}

/* ---------- heights ---------- */
async function terrainHeight(lon, lat) {
  const tp = await ready.terrain;
  if (!tp) return NaN;
  const [c] = await C.sampleTerrain(tp, 17, [C.Cartographic.fromDegrees(lon, lat)]);
  return Number.isFinite(c.height) ? c.height : NaN;
}
const isCurrent = (lon, lat) => st.lon === lon && st.lat === lat;
async function groundHeight() {
  if (st.ground != null) return st.ground;
  const { lon, lat } = st;
  const ground = await terrainHeight(lon, lat);
  if (isCurrent(lon, lat)) st.ground = ground;
  return ground;
}

function pickObject(ray, exclude) {
  scene.globe.show = sky.sunLayer.show = false;
  try {
    const hit = scene.pickFromRay(ray, exclude, PICK_WIDTH);
    return hit?.object && hit.position ? hit : null;
  } finally { scene.globe.show = sky.sunLayer.show = true; }
}
async function loadTilesAlong(ray, exclude) {
  const origin = String(ray.origin);
  lostOrigins.delete(origin);
  await scene.pickFromRayMostDetailed(ray, exclude, PICK_WIDTH);
  return !lostOrigins.has(origin);
}
const objectsReady = () => Promise.all([ready.tiles, ready.structures, ready.trees]);
const treesMissing = () => !trees && treesOn();

async function measureHeight(lon, lat) {
  const ground = await terrainHeight(lon, lat);
  if (!Number.isFinite(ground)) return { height: 0, complete: true };
  await objectsReady();
  const above = C.Cartesian3.fromDegrees(lon, lat, ground + PROBE_HEIGHT);
  const down = C.Cartesian3.negate(C.Ellipsoid.WGS84.geodeticSurfaceNormal(above), new C.Cartesian3());
  const ray = new C.Ray(above, down), exclude = trees ? [marker, trees] : [marker];
  const complete = await loadTilesAlong(ray, exclude);
  const hit = pickObject(ray, exclude);
  return { height: hit ? Math.max(ground, C.Cartographic.fromCartesian(hit.position).height) : ground, complete: complete && !missing.buildings };
}

let heightJob = null;
/** Height of the measuring point: top of a building if the point is on one, otherwise the ground. */
async function pointHeight() {
  if (st.h != null) return st.h;
  const { lon, lat } = st;
  if (heightJob?.lon !== lon || heightJob.lat !== lat) heightJob = { lon, lat, result: measureHeight(lon, lat).catch(() => ({ height: 0, complete: true })) };
  const { height, complete } = await heightJob.result;
  if (isCurrent(lon, lat)) { st.h = height; st.heightLost = !complete; showHeight(); }
  return height;
}
function showHeight() {
  $('sAlt').textContent = st.h == null ? '…' : st.h && !st.heightLost ? `${grouped(Math.round(st.h))} m ü. M.` : 'unbekannt';
}

/* ---------- shadow checks ---------- */
function sunRay(place, h, sp) {
  const o = C.Cartesian3.fromDegrees(place.lon, place.lat, h + EYE);
  const enu = C.Transforms.eastNorthUpToFixedFrame(o);
  const a = rad(sp.az), e = rad(sp.el);
  const loc = new C.Cartesian3(Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e));
  return new C.Ray(o, C.Cartesian3.normalize(C.Matrix4.multiplyByPointAsVector(enu, loc, new C.Cartesian3()), new C.Cartesian3()));
}
/** Does a building, bridge or tree block the sun ray from the point? Uses the 3D tiles currently loaded. */
function blockedByObjects(place, sp, h) {
  const ray = sunRay(place, h, sp);
  const hit = pickObject(ray, [marker]);
  if (!hit) return null;
  const url = hit.object.tileset?.resource?.url ?? '';
  const kind = url.includes('vegetation') ? 'Baum' : url.includes('swissbuildings3d') ? 'Gebäude' : 'Bauwerk';
  return { kind, dist: Math.round(C.Cartesian3.distance(ray.origin, hit.position)) };
}

async function computeShade(place, h, { isStale, onProgress }) {
  await objectsReady();
  const cells = shadeCells(place.horizon, place.lat), shade = emptyShade(place.lat);
  const stride = Math.max(1, Math.round(cells.length / WARM_UP_RAYS));
  const complete = await Promise.all(cells.filter((_, i) => i % stride === 0).map(c => loadTilesAlong(sunRay(place, h, c), [marker])));
  shade.incomplete = missing.buildings || missing.structures || treesMissing() || complete.includes(false);
  for (let i = 0; i < cells.length;) {
    if (isStale()) return null;
    for (const end = performance.now() + SHADE_FRAME_MS; i < cells.length && performance.now() < end; i++) {
      const by = blockedByObjects(place, cells[i], h);
      if (by) addShade(shade, cells[i], by.kind);
    }
    onProgress(i / cells.length);
    await new Promise(requestAnimationFrame);
  }
  return shade;
}
const objectShade = place => place.shade ? sp => shadeAt(place.shade, sp) : undefined;

function sunState(sp, h) {
  if (st.horizon) {
    if (sp.el <= -1) return { s: 'night' };
    if (sp.el <= horizonAt(st.horizon, sp.az)) return { s: 'terrain' };
  } else if (sp.el <= 0) return { s: 'night' };
  const by = blockedByObjects(st, sp, h);
  return by ? { s: 'objects', by } : { s: 'sun' };
}

let hereTok = 0;
async function checkHere() {
  if (!viewer) return;
  const tok = ++hereTok;
  const sp = sunPos(toUtc(st.y, st.mo, st.d, st.t), st.lat, st.lon);
  if (sp.el <= -1) { setHere('night'); return; }
  const h = await pointHeight();
  if (tok !== hereTok) return;
  const { s, by } = sunState(sp, h);
  setHere(s, by);
}
let hereState = null;
function setHere(s, by) {
  hereState = s;
  $('hDot').className = 'dot' + (s === 'sun' ? ' on' : '');
  $('hTxt').textContent = { night: 'Nacht', terrain: 'Bergschatten', objects: `Schatten: ${by?.kind}, ${by?.dist} m`, sun: 'Sonne' }[s] || '–';
  $('bigState').textContent = `${hm(st.t)} Uhr, ${$('hTxt').textContent}`;
  drawDiagram();
}

/* ---------- horizon ---------- */
let horTok = 0;
async function refreshHorizon() {
  if (!viewer) return;
  const tok = ++horTok;
  const tp = await ready.terrain;
  if (!tp) return;
  msg('Horizont wird berechnet …');
  try {
    const h = await pointHeight();
    const ground = await groundHeight();
    if (tok !== horTok) return;
    const prof = await computeHorizon(C, tp, st.lat, st.lon, h + EYE, {
      onProgress: f => { if (tok === horTok) msg(`Horizont wird berechnet … ${Math.round(f * 100)} %`); }
    });
    if (tok !== horTok) return;
    st.horizon = prof;
    const above = Number.isFinite(ground) ? h - ground : 0;
    $('dNote').textContent = 'Die Silhouette zeigt die Berge rund um den Messpunkt (Gelände bis 25 km). '
      + (st.heightLost ? '' : above > 2 ? `Der Messpunkt liegt auf einem Gebäude, etwa ${Math.round(above)} m über Boden. ` : 'Der Messpunkt liegt am Boden. ')
      + 'Gelbe Linie: Sonnenbahn am gewählten Tag mit Stundenmarken, gestrichelt: 21. Juni und 21. Dezember.';
    msg('');
    update();
    await refreshShade();
  } catch (e) {
    if (tok === horTok) msg('Horizont konnte nicht berechnet werden.');
  }
}

async function refreshShade() {
  const tok = horTok;
  const h = await pointHeight();
  if (tok !== horTok) return;
  if (st.heightLost) { endMsg(); return; }
  const shade = await computeShade({ ...st }, h, {
    isStale: () => tok !== horTok,
    onProgress: f => msg(`Schatten von Gebäuden und Bäumen … ${Math.round(f * 100)} %`)
  });
  if (!shade) return;
  st.shade = shade;
  endMsg();
  update();
  refreshCompare();
}

/* ---------- comparison ---------- */
let cmpTok = 0;
function setCompare(place) {
  st.compare = place;
  if (viewer) endMsg();
  drawYear(); saveUrl(); refreshCompare();
}
async function refreshCompare() {
  const tok = ++cmpTok, place = st.compare;
  if (!viewer || !place || place.shade || !st.shade) return;
  const isStale = () => tok !== cmpTok || !st.shade;
  try {
    msg('Vergleichsadresse wird berechnet …');
    const { height: h, complete } = await measureHeight(place.lon, place.lat);
    if (!complete) throw new Error('3D data missing at the comparison address');
    const horizon = await computeHorizon(C, await ready.terrain, place.lat, place.lon, h + EYE);
    const shade = await computeShade({ ...place, horizon }, h, {
      isStale, onProgress: f => msg(`Vergleichsadresse wird berechnet … ${Math.round(f * 100)} %`)
    });
    if (!shade) return;
    Object.assign(place, { horizon, shade });
    endMsg();
    drawYear();
  } catch (e) {
    if (!isStale()) msg('Vergleichsadresse konnte nicht berechnet werden.');
  }
}

/* ---------- year view ---------- */
let yearKey = null, years = {};
const byKind = (by, format) => KINDS.filter(k => by[k]).map(k => `${PLURAL[k]}\u00a0${format(by[k])}`).join(', ');
const lossText = s => `${formatTotal(s.aboveTerrain)} über den Bergen` + (s.year.total < s.aboveTerrain ? `, minus ${byKind(s.by, formatTotal)}` : '');
function drawYear() {
  if (st.view !== 'year') return;
  const key = [st.horizon, st.lat, st.lon, st.label, st.y, st.shade, st.compare, st.compare?.shade];
  if (yearKey && key.every((v, i) => v === yearKey[i])) return;
  yearKey = key;
  const stats = p => p?.shade ? yearStats(p.horizon, st.y, p.lat, p.lon, objectShade(p)) : null;
  const a = stats(st), b = a && stats(st.compare);
  years = { a, b };
  $('yearView').classList.toggle('solo', !st.compare);
  $('yTitle').textContent = `Mögliche Sonnenstunden ${st.y}`;
  $('yNameA').textContent = $('yColA').textContent = st.label;
  $('yNameB').textContent = $('yColB').textContent = st.compare?.label ?? '';
  const sum = (stats, { shade }) => (shade.incomplete ? 'max. ' : '') + formatTotal(stats.year.total);
  $('ySumA').textContent = a ? sum(a, st) : '…';
  $('ySumB').textContent = b ? sum(b, st.compare) : '…';
  $('ySumD').textContent = !b ? '…' : st.shade.incomplete || st.compare.shade.incomplete ? 'ungenau' : formatDiff(a.year.total, b.year.total);
  $('ySubA').textContent = a ? lossText(a) : '';
  $('ySubB').textContent = b ? lossText(b) : '';
  $('yChart').innerHTML = a ? yearChart(MONTHS, a, b) : '';
  $('yRows').innerHTML = a ? yearRows(MONTHS, a, b) : '';
  $('yFoot').innerHTML = a ? yearFoot(a, b) : '';
  $('yTip').hidden = true;
}
function showView() {
  for (const tab of document.querySelectorAll('[role=tab]')) {
    const on = tab.dataset.view === st.view;
    tab.setAttribute('aria-selected', on);
    tab.tabIndex = on ? 0 : -1;
    $(tab.getAttribute('aria-controls')).hidden = !on;
  }
  drawYear();
}
function showYearTip(e) {
  const col = e.target.closest('.col'), tip = $('yTip');
  tip.hidden = !col;
  if (!col) return;
  const i = +col.dataset.month, names = [st.label, st.compare?.label];
  tip.replaceChildren(MONTHS[i], ...[years.a, years.b].flatMap((s, k) => s
    ? [document.createElement('br'), `${names[k]}: ${formatTotal(s.months[i].total)}`] : []));
  const box = $('yChart').parentElement.getBoundingClientRect(), r = col.getBoundingClientRect(), half = tip.offsetWidth / 2;
  tip.style.left = `${Math.min(box.width - half, Math.max(half, r.left + r.width / 2 - box.left))}px`;
}

/* ---------- UI update ---------- */
const trackPos = m => `calc(${THUMB / 2}px + (100% - ${THUMB}px) * ${m / $('t').max})`;
const trackSpan = (a, b, color) => `linear-gradient(90deg,transparent ${trackPos(a)},var(${color}) ${trackPos(a)},var(${color}) ${trackPos(b)},transparent ${trackPos(b)})`;
const pin = (m, text, side, far = '') => `<i class="${far}" style="left:${trackPos(m)}"></i><span class="${side} ${far}" style="--at:${trackPos(m)}">`
  + (side === 'before' ? `${text} <b>${hm(m)}</b>` : `<b>${hm(m)}</b> ${text}`) + '</span>';
function drawPins({ rise, set }, spans, sunText) {
  if (rise == null) { $('pins').textContent = ''; return; }
  const first = spans.length ? spans[0][0] : null, last = spans.length ? spans.at(-1)[1] : rise;
  $('pins').innerHTML = pin(rise, 'Aufgang', 'before') + pin(set, 'Nacht', 'after')
    + (first != null && first - rise >= PIN_MIN_GAP ? pin(first, 'Sonne', 'before', 'far') : '')
    + (set - last >= PIN_MIN_GAP ? pin(last, 'Bergschatten', 'after', 'far') : '')
    + (st.horizon && first != null ? `<span class="mid" style="left:${trackPos((first + last) / 2)}"><b>${sunText}</b></span>` : '');
}
function update() {
  const utc = toUtc(st.y, st.mo, st.d, st.t);
  const sp = sunPos(utc, st.lat, st.lon);
  const dt = dayTimes(st.y, st.mo, st.d, st.lat, st.lon);
  $('tl').textContent = hm(st.t);
  $('t').value = st.t;
  $('dTxt').textContent = `${pad(st.d)}.${pad(st.mo)}.${st.y}`;
  for (const b of document.querySelectorAll('#presets [data-md]')) b.setAttribute('aria-pressed', b.dataset.md === `${pad(st.mo)}-${pad(st.d)}`);
  const td = today();
  $('today').setAttribute('aria-pressed', st.y === td.y && st.mo === td.mo && st.d === td.d);
  $('sAz').textContent = `${Math.round(sp.az)}° ${compass(sp.az)}`;
  $('sEl').textContent = `${sp.el.toFixed(1)}°`;
  $('sLen').textContent = dur(dt.len);
  showHeight();
  const exact = st.shade && !st.shade.incomplete;
  let shaded = [], sunText = '…', bigSun = '…', loss = '';
  let sunSpans = dt.rise == null ? [] : [[dt.rise, dt.set]];
  if (st.horizon) {
    const w = sunWindow(st.horizon, st.y, st.mo, st.d, st.lat, st.lon, 2, objectShade(st));
    sunSpans = w.spans; shaded = w.shaded;
    sunText = (exact ? '' : 'max. ') + dur(w.sun);
    bigSun = clock(w.sun);
    loss = byKind(w.by, clock);
    $('sMt').textContent = w.first == null ? 'keine Sonne' : `${hm(w.first)}–${hm(w.last)}`;
  } else $('sMt').textContent = '…';
  $('sSun').textContent = sunText;
  $('bigSun').textContent = bigSun;
  $('bigLabel').textContent = `${exact ? 'Sonne' : 'Höchstens Sonne'} am ${st.d}. ${MONTHS[st.mo - 1]}`;
  $('leafMonth').textContent = MONTHS[st.mo - 1];
  $('leafDay').textContent = st.d;
  $('leafWeek').textContent = `${new Date(st.y, st.mo - 1, st.d).toLocaleDateString('de-CH', { weekday: 'long' })}, ${st.y}`;
  $('sBy').textContent = loss;
  $('sBy').parentElement.hidden = !loss;
  const layers = [...shaded.map(([a, b]) => trackSpan(a, b, '--shade')), ...sunSpans.map(([a, b]) => trackSpan(a, b, '--sun'))];
  if (dt.rise != null) layers.push(trackSpan(dt.rise, dt.set, '--terrain'));
  drawPins(dt, sunSpans, sunText);
  $('t').style.setProperty('--trk', [...layers, 'var(--night)'].join(','));
  $('pTitle').textContent = `Besonnung am Messpunkt, ${st.d}. ${MONTHS[st.mo - 1]} ${st.y}`;
  if (viewer) {
    const path = sunPath(st.y, st.mo, st.d, st.lat, st.lon, 5);
    viewer.clock.currentTime = C.JulianDate.fromDate(new Date(utc));
    setDaylight(sp); rose.setSun(path, sp); sky.setSun(path, sp, st);
    requestAnimationFrame(checkHere);
  }
  favorites.refresh();
  const nw = $('bar').querySelector('.now'); if (nw) nw.style.left = (st.t / 14.4) + '%';
  drawDiagram();
  drawYear();
}

function drawDiagram() {
  const sun = sunPos(toUtc(st.y, st.mo, st.d, st.t), st.lat, st.lon);
  $('diagram').innerHTML = diagramSvg({
    profile: st.horizon, shade: st.shade, date: { y: st.y, mo: st.mo, d: st.d }, lat: st.lat, lon: st.lon, sun, sunNow: hereState === 'sun'
  });
}

const NOTE = $('pNote').textContent;
function drawProfile() {
  if (!st.profile) $('pNote').textContent = NOTE;
  const dt = dayTimes(st.y, st.mo, st.d, st.lat, st.lon);
  const cls = { sun: 'sun', terrain: 'mt', objects: 'sh' };
  let html = '';
  if (st.profile) {
    for (const p of st.profile) if (cls[p.s]) html += `<span class="${cls[p.s]}" style="left:${p.m / 14.4}%;width:${PROFILE_STEP / 14.4 + 0.02}%"></span>`;
  } else if (dt.rise != null) {
    html += `<span style="left:${dt.rise / 14.4}%;width:${(dt.set - dt.rise) / 14.4}%;background:color-mix(in srgb,var(--sun) 35%,transparent)"></span>`;
  }
  $('bar').innerHTML = html + `<span class="now" style="left:${st.t / 14.4}%"></span>`;
}

const STATE_TEXT = { sun: 'direkte Sonne', terrain: 'Schatten durch Berge', night: 'Sonne unter dem Horizont' };
function showBarTip(e) {
  const r = $('bar').getBoundingClientRect(), tip = $('barTip');
  const x = Math.min(Math.max(e.clientX - r.left, 0), r.width);
  const m = Math.min(1435, Math.round(x / r.width * 1440));
  let text = hm(m);
  if (st.profile) {
    const p = st.profile.find(q => m >= q.m && m < q.m + PROFILE_STEP) ?? { s: 'night' };
    text += ' · ' + (p.by ? `Schatten: ${p.by.kind}, ${p.by.dist} m entfernt` : STATE_TEXT[p.s]);
  }
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = Math.min(Math.max(x, tip.offsetWidth / 2), r.width - tip.offsetWidth / 2) + 'px';
}
$('bar').addEventListener('pointermove', showBarTip);
$('bar').addEventListener('pointerdown', showBarTip);
$('bar').addEventListener('pointerleave', () => { $('barTip').hidden = true; });

let calcTok = 0;
async function calcProfile() {
  if (!viewer) return;
  stopPlay();
  const tok = ++calcTok, btn = $('calc');
  const dt = dayTimes(st.y, st.mo, st.d, st.lat, st.lon);
  if (dt.rise == null) { $('pNote').textContent = 'An diesem Tag geht die Sonne nicht auf.'; return; }
  btn.disabled = true;
  if (!st.horizon) await refreshHorizon();
  const h = await pointHeight();
  const list = [];
  for (let m = Math.floor(dt.rise / PROFILE_STEP) * PROFILE_STEP; m < dt.set; m += PROFILE_STEP) list.push(m);
  const out = [];
  let i = 0;
  await new Promise(done => {
    const step = () => {
      if (tok !== calcTok) return done();
      for (let k = 0; k < 4 && i < list.length; k++, i++) {
        const m = list[i];
        out.push({ m, ...sunState(sunPos(toUtc(st.y, st.mo, st.d, m + PROFILE_STEP / 2), st.lat, st.lon), h) });
      }
      btn.textContent = `Berechne … ${Math.round(i / list.length * 100)} %`;
      i < list.length ? requestAnimationFrame(step) : done();
    };
    step();
  });
  btn.disabled = false; btn.textContent = 'Tagesverlauf berechnen';
  if (tok !== calcTok) return;
  st.profile = out; drawProfile();
  const sunMin = out.filter(p => p.s === 'sun').length * PROFILE_STEP;
  const mtMin = out.filter(p => p.s === 'terrain').length * PROFILE_STEP;
  const first = out.find(p => p.s === 'sun'), last = [...out].reverse().find(p => p.s === 'sun');
  $('pNote').textContent = sunMin
    ? `Rund ${dur(sunMin)} direkte Sonne, erste Sonne ca. ${hm(first.m)}, letzte ca. ${hm(last.m + PROFILE_STEP)}.`
      + (mtMin ? ` Berge verdecken die Sonne während ${dur(mtMin)}.` : '') + ` Näherung in ${PROFILE_STEP}-Minuten-Schritten.`
    : 'Kein direktes Sonnenlicht an diesem Tag.' + (mtMin ? ' Die Sonne bleibt hinter den Bergen.' : '');
}

/* ---------- play ---------- */
let timer = null;
function stopPlay() { if (timer) { clearInterval(timer); timer = null; $('play').textContent = '▶ Abspielen'; } }
$('play').addEventListener('click', () => {
  if (timer) return stopPlay();
  const dt = dayTimes(st.y, st.mo, st.d, st.lat, st.lon);
  const a = dt.rise == null ? 0 : Math.floor(dt.rise / 5) * 5, b = dt.set == null ? 1435 : Math.ceil(dt.set / 5) * 5;
  if (st.t < a || st.t >= b) st.t = a;
  $('play').textContent = '❚❚ Pause';
  timer = setInterval(() => { st.t += 5; if (st.t > b) st.t = a; update(); }, 110);
});

/* ---------- inputs ---------- */
let urlT;
function saveUrl() {
  clearTimeout(urlT);
  urlT = setTimeout(() => {
    try {
      const p = new URLSearchParams({ lat: st.lat.toFixed(6), lon: st.lon.toFixed(6), q: st.label, d: `${st.y}-${pad(st.mo)}-${pad(st.d)}`, t: hm(st.t) });
      if (st.view === 'year') p.set('view', 'year');
      if (st.compare) { p.set('clat', st.compare.lat.toFixed(6)); p.set('clon', st.compare.lon.toFixed(6)); p.set('cq', st.compare.label); }
      history.replaceState(null, '', '?' + p);
    } catch (e) { /* ignore */ }
  }, 300);
}
$('t').addEventListener('input', e => { stopPlay(); st.t = +e.target.value; update(); saveUrl(); });
function setDate(date) { Object.assign(st, date, { profile: null }); update(); drawProfile(); saveUrl(); }
$('presets').addEventListener('click', e => {
  const md = e.target.dataset && e.target.dataset.md; if (!md) return;
  const [m, d] = md.split('-').map(Number); setDate({ mo: m, d });
});
$('today').addEventListener('click', () => { stopPlay(); setDate({ ...today(), t: minuteNow() }); });
initCalendar({ button: $('dBtn'), popup: $('cal'), months: MONTHS, selected: () => ({ y: st.y, mo: st.mo, d: st.d }), today, onPick: setDate });
for (const tab of document.querySelectorAll('[role=tab]')) {
  tab.addEventListener('click', () => { st.view = tab.dataset.view; showView(); saveUrl(); });
  tab.addEventListener('keydown', e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const other = tab.nextElementSibling ?? tab.previousElementSibling;
    other.focus(); other.click();
  });
}
$('yChart').addEventListener('pointermove', showYearTip);
$('yChart').addEventListener('pointerdown', showYearTip);
$('yChart').addEventListener('pointerleave', () => { $('yTip').hidden = true; });
$('base').addEventListener('change', e => setBase(e.target.value));
$('calc').addEventListener('click', calcProfile);
$('trees').addEventListener('click', async e => {
  await setTrees(e.currentTarget.getAttribute('aria-pressed') !== 'true');
  st.profile = null; st.shade = null;
  if (st.compare) st.compare.shade = null;
  update(); drawProfile();
  if (st.horizon) refreshHorizon();
});
$('share').addEventListener('click', async e => {
  const b = e.currentTarget;
  try { await navigator.clipboard.writeText(location.href); } catch (err) { msg('Kopieren nicht möglich.'); return; }
  b.classList.add('done'); b.title = 'Kopiert';
  setTimeout(() => { b.classList.remove('done'); b.title = 'Link kopieren'; }, 1800);
});

/* ---------- address search (swisstopo SearchServer) ---------- */
const searchFailed = () => msg('Adresssuche nicht erreichbar.');
initSearch({ input: $('q'), list: $('sugg'), onPick: r => setPoint(r.lon, r.lat, r.label, null, true), onError: searchFailed });
initSearch({ input: $('cq'), list: $('csugg'), onPick: setCompare, onClear: () => setCompare(null), onError: searchFailed });

/* ---------- favorites ---------- */
const favorites = initFavorites({
  button: $('favBtn'), popup: $('favs'),
  current: () => ({ lat: st.lat, lon: st.lon, h: st.heightLost ? null : st.h || null, label: st.label }),
  onSave: label => { st.label = label; update(); saveUrl(); },
  onPick: f => { $('q').value = f.label; setPoint(f.lon, f.lat, f.label, f.h, true); }
});

/* ---------- start ---------- */
$('q').value = st.label === 'Bundesplatz, Bern' ? '' : st.label;
$('cq').value = st.compare?.label ?? '';
initTheme($('theme'));
showView();
update(); drawProfile();
setPoint(st.lon, st.lat, st.label, null, true);

// exposed for debugging in the console
window.schattenwurf = { st, get viewer() { return viewer; } };
