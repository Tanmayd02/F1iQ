// Detailed 2026 car models (.glb), used in the race game on computers.
// Ferrari SF-26, Haas VF-26 and Cadillac MAC-26 by Dave Love, Audi by kevin,
// Red Bull RB-22 and Aston Martin AMR-26 by Abu Saif, all CC BY 4.0 on
// Sketchfab (see assets/LICENSES.md). They were simplified and their textures
// shrunk so a full grid can race at once. The Red Bull and Aston Martin files
// come without paint, so they are painted here in the team colours. Teams with
// no model of their own drive the Red Bull body painted in their colours.
import * as THREE from "../../vendor/three.min.js";
import { detailedParts } from "../garage/realmodel.js";
import { addDecals } from "./decals.js";

const CAR_LENGTH = 5.6;

// file, and which materials get which team colour (base, second, accent).
// Tyres and dark parts of the unpainted models get fixed colours.
const DARK = { "tread|sidewall": "#161616", "carbon|generics|cinture|wheel|steering": "#1b1c1f", "chrome": "#9a9ea6" };
const MODELS = {
  ferrari: { file: "sf26", match: /ferrari/i },
  haas: { file: "vf26", match: /haas/i },
  cadillac: { file: "mac26", match: /cadillac/i },
  audi: { file: "audi26", match: /audi|sauber|kick/i, paint: { "^livery_audi_01$": "base" } },
  redbull: { file: "rb22", match: /^(?!.*racing bulls).*red bull/i, paint: { "redbull_paint": "base", "redbull_decals": "second", "redbull_color|redbull_number": "accent", ...DARK } },
  aston: { file: "amr26", match: /aston/i, paint: { "force_india_paint": "base", "force_india_decals": "second", "force_india_color|force_india_number": "accent", ...DARK } },
};
const FALLBACK = "redbull"; // the body other teams get, in their colours

export const MODEL_FILES = Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, `${m.file}.glb`]));

export function modelFor(team) {
  for (const [k, m] of Object.entries(MODELS)) if (m.match.test(team || "")) return k;
  return null;
}

function normalise(root) {
  const holder = new THREE.Group();
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const inner = new THREE.Group();
  root.position.sub(centre);
  inner.add(root);
  const scale = CAR_LENGTH / Math.max(size.z, 1e-6);
  root.position.multiplyScalar(1); // centre is in the model's own units
  inner.scale.setScalar(scale);
  inner.position.y = (size.y / 2) * scale;
  holder.add(inner);
  root.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = true;
    m.receiveShadow = true;
    const mat = m.material;
    if (mat && /glass/i.test(mat.name)) { mat.transparent = true; mat.opacity = Math.min(mat.opacity, 0.55); mat.depthWrite = false; }
  });
  holder.userData.real = true;
  return holder;
}

let loading = null;
/** Loads the models once (all of them, or only the keys given). Resolves to { ferrari, haas, ... } templates, or null. */
export function loadRealCars(base = "assets/cars/", only = null) {
  if (loading) return loading;
  const loader = new THREE.GLTFLoader();
  const one = (file) => new Promise((resolve, reject) => loader.load(`${base}${file}.glb`, (g) => resolve(normalise(g.scene)), undefined, reject));
  const list = Object.entries(MODELS).filter(([k]) => !only || only.includes(k));
  loading = Promise.all(list.map(async ([k, m]) => [k, await one(m.file).catch((e) => { console.warn(m.file, e); return null; })]))
    .then((got) => {
      const out = Object.fromEntries(got.filter(([, t]) => t));
      return Object.keys(out).length ? out : null;
    });
  return loading;
}

// ------------------------------------------------------------ painted liveries
// Teams whose model has its livery in its own textures keep it. Every other team
// (Red Bull and Aston Martin, whose files have no paint, Audi, and the teams with
// no model) is painted by the Garage's livery rules: each team's colours placed
// where the real 2026 car has them, per pixel, on the shared model bodies.
const TEXTURED = ["ferrari", "haas", "cadillac"];
const GARAGE_ID = [[/ferrari/i, "ferrari"], [/haas/i, "haas"], [/cadillac/i, "cadillac"], [/racing bulls|rb f1|visa/i, "racing-bulls"], [/red bull/i, "red-bull"], [/aston/i, "aston-martin"], [/audi|sauber|kick/i, "audi"]];
const garageId = (team) => (GARAGE_ID.find(([re]) => re.test(team || ""))?.[1]) || String(team || "team").toLowerCase().replace(/[^a-z]+/g, "-");
export const hasOwnTexture = (team) => TEXTURED.includes(modelFor(team));

