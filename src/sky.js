import { rad } from './sun.js';

const RADIUS = 500000;

export const skyPoints = path => path.filter(p => p.el >= 0).map(({ az, el }) => {
  const a = rad(az), e = rad(el);
  return [RADIUS * Math.sin(a) * Math.cos(e), RADIUS * Math.cos(a) * Math.cos(e), RADIUS * Math.sin(e)];
});

export function initSky(C, viewer) {
  const { scene, camera } = viewer;
  let line = null, shown = '';
  scene.preRender.addEventListener(() => {
    if (line) C.Matrix4.fromTranslation(camera.positionWC, line.modelMatrix);
  });
  return {
    setPath(path, { lat, lon }) {
      const key = JSON.stringify([path[0], lat, lon]);
      if (key === shown) return;
      shown = key;
      if (line) scene.primitives.remove(line);
      const axes = C.Transforms.eastNorthUpToFixedFrame(C.Cartesian3.fromDegrees(lon, lat));
      const positions = skyPoints(path).map(p =>
        C.Matrix4.multiplyByPointAsVector(axes, C.Cartesian3.fromArray(p), new C.Cartesian3()));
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
