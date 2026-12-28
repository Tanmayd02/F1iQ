// Detailed 3D models of the 2026 cars, split into the Garage's parts.
// The models are fan-made, by the artists credited below. Each file holds one mesh per material, so the parts are found
// from the material and from where each piece sits on the car. Positions are in metres, in the same frame as
// scene3d/car.js: +Z forward, +Y up, front axle at z = 1.78 and rear axle at z = -1.62.
import * as THREE from "../../vendor/three.min.js";
import { luminance, painter } from "../scene3d/car.js";
import { MODELS, modelFor } from "./models.js";
import { FRAMES } from "./carshape.js";

const FRONT_AXLE = 1.78; const WHEELBASE = 3.4;
const TYRE = /tyre|tire|tread|sidewall/i;


const files = new Map();
/** Phones have little memory, so they keep only the last few models. A model still on screen stays there. */
const KEEP = globalThis.matchMedia?.("(pointer: coarse)").matches ? 3 : 8;
const used = (key) => { const f = files.get(key); files.delete(key); files.set(key, f); while (files.size > KEEP) files.delete(files.keys().next().value); return f; };
/** Loads a model once and keeps it, already split into parts. */
export function loadModel(file) {
  if (!files.has(file)) {
    files.set(file, new Promise((resolve, reject) => new THREE.GLTFLoader().load(`assets/cars/${file}.glb`, resolve, undefined, reject))
      .then((g) => split(g.scene, MODELS[file])).catch((e) => { files.delete(file); throw e; }));
  }
  return used(file);
}

/** Moves the model into our frame, using its tyres to find the axles and the ground. */
function placement(root) {
  root.updateMatrixWorld(true); const all = new THREE.Box3().setFromObject(root); const mid = all.getCenter(new THREE.Vector3()).z;
  const front = new THREE.Box3(); const rear = new THREE.Box3(); const p = new THREE.Vector3();
  root.traverse((m) => {
    if (!m.isMesh || !TYRE.test(m.material.name)) return; const a = m.geometry.attributes.position;
    for (let i = 0; i < a.count; i += 1) { p.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld); (p.z > mid ? front : rear).expandByPoint(p); }
  });
  const zf = (front.min.z + front.max.z) / 2; const zr = (rear.min.z + rear.max.z) / 2; const s = WHEELBASE / (zf - zr); const x = (front.min.x + front.max.x) / 2;
  return new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-x, -Math.min(front.min.y, rear.min.y), FRONT_AXLE / s - zf));
}

