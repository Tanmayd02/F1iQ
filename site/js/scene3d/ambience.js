// Light and air for the 3D race view: haze, floodlit nights and shading worked out once while the scene is built,
// so none of it costs anything while the cars are moving.
import * as THREE from "../../vendor/three.min.js";

const HAZE = { clear: 1, tropical: 1.15, desertDay: 1.3, golden: 1.4, overcast: 1.6, hazy: 1.7, night: 1.2 };

/** Exponential haze that thickens with distance. It lies low, so it thins as the camera climbs. Returns update(camera). */
export function addHaze(scene, { sky, radius, groundY }) {
  const thickness = (0.19 / radius) * (HAZE[sky] || 1);
  scene.fog = new THREE.FogExp2(scene.fog.color.clone(), thickness);
  return (camera, damp = 0) => {
    const height = Math.max(0, camera.position.y - groundY - 60);
    scene.fog.density = (thickness * (1 + damp * 2.6)) / (1 + (height / radius) * 1.6);
  };
}

/** Fills the shade and calms the sky, which was so bright by day that it came out white. */
export function balanceDaylight({ scene, renderer, sun, sky: weather }) {
  const grey = weather === "overcast"; const cover = { value: grey ? 0.82 : 0 };
  const sky = scene.userData.sky?.material;
  if (sky) {
    sky.uniforms.cover = cover;
    sky.fragmentShader = `uniform float cover;\n${sky.fragmentShader.replace("vec4( texColor, 1.0 )", "vec4( mix( texColor * 0.42, vec3( 0.60, 0.65, 0.70 ), cover ), 1.0 )")}`;
    sky.needsUpdate = true;
  }
  scene.traverse((o) => { if (o.isHemisphereLight) o.intensity = Math.max(0.7, o.intensity * 2.2); });
  if (grey) { sun.intensity *= 0.55; sun.color.set("#eef2f6"); } // cloud spreads the light, so shadows are faint
  renderer.toneMappingExposure *= 1.18;
}

/** Rain clouds over whatever the sky was. Returns set(amount), 0 to 1. */
export function rainClouds({ scene, renderer, sun, clouds, night }) {
  const cover = scene.userData.sky?.material.uniforms.cover;
  const dry = { sun: sun.intensity, colour: sun.color.clone(), fog: scene.fog.color.clone(), exposure: renderer.toneMappingExposure, cover: cover?.value ?? 0, cloud: clouds?.[0]?.material.color.clone() };
  const wetSun = new THREE.Color("#e8edf2"); const wetFog = new THREE.Color(night ? "#141b27" : "#98a2ad"); const wetCloud = new THREE.Color("#8f979f");
  let last = -1;
  return (amount) => {
    const k = Math.min(1, Math.max(0, amount));
    if (Math.abs(k - last) < 0.004) return;
    last = k;
    sun.intensity = dry.sun * (1 - (night ? 0.12 : 0.62) * k); sun.color.copy(dry.colour).lerp(wetSun, k);
    scene.fog.color.copy(dry.fog).lerp(wetFog, k);
    renderer.toneMappingExposure = dry.exposure * (1 - 0.1 * k);
    if (cover) cover.value = dry.cover + (0.95 - dry.cover) * k;
    if (dry.cloud) clouds[0].material.color.copy(dry.cloud).lerp(wetCloud, k);
  };
}

const hash = (x, z) => { const h = Math.sin(x * 127.1 + z * 311.7) * 43758.5453; return h - Math.floor(h); };
/** Smooth random hills between 0 and 1, the same every time. */
function noiseAt(x, z) {
  const ix = Math.floor(x); const iz = Math.floor(z); const fx = x - ix; const fz = z - iz;
  const u = fx * fx * (3 - 2 * fx); const v = fz * fz * (3 - 2 * fz);
  return (hash(ix, iz) * (1 - u) + hash(ix + 1, iz) * u) * (1 - v) + (hash(ix, iz + 1) * (1 - u) + hash(ix + 1, iz + 1) * u) * v;
}

/** Colours the land in uneven patches of the circuit's ground colours, without the regular waves seen from above. */
export function paintGround(mesh, palette) {
  const { position, color } = mesh.geometry.attributes;
  const pal = palette.map((p) => new THREE.Color(p)); const c = new THREE.Color();
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i); const z = position.getZ(i);
    const broad = noiseAt(x / 420, z / 420); const mid = noiseAt(x / 130 + 40, z / 130); const fine = noiseAt(x / 45, z / 45 + 90);
    c.copy(pal[0]).lerp(pal[1], smooth(0.25, 0.75, broad * 0.5 + mid * 0.35 + fine * 0.15));
    c.lerp(pal[2], 0.35 * smooth(0.55, 0.85, mid * 0.6 + fine * 0.4)).multiplyScalar(0.92 + fine * 0.16);
    color.setXYZ(i, c.r, c.g, c.b);
  }
  color.needsUpdate = true;
}

