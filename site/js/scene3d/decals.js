// Sponsor names on the race cars: each team's 2026 partners, written in plain
// lettering (not the companies' logo artwork) where the real car carries them.
// Decals are small flat panels, placed by casting a ray at the car body so they
// sit on whatever model the team drives.
import * as THREE from "../../vendor/three.min.js";

// where: "pod" (sidepod sides), "cover" (engine cover sides), "nose" (top of the
// nose), "airbox" (sides of the airbox), "wing" (rear wing, seen from behind),
// "plate" (rear wing endplates, outside). colour, and an optional box behind it.
const TEAM_DECALS = [
  [/mclaren/i, [
    { text: "Mastercard", where: "pod", c: "#ffffff" },
    { text: "Mastercard", where: "wing", c: "#ffffff" },
    { text: "Allwyn", where: "airbox", c: "#ffffff", bg: "#0f3b2e" },
    { text: "Google", where: "cover", c: "#1d1d21" },
    { text: "McLAREN", where: "nose", c: "#ff8000" },
    { text: "McLAREN", where: "plate", c: "#ff8000" },
  ]],
  [/mercedes/i, [
    { text: "PETRONAS", where: "pod", c: "#00d7b6" },
    { text: "PETRONAS", where: "wing", c: "#00d7b6" },
    { text: "Microsoft", where: "airbox", c: "#ffffff" },
    { text: "AMG", where: "cover", c: "#0e0e10" },
    { text: "PETRONAS", where: "nose", c: "#00d7b6" },
    { text: "AMG", where: "plate", c: "#ffffff" },
  ]],
  [/racing bulls|rb f1|visa/i, [
    { text: "VISA", where: "pod", c: "#1634cb" },
    { text: "Cash App", where: "cover", c: "#00c244", bg: "#ffffff" },
    { text: "VISA", where: "wing", c: "#ffffff" },
    { text: "Red Bull", where: "airbox", c: "#db0a40" },
    { text: "VISA", where: "nose", c: "#ffffff" },
    { text: "Cash App", where: "plate", c: "#ffffff" },
  ]],
  [/red bull/i, [
    { text: "Red Bull", where: "pod", c: "#db0a40" },
    { text: "ORACLE", where: "wing", c: "#ffffff" },
    { text: "ORACLE", where: "cover", c: "#ffffff" },
    { text: "Ford", where: "airbox", c: "#ffffff" },
    { text: "Mobil 1", where: "nose", c: "#ffffff" },
    { text: "ORACLE", where: "plate", c: "#ffffff" },
  ]],
  [/williams/i, [
    { text: "ATLASSIAN", where: "pod", c: "#ffffff" },
    { text: "ATLASSIAN", where: "wing", c: "#ffffff" },
    { text: "Komatsu", where: "cover", c: "#ffffff" },
    { text: "Gulf", where: "airbox", c: "#ff7a00" },
    { text: "WILLIAMS", where: "nose", c: "#ffffff" },
    { text: "ATLASSIAN", where: "plate", c: "#00a0e9" },
  ]],
  [/aston martin/i, [
    { text: "ARAMCO", where: "pod", c: "#ffffff" },
    { text: "ARAMCO", where: "wing", c: "#ffffff" },
    { text: "Cognizant", where: "cover", c: "#ffffff" },
    { text: "HONDA", where: "airbox", c: "#ffffff" },
    { text: "ASTON MARTIN", where: "nose", c: "#cedc00" },
    { text: "ARAMCO", where: "plate", c: "#cedc00" },
  ]],
  [/alpine/i, [
    { text: "BWT", where: "pod", c: "#ffffff" },
    { text: "BWT", where: "wing", c: "#ffffff" },
    { text: "MSC Cruises", where: "cover", c: "#ffffff" },
    { text: "Mercedes", where: "airbox", c: "#ffffff" },
    { text: "ALPINE", where: "nose", c: "#ffffff" },
    { text: "BWT", where: "plate", c: "#ff7ad9" },
  ]],
  [/audi|sauber/i, [
    { text: "Revolut", where: "pod", c: "#ffffff" },
    { text: "Revolut", where: "wing", c: "#ffffff" },
    { text: "AUDI", where: "cover", c: "#ffffff" },
    { text: "Revolut", where: "airbox", c: "#ffffff" },
    { text: "AUDI", where: "nose", c: "#ffffff" },
    { text: "AUDI", where: "plate", c: "#e1001a" },
  ]],
];

export const decalsFor = (team) => TEAM_DECALS.find(([re]) => re.test(team || ""))?.[1] || [];

