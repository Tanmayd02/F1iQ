// The team's sponsor names on a Garage car. The race game lays them on as flat panels; seen this close they have to follow
// the bodywork, so here each name is projected onto the car's own surface. Names and colours come from scene3d/decals.js.
import * as THREE from "../../vendor/three.min.js";
import { decalsFor, lettering } from "../scene3d/decals.js";
import { modelFor } from "./models.js";

// In metres, front axle at z = 1.78, ground at y = 0. width and height are the most a name may take.
const SIDE = { pod: { z: -0.1, y: 0.42, width: 0.95, height: 0.19 }, cover: { z: -0.72, y: 0.77, width: 0.62, height: 0.15 }, plate: { z: -2.2, y: 0.8, width: 0.42, height: 0.14 } };
const ABOVE = { nose: { z: 1.75, width: 0.26, height: 0.1 }, wing: { z: -2.2, width: 0.75, height: 0.16 } };
/** Where a team's paint would hide the usual colour or place, on this surface. */
const FIT = {
  "racing-bulls": { pod: { y: 0.31, c: "#ffffff" } }, "red-bull": { pod: { z: 0.02, y: 0.42, width: 0.7, c: "#ffffff" } }, mercedes: { pod: { z: -0.35, c: "#0e0e10" } },
  audi: { pod: { z: -0.62 } }, "aston-martin": { pod: { z: -0.3, y: 0.5 }, cover: { y: 0.82 } },
};
const PARTS = { pod: ["sidepods", "cockpit"], cover: ["sidepods"], plate: ["rear-wing"], nose: ["nose"], wing: ["rear-wing"] };

/** The triangles of the parts that face side s (or up, for s = 0) under the name, with the name's own texture coordinates. */
function project(groups, where, spot, w, h, s) {
  const position = []; const normal = []; const uv = [];
  for (const mesh of PARTS[where].flatMap((id) => groups[id]?.children || [])) {
    const { position: p, normal: n } = mesh.geometry.attributes; const index = mesh.geometry.index.array;
    for (let t = 0; t < index.length; t += 3) {
      const tri = [index[t], index[t + 1], index[t + 2]];
      if (tri.some((i) => (s ? n.getX(i) * s : n.getY(i)) < 0.12)) continue;
      const at = tri.map((i) => (s ? [((spot.z - p.getZ(i)) * s) / w + 0.5, (p.getY(i) - spot.y) / h + 0.5] : [-p.getX(i) / w + 0.5, (p.getZ(i) - spot.z) / h + 0.5]));
      if ([0, 1].some((k) => at.every((c) => c[k] < 0) || at.every((c) => c[k] > 1)) || (s && p.getX(tri[0]) * s < 0)) continue;
      tri.forEach((i, k) => { position.push(p.getX(i), p.getY(i), p.getZ(i)); normal.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(...at[k]); });
    }
  }
  if (!position.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

const made = new Map();
/** The names for this car, built once and then reused. groups: the parts from detailedParts. */
export function sponsorNames(car, groups) {
  if (!made.has(car.id)) {
    const all = new THREE.Group();
    for (const d of decalsFor(car.team)) {
      const place = SIDE[d.where] || ABOVE[d.where]; if (!place || (d.where === "plate" && modelFor(car)?.file === "audi26")) continue; // that model's wing ends are too small for a name
      const spot = { c: d.c, ...place, ...FIT[car.id]?.[d.where] }; const { tex, aspect } = lettering(d.text, spot.c, d.bg); const w = Math.min(spot.width, spot.height * aspect); const h = w / aspect;
      const material = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
      for (const s of SIDE[d.where] ? [1, -1] : [0]) { const g = project(groups, d.where, spot, w, h, s); if (g) { const m = new THREE.Mesh(g, material); m.renderOrder = 2; m.receiveShadow = true; all.add(m); } }
    }
    made.set(car.id, all);
  }
  return made.get(car.id).clone();
}