/** Labels every triangle with the connected piece it belongs to, joining corners that share a position. */
function islands(pos, index) {
  const seen = new Map(); const parent = new Int32Array(pos.count).map((_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  for (let i = 0; i < pos.count; i += 1) { const key = `${Math.round(pos.getX(i) * 2000)},${Math.round(pos.getY(i) * 2000)},${Math.round(pos.getZ(i) * 2000)}`; const j = seen.get(key); if (j === undefined) seen.set(key, i); else parent[find(i)] = find(j); }
  for (let t = 0; t < index.length; t += 3) { const a = find(index[t]); parent[find(index[t + 1])] = a; parent[find(index[t + 2])] = a; }
  const boxes = new Map();
  for (let i = 0; i < pos.count; i += 1) { const r = find(i); if (!boxes.has(r)) boxes.set(r, new THREE.Box3()); boxes.get(r).expandByPoint(new THREE.Vector3(pos.getX(i), pos.getY(i), pos.getZ(i))); }
  return { find, boxes };
}

/** The part at a point of the car. b: the box of the connected piece it is on. painted: it is bodywork. */
function partAt(name, painted, x, y, z, b) {
  const ax = Math.abs(x); const cy = (b.min.y + b.max.y) / 2; const long = b.max.z - b.min.z; const wide = b.max.x - b.min.x; const oneSide = b.min.x * b.max.x > 0;
  if (TYRE.test(name)) return "tyres";
  const front = z > 0; const axle = front ? FRONT_AXLE : FRONT_AXLE - WHEELBASE; const reach = Math.hypot(z - axle, y - 0.35);
  if (/disc/i.test(name)) return "brake-ducts";
  if (ax > (front ? 0.6 : 0.56) && reach < 0.42 && oneSide && long < 1) return ax > (front ? 0.67 : 0.6) && reach < 0.27 && /hub|nut|chrome|metal|material|_wheel$/i.test(name) ? "tyres" : "brake-ducts";
  // Suspension arms: slim pieces on one side, reaching across the gap to the wheel.
  if (!(painted && z < 0 && z > CUT.tail) && !(z < -1.78 && ax > 0.36) && oneSide && wide > 0.17 && long < 0.95 && ax < 0.68 && y > 0.16 && y < 0.68 && (z > 1.05 && z < 2.1 ? ax > 0.18 : z < -1 && z > -2.05 && ax > 0.1 && ax < 0.52)) return front ? "front-suspension" : "rear-suspension";
  if (z > CUT.nose) return ax < 0.175 && y > 0.2 && !(oneSide && wide > 0.3) ? "nose" : ax < 0.36 && y > 0.45 ? "nose" : "front-wing";
  if (z > CUT.bulkhead) return ax > 0.45 ? "brake-ducts" : y < CUT.tray ? "floor" : "nose";
  if (z < CUT.tail) {
    if (y > 0.6 && z > -1.62 && ax < 0.25) return "sidepods"; // the end of the engine cover
    if (y > 0.6 || (ax > 0.4 && y > 0.38 && z < -1.72)) return "rear-wing";
    if (z < -1.95 && ax < 0.12 && y > 0.2) return y > 0.46 ? "rear-wing" : "rear-structure";
    if (y < 0.4 && !(ax < 0.12 && y > 0.25)) return "diffuser";
    return painted ? "sidepods" : ax > 0.2 ? "rear-suspension" : "gearbox";
  }
  if (oneSide && ax > 0.36 && y > 0.6 && z > 0.3 && long < 0.45) return "cockpit"; // mirrors
  if (y < CUT.tray && z > 0.6) return "floor";
  if (y < CUT.floor || (!painted && ax > 0.3 && y < 0.21) || (!painted && ax > 0.3 && y < 0.5 && (z > 0.3 || cy < 0.3))) return "floor";
  if (z > CUT.airbox) return y > CUT.halo && !(ax < 0.2 && z < 0.45) && ax < 0.5 ? "halo" : ax < 0.36 || z > 0.95 ? "cockpit" : "sidepods";
  return "sidepods";
}
/** Where one part ends and the next begins. Triangles are cut along these, so the parts come apart cleanly. */
const CUT = { nose: 2.12, bulkhead: 1.45, airbox: 0.16, tail: -1.5, floor: 0.15, tray: 0.27, halo: 0.755 };
const PLANES = [["z", CUT.nose], ["z", CUT.bulkhead], ["z", CUT.airbox], ["z", CUT.tail], ["y", CUT.floor], ["y", CUT.tray, 0.6], ["y", CUT.halo, 0], ["x", 0.36, 0], ["x", -0.36, 0], ["x", 0.175, 1.9], ["x", -0.175, 1.9]];

/** Cuts every triangle that crosses a plane into pieces on either side. data: arrays by attribute, each with a size. */
function slice(data, index, axis, at, from = -9) {
  const pos = data.position.list; const k = "xyz".indexOf(axis); const out = []; const made = new Map();
  const side = (i) => pos[i * 3 + k] - at;
  const between = (i, j) => {
    const key = i < j ? `${i},${j}` : `${j},${i}`; if (made.has(key)) return made.get(key);
    const t = side(i) / (side(i) - side(j)); const id = pos.length / 3;
    for (const { list, size } of Object.values(data)) for (let c = 0; c < size; c += 1) list.push(list[i * size + c] + (list[j * size + c] - list[i * size + c]) * t);
    made.set(key, id); return id;
  };
  for (let t = 0; t < index.length; t += 3) {
    const tri = [index[t], index[t + 1], index[t + 2]]; const s = tri.map(side); const up = s.filter((v) => v > 1e-5).length; const down = s.filter((v) => v < -1e-5).length;
    if (!up || !down || up + down < 3 || pos[tri[0] * 3 + 2] < from) { out.push(...tri); continue; }
    const lone = s.findIndex((v) => (up === 1 ? v > 0 : v < 0)); const [a, b, c] = [tri[lone], tri[(lone + 1) % 3], tri[(lone + 2) % 3]]; const p = between(a, b); const q = between(a, c);
    out.push(a, p, q, p, b, c, p, c, q);
  }
  return out;
}

/** Splits the loaded scene into { part: [{ geometry, material }] }. Pieces share the model's vertices, so this costs little memory. */
async function split(root, info) {
  const place = placement(root); const parts = {};
  const meshes = []; root.traverse((m) => { if (m.isMesh) meshes.push(m); }); let since = performance.now();
  for (const m of meshes) {
    // Let the page breathe between meshes, so scrolling stays smooth on phones while a car loads.
    if (performance.now() - since > 12) { await new Promise((r) => { setTimeout(r); }); since = performance.now(); }
    const src = m.geometry; const n = src.attributes.position.count; const matrix = place.clone().multiply(m.matrixWorld); const turn = new THREE.Matrix3().getNormalMatrix(matrix); const v = new THREE.Vector3();
    const paint = info.paint.test(m.material.name); const trim = info.trim.test(m.material.name); const data = { position: { size: 3, list: [] }, normal: { size: 3, list: [] } };
    for (let i = 0; i < n; i += 1) { v.fromBufferAttribute(src.attributes.position, i).applyMatrix4(matrix); data.position.list.push(v.x, v.y, v.z); v.fromBufferAttribute(src.attributes.normal, i).applyMatrix3(turn).normalize(); data.normal.list.push(v.x, v.y, v.z); }
    for (const k of ["uv", "uv1"]) if (src.attributes[k]) { const list = []; for (let i = 0; i < n; i += 1) list.push(src.attributes[k].getX(i), src.attributes[k].getY(i)); data[k] = { size: 2, list }; }
    let index = src.index ? Array.from(src.index.array) : Array.from({ length: n }, (_, i) => i);
    if (!TYRE.test(m.material.name) && !/hub|disc|_wheel$/i.test(m.material.name)) for (const [axis, at, from] of PLANES) index = slice(data, index, axis, at, from);
    const shared = Object.fromEntries(Object.entries(data).map(([k, { size, list }]) => [k, new THREE.BufferAttribute(new Float32Array(list), size)])); const { position } = shared;
    const { find, boxes } = islands(position, index); const lists = {};
    for (let t = 0; t < index.length; t += 3) {
      const [a, b, c] = [index[t], index[t + 1], index[t + 2]]; const mid = (get) => (position[get](a) + position[get](b) + position[get](c)) / 3;
      const x = mid("getX"); const z = mid("getZ"); const id = partAt(m.material.name, paint || trim, x, mid("getY"), z, boxes.get(find(a)));
      // Wheels, brakes and suspension move sideways when the car comes apart, so each corner is its own piece.
      const corner = id === "tyres" || id === "brake-ducts" || id.endsWith("suspension") ? `${id}|${z > 0 ? "f" : "r"}${x > 0 ? 1 : -1}` : id;
      (lists[corner] ||= []).push(a, b, c);
    }
    for (const [key, list] of Object.entries(lists)) {
      const g = new THREE.BufferGeometry(); for (const [k, attribute] of Object.entries(shared)) g.setAttribute(k, attribute);
      g.setIndex(list); const [id, corner] = key.split("|"); (parts[id] ||= []).push({ geometry: g, material: m.material, corner, paint, trim });
    }
  }
  return parts;
}

// ------------------------------------------------------------------ paint

const MAP = { w: 768, h: 128, z0: -3, z1: 3, y1: 1.2 };
/** The scheme's rules as a picture seen from the side: body and sidepods, for the left and the right. Read per pixel, so edges stay sharp. */
function paintMap(scheme) {
  const { byRules, bodyPaint, defaultPod } = painter(scheme); const { w, h } = MAP; const data = new Uint8Array(w * h * 4 * 4);
  const tiles = [-1, 1].flatMap((k) => [[bodyPaint, k * 0.1], [byRules("pod", defaultPod, k * 0.6), 0]]); const c = new THREE.Color();
  // The rules hand back a few shared colour objects, so convert each one once (this map is ~400,000 pixels)
  const rgb = new Map(); const bytes = (k) => { let v = rgb.get(k); if (!v) { c.copy(k).convertLinearToSRGB(); v = [c.r * 255, c.g * 255, c.b * 255]; rgb.set(k, v); } return v; };
  tiles.forEach(([colour, x], tile) => { for (let j = 0; j < h; j += 1) { const y = ((j + 0.5) / h) * MAP.y1; for (let i = 0; i < w; i += 1) { const v = bytes(colour(x, y, MAP.z0 + ((i + 0.5) / w) * (MAP.z1 - MAP.z0))); const at = ((tile * h + j) * w + i) * 4; data[at] = v[0]; data[at + 1] = v[1]; data[at + 2] = v[2]; data[at + 3] = 255; } } });
  const t = new THREE.DataTexture(data, w, h * 4); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

/** The livery as flat pictures for a blueprint view: { body: data URL, "front-wing": colour, ... }. Sampled from the same rules as the 3D paint. */
export function paintPicture(scheme, view) {
  const { byRules, bodyPaint, defaultPod, second, base, partPaint } = painter(scheme); const [fx, fy, fw, fh] = FRAMES[view]; const w = Math.round(fw / 10); const h = Math.round(fh / 10);
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; const g = canvas.getContext("2d"); const pic = g.createImageData(w, h); const c = new THREE.Color(); const pods = [-1, 1].map((k) => byRules("pod", defaultPod, k * 0.6));
  for (let j = 0; j < h; j += 1) for (let i = 0; i < w; i += 1) {
    const u = (fx + (i + 0.5) * 10) / 1000; const v = (fy + (j + 0.5) * 10) / 1000; let x; let y; let z;
    if (view === "side") [x, y, z] = [0.5, -v, FRONT_AXLE - u]; else if (view === "top") [x, y, z] = [v, Math.abs(v) > 0.34 ? 0.5 : 0.7, FRONT_AXLE - u]; else [x, y, z] = [view === "front" ? u : -u, -v, Math.abs(u) > 0.34 ? (view === "front" ? 0.4 : -1) : view === "front" ? (-v > 0.6 ? -0.2 : 2) : -1.4];
    const pod = (view === "side" ? z < 0.65 && z > -1.5 : Math.abs(x) > 0.34) && y < 0.66; c.copy((pod ? pods[x > 0 ? 1 : 0] : bodyPaint)(pod ? x : Math.sign(x) * 0.1, y, z)).convertLinearToSRGB();
    pic.data.set([c.r * 255, c.g * 255, c.b * 255, 255], (j * w + i) * 4);
  }
  g.putImageData(pic, 0, 0); const hex = (k) => `#${k.getHexString()}`;
  return { body: canvas.toDataURL(), "front-wing": hex(partPaint("frontWing", luminance(second) > 0.02 ? second : base)), "rear-wing": hex(partPaint("rearWing", second)), halo: hex(partPaint("halo", second)) };
}

/** Glossy paint that takes its colour from paintMap by where each pixel is on the car. */
export function rulePaint(scheme, options = {}) {
  const map = paintMap(scheme); const m = new THREE.MeshPhysicalMaterial({ userData: { finish: "paint" }, roughness: 0.36, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.07, side: THREE.DoubleSide, ...options });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.carPaint = { value: map };
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 onCar;").replace("#include <begin_vertex>", "#include <begin_vertex>\nonCar = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 onCar;\nuniform sampler2D carPaint;").replace("#include <color_fragment>", `#include <color_fragment>
      float tile = (onCar.x > 0.0 ? 2.0 : 0.0) + (abs(onCar.x) > 0.34 && onCar.y < 0.66 ? 1.0 : 0.0);
      float up = clamp(onCar.y / ${MAP.y1.toFixed(1)}, 0.01, 0.99);
      diffuseColor.rgb *= texture2D(carPaint, vec2((onCar.z - ${MAP.z0.toFixed(1)}) / ${(MAP.z1 - MAP.z0).toFixed(1)}, (tile + up) / 4.0)).rgb;`);
  };
  m.customProgramCacheKey = () => "car-paint"; m.addEventListener("dispose", () => map.dispose());
  return m;
}

/** Black tyres with the red band of the soft compound, for models that come without tyre textures. */
function tyreMaterial() {
  const m = new THREE.MeshStandardMaterial({ userData: { finish: "rubber" }, color: "#17171a", roughness: 0.82, side: THREE.DoubleSide });
  m.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 onCar;").replace("#include <begin_vertex>", "#include <begin_vertex>\nonCar = position;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 onCar;").replace("#include <color_fragment>", `#include <color_fragment>
      vec2 hub = vec2(onCar.z - (onCar.z > 0.0 ? ${FRONT_AXLE.toFixed(2)} : ${(FRONT_AXLE - WHEELBASE).toFixed(2)}), onCar.y - 0.35); float far = length(hub); float blur = fwidth(far) + 0.001;
      float band = smoothstep(0.268 - blur, 0.268 + blur, far) * (1.0 - smoothstep(0.284 - blur, 0.284 + blur, far)) * smoothstep(0.36, 0.42, abs(hub.x / max(far, 0.01)));
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.75, 0.01, 0.02), band);`);
  };
  m.customProgramCacheKey = () => "tyre-band"; return m;
}
/** Colours for the dark parts of models that come without textures: [material name, colour, roughness, metalness, finish]. */
const PLAIN = [[/tread|sidewall/i], [/chrome/i, "#9a9ea6", 0.25, 0.9, "metal"], [/disc/i, "#3a3a40", 0.7, 0.3, "disc"], [/hub|_wheel$/i, "#26272c", 0.35, 0.6, "metal"], [/light|red/i, "#5a0d10", 0.4, 0, "light"], [/./, "#1a1b1f", 0.5, 0.35, "carbon"]];

/**
 * The detailed car: { id: THREE.Group }, plus materials to dispose. Resolves to null when this car has no model.
 * original: keep the livery in the model's own textures, when it has one.
 */
export async function detailedParts(car, scheme, { original = false } = {}) {
  const info = modelFor(car); if (!info) return null;
  const pieces = await loadModel(info.file); const keep = original && info.own && info.textured; const made = []; const make = (m) => { made.push(m); return m; };
  const { second, base, partPaint } = painter(scheme); const gloss = (color) => make(new THREE.MeshPhysicalMaterial({ userData: { finish: "paint" }, color, roughness: 0.36, metalness: 0.12, clearcoat: 1, clearcoatRoughness: 0.07, side: THREE.DoubleSide }));
  const body = keep ? null : make(rulePaint(scheme));
  const flat = keep ? {} : { "front-wing": gloss(partPaint("frontWing", luminance(second) > 0.02 ? second : base)), "rear-wing": gloss(partPaint("rearWing", second)), halo: gloss(partPaint("halo", second)) };
  const dull = new Map();
  const plain = (m) => { const at = PLAIN.findIndex(([name]) => name.test(m.name.replace(/redbull/i, ""))); if (!dull.has(at)) { const [, color, roughness, metalness, finish] = PLAIN[at]; dull.set(at, make(at ? new THREE.MeshStandardMaterial({ color, roughness, metalness, side: THREE.DoubleSide, userData: { finish } }) : tyreMaterial())); } return dull.get(at); };
  const groups = {};
  for (const [id, list] of Object.entries(pieces)) {
    const g = groups[id] = new THREE.Group();
    for (const p of list) {
      if (p.trim && !keep) continue; // logos and numbers belong to the original livery
      const mesh = new THREE.Mesh(p.geometry, p.paint && !keep ? flat[id] || body : info.plain || info.dark?.test(p.material.name) ? plain(p.material) : p.material); mesh.castShadow = true; mesh.receiveShadow = true;
      if (p.corner) mesh.userData.corner = [p.corner[0], Number(p.corner.slice(1))]; g.add(mesh);
    }
  }
  return { groups, materials: made, info };
}

/** A model shown whole, in its own paint, for cars that don't come apart. Same shape of result as detailedParts. */
export async function wholeCar(info) {
  const key = info.file; if (!files.has(key)) files.set(key, new Promise((resolve, reject) => new THREE.GLTFLoader().load(`assets/cars/${key}.glb`, (g) => resolve(g.scene), undefined, reject)).catch((e) => { files.delete(key); throw e; }));
  const root = (await used(key)).clone(true); const box = new THREE.Box3().setFromObject(root); const size = box.getSize(new THREE.Vector3()); const mid = box.getCenter(new THREE.Vector3()); const k = 4.95 / size.z;
  root.position.sub(new THREE.Vector3(mid.x, box.min.y, mid.z)); const g = new THREE.Group(); g.add(root); g.scale.setScalar(k);
  root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  return { groups: { car: g }, materials: [], info };
}