const textures = new Map();
export function lettering(text, colour, bg) {
  const key = `${text}|${colour}|${bg || ""}`;
  if (textures.has(key)) return textures.get(key);
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const font = "800 92px 'Titillium Web', 'Arial Black', Arial, sans-serif";
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + (bg ? 64 : 24);
  c.width = Math.min(2048, 1 << Math.ceil(Math.log2(w)));
  c.height = 128;
  ctx.font = font;
  if (bg) { ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect?.(4, 10, c.width - 8, 108, 14); ctx.fill(); }
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.lineWidth = 6; ctx.strokeStyle = "rgba(0,0,0,0.35)";
  if (!bg) ctx.strokeText(text, c.width / 2, 68);
  ctx.fillStyle = colour; ctx.fillText(text, c.width / 2, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const fill = Math.min(1, w / c.width);
  tex.repeat.set(fill, 1); tex.offset.set((1 - fill) / 2, 0);
  const out = { tex, aspect: (w / 128) };
  textures.set(key, out);
  return out;
}

// Spots in the car's frame: z from the rear (-2.8) to the nose (2.8), y up from the ground.
// width is the lettering's length in metres; rays come from the side, from above or from behind.
const SPOTS = {
  pod: [{ z: 0.3, y: 0.5, from: "side", width: 0.85 }],
  cover: [{ z: -1.05, y: 0.72, from: "side", width: 0.8 }],
  airbox: [{ z: 0.05, y: 1.02, from: "side", width: 0.34 }],
  nose: [{ z: 1.75, y: 2, from: "top", width: 0.3 }],
  wing: [{ z: -2.45, y: 2, from: "top", width: 0.75 }],
  plate: [{ z: -2.5, y: 0.82, from: "side", width: 0.55, outer: true }],
};

const ray = new THREE.Raycaster();
/** Adds the team's sponsor names to a car (a holder in the race frame, +Z forward). */
const placed = new Map(); // body + spot -> where the panel went, so each body is measured once
export function addDecals(car, team, bodyKey = null) {
  const list = decalsFor(team);
  if (!list.length) return car;
  car.updateMatrixWorld(true);
  const meshes = [];
  car.traverse((m) => { if (m.isMesh && m.visible && !(m.material?.transparent)) meshes.push(m); });
  const inv = new THREE.Matrix4().copy(car.matrixWorld).invert();
  const box = new THREE.Box3().setFromObject(car).applyMatrix4(inv);
  const group = new THREE.Group();
  group.name = "decals";
  for (const d of list) {
    const { tex, aspect } = lettering(d.text, d.c, d.bg);
    const mat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.35, metalness: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, side: THREE.FrontSide });
    for (const spot of SPOTS[d.where] || []) {
      const sides = spot.from === "side" ? [1, -1] : [0];
      for (const s of sides) {
        let origin, dir;
        if (spot.from === "side") {
          origin = new THREE.Vector3(s * (box.max.x + 1), spot.y, spot.z);
          dir = new THREE.Vector3(-s, 0, 0);
        } else if (spot.from === "top") {
          origin = new THREE.Vector3(0, box.max.y + 1, spot.z);
          dir = new THREE.Vector3(0, -1, 0);
        } else {
          origin = new THREE.Vector3(0, spot.y, box.min.z - 1);
          dir = new THREE.Vector3(0, 0, 1);
        }
        // Rays work in world space; returns the hit in the car's frame, with the face's normal
        const cast = (o) => {
          ray.set(o.clone().applyMatrix4(car.matrixWorld), dir.clone().transformDirection(car.matrixWorld));
          const hit = ray.intersectObjects(meshes, false)[0];
          if (!hit) return null;
          const n = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv) : dir.clone().negate();
          return { at: hit.point.clone().applyMatrix4(inv), n };
        };
        const w = spot.width, h = w / aspect;
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
        plane.renderOrder = 2; plane.castShadow = false; plane.receiveShadow = true;
        const memo = bodyKey && `${bodyKey}|${d.where}|${s}`;
        if (memo && placed.has(memo)) {
          const at = placed.get(memo);
          if (!at) continue;
          plane.position.copy(at.p); plane.quaternion.copy(at.q);
          group.add(plane);
          continue;
        }
        const mid = cast(origin);
        if (!mid) { if (memo) placed.set(memo, null); continue; }
        const out = dir.clone().negate();
        if (spot.from === "side") {
          // Lay the lettering along the chord between its two ends, so a curved sidepod doesn't swallow it
          const ends = [-1, 1].map((e) => cast(origin.clone().add(new THREE.Vector3(0, 0, e * w / 2)))).filter(Boolean);
          const pts = [mid.at, ...ends.map((e) => e.at)];
          const centre = pts.reduce((a, p) => a.add(p), new THREE.Vector3()).multiplyScalar(1 / pts.length);
          const along = ends.length === 2 ? ends[1].at.clone().sub(ends[0].at).normalize() : new THREE.Vector3(0, 0, 1);
          const normal = new THREE.Vector3(0, 1, 0).cross(along).normalize();
          if (normal.dot(out) < 0) normal.negate();
          const lift = Math.max(...pts.map((p) => p.clone().sub(centre).dot(normal)));
          plane.position.copy(centre).addScaledVector(normal, lift + 0.03);
          plane.up.set(0, 1, 0);
          plane.lookAt(plane.position.clone().add(normal));
        } else {
          plane.position.copy(mid.at).addScaledVector(out, 0.012);
          plane.up.set(0, 0, 1);
          plane.lookAt(plane.position.clone().add(out));
        }
        if (memo) placed.set(memo, { p: plane.position.clone(), q: plane.quaternion.clone() });
        group.add(plane);
      }
    }
  }
  car.add(group);
  return car;
}
