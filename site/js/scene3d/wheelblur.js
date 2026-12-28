// Spinning wheels. Above a walking pace the eye can't follow the spokes, so a disc of smeared rim fades in over them.
import * as THREE from "../../vendor/three.min.js";

let smear = null;
function smearTexture() {
  if (smear) return smear;
  const size = 128; const data = new Uint8Array(size * size * 4);
  // Brightness from the hub outwards: nut, dark centre, spokes smeared to grey, bright rim edge
  const rings = [[0.12, 74], [0.16, 22], [0.45, 34], [0.8, 26], [0.88, 18], [0.95, 62], [1, 16]];
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    const r = Math.hypot(x - 63.5, y - 63.5) / 63; const i = (y * size + x) * 4;
    const v = (rings.find(([edge]) => r <= edge) || rings[rings.length - 1])[1] + Math.sin(r * 60) * 3;
    data[i] = v; data[i + 1] = v; data[i + 2] = v * 1.03; data[i + 3] = 255 * Math.max(0, Math.min(1, (1 - r) * 20));
  }
  smear = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  smear.colorSpace = THREE.SRGBColorSpace; smear.magFilter = THREE.LinearFilter; smear.minFilter = THREE.LinearMipmapLinearFilter; smear.generateMipmaps = true; smear.needsUpdate = true;
  return smear;
}

/** Finds the four wheels of a car from its tyres. Returns [{ x, y, z, r }] in the car's own space, x at the outer face. */
export function findWheels(car) {
  const v = new THREE.Vector3(); const boxes = [0, 1, 2, 3].map(() => new THREE.Box3());
  car.updateMatrixWorld(true);
  const inverse = car.matrixWorld.clone().invert();
  car.traverse((m) => {
    if (!m.isMesh || !/tread|sidewall|tyre|tire/i.test(`${m.material.name} ${m.name}`)) return;
    const p = m.geometry.attributes.position; const toCar = inverse.clone().multiply(m.matrixWorld);
    for (let i = 0; i < p.count; i += 2) { v.fromBufferAttribute(p, i).applyMatrix4(toCar); boxes[(v.x > 0 ? 1 : 0) + (v.z > 0 ? 2 : 0)].expandByPoint(v); }
  });
  return boxes.filter((b) => !b.isEmpty()).map((b) => {
    const c = b.getCenter(new THREE.Vector3());
    return { x: c.x > 0 ? b.max.x : b.min.x, y: c.y, z: c.z, r: (b.max.y - b.min.y) / 2 };
  }).filter((w) => w.r > 0.25 && w.r < 0.5);
}

/** One mesh with a disc on the outside of each wheel. Set its speed with spin(mesh, kmh). */
export function wheelDiscs(wheels) {
  const parts = wheels.map((w) => new THREE.CircleGeometry(w.r * 0.66, 28).rotateY((Math.sign(w.x) * Math.PI) / 2).translate(w.x + Math.sign(w.x) * 0.006, w.y, w.z));
  if (!parts.length) return null;
  const mesh = new THREE.Mesh(THREE.mergeGeometries(parts), new THREE.MeshStandardMaterial({ map: smearTexture(), transparent: true, depthWrite: false, roughness: 0.45, metalness: 0.3 }));
  mesh.visible = false;
  return mesh;
}

export function spin(mesh, kmh) {
  const k = Math.min(1, Math.max(0, (kmh - 30) / 90));
  mesh.visible = k > 0.02; mesh.material.opacity = k;
}
