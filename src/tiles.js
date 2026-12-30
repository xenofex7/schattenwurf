const CHUNK = 300;
const RETRY_DELAYS = [500, 2000, 5000];
const STALL_MS = 10000;
const LONGEST_FRAME_MS = 100;

export function splitTree(root, base, link) {
  const split = tile => {
    if (tile.content) tile.content.uri = new URL(tile.content.uri, base).href;
    let size = 1;
    tile.children?.forEach((child, i, siblings) => {
      const below = split(child);
      if (below < CHUNK) { size += below; return; }
      const { boundingVolume, geometricError } = child;
      siblings[i] = { boundingVolume, geometricError, content: { uri: link(child) } };
      size++;
    });
    return size;
  };
  split(root);
}

function splitTileset(buffer, base) {
  const { asset, geometricError, root } = JSON.parse(new TextDecoder().decode(buffer));
  splitTree(root, base, tile =>
    URL.createObjectURL(new Blob([JSON.stringify({ asset, geometricError: tile.geometricError, root: tile })])));
  return new TextEncoder().encode(JSON.stringify({ asset, geometricError, root })).buffer;
}

export function loadTreesLazily(C) {
  const { fetchArrayBuffer } = C.Resource.prototype;
  C.Resource.prototype.fetchArrayBuffer = function () {
    const request = fetchArrayBuffer.call(this);
    return this.url.endsWith('.json') ? request?.then(buffer => splitTileset(buffer, this.url)) : request;
  };
}

const isTemporary = ({ statusCode }) => statusCode === undefined || statusCode === 429 || statusCode >= 500;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function retryRequest(resource, error) {
  if (!isTemporary(error)) return false;
  await sleep(RETRY_DELAYS[resource._retryCount]);
  resource.request.throttle = resource.request.throttleByServer = false;
  return true;
}

const isDownloading = tileset => tileset._requestedTiles.length + tileset.statistics.numberOfPendingRequests > 0;

export function skipLostTiles(tileset, rayPass, onSkip) {
  const { updateForPass } = tileset;
  let unpacking = 0, lastPass = 0, stalled = 0;
  tileset.updateForPass = function (frameState, passState) {
    updateForPass.call(this, frameState, passState);
    if (passState.pass !== rayPass) return;
    const now = Date.now(), queued = this._processingQueue.length, downloading = isDownloading(this);
    stalled = downloading || queued !== unpacking ? 0 : stalled + Math.min(now - lastPass, LONGEST_FRAME_MS);
    unpacking = queued;
    lastPass = now;
    if (passState.ready || downloading || (queued && stalled < STALL_MS)) return;
    passState.ready = true;
    onSkip(passState.camera.position);
  };
}

export async function loadTileset(C, url, options, onSkip) {
  const resource = new C.Resource({
    url, retryAttempts: RETRY_DELAYS.length,
    retryCallback: (failed, error) => failed.url !== url && retryRequest(failed, error)
  });
  const tileset = await C.Cesium3DTileset.fromUrl(resource, options);
  skipLostTiles(tileset, C.Cesium3DTilePass.MOST_DETAILED_PRELOAD, onSkip);
  return tileset;
}
