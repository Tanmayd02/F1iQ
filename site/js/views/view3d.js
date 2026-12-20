// 3D view of a race weekend: the real track with elevation, every car in its team
// colours, race replay or qualifying laps, and an onboard dashboard.
import * as THREE from "../../vendor/three.min.js";
import { load, esc, lapTime } from "../data.js";
import { cleanup, onResize } from "../lifecycle.js";
import { livery } from "../liveries.js";
import { canRecord, startRecording } from "../video.js";

const TRACK_WIDTH = 13;
const SPEEDS = [0.5, 1, 2, 5, 10, 20];
const CAMERAS = [
  ["tv", "TV"],
  ["chase", "Chase"],
  ["onboard", "Onboard"],
  ["heli", "Helicopter"],
  ["overview", "Whole track"],
  ["free", "Free (drag)"],
];

// ------------------------------------------------------------------ geometry helpers

function material(color, options = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.25, ...options });
}

function box(w, h, l, mat, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), mat);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A low-poly Formula 1 car about 5.6 m long, pointing down +Z. */
export function buildCar(scheme, compoundColor = "#e8e8e8") {
  const car = new THREE.Group();
  const base = material(scheme.base, { metalness: 0.5, roughness: 0.35 });
  const second = material(scheme.second, { metalness: 0.4, roughness: 0.4 });
  const accent = material(scheme.accent, { metalness: 0.3, roughness: 0.4 });
  const carbon = material("#141418", { metalness: 0.2, roughness: 0.7 });
  const tyre = material("#121212", { metalness: 0, roughness: 0.9 });
  const ring = material(compoundColor, { metalness: 0, roughness: 0.6 });

  // Floor
  car.add(box(1.4, 0.06, 4.4, carbon, 0, 0.08, -0.1));
  // Monocoque and engine cover
  car.add(box(0.75, 0.5, 2.4, base, 0, 0.42, 0.2));
  const cover = box(0.62, 0.55, 1.6, base, 0, 0.5, -1.4);
  car.add(cover);
  // Nose cone
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.5, 12), base);
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 0.32, 2.15);
  car.add(nose);
  car.add(box(0.12, 0.05, 1.1, accent, 0, 0.6, 0.9));
  // Sidepods
  car.add(box(0.5, 0.42, 1.7, second, -0.62, 0.32, -0.2));
  car.add(box(0.5, 0.42, 1.7, second, 0.62, 0.32, -0.2));
  // Airbox and shark fin
  car.add(box(0.36, 0.38, 0.5, second, 0, 0.92, -0.35));
  car.add(box(0.04, 0.38, 1.2, accent, 0, 0.88, -1.4));
  // Cockpit and halo
  car.add(box(0.5, 0.1, 0.7, carbon, 0, 0.68, 0.55));
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 6, 16, Math.PI), carbon);
  halo.rotation.set(-Math.PI / 2, 0, 0);
  halo.position.set(0, 0.86, 0.55);
  car.add(halo);
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), accent);
  helmet.position.set(0, 0.82, 0.35);
  car.add(helmet);
  // Front wing
  car.add(box(1.9, 0.04, 0.45, second, 0, 0.12, 2.65));
  car.add(box(1.8, 0.04, 0.25, accent, 0, 0.2, 2.55));
  car.add(box(0.04, 0.26, 0.55, base, -0.95, 0.18, 2.6));
  car.add(box(0.04, 0.26, 0.55, base, 0.95, 0.18, 2.6));
  // Rear wing
  car.add(box(1.0, 0.05, 0.35, second, 0, 1.02, -2.35));
  car.add(box(1.0, 0.05, 0.25, base, 0, 0.9, -2.3));
  car.add(box(0.04, 0.75, 0.6, base, -0.5, 0.7, -2.3));
  car.add(box(0.04, 0.75, 0.6, base, 0.5, 0.7, -2.3));
  // Wheels
  const wheelGeometry = new THREE.CylinderGeometry(0.36, 0.36, 0.38, 18);
  const ringGeometry = new THREE.TorusGeometry(0.25, 0.03, 6, 18);
  for (const [x, z, w] of [[-0.85, 1.75, 0.34], [0.85, 1.75, 0.34], [-0.82, -1.55, 0.44], [0.82, -1.55, 0.44]]) {
    const wheel = new THREE.Mesh(wheelGeometry, tyre);
    wheel.scale.set(1, w / 0.38, 1);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(x, 0.36, z);
    car.add(wheel);
    const side = new THREE.Mesh(ringGeometry, ring);
    side.rotation.y = Math.PI / 2;
    side.position.set(x + Math.sign(x) * (w / 2 + 0.005), 0.36, z);
    car.add(side);
  }
  car.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return car;
}

