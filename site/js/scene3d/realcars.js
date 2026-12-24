// Detailed 2026 car models (.glb), used in the race game on computers.
// Ferrari SF-26 and Haas VF-26 by Dave Love, Audi by kevin, all CC BY 4.0 on
// Sketchfab (see assets/LICENSES.md). They were simplified and their textures
// shrunk so a full grid can race at once. Every team without its own model
// gets the Audi body painted in its colours.
import * as THREE from "../../vendor/three.min.js";

const CAR_LENGTH = 5.6;
const FILES = { ferrari: "sf26", haas: "vf26", audi: "audi26" };
const PAINT = /^livery_audi_01$/; // the Audi's plain body paint

export function modelFor(team) {
  if (/ferrari/i.test(team || "")) return "ferrari";
  if (/haas/i.test(team || "")) return "haas";
  if (/audi|sauber|kick/i.test(team || "")) return "audi";
  return null;
}

function normalise(root) {
  const holder = new THREE.Group();
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const inner = new THREE.Group();
  root.position.sub(centre);
  inner.add(root);
  const scale = CAR_LENGTH / Math.max(size.z, 0.001);
  inner.scale.setScalar(scale);
  inner.position.y = (size.y / 2) * scale;
  holder.add(inner);
  root.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    const mat = m.material;
    if (mat && mat.transparent && /glass/i.test(mat.name)) mat.depthWrite = false;
  });
  holder.userData.real = true;
  holder.userData.inner = inner;
  return holder;
}

let loading = null;
/** Loads the three models once. Resolves to { ferrari, haas, audi } templates, or null. */
export function loadRealCars(base = "assets/cars/") {
  if (loading) return loading;
  const loader = new THREE.GLTFLoader();
  const one = (file) => new Promise((resolve, reject) => loader.load(`${base}${file}.glb`, (g) => resolve(normalise(g.scene)), undefined, reject));
  loading = Promise.all(Object.entries(FILES).map(async ([k, f]) => [k, await one(f)]))
    .then((list) => Object.fromEntries(list))
    .catch((e) => { console.warn("Car models failed to load", e); return null; });
  return loading;
}

const paintCache = new Map();
function paintFor(original, colour) {
  const key = `${original.uuid}|${colour}`;
  if (!paintCache.has(key)) {
    const m = original.clone();
    m.color = new THREE.Color(colour);
    m.metalness = 0.15;
    m.roughness = 0.32;
    if ("clearcoat" in m) { m.clearcoat = 1; m.clearcoatRoughness = 0.06; }
    paintCache.set(key, m);
  }
  return paintCache.get(key);
}

/** A copy of the right model for this team; teams without their own model get the Audi in their colours. */
export function realCar(templates, team, scheme) {
  const key = modelFor(team);
  const car = (templates[key] || templates.audi).clone(true);
  if (!key || key === "audi") {
    const colour = scheme?.base;
    if (colour) car.traverse((m) => { if (m.isMesh && PAINT.test(m.material?.name || "")) m.material = paintFor(m.material, colour); });
  }
  car.userData.real = true;
  return car;
}
