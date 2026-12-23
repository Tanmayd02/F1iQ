// The exploded 3D car: every component is its own piece, so it can be pulled apart, hidden, or looked at alone.
// Illustrative geometry built from code, in metres: +Z forward, +Y up. Not a team's CAD.
import * as THREE from "../../vendor/three.min.js";
import { painter, loft, plate, boxG, rod, colorize, luminance, sharedMaterials, paintMaterial, sidewallMaterial } from "../scene3d/car.js";
import { cleanup } from "../lifecycle.js";
import { features } from "./carshape.js";

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Where each component goes when the car is pulled apart. */
const AWAY = {
  "front-wing": [0, -0.05, 1.5], nose: [0, 0.35, 0.95], "front-suspension": [0, 0, 0.35], "brake-ducts": [0, 0, 0], halo: [0, 1.15, 0.1], cockpit: [0, 0.25, 0.1],
  sidepods: [0, 1.0, -0.35], floor: [0, -0.75, 0], diffuser: [0, -0.55, -0.75], "energy-store": [0, 0.1, -0.25], "power-unit": [0, 0.15, -0.6], gearbox: [0, 0.15, -1.0],
  "rear-suspension": [0, 0.05, -1.0], "rear-structure": [0, 0.2, -1.6], "rear-wing": [0, 0.75, -1.7], tyres: [0, 0, 0],
};
const BODYWORK = new Set(["sidepods", "nose", "halo"]);