const smooth = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How strongly the floodlights reach a spot: pools on the road, falling away to darkness behind the fences. */
export function floodLevel(x, z, near, distance) {
  let pool = 0;
  for (const l of near) pool += Math.exp(-((l.x - x) ** 2 + (l.z - z) ** 2) / 500);
  return (0.62 + 0.55 * Math.min(1, pool)) * (1 - 0.88 * smooth(18, 95, distance));
}

/**
 * Bakes the floodlights into the colours of the road, ground and trees. The cars are lit by the main light, which is
 * bright at night here because a floodlit track is; everything beyond the lights has to be darkened to match.
 */
export function bakeFloodlights({ scene, sun, trackGroup, terrain, woods, lamps, distTo }) {
  sun.intensity = 4.8; sun.color.set("#f3f6ff");
  scene.traverse((o) => { if (o.isHemisphereLight) o.intensity = 0.9; });
  const cell = 60; const grid = new Map();
  for (const l of lamps) { const k = `${Math.floor(l.x / cell)},${Math.floor(l.z / cell)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(l); }
  const level = (x, z) => {
    const cx = Math.floor(x / cell); const cz = Math.floor(z / cell); const near = [];
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) near.push(...(grid.get(`${cx + i},${cz + j}`) || []));
    return floodLevel(x, z, near, distTo(x, z));
  };
  const v = new THREE.Vector3();
  const bake = (mesh) => {
    const { position, color } = mesh.geometry.attributes;
    if (!color) return;
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const k = level(v.x, v.z);
      color.setXYZ(i, color.getX(i) * k, color.getY(i) * k, color.getZ(i) * k);
    }
    color.needsUpdate = true;
  };
  trackGroup.updateMatrixWorld(true);
  trackGroup.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.material.vertexColors) bake(m); });
  bake(terrain.mesh);
  const m4 = new THREE.Matrix4(); const c = new THREE.Color();
  woods?.children.forEach((m) => {
    if (!m.isInstancedMesh) return;
    for (let i = 0; i < m.count; i += 1) {
      m.getMatrixAt(i, m4); v.setFromMatrixPosition(m4);
      if (m.instanceColor) m.getColorAt(i, c); else c.set("#ffffff");
      m.setColorAt(i, c.multiplyScalar(0.5 * (1 - 0.8 * smooth(30, 130, distTo(v.x, v.z)))));
    }
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
  });
}

/** Soft dark strips where the barriers meet the ground, so the walls stand on it instead of floating. */
export function shadeWalls(points, offset) {
  const n = points.length; const position = []; const shade = []; const index = [];
  // Distance from the wall, height above the road, darkness
  const strip = [[0.1, 0.075, 0.5], [0.5, 0.075, 0.26], [1.3, 0.075, 0.09], [2.8, 0.075, 0]];
  for (const side of [1, -1]) {
    const first = position.length / 3;
    for (let i = 0; i <= n; i += 1) {
      const p = points[i % n]; const a = points[(i - 1 + n) % n]; const b = points[(i + 1) % n];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1; const nx = -(b.z - a.z) / l; const nz = (b.x - a.x) / l;
      for (const [d, h, dark] of strip) {
        position.push(p.x + nx * side * (offset - d), p.y + h, p.z + nz * side * (offset - d));
        shade.push(0, 0, 0, dark);
      }
      if (i < n) for (let j = 0; j < 3; j += 1) { const q = first + i * 4 + j; index.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(shade, 4));
  g.setIndex(index);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 }));
  mesh.renderOrder = 1;
  return mesh;
}

/** Clouds as flat pictures that face the camera. They hide when the camera is above them. Returns update(camera). */
export function addClouds(scene, map, { center, radius, groundY, count }) {
  const material = new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, fog: false, opacity: 0.9 });
  const sprites = Array.from({ length: count }, () => {
    const s = new THREE.Sprite(material);
    const a = Math.random() * Math.PI * 2; const r = radius * (0.6 + Math.random() * 2.2); const w = 400 + Math.random() * 700;
    s.position.set(center.x + Math.cos(a) * r, groundY + 380 + Math.random() * 420, center.z + Math.sin(a) * r);
    s.scale.set(w, w * 0.45, 1);
    scene.add(s);
    return s;
  });
  const update = (camera) => { material.visible = camera.position.y < groundY + 330; };
  return { sprites, update };
}