function canvasTexture(size, paint, repeat = true) {
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  paint(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { texture.wrapS = THREE.RepeatWrapping; texture.wrapT = THREE.RepeatWrapping; }
  texture.anisotropy = 4;
  return texture;
}

const noise = (ctx, size, base, spread, count) => {
  ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < count; i += 1) {
    const v = Math.floor((Math.random() - 0.5) * spread);
    ctx.fillStyle = `rgba(${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${v > 0 ? 255 : 0},${Math.abs(v) / 255})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
};

function skyTexture() {
  return canvasTexture(256, (ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, "#2f6db5"); g.addColorStop(0.55, "#8cbbe6"); g.addColorStop(1, "#dce9f2");
    ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  }, false);
}

function labelSprite(text, color) {
  const canvas = document.createElement("canvas");
  canvas.width = 128; canvas.height = 48;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "rgba(10,10,16,.85)";
  ctx.fillRect(0, 0, 128, 48);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 10, 48);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 30px 'Titillium Web', system-ui";
  ctx.fillText(text, 20, 35);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  // Constant size on screen, so every car can be found from any distance.
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, sizeAttenuation: false }));
  sprite.scale.set(0.075, 0.028, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/** Track centre line in scene coordinates: X east, Y up, Z south. */
function trackPoints(track, exaggerate) {
  return track.x.map((x, i) => new THREE.Vector3(x, track.z[i] * exaggerate, -track.y[i]));
}

function buildTrack(points, corners) {
  const group = new THREE.Group();
  const n = points.length;
  const left = [];
  const normals = [];
  for (let i = 0; i < n; i += 1) {
    const a = points[(i - 1 + n) % n];
    const b = points[(i + 1) % n];
    const tangent = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const normal = new THREE.Vector3(-tangent.z, 0, tangent.x);
    normals.push(normal);
    left.push(normal);
  }
  let along = 0;
  const vs = points.map((p, i) => { if (i) along += p.distanceTo(points[i - 1]); return along; });
  const ribbon = (inner, outer, lift, colorFn) => {
    const positions = [];
    const uvs = [];
    const colors = [];
    const index = [];
    for (let i = 0; i <= n; i += 1) {
      const k = i % n;
      const p = points[k];
      const nn = normals[k];
      positions.push(p.x + nn.x * inner, p.y + lift, p.z + nn.z * inner, p.x + nn.x * outer, p.y + lift, p.z + nn.z * outer);
      const c = new THREE.Color(colorFn(k));
      colors.push(c.r, c.g, c.b, c.r, c.g, c.b);
      const v = (i === n ? along + points[0].distanceTo(points[n - 1]) : vs[k]) / 8;
      uvs.push(inner / 8, v, outer / 8, v);
      if (i < n) {
        const j = i * 2;
        index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return geometry;
  };
  const half = TRACK_WIDTH / 2;
  // Polygon offset keeps the track drawn on top of the terrain where the two nearly touch.
  const mat = (opts = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, ...opts });

  // Asphalt, with the start/finish line chequered at index 0
  const asphaltMap = canvasTexture(256, (ctx, size) => noise(ctx, size, "#ffffff", 120, 9000));
  const asphalt = new THREE.Mesh(ribbon(-half, half, 0.06, (k) => (k === 0 ? "#f2f2f2" : "#4a4b52")), mat({ map: asphaltMap }));
  asphalt.receiveShadow = true;
  group.add(asphalt);

  // Kerbs near corners, white lines elsewhere
  const nearCorner = new Array(n).fill(false);
  for (const corner of corners) {
    let best = 0; let bestD = Infinity;
    points.forEach((p, i) => { const d = (p.x - corner.x) ** 2 + (p.z + corner.y) ** 2; if (d < bestD) { bestD = d; best = i; } });
    for (let o = -6; o <= 6; o += 1) nearCorner[(best + o + n) % n] = true;
  }
  const kerbColor = (k) => (nearCorner[k] ? (k % 2 ? "#e10600" : "#f4f4f4") : "#e8e8e8");
  group.add(new THREE.Mesh(ribbon(half - 0.2, half + 1.2, 0.08, kerbColor), mat()));
  group.add(new THREE.Mesh(ribbon(-half - 1.2, -half + 0.2, 0.08, kerbColor), mat()));
  // Gravel or tarmac run-off on the outside of corners
  const runoff = (k) => (nearCorner[k] ? "#b9a77f" : "#5d8a4a");
  const gravelMap = canvasTexture(128, (ctx, size) => noise(ctx, size, "#ffffff", 160, 3000));
  group.add(new THREE.Mesh(ribbon(half + 1.2, half + 14, 0.04, runoff), mat({ map: gravelMap })));
  group.add(new THREE.Mesh(ribbon(-half - 14, -half - 1.2, 0.04, runoff), mat({ map: gravelMap })));
  // Barriers
  const wall = (offset) => {
    const positions = [];
    const index = [];
    for (let i = 0; i <= n; i += 1) {
      const k = i % n;
      const p = points[k];
      const nn = normals[k];
      positions.push(p.x + nn.x * offset, p.y - 0.5, p.z + nn.z * offset, p.x + nn.x * offset, p.y + 1.1, p.z + nn.z * offset);
      if (i < n) { const j = i * 2; index.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: "#c8c8cc", roughness: 0.8, side: THREE.DoubleSide }));
  };
  group.add(wall(half + 14));
  group.add(wall(-half - 14));

  // Pit building on one side of the main straight, grandstands on the other
  const straight = [];
  for (let i = -28; i <= 6; i += 1) straight.push((i + n) % n);
  const crowd = canvasTexture(128, (ctx, size) => {
    ctx.fillStyle = "#30303a"; ctx.fillRect(0, 0, size, size);
    const colors = ["#e10600", "#ff8000", "#ffffff", "#1e5bc6", "#ffd23f", "#00a19c", "#e8e8e8"];
    for (let y = 0; y < size; y += 4) for (let x = 0; x < size; x += 3) {
      ctx.fillStyle = colors[Math.floor(Math.random() * colors.length)];
      ctx.fillRect(x, y, 2, 3);
    }
  });
  const pitMat = material("#e9e9ee", { metalness: 0.1, roughness: 0.7 });
  const glass = material("#2b3d55", { metalness: 0.6, roughness: 0.2 });
  const standMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9 });
  const roofMat = material("#d8d8de");
  for (let j = 0; j < straight.length - 1; j += 2) {
    const k = straight[j];
    const p = points[k];
    const q = points[straight[j + 1]];
    const nn = normals[k];
    const yaw = Math.atan2(q.x - p.x, q.z - p.z);
    const len = p.distanceTo(q) * 2 + 0.5;
    const pit = box(16, 9, len, pitMat);
    pit.position.set(p.x - nn.x * (half + 26), p.y + 4.5, p.z - nn.z * (half + 26));
    pit.rotation.y = yaw;
    group.add(pit);
    const win = box(16.2, 2, len, glass);
    win.position.set(pit.position.x, p.y + 6.5, pit.position.z);
    win.rotation.y = yaw;
    group.add(win);
    for (let row = 0; row < 5; row += 1) {
      const step = box(4, 1.6 + row * 1.6, len, standMat);
      const off = half + 22 + row * 4;
      step.position.set(p.x + nn.x * off, p.y + (1.6 + row * 1.6) / 2, p.z + nn.z * off);
      step.rotation.y = yaw;
      group.add(step);
    }
    const roof = box(22, 0.4, len, roofMat);
    roof.position.set(p.x + nn.x * (half + 30), p.y + 11, p.z + nn.z * (half + 30));
    roof.rotation.y = yaw;
    group.add(roof);
  }

  // Gantry over the start line
  const p0 = points[0];
  const n0 = normals[0];
  const gantryMat = material("#22222a");
  for (const side of [-1, 1]) {
    const post = box(0.4, 7, 0.4, gantryMat);
    post.position.set(p0.x + n0.x * side * (half + 2), p0.y + 3.5, p0.z + n0.z * side * (half + 2));
    group.add(post);
  }
  const beam = box(TRACK_WIDTH + 4.4, 0.8, 0.5, material("#e10600"));
  beam.position.set(p0.x, p0.y + 7, p0.z);
  beam.rotation.y = Math.atan2(n0.x, n0.z) + Math.PI / 2;
  group.add(beam);
  return group;
}

/** Rolling grass terrain that follows the track's hills and sits just under it. */
function buildTerrain(points, grassMap) {
  const sample = points.filter((_, i) => i % 4 === 0);
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const margin = Math.max(maxX - minX, maxZ - minZ) * 0.6 + 400;
  minX -= margin; maxX += margin; minZ -= margin; maxZ += margin;
  const minY = Math.min(...points.map((p) => p.y));
  const heightAt = (x, z) => {
    let wsum = 0; let hsum = 0; let nearest = Infinity; let nearestY = 0;
    for (const p of sample) {
      const d2 = (p.x - x) ** 2 + (p.z - z) ** 2 + 1;
      const w = 1 / (d2 * d2);
      wsum += w; hsum += w * p.y;
      if (d2 < nearest) { nearest = d2; nearestY = p.y; }
    }
    const d = Math.sqrt(nearest);
    const far = hsum / wsum;
    // Hug the track closely, then flatten out away from it.
    const t = Math.min(1, Math.max(0, (d - 25) / 160));
    const h = nearestY * (1 - t) + far * t;
    const edge = Math.min(1, Math.max(0, (d - 400) / 1200));
    return h * (1 - edge) + minY * edge - (d < 40 ? 1.2 : 0.6);
  };
  const segments = 200;
  const geometry = new THREE.PlaneGeometry(maxX - minX, maxZ - minZ, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  geometry.computeVertexNormals();
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i += 1) uv.setXY(i, pos.getX(i) / 30, pos.getZ(i) / 30);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: "#4f8a3c", map: grassMap, roughness: 1, side: THREE.DoubleSide }));
  mesh.receiveShadow = true;
  return { mesh, heightAt };
}

function buildTrees(points, heightAt, count) {
  const group = new THREE.Group();
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const pad = 250;
  const crowns = new THREE.InstancedMesh(new THREE.ConeGeometry(4, 11, 7), new THREE.MeshStandardMaterial({ color: "#2d5a27", roughness: 1 }), count);
  const trunks = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.6, 3, 5), new THREE.MeshStandardMaterial({ color: "#5a3d24", roughness: 1 }), count);
  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const scale = new THREE.Vector3(); const at = new THREE.Vector3();
  let placed = 0; let tries = 0;
  // Trees grow in clumps away from the track.
  while (placed < count && tries < count * 30) {
    tries += 1;
    const x = minX - pad + Math.random() * (maxX - minX + 2 * pad);
    const z = minZ - pad + Math.random() * (maxZ - minZ + 2 * pad);
    let near = Infinity;
    for (let i = 0; i < points.length; i += 3) near = Math.min(near, (points[i].x - x) ** 2 + (points[i].z - z) ** 2);
    if (near < 45 * 45 || (near > 220 * 220 && Math.random() < 0.7)) continue;
    const s = 0.7 + Math.random() * 0.8;
    const y = heightAt(x, z);
    scale.set(s, s, s);
    m.compose(at.set(x, y + 1.5 * s, z), q, scale); trunks.setMatrixAt(placed, m);
    m.compose(at.set(x, y + 3 * s + 5.5 * s, z), q, scale); crowns.setMatrixAt(placed, m);
    placed += 1;
  }
  crowns.count = placed; trunks.count = placed;
  crowns.castShadow = true;
  group.add(crowns, trunks);
  return group;
}

/** Fast nearest-track-point lookup on a 25 m grid. */
function makeLocator(points) {
  const cell = 25;
  const grid = new Map();
  points.forEach((p, i) => {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  });
  return (x, z) => {
    const cx = Math.floor(x / cell);
    const cz = Math.floor(z / cell);
    let best = -1; let bestD = Infinity;
    for (let r = 1; r <= 4 && best < 0; r += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        for (let dz = -r; dz <= r; dz += 1) {
          for (const i of grid.get(`${cx + dx},${cz + dz}`) || []) {
            const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2;
            if (d < bestD) { bestD = d; best = i; }
          }
        }
      }
    }
    if (best < 0) {
      points.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bestD) { bestD = d; best = i; } });
    }
    return best;
  };
}

function interp(xs, ys, x) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0; let hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const f = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + (ys[hi] - ys[lo]) * f;
}

// ------------------------------------------------------------------ view

export async function render3d({ season, round, race, target, isCurrent }) {
  target.innerHTML = '<div class="loading">Building the 3D track…</div>';
  const pad = String(round).padStart(2, "0");
  const [track, replay, quali] = await Promise.all([
    load(`${season}/${pad}/track3d.json`),
    race.has_replay ? load(`${season}/${pad}/replay.json`).catch(() => null) : null,
    race.has_quali_telemetry ? load(`${season}/${pad}/quali.json`).catch(() => null) : null,
  ]);
  if (!isCurrent()) return;

  const modes = [];
  if (replay) modes.push(["race", "Race"]);
  if (quali) modes.push(["quali", "Qualifying laps"]);
  let mode = modes[0]?.[0];
  const mobile = window.matchMedia("(max-width: 640px)").matches;

  target.innerHTML = `
    <div class="panel view3d">
      <div class="controls">
        <div class="toggle" id="mode">${modes.map(([k, l]) => `<button data-mode="${k}" class="${k === mode ? "active" : ""}">${l}</button>`).join("")}</div>
        <button class="btn primary" id="play">▶ Play</button>
        <label>Speed <select id="speed"></select></label>
        <label>Camera <select id="camera">${CAMERAS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
        <label>Follow <select id="follow"></select></label>
        <label class="muted"><input type="checkbox" id="exaggerate"> Exaggerate hills</label>
        <button class="btn" id="record" ${canRecord(document.createElement("canvas")) ? "" : "disabled"}>● Record</button>
      </div>
      <div class="stage3d" id="stage">
        <canvas id="gl"></canvas>
        <div class="hud-top" id="hud-top"></div>
        <div class="tower3d" id="tower"></div>
        <div class="dash" id="dash"></div>
      </div>
      <input type="range" class="scrubber" id="scrub" step="0.1">
      <p class="note">Track shape and elevation come from a real pole lap in the F1 timing feed, and the cars move on their real recorded positions. Tap or click a car to follow it. Car colours are styled on each team's colours; they are not the official liveries.${mobile ? "" : " Drag to look around in Free camera mode, scroll to zoom."}</p>
    </div>`;

  const canvas = target.querySelector("#gl");
  const stage = target.querySelector("#stage");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, preserveDrawingBuffer: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = skyTexture();
  scene.fog = new THREE.Fog("#c9dcea", 600, 4200);
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 9000);
  scene.add(new THREE.HemisphereLight("#dfefff", "#3d5a2a", 1.2));
  const sun = new THREE.DirectionalLight("#fff6e0", 2.2);
  sun.castShadow = !mobile;
  sun.shadow.mapSize.set(2048, 2048);
  const shadowSize = 60;
  Object.assign(sun.shadow.camera, { left: -shadowSize, right: shadowSize, top: shadowSize, bottom: -shadowSize, near: 1, far: 600 });
  scene.add(sun);
  scene.add(sun.target);

  let exaggerate = 1;
  let points; let trackGroup; let locate; let cumulative;
  const grassMap = canvasTexture(256, (ctx, size) => {
    noise(ctx, size, "#ffffff", 90, 12000);
    for (let i = 0; i < size; i += 32) { ctx.fillStyle = "rgba(0,0,0,.05)"; ctx.fillRect(0, i, size, 16); }
  });
  grassMap.repeat.set(1, 1);
  let terrain; let trees;
  const buildScene = () => {
    if (trackGroup) scene.remove(trackGroup);
    if (terrain) scene.remove(terrain);
    if (trees) scene.remove(trees);
    points = trackPoints(track, exaggerate);
    trackGroup = buildTrack(points, track.corners);
    scene.add(trackGroup);
    locate = makeLocator(points);
    cumulative = [0];
    for (let i = 1; i < points.length; i += 1) cumulative.push(cumulative[i - 1] + points[i].distanceTo(points[i - 1]));
    terrain = buildTerrain(points, grassMap);
    scene.add(terrain.mesh);
    trees = buildTrees(points, terrain.heightAt, mobile ? 350 : 900);
    scene.add(trees);
  };
  buildScene();

  // Orbit controls for the free camera
  const { OrbitControls } = THREE;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  controls.minDistance = 6;
  controls.enabled = false;
  const center = new THREE.Vector3();
  points.forEach((p) => center.add(p));
  center.divideScalar(points.length);
  const radius = Math.max(...points.map((p) => p.distanceTo(center)));
  scene.fog.near = radius * 1.2;
  scene.fog.far = radius * 6;

  // ------------------------------------------------------------ cars
  const driverColor = (code) => race.drivers[code]?.color || "#888888";
  const teamOf = (code) => race.drivers[code]?.team || "";
  let cars = [];
  let tMin = 0; let tMax = 1; let t = 0; let playing = false; let speed = 1;
  let followCode = null;
  let cameraMode = "tv";

  const clearCars = () => { cars.forEach((c) => scene.remove(c.group)); cars = []; };

  const makeCar = (code) => {
    const group = new THREE.Group();
    const model = buildCar(livery(teamOf(code), driverColor(code)));
    group.add(model);
    const label = labelSprite(code, driverColor(code));
    label.position.y = 3.2;
    group.add(label);
    scene.add(group);
    model.traverse((m) => { m.userData.code = code; });
    return { code, group, model, label, heading: 0, speed: 0, out: false };
  };

  const setupRace = () => {
    clearCars();
    const finishers = (race.results.race || []).map((r) => r.driver_code);
    const codes = Object.keys(replay.cars).sort((a, b) => (finishers.indexOf(a) + 1 || 99) - (finishers.indexOf(b) + 1 || 99));
    cars = codes.map(makeCar);
    tMin = (replay.race_start ?? replay.start) - 30;
    tMax = replay.end;
    t = tMin;
    followCode = followCode && codes.includes(followCode) ? followCode : codes[0];
    SPEEDS.splice(0, SPEEDS.length, 1, 2, 5, 10, 20, 50);
    speed = 5;
  };

  const setupQuali = () => {
    clearCars();
    const order = race.qualifying.map((q) => q.driver_code).filter((c) => quali.laps[c]);
    cars = order.map(makeCar);
    tMin = -1;
    tMax = Math.max(...order.map((c) => quali.laps[c].lap_time)) + 2;
    t = tMin;
    followCode = followCode && order.includes(followCode) ? followCode : order[0];
    SPEEDS.splice(0, SPEEDS.length, 0.25, 0.5, 1, 2);
    speed = 1;
  };

  const raceSample = (car, time) => {
    const data = replay.cars[car.code];
    const i = (time - data.t0) / replay.step;
    if (i < 0 || i > data.x.length - 1) return null;
    const lo = Math.floor(i); const hi = Math.min(lo + 1, data.x.length - 1); const f = i - lo;
    return [(data.x[lo] + (data.x[hi] - data.x[lo]) * f) / 10, -(data.y[lo] + (data.y[hi] - data.y[lo]) * f) / 10];
  };

  const lapsDone = (code, time) => (replay.lap_ends[code] || []).filter((e) => e != null && e <= time).length;
  const totalLaps = race.strategy?.laps || (replay ? Math.max(...Object.values(replay.lap_ends).map((l) => l.length)) : 0);

  const updateCars = () => {
    for (const car of cars) {
      let pos; let ahead;
      let tele = null;
      if (mode === "race") {
        pos = raceSample(car, t);
        ahead = raceSample(car, t + 1);
        const data = replay.cars[car.code];
        const lastSample = data.t0 + (data.x.length - 1) * replay.step;
        car.out = !pos || (t > lastSample - 2 && lapsDone(car.code, t) < totalLaps);
        if (pos && ahead) car.speed = Math.hypot(ahead[0] - pos[0], ahead[1] - pos[1]) * 3.6;
      } else {
        const lap = quali.laps[car.code];
        const time = Math.max(0, Math.min(t, lap.lap_time));
        const at = (tt) => [interp(lap.t, lap.x, tt) / 10, -interp(lap.t, lap.y, tt) / 10];
        pos = at(time);
        ahead = at(Math.min(time + 0.25, lap.lap_time));
        if (ahead[0] === pos[0] && ahead[1] === pos[1]) ahead = null;
        const d = interp(lap.t, lap.d, time);
        tele = {
          speed: interp(lap.d, lap.speed, d), gear: interp(lap.d, lap.gear, d), rpm: interp(lap.d, lap.rpm, d),
          throttle: interp(lap.d, lap.throttle, d), brake: interp(lap.d, lap.brake, d),
          drs: lap.drs?.length ? interp(lap.d, lap.drs, d) : 0, d, finished: t >= lap.lap_time, lapTime: lap.lap_time, time,
        };
        car.speed = tele.speed;
        car.out = false;
      }
      car.tele = tele;
      car.group.visible = Boolean(pos) && !car.out;
      if (!pos) continue;
      const idx = locate(pos[0], pos[1]);
      const y = points[idx].y;
      car.group.position.set(pos[0], y + 0.08, pos[1]);
      if (ahead) {
        const target = Math.atan2(ahead[0] - pos[0], ahead[1] - pos[1]);
        let diff = target - car.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        car.heading += diff * (playing ? 0.35 : 1);
      }
      car.model.rotation.y = car.heading;
      // Pitch with the slope of the track
      const next = points[(idx + 2) % points.length];
      const prev = points[(idx - 2 + points.length) % points.length];
      car.model.rotation.x = -Math.atan2(next.y - prev.y, next.distanceTo(prev)) * Math.cos(car.heading - Math.atan2(next.x - prev.x, next.z - prev.z));
      car.trackIndex = idx;
    }
  };

  // Running order for the tower
  const order = () => {
    if (mode === "race") {
      return cars.map((car) => {
        const laps = lapsDone(car.code, t);
        const fraction = car.trackIndex != null ? cumulative[car.trackIndex] / cumulative[cumulative.length - 1] : 0;
        const lastEnd = (replay.lap_ends[car.code] || []).filter((e) => e != null && e <= t).pop();
        const adj = lastEnd != null && t - lastEnd < 8 && fraction > 0.8 ? 0 : fraction;
        return { code: car.code, out: car.out, progress: laps >= totalLaps ? totalLaps + 1 - (lastEnd || 0) / 1e7 : laps + adj, laps };
      }).sort((a, b) => (a.out - b.out) || (b.progress - a.progress));
    }
    return cars.map((car) => ({ code: car.code, out: false, progress: car.tele.finished ? 1e6 - car.tele.lapTime : car.tele.d, tele: car.tele }))
      .sort((a, b) => b.progress - a.progress);
  };

  // ------------------------------------------------------------ camera
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let firstFrame = true;
  const updateCamera = (dt) => {
    const car = cars.find((c) => c.code === followCode && c.group.visible) || cars.find((c) => c.group.visible);
    if (cameraMode === "overview") {
      camera.position.copy(center).add(new THREE.Vector3(0, radius * 1.6, radius * 0.35));
      camera.lookAt(center);
      camera.fov = 50; camera.updateProjectionMatrix();
      return;
    }
    if (cameraMode === "free" || !car) {
      controls.update();
      return;
    }
    const p = car.group.position;
    const h = car.heading;
    const forward = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    let want; let look;
    if (cameraMode === "chase") {
      want = p.clone().addScaledVector(forward, -11).add(new THREE.Vector3(0, 3.6, 0));
      look = p.clone().addScaledVector(forward, 8).add(new THREE.Vector3(0, 1, 0));
    } else if (cameraMode === "onboard") {
      want = p.clone().addScaledVector(forward, 0.05).add(new THREE.Vector3(0, 1.15, 0));
      look = p.clone().addScaledVector(forward, 30).add(new THREE.Vector3(0, 0.6, 0));
    } else if (cameraMode === "heli") {
      want = p.clone().addScaledVector(forward, -60).add(new THREE.Vector3(30, 70, 0));
      look = p.clone();
    } else {
      // TV: fixed trackside cameras that cut as the car passes
      const n = points.length;
      const spot = Math.floor(((car.trackIndex ?? 0) + 10) / 40) * 40 % n;
      const sp = points[spot];
      const a = points[(spot + 1) % n];
      const side = new THREE.Vector3(-(a.z - sp.z), 0, a.x - sp.x).normalize();
      want = sp.clone().addScaledVector(side, 38).add(new THREE.Vector3(0, 9, 0));
      look = p.clone().add(new THREE.Vector3(0, 0.8, 0));
      camPos.copy(want);
    }
    // Chase and onboard cameras are fixed to the car (its heading is already smoothed).
    const rigid = cameraMode === "onboard" || cameraMode === "chase" || firstFrame;
    camPos.lerp(want, rigid ? 1 : 1 - Math.exp(-dt * 4));
    camLook.lerp(look, rigid ? 1 : 1 - Math.exp(-dt * 10));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.fov = cameraMode === "tv" ? Math.max(14, Math.min(55, 900 / Math.max(10, camera.position.distanceTo(p)))) : cameraMode === "onboard" ? 75 : 55;
    camera.updateProjectionMatrix();
    firstFrame = false;
    for (const other of cars) {
      const distance = other.group.position.distanceTo(camera.position);
      other.label.visible = distance > 18 && !(cameraMode === "onboard" && other === car);
      // Qualifying laps overlap on track: fade cars that would block the onboard view.
      if ((cameraMode === "onboard" || (mode === "quali" && cameraMode === "chase")) && other !== car && other.group.position.distanceTo(p) < 12) other.group.visible = false;
    }
    sun.position.copy(p).add(new THREE.Vector3(120, 220, 80));
    sun.target.position.copy(p);
  };

  // ------------------------------------------------------------ HUD
  const hudTop = target.querySelector("#hud-top");
  const tower = target.querySelector("#tower");
  const dash = target.querySelector("#dash");
  let lastHud = 0;
  const drawHud = () => {
    const rows = order();
    const leader = rows[0];
    if (mode === "race") {
      const lap = Math.min(totalLaps, (leader?.laps || 0) + 1);
      hudTop.innerHTML = `<b>${esc(race.name.toUpperCase())}</b><span>${t < (replay.race_start ?? replay.start) ? "FORMATION" : `LAP ${lap}/${totalLaps}`}</span>`;
    } else {
      hudTop.innerHTML = `<b>${esc(race.name.toUpperCase())}</b><span>QUALIFYING · ${lapTime(Math.max(0, t))}</span>`;
    }
    const maxRows = mobile ? 5 : 20;
    const shown = rows.slice(0, maxRows);
    if (followCode && !shown.some((r) => r.code === followCode)) {
      const r = rows.find((x) => x.code === followCode);
      if (r) shown.push(r);
    }
    tower.innerHTML = shown.map((r) => {
      const i = rows.indexOf(r);
      let gap = "";
      if (mode === "quali") {
        const fastest = Math.min(...cars.map((c) => quali.laps[c.code].lap_time));
        gap = r.tele.finished ? (i === 0 && r.tele.lapTime === fastest ? lapTime(r.tele.lapTime) : `+${(r.tele.lapTime - fastest).toFixed(3)}`) : `${Math.round(r.tele.speed)}`;
      } else if (r.out) gap = "OUT";
      return `<div class="row ${r.code === followCode ? "sel" : ""} ${r.out ? "out" : ""}" data-code="${r.code}"><b>${i + 1}</b><i style="background:${driverColor(r.code)}"></i><span>${r.code}</span><em>${gap}</em></div>`;
    }).join("");

    const car = cars.find((c) => c.code === followCode);
    if (!car) { dash.innerHTML = ""; return; }
    const place = rows.findIndex((r) => r.code === car.code) + 1;
    const tele = car.tele;
    const speedKmh = Math.round(tele ? tele.speed : car.speed);
    const rpm = tele?.rpm ?? 0;
    const lights = 15;
    const lit = tele ? Math.max(0, Math.min(lights, Math.round(((rpm - 9500) / 2800) * lights))) : 0;
    dash.innerHTML = `
      <div class="dash-name"><i style="background:${driverColor(car.code)}"></i>${esc(race.drivers[car.code]?.name || car.code)}</div>
      ${tele ? `<div class="revs">${Array.from({ length: lights }, (_, i) => `<span class="${i < lit ? (i < 5 ? "g" : i < 10 ? "r" : "b") : ""}"></span>`).join("")}</div>` : ""}
      <div class="dash-main"><div><div class="big">${speedKmh}</div><div class="unit">KM/H</div></div>
      ${tele ? `<div><div class="big">${Math.round(tele.gear) || "N"}</div><div class="unit">GEAR</div></div>` : `<div><div class="big">P${place}</div><div class="unit">POSITION</div></div>`}
      ${tele ? `<div class="pedals"><div class="bar"><span class="thr" style="height:${Math.round(tele.throttle)}%"></span></div><div class="bar"><span class="brk" style="height:${tele.brake > 0 ? 100 : 0}%"></span></div></div>
      <div class="drs ${tele.drs >= 10 ? "on" : ""}">DRS</div>` : ""}</div>
      ${tele ? `<div class="unit">${Math.round(rpm)} RPM</div>` : '<div class="unit">Gear, revs and pedals are only published for qualifying laps</div>'}`;
  };

  // ------------------------------------------------------------ controls
  const speedSelect = target.querySelector("#speed");
  const followSelect = target.querySelector("#follow");
  const scrub = target.querySelector("#scrub");
  const playButton = target.querySelector("#play");
  const setPlaying = (v) => { playing = v; playButton.textContent = playing ? "❚❚ Pause" : "▶ Play"; };
  const refreshControls = () => {
    speedSelect.innerHTML = SPEEDS.map((s) => `<option value="${s}" ${s === speed ? "selected" : ""}>${s}×</option>`).join("");
    followSelect.innerHTML = cars.map((c) => `<option value="${c.code}" ${c.code === followCode ? "selected" : ""}>${c.code}</option>`).join("");
    scrub.min = tMin; scrub.max = tMax; scrub.value = t;
  };
  const setMode = (m) => {
    mode = m;
    target.querySelectorAll("#mode button").forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
    if (m === "race") setupRace(); else setupQuali();
    setPlaying(false);
    firstFrame = true;
    refreshControls();
    updateCars();
    drawHud();
  };
  target.querySelectorAll("#mode button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  playButton.addEventListener("click", () => { if (t >= tMax) t = tMin; setPlaying(!playing); });
  speedSelect.addEventListener("change", () => { speed = Number(speedSelect.value); });
  followSelect.addEventListener("change", () => { followCode = followSelect.value; firstFrame = true; drawHud(); });
  target.querySelector("#camera").addEventListener("change", (e) => {
    cameraMode = e.target.value;
    controls.enabled = cameraMode === "free";
    if (cameraMode === "free") {
      const car = cars.find((c) => c.code === followCode);
      controls.target.copy(car ? car.group.position : center);
      camera.fov = 55; camera.updateProjectionMatrix();
    }
    firstFrame = true;
  });
  target.querySelector("#exaggerate").addEventListener("change", (e) => { exaggerate = e.target.checked ? 3 : 1; buildScene(); firstFrame = true; updateCars(); });
  scrub.addEventListener("input", () => { t = Number(scrub.value); firstFrame = true; updateCars(); drawHud(); });
  tower.addEventListener("pointerdown", (e) => {
    const row = e.target.closest(".row");
    if (!row) return;
    followCode = row.dataset.code; followSelect.value = followCode; firstFrame = true; drawHud();
  });
  // Click a car in the scene to follow it
  const raycaster = new THREE.Raycaster();
  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(cars.filter((c) => c.group.visible).map((c) => c.model), true)[0];
    if (hit?.object.userData.code) {
      followCode = hit.object.userData.code; followSelect.value = followCode; firstFrame = true; drawHud();
    }
  });
  let stopRecording = null;
  const recordButton = target.querySelector("#record");
  recordButton.addEventListener("click", async () => {
    if (stopRecording) {
      const stop = stopRecording; stopRecording = null;
      recordButton.textContent = "● Record";
      await stop();
      return;
    }
    stopRecording = startRecording(canvas, `f1iq-${season}-r${round}-3d-${mode}`);
    recordButton.textContent = "■ Stop";
    setPlaying(true);
  });

  const resize = () => {
    const width = stage.clientWidth;
    const height = Math.round(Math.max(320, Math.min(window.innerHeight * 0.72, width * 0.6)));
    stage.style.height = `${height}px`;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  // Free camera starts over the whole track
  camera.position.copy(center).add(new THREE.Vector3(0, radius * 1.1, radius * 0.9));
  controls.target.copy(center);

  setMode(mode);
  resize();
  let frame;
  let previous = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (playing) {
      t += dt * speed;
      if (t >= tMax) { t = tMax; setPlaying(false); }
      updateCars();
      scrub.value = t;
    }
    updateCamera(dt);
    // Cars far from the camera are drawn larger so they stay visible on the whole-track views.
    for (const car of cars) {
      const s = Math.min(10, Math.max(1, car.group.position.distanceTo(camera.position) / 90));
      car.model.scale.setScalar(s);
      car.label.position.y = 2.4 * s;
      const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360);
      car.label.scale.set(0.075 * k, 0.028 * k, 1);
    }
    if (now - lastHud > 200) { drawHud(); lastHud = now; }
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  cleanup.push(() => {
    cancelAnimationFrame(frame);
    if (stopRecording) stopRecording();
    controls.dispose();
    renderer.dispose();
  });
  onResize(resize);
}