/** Builds one painted car per team that needs painting. Resolves to Map(team -> template). */
export async function paintedCars(teams, { sponsors = true } = {}) {
  const out = new Map();
  await Promise.all(teams.map(async ({ team, scheme }) => {
    if (hasOwnTexture(team)) return;
    try {
      const made = await detailedParts({ season: 2026, id: garageId(team) }, scheme);
      if (!made) return;
      const body = new THREE.Group();
      for (const g of Object.values(made.groups)) body.add(g);
      // The Garage's frame has the front axle at z = 1.78 and the ground at y = 0: centre it like the other models
      const box = new THREE.Box3().setFromObject(body);
      const mid = box.getCenter(new THREE.Vector3());
      body.position.set(-mid.x, -box.min.y, -mid.z);
      const holder = new THREE.Group();
      holder.add(body);
      const k = CAR_LENGTH / Math.max(0.001, box.max.z - box.min.z);
      holder.scale.setScalar(k);
      holder.userData.real = true;
      if (sponsors) addDecals(holder, team);
      out.set(team, holder);
    } catch (e) { console.warn("Livery for", team, e); }
  }));
  return out;
}

const paintCache = new Map();
function paintFor(original, colour, glossy) {
  const key = `${original.uuid}|${colour}`;
  if (!paintCache.has(key)) {
    const m = original.clone();
    m.color = new THREE.Color(colour);
    m.map = null;
    if (glossy) {
      m.metalness = 0.2;
      m.roughness = 0.3;
      if ("clearcoat" in m) { m.clearcoat = 1; m.clearcoatRoughness = 0.05; }
    } else {
      m.roughness = Math.min(m.roughness ?? 0.6, 0.6);
    }
    m.needsUpdate = true;
    paintCache.set(key, m);
  }
  return paintCache.get(key);
}

function paint(car, rules, scheme) {
  const list = Object.entries(rules).map(([pattern, role]) => [new RegExp(pattern, "i"), role]);
  car.traverse((m) => {
    if (!m.isMesh || !m.material) return;
    const name = m.material.name || "";
    const hit = list.find(([re]) => re.test(name));
    if (!hit) return;
    const role = hit[1];
    const colour = role.startsWith("#") ? role : scheme?.[role] || scheme?.base;
    if (colour) m.material = paintFor(m.material, colour, !role.startsWith("#"));
  });
}

/** A copy of the right model for this team, painted where the model has no paint of its own. */
export function realCar(templates, team, scheme) {
  const key = modelFor(team);
  const use = templates[key] ? key : FALLBACK;
  const car = templates[use].clone(true);
  const rules = MODELS[use].paint;
  if (rules) paint(car, rules, scheme);
  car.userData.real = true;
  return car;
}

// ------------------------------------------------------------ 2010 cars
// The "Free F1 2010 Pack" by Dave Love (CC BY 4.0), split into one file per car.
// Today's teams drive the 2010 car of the team they grew out of where there is one.
const CARS_2010 = [
  ["car05", /^(?!.*racing bulls).*red bull/i, "Red Bull RB6"],
  ["car07", /mclaren/i, "McLaren MP4-25"],
  ["car11", /ferrari/i, "Ferrari F10"],
  // The pack's Mercedes (car06) has no engine cover or sidepods, so Mercedes drives the silver McLaren
  ["car07", /mercedes/i, "McLaren MP4-25 (for Mercedes)"],
  ["car12", /williams/i, "Williams FW32"],
  ["car04", /alpine|renault/i, "Renault R30"],
  ["car09", /aston|force india|racing point/i, "Force India VJM03"],
  ["car02", /racing bulls|rb f1|toro rosso|alphatauri|visa/i, "Toro Rosso STR5"],
  ["car03", /audi|sauber|kick/i, "Sauber C29"],
  ["car10", /lotus/i, "Lotus T127"],
  ["car08", /haas|hrt|hispania/i, "HRT F110"],
  ["car01", /cadillac|virgin|marussia/i, "Virgin VR-01"],
];
export const CLASSIC_FILES = CARS_2010.map(([file, , name]) => ({ file: `2010/${file}.glb`, name }));

let classicLoading = null;
/** Loads the twelve 2010 cars once. Resolves to { car01: template, ... } or null. */
export function loadClassicCars(base = "assets/cars/") {
  if (classicLoading) return classicLoading;
  const loader = new THREE.GLTFLoader();
  const one = (file) => new Promise((resolve, reject) => loader.load(`${base}2010/${file}.glb`, (g) => resolve(normalise(g.scene)), undefined, reject));
  classicLoading = Promise.all(CARS_2010.map(async ([file]) => [file, await one(file).catch(() => null)]))
    .then((list) => {
      const out = Object.fromEntries(list.filter(([, t]) => t));
      return Object.keys(out).length ? out : null;
    });
  return classicLoading;
}

/** The 2010 car for a team (by lineage); teams without one get a car picked from their name. */
export function classicCar(templates, team) {
  const hit = CARS_2010.find(([file, re]) => re.test(team || "") && templates[file]);
  let file = hit?.[0];
  if (!file) {
    const keys = Object.keys(templates);
    let h = 0; for (const ch of team || "") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    file = keys[h % keys.length];
  }
  const car = templates[file].clone(true);
  car.userData.real = true;
  return car;
}