/** Builds the parts: { id: THREE.Group }. */
function buildParts(car, scheme) {
  const m = sharedMaterials(); const paint = paintMaterial(); const next = car.season === 2026; const f = features(car);
  const { base, second, accent, byRules, bodyPaint, defaultPod, partPaint } = painter(scheme);
  const parts = Object.fromEntries(Object.keys(AWAY).map((id) => [id, new THREE.Group()]));
  const mats = {
    engine: new THREE.MeshStandardMaterial({ color: "#8d9099", roughness: 0.35, metalness: 0.9 }), head: new THREE.MeshStandardMaterial({ color: "#c0392b", roughness: 0.4, metalness: 0.5 }),
    battery: new THREE.MeshStandardMaterial({ color: "#1aa88f", roughness: 0.45, metalness: 0.35 }), motor: new THREE.MeshStandardMaterial({ color: "#facc15", roughness: 0.35, metalness: 0.6 }),
    hot: new THREE.MeshStandardMaterial({ color: "#a8765a", roughness: 0.4, metalness: 0.9 }), box: new THREE.MeshStandardMaterial({ color: "#4b5160", roughness: 0.45, metalness: 0.7 }),
    disc: new THREE.MeshStandardMaterial({ color: "#3a3a40", roughness: 0.7, metalness: 0.2 }), caliper: new THREE.MeshStandardMaterial({ color: "#d9a441", roughness: 0.3, metalness: 0.8 }),
    rad: new THREE.MeshStandardMaterial({ color: "#6c7a92", roughness: 0.6, metalness: 0.6 }), light: new THREE.MeshStandardMaterial({ color: "#ff2020", emissive: "#ff2020", emissiveIntensity: 1.4 }),
    rodHi: new THREE.MeshStandardMaterial({ color: "#ffd23f", roughness: 0.4, metalness: 0.3, emissive: "#5a4200" }),
  };
  const add = (id, g, mat, at = null) => { const mesh = new THREE.Mesh(g, mat); if (at) mesh.position.set(...at); parts[id].add(mesh); return mesh; };
  const painted = (id, g, color) => add(id, color ? colorize(g, color) : g, paint);
  const W = next ? 0.95 : 1.0;

  // Nose and survival cell: one body cut in two at the front bulkhead.
  painted("nose", loft([{ z: 2.7, w: 0.05, yb: 0.2, yt: 0.28, n: 2 }, { z: 2.5, w: 0.11, yb: 0.17, yt: 0.33, n: 2.2 }, { z: 2.1, w: 0.17, yb: 0.16, yt: 0.44, n: 2.4 }, { z: 1.66, w: 0.225, yb: 0.13, yt: 0.55, n: 2.8 }], bodyPaint, 72, 26));
  painted("cockpit", loft([{ z: 1.64, w: 0.23, yb: 0.12, yt: 0.55, n: 2.8 }, { z: 1.15, w: 0.3, yb: 0.11, yt: 0.66, n: 3 }, { z: 0.75, w: 0.36, yb: 0.1, yt: 0.7, n: 3.2 }, { z: 0.2, w: 0.4, yb: 0.1, yt: 0.72, n: 3.4 }, { z: -0.12, w: 0.38, yb: 0.1, yt: 0.74, n: 3.2 }], bodyPaint, 80, 26));
  add("cockpit", loft([{ z: 0.78, w: 0.18, yb: 0.66, yt: 0.73, n: 2 }, { z: 0.45, w: 0.28, yb: 0.66, yt: 0.745, n: 2.6 }, { z: 0.05, w: 0.27, yb: 0.66, yt: 0.745, n: 2.6 }, { z: -0.05, w: 0.2, yb: 0.66, yt: 0.76, n: 2 }], () => new THREE.Color("#0b0b0d"), 18), m.dark);
  painted("cockpit", new THREE.SphereGeometry(0.15, 22, 16).scale(0.95, 1, 1.1).translate(0, 0.83, 0.32), partPaint("helmet", luminance(scheme.base) > 0.6 ? second : base));
  add("cockpit", new THREE.SphereGeometry(0.152, 20, 8, Math.PI * 0.15, Math.PI * 0.7, Math.PI * 0.38, Math.PI * 0.2).scale(0.96, 1, 1.12).translate(0, 0.83, 0.32), m.visor);
  add("cockpit", new THREE.TorusGeometry(0.12, 0.018, 8, 24).rotateX(-0.5).translate(0, 0.68, 0.6), m.dark);
  for (const k of [-1, 1]) {
    painted("cockpit", boxG(0.16, 0.07, 0.05, k * 0.6, 0.78, 0.82), partPaint("mirrors", base));
    add("cockpit", rod(V(k * 0.34, 0.62, 0.85), V(k * 0.55, 0.76, 0.82), 0.012), m.carbon);
  }

  // Halo
  const bar = new THREE.CatmullRomCurve3([[-0.33, 0.72, -0.02], [-0.35, 0.92, 0.25], [-0.22, 0.98, 0.62], [0, 0.99, 0.74], [0.22, 0.98, 0.62], [0.35, 0.92, 0.25], [0.33, 0.72, -0.02]].map((p) => V(...p)));
  add("halo", new THREE.TubeGeometry(bar, 48, 0.03, 10), m.carbon); add("halo", rod(V(0, 0.7, 0.95), V(0, 0.985, 0.75), 0.03), m.carbon);

  // Engine cover, roll hoop, sidepods, radiators
  painted("sidepods", loft([{ z: -0.13, w: 0.37, yb: 0.42, yt: 0.98, n: 3 }, { z: -0.55, w: 0.33, yb: 0.36, yt: 0.95, n: 2.8 }, { z: -1.05, w: 0.26, yb: 0.3, yt: 0.8, n: 2.6 }, { z: -1.6, w: 0.17, yb: 0.27, yt: 0.58, n: 2.4 }, { z: -1.95, w: 0.12, yb: 0.27, yt: 0.45, n: 2.2 }], bodyPaint, 88, 30));
  add("sidepods", loft([{ z: -0.1, w: 0.12, yb: 0.82, yt: 0.97, n: 2.4 }, { z: -0.16, w: 0.1, yb: 0.84, yt: 0.95, n: 2.4 }], () => new THREE.Color("#050505"), 14), m.dark);
  const fin = new THREE.Shape(); const tall = f.fin === "large" ? 0.4 : 0.3;
  fin.moveTo(0, 0); fin.lineTo(1.25, 0); fin.lineTo(1.25, 0.08 + (tall - 0.3)); fin.quadraticCurveTo(0.6, tall - 0.06, 0, tall);
  painted("sidepods", new THREE.ExtrudeGeometry(fin, { depth: 0.015, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-0.0075, 0.7, -0.45), partPaint("fin", accent));
  const slope = f.pod === "steep" ? -0.12 : f.pod === "downwash" ? -0.06 : 0; const cut = f.pod === "undercut" ? 0.12 : 0;
  for (const k of [-1, 1]) {
    painted("sidepods", loft([
      { z: 0.75, x: k * 0.56, w: 0.2, yb: 0.24 + cut, yt: 0.54, n: 4 }, { z: 0.55, x: k * 0.59, w: 0.25, yb: 0.18 + cut, yt: 0.58, n: 4 }, { z: 0, x: k * 0.57, w: 0.26, yb: 0.2 + cut, yt: 0.55 + slope / 2, n: 3.4 },
      { z: -0.6, x: k * 0.5, w: 0.21, yb: 0.17 + cut / 2, yt: 0.47 + slope, n: 3 }, { z: -1.2, x: k * 0.38, w: 0.13, yb: 0.14, yt: 0.36 + slope, n: 2.6 }, { z: -1.55, x: k * 0.28, w: 0.07, yb: 0.13, yt: 0.25, n: 2.2 },
    ], byRules("pod", defaultPod, k * 0.6), 80, 30));
    add("sidepods", boxG(0.34, 0.15, 0.03, k * 0.57, 0.45, 0.765), m.dark);
    add("power-unit", new THREE.BoxGeometry(0.08, 0.34, 0.62).rotateY(k * 0.5).rotateZ(k * 0.35).translate(k * 0.5, 0.36, 0.1), mats.rad);
  }

  // Floor and diffuser
  const half = 0.82 * W; const fs = new THREE.Shape();
  [[-0.3, 1.35], [-half, 0.75], [-half, -1.3], [-0.52, -1.62], [0.52, -1.62], [half, -1.3], [half, 0.75], [0.3, 1.35]].forEach(([x, y], i) => (i ? fs.lineTo(x, y) : fs.moveTo(x, y)));
  add("floor", new THREE.ExtrudeGeometry(fs, { depth: 0.03, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, 0.09, 0), m.carbon);
  add("floor", boxG(0.3, 0.012, 2.7, 0, 0.05, -0.15), mats.hot);
  for (const k of [-1, 1]) {
    for (let i = 0; i < 3; i += 1) add("floor", boxG(0.012, 0.2 - i * 0.03, 0.3, k * (0.4 + i * 0.1), 0.18, 1.02 - i * 0.13), m.carbon);
    add("floor", boxG(0.012, 0.07, 1.3, k * (half - 0.02), 0.13, -0.4), m.carbon);
    if (next) add("floor", boxG(0.012, 0.24, 0.5, k * (half - 0.03), 0.22, 0.62), m.carbon);
  }
  add("diffuser", plate(next ? 1.0 : 1.04, 0.66, 0.02, { camber: 0 }).rotateX(0.4).translate(0, 0.2, -1.92), m.carbon);
  for (const x of next ? [-0.5, -0.24, 0.24, 0.5] : [-0.52, -0.34, -0.18, 0.18, 0.34, 0.52]) {
    const st = new THREE.Shape(); st.moveTo(0, 0); st.lineTo(0.62, 0); st.lineTo(0.62, 0.26); st.quadraticCurveTo(0.3, 0.1, 0, 0.03);
    add("diffuser", new THREE.ExtrudeGeometry(st, { depth: 0.012, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(x + 0.006, 0.09, -2.24), m.carbon);
  }

  // Battery under the fuel tank, with the MGU-K beside the engine
  const pack = next ? 0.17 : 0.12;
  add("energy-store", boxG(0.52, pack, 0.5, 0, 0.13 + pack / 2, -0.42), mats.battery);
  for (let i = 0; i < 5; i += 1) add("energy-store", boxG(0.53, 0.012, 0.03, 0, 0.14 + pack, -0.62 + i * 0.1), m.dark);
  add("energy-store", loft([{ z: -0.2, w: 0.3, yb: 0.31, yt: 0.72, n: 5 }, { z: -0.66, w: 0.26, yb: 0.31, yt: 0.7, n: 5 }], () => new THREE.Color("#2b2f3a"), 24), m.dark);
  const mk = next ? 0.1 : 0.07;
  add("energy-store", new THREE.CylinderGeometry(mk, mk, next ? 0.34 : 0.24, 24).rotateX(Math.PI / 2).translate(-0.24, 0.2, -0.95), mats.motor);
  add("energy-store", new THREE.CylinderGeometry(mk * 0.35, mk * 0.35, next ? 0.42 : 0.3, 12).rotateX(Math.PI / 2).translate(-0.24, 0.2, -0.95), m.metal);
  add("energy-store", rod(V(-0.2, 0.22, -0.7), V(-0.24, 0.24, -0.82), 0.014), mats.motor);

  // V6: crankcase, two banks of three, plenum, turbo and exhaust
  add("power-unit", boxG(0.26, 0.2, 0.52, 0, 0.23, -0.98), mats.engine);
  for (const k of [-1, 1]) {
    add("power-unit", boxG(0.14, 0.22, 0.5).rotateZ(k * -Math.PI / 4).translate(k * 0.13, 0.39, -0.98), mats.engine);
    add("power-unit", boxG(0.15, 0.05, 0.5).rotateZ(k * -Math.PI / 4).translate(k * 0.22, 0.48, -0.98), mats.head);
    for (let i = 0; i < 3; i += 1) add("power-unit", new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(k * 0.26, 0.4, -0.82 - i * 0.16), V(k * 0.34, 0.34, -0.9 - i * 0.12), V(k * 0.28, 0.4, -1.26), V(k * 0.08, 0.5, -1.32)]), 20, 0.02, 8), mats.hot);
  }
  add("power-unit", boxG(0.16, 0.1, 0.46, 0, 0.55, -0.98), m.carbon);
  const turbo = new THREE.TorusGeometry(0.075, 0.042, 12, 28); add("power-unit", turbo.translate(0, 0.52, -1.34), mats.hot); add("power-unit", new THREE.TorusGeometry(0.07, 0.04, 12, 28).translate(0, 0.52, -0.66), mats.engine);
  add("power-unit", rod(V(0, 0.52, -0.66), V(0, 0.52, -1.34), 0.02), m.metal);
  if (!next) add("power-unit", new THREE.CylinderGeometry(0.05, 0.05, 0.18, 20).rotateX(Math.PI / 2).translate(0, 0.52, -0.82), mats.motor); // the MGU-H on the turbo shaft
  add("power-unit", new THREE.CylinderGeometry(0.055, 0.05, 0.75, 20, 1, true).rotateX(Math.PI / 2 - 0.05).translate(0, 0.47, -1.75), mats.hot);

  // Gearbox and crash structure
  add("gearbox", loft([{ z: -1.27, w: 0.17, yb: 0.15, yt: 0.44, n: 4 }, { z: -1.6, w: 0.13, yb: 0.17, yt: 0.42, n: 4 }, { z: -1.95, w: 0.09, yb: 0.23, yt: 0.4, n: 3 }], () => new THREE.Color("#4b5160"), 28), mats.box);
  for (let i = 0; i < 4; i += 1) add("gearbox", boxG(0.36 - i * 0.05, 0.02, 0.025, 0, 0.3, -1.36 - i * 0.15), m.metal);
  for (const k of [-1, 1]) add("gearbox", rod(V(k * 0.1, 0.32, -1.62), V(k * 0.5, 0.36, -1.6), 0.022), m.metal);
  add("rear-structure", new THREE.CylinderGeometry(0.045, 0.09, 0.42, 18).rotateX(-Math.PI / 2).translate(0, 0.33, -2.16), m.carbon);
  add("rear-structure", boxG(0.1, 0.05, 0.02, 0, 0.33, -2.38), mats.light);

  // Front wing
  const el = next ? [[0.09, 0.3, 2.74, 1.78], [0.15, 0.2, 2.56, 1.66], [0.21, 0.14, 2.46, 1.6]] : [[0.06, 0.3, 2.9, 1.9], [0.12, 0.2, 2.74, 1.76], [0.17, 0.15, 2.63, 1.7], [0.23, 0.12, 2.54, 1.62]];
  const tint = [partPaint("frontWing", second), partPaint("frontFlap", accent), partPaint("frontTop", base), partPaint("frontTop", base)];
  el.forEach(([y, chord, z, span], i) => painted("front-wing", plate(span, chord, 0.022, { camber: 0.02 + i * 0.01, sweep: -0.14, twist: -0.14 }).translate(0, y, z), tint[i]));
  for (const k of [-1, 1]) {
    const x = (el[0][3] / 2) * 1.01; add("front-wing", boxG(0.018, 0.24, 0.56, k * x, 0.16, el[1][2]), m.carbon); add("front-wing", boxG(0.14, 0.018, 0.36, k * (x - 0.02), 0.27, el[1][2] - 0.08), m.carbon);
    if (f.pylons || next) add("front-wing", boxG(0.02, 0.12, 0.16, k * 0.085, 0.19, 2.52), m.carbon);
    if (f.actuators === "sides") add("front-wing", boxG(0.05, 0.05, 0.12, k * 0.3, 0.25, 2.5), mats.motor);
  }
  if (f.actuators === "centre") add("front-wing", boxG(0.06, 0.05, 0.14, 0, 0.17, 2.48), mats.motor);

  // Rear wing
  const slats = next ? [[0.82, 0.24, -2.36, 0.08], [0.9, 0.15, -2.52, 0.3], [0.96, 0.12, -2.62, 0.45]] : [[0.86, 0.3, -2.34, 0.1], [0.96, 0.18, -2.52, 0.38]];
  slats.forEach(([y, chord, z, twist], i) => painted("rear-wing", plate(1.0, chord, 0.026, { camber: 0.03, twist: -twist }).translate(0, y, z), i ? partPaint("rearFlap", base) : partPaint("rearWing", second)));
  for (const k of [-1, 1]) {
    const ep = new THREE.Shape(); ep.moveTo(0, 0.05); ep.lineTo(0.42, 0); ep.quadraticCurveTo(0.5, 0.25, 0.48, 0.58); ep.lineTo(0.06, 0.62); ep.quadraticCurveTo(-0.04, 0.3, 0, 0.05);
    painted("rear-wing", new THREE.ExtrudeGeometry(ep, { depth: 0.014, bevelEnabled: false }).rotateY(-Math.PI / 2).translate(k * 0.51 + 0.007, 0.44, -2.68), partPaint("endplates", luminance(scheme.base) > 0.75 ? second : base));
    add("rear-wing", rod(V(k * 0.055, 0.4, -2.15), V(k * 0.055, 0.81, -2.34), 0.016), m.carbon);
  }
  if (!next) add("rear-wing", plate(0.84, 0.17, 0.018, { camber: 0.02 }).translate(0, 0.42, -2.3), m.carbon);
  add("rear-wing", boxG(0.06, 0.07, 0.14, 0, next ? 0.9 : 1.0, -2.42), mats.motor);

  // Corners: suspension, brakes, wheels
  const [wf, wr] = next ? [0.28, 0.375] : [0.305, 0.405]; const [zf, zr] = [1.78, -1.62];
  for (const [front, z, w] of [[true, zf, wf], [false, zr, wr]]) for (const k of [-1, 1]) {
    const x = k * (W - w / 2); const hub = x - k * (w / 2 + 0.02); const inX = k * (front ? 0.2 : 0.13); const id = front ? "front-suspension" : "rear-suspension"; const top = front ? 0.5 : 0.39; const low = front ? 0.22 : 0.2;
    for (const [yi, yo, dz] of [[top, 0.47, 0.24], [top, 0.47, -0.22], [low, 0.23, 0.2], [low, 0.23, -0.24]]) add(id, rod(V(inX, yi, z + dz), V(hub, yo, z), 0.015), m.carbon);
    add(id, rod(V(inX, front ? 0.3 : 0.28, z - 0.1), V(hub, 0.3, z - 0.1), 0.011), m.carbon);
    const kind = front ? car.front : car.rear;
    if (kind) add(id, kind === "push" ? rod(V(inX, top + 0.03, z), V(hub, 0.25, z), 0.018) : rod(V(inX, low, z), V(hub, 0.46, z), 0.018), mats.rodHi);
    add("brake-ducts", new THREE.CylinderGeometry(front ? 0.165 : 0.14, front ? 0.165 : 0.14, 0.032, 36).rotateZ(Math.PI / 2).translate(x - k * 0.02, 0.36, z), mats.disc);
    add("brake-ducts", boxG(0.075, 0.13, 0.1, x - k * 0.02, 0.36, z + (front ? -0.13 : 0.11)), mats.caliper);
    add("brake-ducts", boxG(0.02, 0.26, 0.3, hub, 0.37, z + 0.02), m.carbon);
    add("brake-ducts", plate(0.13, 0.18, 0.01, { camber: 0.02 }).translate(hub - k * 0.05, 0.52, z), m.carbon);

    const wheel = new THREE.Group(); const r = front && !next ? 0.36 : 0.355; const rr = 0.232; const h = w / 2;
    const pts = [[rr, -h], [r - 0.03, -h], [r, -h + 0.05], [r, h - 0.05], [r - 0.03, h], [rr, h]].map(([a, b]) => new THREE.Vector2(a, b));
    wheel.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 48).rotateZ(Math.PI / 2), m.tyre), new THREE.Mesh(new THREE.CylinderGeometry(rr, rr, w * 0.94, 36, 1, true).rotateZ(Math.PI / 2), m.rim));
    for (const face of [-1, 1]) wheel.add(new THREE.Mesh(new THREE.RingGeometry(0.232, 0.345, 48).rotateY(face * Math.PI / 2).translate(face * (h + 0.002), 0, 0), sidewallMaterial("#ffd23f")));
    for (let i = 0; i < 8; i += 1) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.21, 0.03).translate(0, 0.12, 0), m.metal); sp.rotation.x = (i / 8) * Math.PI * 2; sp.position.x = k * (h - 0.05); wheel.add(sp); }
    wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.05, 16).rotateZ(Math.PI / 2).translate(k * (h - 0.04), 0, 0), m.metal));
    wheel.position.set(x, 0.36, z); wheel.userData.away = [k * 0.95, 0, 0]; parts.tyres.add(wheel);
  }
  // Everything at a corner moves sideways with its wheel.
  for (const [id, by] of [["front-suspension", 0.28], ["rear-suspension", 0.28], ["brake-ducts", 0.62]]) for (const mesh of parts[id].children) { mesh.geometry.computeBoundingBox(); mesh.userData.away = [Math.sign(mesh.geometry.boundingBox.getCenter(V(0, 0, 0)).x) * by, 0, 0]; }
  parts.materials = [paint, ...Object.values(mats)];
  return parts;
}

