const CHUNK = 300;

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
