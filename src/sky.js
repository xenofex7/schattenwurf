import { rad } from './sun.js';

const RADIUS = 500000;
const IN_FRONT = 0.99;

export const skyPoints = path => path.filter(p => p.el >= 0).map(({ az, el }) => {
  const a = rad(az), e = rad(el);
  return [RADIUS * Math.sin(a) * Math.cos(e), RADIUS * Math.cos(a) * Math.cos(e), RADIUS * Math.sin(e)];
});

export function initSky(C, viewer) {
  const { scene, camera } = viewer;
  let line = null, shown = '';
  const sunLayer = scene.primitives.add(new C.PointPrimitiveCollection());
  const dot = sunLayer.add({
    pixelSize: 14, color: C.Color.fromCssColorString('#ffc93c'), outlineColor: C.Color.fromCssColorString('#1d2a22'), outlineWidth: 2
  });
  const toWorld = (axes, p) => C.Matrix4.multiplyByPointAsVector(axes, C.Cartesian3.fromArray(p), new C.Cartesian3());
  scene.preRender.addEventListener(() => {
    for (const layer of [line, sunLayer]) if (layer) C.Matrix4.fromTranslation(camera.positionWC, layer.modelMatrix);
  });
  return {
    sunLayer,
    setSun(path, sun, { lat, lon }) {
      const axes = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(lon, lat));
      const [point] = skyPoints([sun]);
      dot.show = point !== undefined;
      if (point) dot.position = C.Cartesian3.multiplyByScalar(toWorld(axes, point), IN_FRONT, new C.Cartesian3());
      const key = JSON.stringify([path[0], lat, lon]);
      if (key === shown) return;
      shown = key;
      if (line) scene.primitives.remove(line);
      const positions = skyPoints(path).map(p => toWorld(axes, p));
      line = scene.primitives.add(new C.Primitive({
        geometryInstances: new C.GeometryInstance({
          geometry: new C.PolylineGeometry({
            positions, width: 7, arcType: C.ArcType.NONE, vertexFormat: C.PolylineMaterialAppearance.VERTEX_FORMAT
          })
        }),
        appearance: new C.PolylineMaterialAppearance({
          material: C.Material.fromType('PolylineOutline', {
            color: C.Color.fromCssColorString('#ffc93c'), outlineColor: C.Color.BLACK.withAlpha(0.55), outlineWidth: 3
          })
        }),
        allowPicking: false, asynchronous: false
      }));
    }
  };
}