/** Shows the car in a box on the page. onPick(id) is called when a part is tapped. Returns null without WebGL. */
export function mountExploded(box, car, scheme, onPick = () => {}) {
  const canvas = document.createElement("canvas"); let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch { return null; }
  box.prepend(canvas); canvas.setAttribute("role", "img"); canvas.setAttribute("aria-label", `3D ${car.chassis} that can be pulled apart`);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene(); const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  scene.add(new THREE.HemisphereLight("#ffffff", "#3c4a6e", 1.9));
  for (const [x, y, z, power] of [[5, 8, 4, 2.4], [-6, 4, -5, 1.4], [0, -4, 2, 0.5]]) { const l = new THREE.DirectionalLight("#ffffff", power); l.position.set(x, y, z); scene.add(l); }
  const root = new THREE.Group(); scene.add(root);
  let parts = null; const state = { explode: 0, want: 0, body: true, only: null, on: null }; const glow = new Map();

  const forget = () => { if (!parts) return; root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); for (const g of glow.values()) g.dispose(); glow.clear(); parts.materials.forEach((x) => x.dispose()); root.clear(); };
  const apply = () => {
    for (const [id, g] of Object.entries(parts)) {
      if (id === "materials") continue;
      g.position.set(...AWAY[id].map((v) => v * state.explode)); g.children.forEach((c) => { if (c.userData.away) { const p = c.userData.home || (c.userData.home = c.position.clone()); c.position.set(p.x + c.userData.away[0] * state.explode, p.y, p.z); } });
      g.visible = state.only ? id === state.only : state.body || !BODYWORK.has(id);
      g.traverse((o) => { if (!o.isMesh) return; const own = o.userData.own || (o.userData.own = o.material); if (id !== state.on || state.only) { o.material = own; return; }
        if (!glow.has(own)) { const c = own.clone(); c.emissive = new THREE.Color("#ffb000"); c.emissiveIntensity = 0.45; glow.set(own, c); } o.material = glow.get(own); });
    }
  };
  const build = (colours) => { forget(); parts = buildParts(car, colours); for (const [id, g] of Object.entries(parts)) if (id !== "materials") { g.userData.id = id; root.add(g); } apply(); };
  build(scheme);

  // Drag to turn, pinch or wheel to zoom, tap to pick.
  let yaw = -0.75; let pitch = 0.42; let dist = 7.6; let spin = !matchMedia("(prefers-reduced-motion: reduce)").matches; let dirty = true;
  const touches = new Map(); let moved = 0; let gap = 0; const target = V(0, 0.4, 0);
  canvas.addEventListener("pointerdown", (e) => { touches.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; spin = false; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    const was = touches.get(e.pointerId); if (!was) return;
    touches.set(e.pointerId, [e.clientX, e.clientY]); dirty = true;
    if (touches.size === 2) { const [a, b] = [...touches.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) dist = Math.max(2.4, Math.min(15, (dist * gap) / d)); gap = d; moved = 99; return; }
    const dx = e.clientX - was[0]; const dy = e.clientY - was[1]; moved += Math.abs(dx) + Math.abs(dy); yaw -= dx * 0.008; pitch = Math.max(-0.5, Math.min(1.45, pitch + dy * 0.006));
  });
  const ray = new THREE.Raycaster();
  const lift = (e) => {
    const tap = e.type === "pointerup" && touches.size === 1 && moved < 7; touches.delete(e.pointerId); gap = 0; if (!tap) return;
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), camera);
    let o = ray.intersectObjects(root.children.filter((g) => g.visible), true)[0]?.object; while (o && !o.userData.id) o = o.parent; if (o) onPick(o.userData.id);
  };
  canvas.addEventListener("pointerup", lift); canvas.addEventListener("pointercancel", lift);
  canvas.addEventListener("wheel", (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); dist = Math.max(2.4, Math.min(15, dist * (1 + e.deltaY * 0.004))); dirty = true; }, { passive: false });
  canvas.style.touchAction = "pan-y";

  const size = () => { const w = box.clientWidth; const h = box.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); dirty = true; };
  size(); const seen = new ResizeObserver(size); seen.observe(box);
  let frame; let prev = performance.now(); const box3 = new THREE.Box3();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - prev) / 1000); prev = now;
    if (Math.abs(state.want - state.explode) > 0.001) { state.explode += (state.want - state.explode) * Math.min(1, dt * 7); apply(); dirty = true; }
    if (spin) { yaw += dt * 0.22; dirty = true; }
    if (dirty && box.clientWidth) {
      dirty = false; let d = dist * (camera.aspect < 1.2 ? 1.2 / camera.aspect : 1) * (1 + state.explode * 0.72);
      if (state.only) { box3.setFromObject(parts[state.only]); box3.getCenter(target); d = Math.max(1.6, box3.getSize(V(0, 0, 0)).length() * 1.9) * (camera.aspect < 1.2 ? 1.2 / camera.aspect : 1) * (dist / 7.6); } else target.set(0, 0.35 + state.explode * 0.2, -state.explode * 0.1);
      camera.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * d, target.y + Math.sin(pitch) * d, target.z + Math.cos(yaw) * Math.cos(pitch) * d); camera.lookAt(target); renderer.render(scene, camera);
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  const stop = () => { cancelAnimationFrame(frame); seen.disconnect(); forget(); renderer.dispose(); canvas.remove(); };
  cleanup.push(stop);
  const set = (more) => { Object.assign(state, more); apply(); dirty = true; };
  return { explode: (v) => { state.want = v; dirty = true; }, bodywork: (v) => set({ body: v }), isolate: (id) => set({ only: id }), select: (id) => set({ on: id }), setScheme: (s) => { build(s); dirty = true; }, turn: (y, p) => { yaw = y; pitch = p; spin = false; dirty = true; }, stop };
}
