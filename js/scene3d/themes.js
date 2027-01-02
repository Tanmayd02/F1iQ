// Each circuit's own look for the race game: landscape, trees, light and time of day,
// skyline, water and landmarks. Styled on the real places with simple shapes; not
// copies of any building's design. Monaco keeps its original scene.
//
// Environment lighting uses CC0 HDR skies from Poly Haven (via the three.js examples),
// in site/assets/env. See site/assets/LICENSES.md.
import * as THREE from "../../vendor/three.min.js";

const GROUND = {
  green: ["#3b7330", "#5b8f3f", "#8c9a52"],
  english: ["#3d6f33", "#57843f", "#7d9350"],
  park: ["#2f6428", "#47803a", "#6f8f45"],
  tropical: ["#2c6a28", "#4a8f36", "#7aa03c"],
  dry: ["#7d8a44", "#a39a5a", "#c4ab6e"],
  mediterranean: ["#6d7f3e", "#8f9352", "#b8a46a"],
  desert: ["#c49c63", "#d9b87f", "#b3864f"],
  dunes: ["#cdbb8b", "#a9ad72", "#6f8a4a"],
  urban: ["#5f6368", "#73777c", "#4f5357"],
};

// Sky presets: sun height and direction (degrees), haze, and light colours
const SKIES = {
  clear: { elevation: 40, azimuth: 150, turbidity: 2.2, rayleigh: 1.8, fog: "#a9c7e6", sun: "#fff3dc", sunI: 3.6, hemiSky: "#cfe4ff", hemiGround: "#4a6a35", hemiI: 0.14, exposure: 0.72 },
  hazy: { elevation: 34, azimuth: 160, turbidity: 6, rayleigh: 2.6, fog: "#c3cdd6", sun: "#fff0d6", sunI: 3.2, hemiSky: "#dfe6ee", hemiGround: "#6a6a55", hemiI: 0.2, exposure: 0.74 },
  overcast: { elevation: 46, azimuth: 140, turbidity: 10, rayleigh: 1.2, fog: "#c5ccd4", sun: "#f3f1ea", sunI: 2.2, hemiSky: "#e4e8ee", hemiGround: "#55603f", hemiI: 0.42, exposure: 0.8 },
  golden: { elevation: 11, azimuth: 250, turbidity: 4, rayleigh: 2.8, fog: "#e2b58a", sun: "#ffc27a", sunI: 3.4, hemiSky: "#ffd9b0", hemiGround: "#6b5235", hemiI: 0.2, exposure: 0.78 },
  desertDay: { elevation: 55, azimuth: 170, turbidity: 5, rayleigh: 1.4, fog: "#dccfb8", sun: "#fff2d2", sunI: 3.9, hemiSky: "#eae3d4", hemiGround: "#9c7f55", hemiI: 0.18, exposure: 0.7 },
  tropical: { elevation: 50, azimuth: 120, turbidity: 3.5, rayleigh: 2.4, fog: "#b5cbe0", sun: "#fff4dc", sunI: 3.7, hemiSky: "#d4e6ff", hemiGround: "#3f6a30", hemiI: 0.16, exposure: 0.72 },
  night: { night: true, fog: "#0a1020", sun: "#f4f7ff", sunI: 1.6, hemiSky: "#b9c8f0", hemiGround: "#1c1e24", hemiI: 0.38, exposure: 0.9, elevation: 72, azimuth: 160 },
};

// Per circuit: [match, settings]
const CIRCUITS = [
  [/Australian/, { ground: "park", sky: "clear", trees: "broad", treeMul: 1.1, env: "spruit_sunrise_1k", skyline: { angle: 0.6, count: 70, min: 40, max: 190, style: "glass", dist: 1.25 }, water: { angle: 3.6, size: 0.55 }, stand: "#1f5fa8" }],
  [/Chinese/, { ground: "green", sky: "hazy", trees: "broad", treeMul: 0.6, env: "pedestrian_overpass_1k", skyline: { angle: 2.2, count: 90, min: 60, max: 260, style: "glass", dist: 1.6 }, landmarks: ["wingStand"], stand: "#3a6fd0" }],
  [/Japanese/, { ground: "green", sky: "clear", trees: "pine", treeMul: 1.3, env: "spruit_sunrise_1k", landmarks: ["ferris"], horizon: ["#41613f", "#5b6f86"], stand: "#d22b2b" }],
  [/Bahrain/, { ground: "desert", sky: "night", trees: "palm", treeMul: 0.35, env: "moonless_golf_1k", landmarks: ["tower"], flood: true, horizon: ["#2a2620", "#1a1c24"], stand: "#c8102e" }],
  [/Saudi/, { ground: "urban", sky: "night", trees: "palm", treeMul: 0.4, env: "moonless_golf_1k", skyline: { angle: 1.2, count: 70, min: 30, max: 200, style: "glass", dist: 1.3 }, water: { angle: 4.4, size: 0.9 }, flood: true, horizon: ["#1c1f28", "#14161d"], stand: "#0f7a3c" }],
  [/Miami/, { ground: "tropical", sky: "tropical", trees: "palm", treeMul: 0.8, env: "blouberg_sunrise_2_1k", skyline: { angle: 5.2, count: 50, min: 40, max: 220, style: "glass", dist: 2.2 }, landmarks: ["stadium"], stand: "#00a4bd" }],
  [/Emilia/, { ground: "park", sky: "clear", trees: "broad", treeMul: 1.4, env: "spruit_sunrise_1k", horizon: ["#4a6a40", "#73859a"], stand: "#e0a100" }],
  [/Spanish|Barcelona/, { ground: "mediterranean", sky: "clear", trees: "pine", treeMul: 0.9, env: "quarry_01_1k", horizon: ["#6e7a55", "#8496aa"], stand: "#d81e2c" }],
  [/Canadian/, { ground: "park", sky: "clear", trees: "broad", treeMul: 1.2, env: "spruit_sunrise_1k", skyline: { angle: 1.0, count: 60, min: 50, max: 230, style: "glass", dist: 1.7 }, water: { angle: 2.6, size: 0.6 }, landmarks: ["dome"], stand: "#d52b1e" }],
  [/Austrian/, { ground: "green", sky: "clear", trees: "pine", treeMul: 1.5, env: "spruit_sunrise_1k", mountains: true, horizon: ["#4b6a46", "#7e8fa3"], stand: "#e2001a" }],
  [/British/, { ground: "english", sky: "overcast", trees: "broad", treeMul: 0.9, env: "spruit_sunrise_1k", landmarks: ["wing"], stand: "#1c3f94" }],
  [/Belgian/, { ground: "green", sky: "overcast", trees: "pine", treeMul: 2.6, env: "spruit_sunrise_1k", horizon: ["#30482f", "#5f6c78"], stand: "#f3c300" }],
  [/Hungarian/, { ground: "dry", sky: "clear", trees: "broad", treeMul: 0.8, env: "quarry_01_1k", horizon: ["#6f7a4e", "#8896a8"], stand: "#477050" }],
  [/Dutch/, { ground: "dunes", sky: "hazy", trees: "pine", treeMul: 0.5, env: "blouberg_sunrise_2_1k", water: { angle: 4.7, size: 1.2 }, stand: "#ff6200" }],
  [/Italian Grand/, { ground: "park", sky: "golden", trees: "broad", treeMul: 1.9, env: "venice_sunset_1k", stand: "#c8102e" }],
  [/Singapore/, { ground: "urban", sky: "night", trees: "palm", treeMul: 0.4, env: "moonless_golf_1k", skyline: { angle: 0.8, count: 130, min: 60, max: 280, style: "glass", dist: 1.05 }, water: { angle: 3.4, size: 0.8 }, landmarks: ["ferris", "sands"], flood: true, horizon: ["#1a1d26", "#12141b"], stand: "#e4002b" }],
  [/United States Grand/, { ground: "dry", sky: "clear", trees: "broad", treeMul: 0.6, env: "quarry_01_1k", landmarks: ["observation"], horizon: ["#6d7450", "#8a96a5"], stand: "#bf0a30" }],
  [/Mexico/, { ground: "dry", sky: "hazy", trees: "broad", treeMul: 0.5, env: "pedestrian_overpass_1k", skyline: { angle: 3.8, count: 80, min: 30, max: 160, style: "mixed", dist: 1.6 }, landmarks: ["stadium"], mountains: true, stand: "#006847" }],
  [/São Paulo|Sao Paulo|Brazil/, { ground: "tropical", sky: "tropical", trees: "broad", treeMul: 1.0, env: "pedestrian_overpass_1k", skyline: { angle: 1.6, count: 90, min: 40, max: 170, style: "mixed", dist: 1.5 }, landmarks: ["hillside"], stand: "#009c3b" }],
  [/Las Vegas/, { ground: "urban", sky: "night", trees: "palm", treeMul: 0.25, env: "moonless_golf_1k", skyline: { angle: 1.4, count: 110, min: 70, max: 300, style: "neon", dist: 0.95 }, landmarks: ["sphere"], flood: true, horizon: ["#191a22", "#121319"], stand: "#7b2cbf" }],
  [/Qatar/, { ground: "desert", sky: "night", trees: "palm", treeMul: 0.2, env: "moonless_golf_1k", flood: true, horizon: ["#2a2620", "#191a20"], stand: "#8a1538" }],
  [/Abu Dhabi/, { ground: "desert", sky: "golden", trees: "palm", treeMul: 0.6, env: "venice_sunset_1k", water: { angle: 5.6, size: 0.7 }, landmarks: ["yas"], flood: true, horizon: ["#7a6248", "#8d7b74"], stand: "#00843d" }],
  [/Azerbaijan/, { ground: "urban", sky: "golden", trees: "palm", treeMul: 0.3, env: "venice_sunset_1k", skyline: { angle: 2.0, count: 80, min: 20, max: 120, style: "old", dist: 1.0 }, water: { angle: 4.9, size: 1.0 }, landmarks: ["flames"], stand: "#0092bc", street: { style: "old", min: 9, max: 26, oldWall: [0.42, 0.56] } }],
];

/** The look for this race's circuit, or null for circuits that keep the original scene. */
export function circuitTheme(race) {
  const name = race?.name || "";
  if (/Monaco/.test(name)) return null;
  const hit = CIRCUITS.find(([re]) => re.test(name));
  if (!hit) return null;
  const t = hit[1];
  return { ...t, skyPreset: SKIES[t.sky] || SKIES.clear, palette: GROUND[t.ground] || GROUND.green };
}

/** Times of day and weather anyone can pick instead of the circuit's usual look. */
export const LOOKS = [["usual", "Circuit's usual"], ["day", "Day"], ["sunset", "Sunset"], ["overcast", "Overcast"], ["night", "Night"]];
const DAY_HORIZON = ["#4f6e4a", "#6d8196"];

/** The same place at another time of day: only the sky, light and distant colours change. */
export function withLook(theme, look) {
  if (!theme || !look || look === "usual") return theme;
  const sandy = theme.ground === "desert"; const palms = theme.trees === "palm";
  const dark = theme.sky === "night" || theme.sky === "golden"; // its own horizon colours are for low light
  const horizon = !dark && theme.horizon ? theme.horizon : sandy ? ["#a98d63", "#a59a90"] : DAY_HORIZON;
  const to = {
    day: { sky: sandy ? "desertDay" : palms ? "tropical" : "clear", env: sandy || theme.ground === "mediterranean" || theme.ground === "dry" ? "quarry_01_1k" : "spruit_sunrise_1k", horizon },
    sunset: { sky: "golden", env: "venice_sunset_1k", horizon: ["#6b5a45", "#8d7b74"] },
    overcast: { sky: "overcast", env: "pedestrian_overpass_1k", horizon: ["#4c5a4c", "#76818c"] },
    night: { sky: "night", env: "moonless_golf_1k", horizon: ["#1c1f28", "#14161d"], flood: true },
  }[look];
  return to ? { ...theme, ...to, skyPreset: SKIES[to.sky] } : theme;
}

// ------------------------------------------------------------------ helpers

function canvas(w, h, paint) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  paint(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** A quick nearest-distance-to-track lookup on a grid. */
function trackDistance(points) {
  const cell = 60; const grid = new Map();
  points.forEach((p) => { const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); });
  const sparse = points.filter((_, i) => i % 8 === 0);
  return (x, z) => {
    const cx = Math.floor(x / cell); const cz = Math.floor(z / cell); let best = Infinity;
    for (let r = 1; r <= 4 && best === Infinity; r += 1) {
      for (let dx = -r; dx <= r; dx += 1) for (let dz = -r; dz <= r; dz += 1) {
        for (const p of grid.get(`${cx + dx},${cz + dz}`) || []) best = Math.min(best, (p.x - x) ** 2 + (p.z - z) ** 2);
      }
    }
    if (best !== Infinity) return Math.sqrt(best);
    // Far from the track: measure against every 8th point, so heights that grow
    // with distance (mountains, flattened desert) ramp smoothly instead of jumping
    for (let i = 0; i < sparse.length; i += 1) best = Math.min(best, (sparse[i].x - x) ** 2 + (sparse[i].z - z) ** 2);
    return Math.sqrt(best);
  };
}

/** A spot at an angle around the circuit, pushed out until it is clear of the track. */
function spotAt(center, radius, angle, factor, distTo, clear = 120) {
  let r = radius * factor;
  for (let k = 0; k < 40; k += 1) {
    const x = center.x + Math.cos(angle) * r; const z = center.z + Math.sin(angle) * r;
    if (distTo(x, z) > clear) return new THREE.Vector3(x, 0, z);
    r += 40;
  }
  return new THREE.Vector3(center.x + Math.cos(angle) * r, 0, center.z + Math.sin(angle) * r);
}

// A city at night as it looks from far away: whole floors lit or dark, in calm bands instead of single specks
function floorLights(style) {
  return canvas(128, 256, (g, w, h) => {
    g.fillStyle = "#0a0f18"; g.fillRect(0, 0, w, h);
    for (let y = 2; y < h; y += 8) {
      const busy = Math.random();
      const lit = busy < 0.35 ? 0.02 : busy < 0.8 ? 0.25 : 0.75;
      const warm = Math.random() < (style === "neon" ? 0.5 : 0.65); const floor = 0.3 + Math.random() * 0.5;
      for (let x = 2; x < w; x += 14) {
        const k = Math.random() < lit ? floor * (0.7 + Math.random() * 0.3) : 0.05;
        g.fillStyle = `rgb(${Math.round((warm ? 255 : 190) * k)},${Math.round((warm ? 205 : 220) * k)},${Math.round((warm ? 140 : 255) * k)})`;
        g.fillRect(x, y, 11, 4);
      }
    }
  });
}

// Window textures for towers: by day glass, by night lit windows
function windowTexture(style, night, floors = false) {
  if (night && floors) return floorLights(style);
  return canvas(128, 256, (g, w, h) => {
    const glass = style === "old" ? "#b59a74" : style === "mixed" ? "#8f9aa6" : "#5d7a96";
    g.fillStyle = night ? "#0d1118" : glass; g.fillRect(0, 0, w, h);
    for (let y = 4; y < h; y += 10) {
      for (let x = 4; x < w; x += 10) {
        if (night) {
          // A minority of rooms lit, in warm and cool whites of different strengths
          const on = Math.random() < (style === "neon" ? 0.38 : 0.3);
          const k = 0.45 + Math.random() * 0.55;
          const warm = Math.random() < 0.7;
          g.fillStyle = on ? `rgb(${Math.round((warm ? 255 : 200) * k)},${Math.round((warm ? 210 : 225) * k)},${Math.round((warm ? 150 : 255) * k)})` : "#0b1017";
        } else {
          const v = Math.random() * 30;
          g.fillStyle = style === "old" ? `rgb(${120 + v},${100 + v},${80 + v})` : `rgb(${70 + v},${100 + v},${130 + v})`;
        }
        if (night) g.fillRect(x + 1, y + 1, 5, 4); else g.fillRect(x, y, 7, 6);
      }
    }
    if (!night) { g.fillStyle = "rgba(255,255,255,0.08)"; for (let y = 0; y < h; y += 20) g.fillRect(0, y, w, 2); }
  });
}

// ------------------------------------------------------------------ builders

const TINTS = [[1, 1, 1], [1.15, 1.12, 1.05], [1.35, 1.3, 1.22], [0.95, 0.85, 0.75], [1.25, 1.18, 1.0], [0.8, 0.86, 0.95]];

/** Buildings close to both sides of a street circuit, plus a stretch of crenellated old city wall. */
function buildStreetBlocks(points, spec, groundAt, distTo, night, mobile) {
  const n = points.length;
  const cum = [0];
  for (let i = 1; i < n; i += 1) cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const L = cum[n - 1];
  const facade = windowTexture(spec.style, night); facade.wrapS = facade.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({ map: facade, vertexColors: true, roughness: 0.85, emissive: night ? "#ffffff" : "#000000", emissiveMap: night ? facade : null, emissiveIntensity: night ? 0.9 : 0 });
  const stone = new THREE.MeshStandardMaterial({ color: "#c8a878", roughness: 0.95 });
  const blocks = []; const wall = [];
  const step = mobile ? 34 : 24;
  const frame = (i) => {
    const a = points[(i - 2 + n) % n]; const b = points[(i + 2) % n];
    const tx = b.x - a.x; const tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1;
    return { tx: tx / l, tz: tz / l, nx: -tz / l, nz: tx / l };
  };
  let i = 0;
  for (let d = 0; d < L; d += step) {
    while (i < n - 1 && cum[i] < d) i += 1;
    if (d < 320 || d > L - 260) continue; // the start straight has the pits and grandstands
    const f = frame(i); const p = points[i];
    const inOld = spec.oldWall && d / L > spec.oldWall[0] && d / L < spec.oldWall[1];
    for (const side of [-1, 1]) {
      if (inOld && side === 1) {
        // Old city wall: sandstone with battlements and a tower every so often
        const off = 22; const x = p.x + f.nx * off * side; const z = p.z + f.nz * off * side;
        if (distTo(x, z) < 19) continue;
        const y = groundAt(x, z);
        const g = new THREE.BoxGeometry(step + 1, 9, 3.2); g.translate(0, 4.5, 0);
        const parts = [g];
        for (let k = -step / 2 + 1.5; k < step / 2; k += 3) parts.push(new THREE.BoxGeometry(1.6, 1.6, 3.2).translate(k, 9.8, 0));
        if (Math.round(d / step) % 4 === 0) parts.push(new THREE.CylinderGeometry(4, 4.6, 14, 10).translate(0, 7, 1.5));
        const m = THREE.mergeGeometries(parts.map((q) => q.toNonIndexed()));
        m.rotateY(Math.atan2(f.tx, f.tz) + Math.PI / 2); m.translate(x, y - 0.5, z);
        wall.push(m);
        continue;
      }
      if (Math.random() < 0.18) continue; // side streets and gaps
      const w = step * (0.75 + Math.random() * 0.2); const depth = 14 + Math.random() * 10;
      const off = 27 + depth / 2 + Math.random() * 6;
      const x = p.x + f.nx * off * side; const z = p.z + f.nz * off * side;
      if (distTo(x, z) < off - 2 || distTo(x + f.nx * side * -depth / 2, z + f.nz * side * -depth / 2) < 22) continue;
      const h = spec.min + Math.pow(Math.random(), 1.4) * (spec.max - spec.min);
      const g = new THREE.BoxGeometry(w, h, depth);
      const uv = g.attributes.uv; const nrm = g.attributes.normal;
      for (let k = 0; k < uv.count; k += 1) {
        const top = Math.abs(nrm.getY(k)) > 0.5; const s2 = Math.abs(nrm.getX(k)) > 0.5 ? w : depth;
        uv.setXY(k, top ? 0 : uv.getX(k) * s2 / 26, top ? 0 : uv.getY(k) * h / 52);
      }
      // Sandstone, cream, white and the odd grey glass block, so the street isn't one colour
      const tint = TINTS[Math.floor(Math.random() * TINTS.length)];
      const cols = new Float32Array(g.attributes.position.count * 3);
      for (let k = 0; k < cols.length; k += 3) { cols[k] = tint[0]; cols[k + 1] = tint[1]; cols[k + 2] = tint[2]; }
      g.setAttribute("color", new THREE.BufferAttribute(cols, 3));
      g.rotateY(Math.atan2(f.tx, f.tz) + Math.PI / 2);
      g.translate(x, groundAt(x, z) + h / 2 - 1, z);
      blocks.push(g);
    }
  }
  const group = new THREE.Group();
  if (blocks.length) { const m = new THREE.Mesh(THREE.mergeGeometries(blocks), mat); m.castShadow = !mobile; m.receiveShadow = true; group.add(m); }
  if (wall.length) { const m = new THREE.Mesh(THREE.mergeGeometries(wall), stone); m.castShadow = !mobile; m.receiveShadow = true; group.add(m); }
  return group;
}

function buildSkyline(spec, center, radius, groundY, distTo, night, mobile, floors) {
  const count = Math.round(spec.count * (mobile ? 0.5 : 1));
  const tex = windowTexture(spec.style, night, floors);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, roughness: night ? 0.8 : 0.25, metalness: night ? 0.1 : 0.55,
    emissive: night ? "#ffffff" : "#000000", emissiveMap: night ? tex : null, emissiveIntensity: night ? 1.1 : 0,
  });
  const parts = [];
  const neon = [];
  for (let i = 0; i < count; i += 1) {
    const a = spec.angle + (Math.random() - 0.5) * 1.3;
    const p = spotAt(center, radius, a, spec.dist + Math.random() * 0.5, distTo, 90);
    const h = spec.min + Math.pow(Math.random(), 1.6) * (spec.max - spec.min);
    const w = 18 + Math.random() * 26; const d = 18 + Math.random() * 26;
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv; const nrm = g.attributes.normal;
    for (let k = 0; k < uv.count; k += 1) {
      const side = Math.abs(nrm.getX(k)) > 0.5 ? d : w;
      const top = Math.abs(nrm.getY(k)) > 0.5;
      uv.setXY(k, top ? 0 : uv.getX(k) * side / 26, top ? 0 : uv.getY(k) * h / 52);
    }
    g.rotateY(Math.random() * Math.PI);
    g.translate(p.x, groundY + h / 2 - 2, p.z);
    parts.push(g);
    if (spec.style === "neon" && Math.random() < 0.5) neon.push({ p, h, w });
  }
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(THREE.mergeGeometries(parts), mat);
  mesh.castShadow = false; mesh.receiveShadow = !night;
  group.add(mesh);
  if (neon.length) {
    const colors = ["#ff2bd6", "#21e6ff", "#ffcc00", "#7c4dff", "#ff4f4f"];
    neon.forEach(({ p, h, w }) => {
      const c = colors[Math.floor(Math.random() * colors.length)];
      const band = new THREE.Mesh(new THREE.BoxGeometry(w + 1, 3, w + 1), new THREE.MeshBasicMaterial({ color: c, fog: false }));
      band.position.set(p.x, groundY + h * (0.5 + Math.random() * 0.45), p.z);
      group.add(band);
    });
  }
  return group;
}

function buildPalms(points, heightAt, distTo, count) {
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const p of points) { minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z); }
  const pad = 260;
  // Trunk: a slightly curved, tapering cylinder. Fronds: drooping leaves in a star.
  const trunkG = new THREE.CylinderGeometry(0.22, 0.38, 9, 7, 6);
  const tp = trunkG.attributes.position;
  for (let i = 0; i < tp.count; i += 1) { const y = tp.getY(i) + 4.5; tp.setX(i, tp.getX(i) + (y / 9) ** 2 * 0.9); tp.setY(i, y); }
  trunkG.computeVertexNormals();
  const fronds = [];
  for (let k = 0; k < 9; k += 1) {
    const leaf = new THREE.PlaneGeometry(1.1, 4.6, 1, 6);
    const lp = leaf.attributes.position;
    for (let i = 0; i < lp.count; i += 1) {
      const t = (lp.getY(i) + 2.3) / 4.6; // 0 at the trunk, 1 at the tip
      lp.setX(i, lp.getX(i) * (1 - t * 0.7));
      lp.setZ(i, -t * t * 2.2); // droop
      lp.setY(i, t * 4.6);
    }
    leaf.rotateX(-Math.PI / 2 + 0.35);
    leaf.rotateY((k / 9) * Math.PI * 2);
    leaf.translate(0.9, 9, 0);
    fronds.push(leaf);
  }
  const frondG = THREE.mergeGeometries(fronds); frondG.computeVertexNormals();
  const trunkMat = new THREE.MeshStandardMaterial({ color: "#7a6448", roughness: 0.95 });
  const leafMat = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.8, side: THREE.DoubleSide });
  const trunks = new THREE.InstancedMesh(trunkG, trunkMat, count);
  const crowns = new THREE.InstancedMesh(frondG, leafMat, count);
  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const s = new THREE.Vector3(); const at = new THREE.Vector3(); const up = new THREE.Vector3(0, 1, 0);
  const color = new THREE.Color();
  let placed = 0; let tries = 0;
  // Palms in rows along the roads near the track, and in clumps
  while (placed < count && tries < count * 40) {
    tries += 1;
    let x; let z;
    if (Math.random() < 0.55) {
      const p = points[Math.floor(Math.random() * points.length)];
      const ang = Math.random() * Math.PI * 2; const r = 32 + Math.random() * 30;
      x = p.x + Math.cos(ang) * r; z = p.z + Math.sin(ang) * r;
    } else {
      x = minX - pad + Math.random() * (maxX - minX + 2 * pad);
      z = minZ - pad + Math.random() * (maxZ - minZ + 2 * pad);
    }
    if (distTo(x, z) < 30) continue;
    const y = heightAt(x, z);
    const sc = 0.8 + Math.random() * 0.6;
    q.setFromAxisAngle(up, Math.random() * Math.PI * 2);
    s.set(sc, sc * (0.9 + Math.random() * 0.3), sc);
    m.compose(at.set(x, y, z), q, s);
    trunks.setMatrixAt(placed, m); crowns.setMatrixAt(placed, m);
    crowns.setColorAt(placed, color.setHSL(0.25 + Math.random() * 0.06, 0.5, 0.22 + Math.random() * 0.1));
    placed += 1;
  }
  trunks.count = placed; crowns.count = placed;
  trunks.castShadow = true; crowns.castShadow = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  const g = new THREE.Group(); g.add(trunks, crowns);
  return g;
}

function buildFloodlights(points, night) {
  // Light towers every ~55 m on alternating sides, with glowing heads facing the track
  const n = points.length; const poles = []; const heads = []; const frames = []; const lamps = [];
  let along = 0; let next = 0; let side = 1;
  for (let i = 1; i < n; i += 1) {
    along += points[i].distanceTo(points[i - 1]);
    if (along < next) continue;
    next = along + 55; side = -side;
    const a = points[(i - 1 + n) % n]; const b = points[(i + 1) % n];
    const tx = b.x - a.x; const tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1;
    const nx = -tz / l; const nz = tx / l;
    const off = side * 24;
    const x = points[i].x + nx * off; const z = points[i].z + nz * off; const y = points[i].y;
    lamps.push({ x: points[i].x + nx * side * 3, z: points[i].z + nz * side * 3 }); // where its light falls
    poles.push(new THREE.CylinderGeometry(0.16, 0.24, 16, 8).translate(x, y + 8, z));
    // A dark lamp frame tilted down at the track, with six glowing lamps on its face
    const yaw = Math.atan2(-nx * side, -nz * side);
    const place = (geo, dz) => {
      geo.translate(0, 0, dz);
      geo.rotateX(0.5);
      geo.rotateY(yaw);
      geo.translate(x - nx * side * 0.3, y + 16.4, z - nz * side * 0.3);
      return geo;
    };
    frames.push(place(new THREE.BoxGeometry(3.4, 1.5, 0.35), 0));
    for (let r = 0; r < 2; r += 1) for (let c = 0; c < 3; c += 1) {
      const lamp = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 14).rotateX(Math.PI / 2);
      lamp.translate((c - 1) * 1.08, (r - 0.5) * 0.7, 0);
      heads.push(place(lamp, 0.2));
    }
  }
  const g = new THREE.Group();
  g.userData.lamps = lamps;
  if (!poles.length) return g;
  g.add(new THREE.Mesh(THREE.mergeGeometries(poles), new THREE.MeshStandardMaterial({ color: "#7d838c", metalness: 0.6, roughness: 0.4 })));
  g.add(new THREE.Mesh(THREE.mergeGeometries(frames), new THREE.MeshStandardMaterial({ color: "#2a2d33", metalness: 0.5, roughness: 0.5 })));
  g.add(new THREE.Mesh(THREE.mergeGeometries(heads), new THREE.MeshStandardMaterial({ color: "#fff6dc", emissive: "#fff6dc", emissiveIntensity: night ? 2.2 : 0.35, roughness: 0.3 })));
  return g;
}

function buildStars(center) {
  const pos = [];
  for (let i = 0; i < 1500; i += 1) {
    const a = Math.random() * Math.PI * 2; const e = 0.08 + Math.random() * 1.4;
    const r = 7000;
    pos.push(center.x + Math.cos(a) * Math.cos(e) * r, Math.sin(e) * r, center.z + Math.sin(a) * Math.cos(e) * r);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: "#dfe8ff", size: 2, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8 }));
}

function nightSky() {
  return canvas(16, 256, (g, w, h) => {
    // Solid steps rather than a soft gradient: soft canvas gradients band on iPhones
    const stops = ["#03060d", "#050a15", "#08101f", "#0c1628", "#121d33", "#1b2740", "#26324a", "#3a3c4c"];
    stops.forEach((c, i) => { g.fillStyle = c; g.fillRect(0, (i * h) / stops.length, w, h / stops.length + 1); });
  });
}

// --- landmarks (simple shapes in the spirit of each place)

function ferrisWheel(night) {
  const g = new THREE.Group();
  const R = 60;
  const steel = new THREE.MeshStandardMaterial({ color: "#e8ecf2", metalness: 0.5, roughness: 0.35, emissive: night ? "#7fb2ff" : "#000", emissiveIntensity: night ? 0.6 : 0 });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(R, 0.9, 8, 96), steel));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(R - 4, 0.5, 6, 96), steel));
  for (let k = 0; k < 24; k += 1) {
    const a = (k / 24) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, R, 4), steel);
    spoke.position.set(Math.cos(a) * R / 2, Math.sin(a) * R / 2, 0); spoke.rotation.z = a - Math.PI / 2; g.add(spoke);
    const cab = new THREE.Mesh(new THREE.CapsuleGeometry(1.6, 2.2, 4, 8).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: night ? "#ffe9a8" : "#ffffff", emissive: night ? "#ffd27a" : "#000", emissiveIntensity: night ? 1.2 : 0, roughness: 0.3 }));
    cab.position.set(Math.cos(a) * (R + 2), Math.sin(a) * (R + 2), 0); g.add(cab);
  }
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.4, R + 12, 8), steel);
    leg.position.set(s * 14, -(R + 12) / 2 + 2, 0); leg.rotation.z = s * 0.24; g.add(leg);
  }
  g.position.y = R + 14;
  const holder = new THREE.Group(); holder.add(g);
  holder.userData.spin = g;
  return holder;
}

function bigSphere() {
  // An LED sphere showing a giant eye-like pattern in bright colours
  const tex = canvas(1024, 512, (g, w, h) => {
    g.fillStyle = "#081633"; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 6) for (let x = 0; x < w; x += 6) {
      const u = x / w; const v = y / h;
      const dx = (u - 0.5) * 3; const dy = (v - 0.5) * 2;
      const r = Math.hypot(dx, dy);
      let c = "#0b2a6b";
      if (r < 0.95) c = "#2e8bff"; if (r < 0.6) c = "#ff8c1a"; if (r < 0.35) c = "#111111"; if (r < 0.12) c = "#ffffff";
      if (Math.sin(u * 60) > 0.97) c = "#ffd84a";
      g.fillStyle = c; g.fillRect(x, y, 5, 5);
    }
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(55, 48, 32), new THREE.MeshBasicMaterial({ map: tex, fog: false }));
  m.position.y = 50; m.rotation.y = Math.PI;
  const g = new THREE.Group(); g.add(m);
  return g;
}

function yasHotel(night) {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.4 });
  for (const s of [-1, 1]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(150, 32, 24), white);
    b.position.set(0, 16, s * 26); g.add(b);
  }
  // Lattice canopy over both buildings, glowing at night
  const lattice = canvas(256, 256, (c, w, h) => {
    c.fillStyle = "rgba(0,0,0,0)"; c.clearRect(0, 0, w, h);
    c.strokeStyle = "#e8f4ff"; c.lineWidth = 3;
    for (let y = 0; y < h; y += 16) for (let x = (y / 16) % 2 ? 8 : 0; x < w; x += 16) { c.beginPath(); c.moveTo(x, y + 8); c.lineTo(x + 8, y); c.lineTo(x + 16, y + 8); c.lineTo(x + 8, y + 16); c.closePath(); c.stroke(); }
  });
  lattice.wrapS = lattice.wrapT = THREE.RepeatWrapping; lattice.repeat.set(10, 3);
  const canopyG = new THREE.CylinderGeometry(60, 60, 170, 48, 1, true, -0.9, 1.8).rotateZ(Math.PI / 2);
  const canopy = new THREE.Mesh(canopyG, new THREE.MeshStandardMaterial({ map: lattice, transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, emissive: night ? "#5d6cff" : "#000000", emissiveMap: lattice, emissiveIntensity: night ? 1.6 : 0, roughness: 0.4, metalness: 0.5 }));
  canopy.position.y = -18; g.add(canopy);
  return g;
}

function flameTowers(night) {
  const g = new THREE.Group();
  const shape = [];
  for (let k = 0; k <= 12; k += 1) { const t = k / 12; shape.push(new THREE.Vector2(22 * Math.sin(Math.PI * (0.15 + t * 0.85)) * (1 - t * 0.6) + 2, t * 190)); }
  const mat = new THREE.MeshStandardMaterial({ color: "#3f6d9b", metalness: 0.7, roughness: 0.15, emissive: night ? "#ff6a1a" : "#000", emissiveIntensity: night ? 0.9 : 0 });
  [[-40, 0, 1], [0, 30, 1.1], [40, 0, 0.95]].forEach(([x, z, s]) => {
    const t = new THREE.Mesh(new THREE.LatheGeometry(shape, 24), mat);
    t.scale.set(s, s, s * 0.7); t.position.set(x, 0, z); g.add(t);
  });
  return g;
}

function observationTower() {
  const g = new THREE.Group();
  const red = new THREE.MeshStandardMaterial({ color: "#c8102e", roughness: 0.5 });
  const steel = new THREE.MeshStandardMaterial({ color: "#d9dde3", metalness: 0.5, roughness: 0.4 });
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(2.4, 3, 77, 12).translate(0, 38.5, 0), steel));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(9, 7, 5, 16).translate(0, 72, 0), steel));
  for (let k = 0; k < 18; k += 1) {
    const a = (k / 18) * Math.PI * 2;
    const v = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 70, 4), red);
    v.position.set(Math.cos(a) * 9, 38, Math.sin(a) * 9); v.rotation.z = Math.cos(a) * 0.12; v.rotation.x = Math.sin(a) * 0.12;
    g.add(v);
  }
  return g;
}

function stadiumBowl() {
  const pts = [];
  for (let k = 0; k <= 10; k += 1) pts.push(new THREE.Vector2(70 + k * 4, k * 3.2));
  pts.push(new THREE.Vector2(112, 34), new THREE.Vector2(112, 0));
  const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 64), new THREE.MeshStandardMaterial({ color: "#c7ccd4", roughness: 0.8, side: THREE.DoubleSide }));
  const roofRing = new THREE.Mesh(new THREE.TorusGeometry(100, 3, 6, 64).rotateX(Math.PI / 2).translate(0, 42, 0), new THREE.MeshStandardMaterial({ color: "#f4f4f4", roughness: 0.4, metalness: 0.4 }));
  const g = new THREE.Group(); g.add(bowl, roofRing); g.scale.set(1, 1, 0.75);
  return g;
}

function geodesicDome() {
  const g = new THREE.Group();
  const geo = new THREE.IcosahedronGeometry(38, 2);
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: "#a9c3d6", metalness: 0.4, roughness: 0.2, transparent: true, opacity: 0.45 })));
  g.add(new THREE.LineSegments(new THREE.WireframeGeometry(geo), new THREE.LineBasicMaterial({ color: "#e6edf3" })));
  g.position.y = 22;
  const holder = new THREE.Group(); holder.add(g);
  return holder;
}

function hillside() {
  // Rows of small colourful houses climbing a hill
  const g = new THREE.Group(); const parts = []; const colors = [];
  const palette = ["#e8d7b5", "#d58b5a", "#e6c34a", "#8fb3c9", "#c75f4d", "#f0efe9", "#9fbf7a"];
  for (let i = 0; i < 260; i += 1) {
    const x = (Math.random() - 0.5) * 420; const z = Math.random() * 200;
    const b = new THREE.BoxGeometry(6 + Math.random() * 5, 4 + Math.random() * 6, 6 + Math.random() * 5);
    b.translate(x, z * 0.25 + 2, z);
    const c = new THREE.Color(palette[Math.floor(Math.random() * palette.length)]);
    for (let k = 0; k < b.attributes.position.count; k += 1) colors.push(c.r, c.g, c.b);
    parts.push(b);
  }
  const geo = THREE.mergeGeometries(parts);
  geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })));
  return g;
}

function wingBuilding() {
  // A long pit and paddock building with a wave-shaped white roof
  const g = new THREE.Group();
  const roofShape = new THREE.PlaneGeometry(380, 34, 60, 1);
  const p = roofShape.attributes.position;
  for (let i = 0; i < p.count; i += 1) p.setZ(i, Math.sin(p.getX(i) / 60) * 3);
  roofShape.rotateX(-Math.PI / 2); roofShape.computeVertexNormals();
  const roof = new THREE.Mesh(roofShape, new THREE.MeshStandardMaterial({ color: "#f5f6f8", roughness: 0.35, metalness: 0.3, side: THREE.DoubleSide }));
  roof.position.y = 22; g.add(roof);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(370, 18, 26), new THREE.MeshStandardMaterial({ color: "#3e5874", metalness: 0.6, roughness: 0.15 }));
  glass.position.y = 11; g.add(glass);
  return g;
}

function sandsHotel(night) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: "#cfd6de", metalness: 0.4, roughness: 0.3, emissive: night ? "#ffe2a8" : "#000", emissiveIntensity: night ? 0.35 : 0 });
  [-50, 0, 50].forEach((x) => {
    const t = new THREE.Mesh(new THREE.BoxGeometry(22, 190, 34), mat);
    t.position.set(x, 95, 0); t.rotation.z = 0.04; g.add(t);
  });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(170, 6, 30), new THREE.MeshStandardMaterial({ color: "#e9edf2", roughness: 0.3 }));
  deck.position.set(10, 196, 0); g.add(deck);
  return g;
}

function wingStand() {
  // A huge main grandstand with two sweeping roof "wings"
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: "#dfe3ea", metalness: 0.4, roughness: 0.3, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    const wing = new THREE.Mesh(new THREE.CylinderGeometry(90, 90, 40, 32, 1, true, 0, Math.PI * 0.6), mat);
    wing.rotation.z = Math.PI / 2; wing.position.set(s * 45, 30, 0); g.add(wing);
  }
  const body = new THREE.Mesh(new THREE.BoxGeometry(60, 40, 40), new THREE.MeshStandardMaterial({ color: "#8a95a6", roughness: 0.6 }));
  body.position.y = 20; g.add(body);
  return g;
}

function sakhirTower(night) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: "#d8c49a", roughness: 0.7, emissive: night ? "#ffcf7a" : "#000", emissiveIntensity: night ? 0.35 : 0 });
  g.add(new THREE.Mesh(new THREE.BoxGeometry(16, 60, 16).translate(0, 30, 0), stone));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(26, 10, 26).translate(0, 64, 0), new THREE.MeshStandardMaterial({ color: "#3c4f66", metalness: 0.6, roughness: 0.2, emissive: night ? "#9bd0ff" : "#000", emissiveIntensity: night ? 0.8 : 0 })));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(30, 2, 30).translate(0, 70, 0), stone));
  return g;
}

const LANDMARKS = { ferris: ferrisWheel, sphere: bigSphere, yas: yasHotel, flames: flameTowers, observation: observationTower, stadium: stadiumBowl, dome: geodesicDome, hillside, wing: wingBuilding, sands: sandsHotel, wingStand, tower: sakhirTower };
// How far out (in circuit radii) and which way each landmark sits
const PLACE = { ferris: [1.05, 2.4], sphere: [1.0, 0.3], yas: [1.1, 5.0], flames: [1.2, 1.5], observation: [0.55, 3.9], stadium: [0.9, 1.2], dome: [0.7, 4.2], hillside: [1.1, 0.4], wing: [0.15, 3.3], sands: [1.15, 2.8], wingStand: [0.3, 3.1], tower: [0.35, 2.0] };

// ------------------------------------------------------------------ apply

/**
 * Restyle a built race scene for its circuit.
 * ctx: { scene, renderer, sun, sunDirection, terrain, trackGroup, points, center, radius, groundY, heightAt, horizon, mobile, flare, clouds, trees }
 * Optional: light (skip the HDR sky download), calmWater (no mirror in the water), reflections (strength of the sky's reflections), cityFloors (lights by floor), isClosed() (true once the view is gone).
 * Returns { tick(dt), night, lamps, distTo, palms }.
 */
export function applyTheme(theme, ctx) {
  const { scene, renderer, sun, sunDirection, terrain, trackGroup, points, center, radius, groundY, heightAt, horizon, mobile, flare, clouds } = ctx;
  const sky = SKIES[theme.sky] ? theme.skyPreset : SKIES.clear;
  const night = !!sky.night;
  const distTo = trackDistance(points);
  const animated = [];

  // Light and sky
  const skyMesh = scene.userData.sky;
  sunDirection.setFromSphericalCoords(1, Math.PI / 2 - THREE.MathUtils.degToRad(sky.elevation), THREE.MathUtils.degToRad(sky.azimuth));
  if (skyMesh) {
    const u = skyMesh.material.uniforms;
    if (sky.turbidity != null) u.turbidity.value = sky.turbidity;
    if (sky.rayleigh != null) u.rayleigh.value = sky.rayleigh;
    u.sunPosition.value.copy(sunDirection);
    skyMesh.visible = !night;
  }
  if (night) { scene.background = nightSky(); scene.add(buildStars(center)); }
  scene.fog.color.set(sky.fog);
  if (night) { scene.fog.near = radius * 1.5; scene.fog.far = radius * 5 + 2500; }
  sun.color.set(sky.sun); sun.intensity = sky.sunI;
  scene.traverse((o) => { if (o.isHemisphereLight) { o.color.set(sky.hemiSky); o.groundColor.set(sky.hemiGround); o.intensity = sky.hemiI; } });
  renderer.toneMappingExposure = sky.exposure;
  if (flare) { flare.visible = !night; flare.position.copy(center).addScaledVector(sunDirection, 5000); }
  (clouds || []).forEach((c) => {
    c.visible = !night && Math.random() < (theme.ground === "desert" ? 0.35 : 1);
    if (theme.sky === "overcast") { c.material.opacity = 1; c.scale.multiplyScalar(1.5); }
    if (theme.sky === "golden") c.material.color.set("#ffd2a6");
  });

  // Environment reflections from a real HDR sky (loads in the background)
  if (theme.env && !ctx.light) {
    new THREE.HDRLoader().load(`assets/env/${theme.env}.hdr`, (hdr) => {
      if (ctx.isClosed?.()) { hdr.dispose(); return; }
      const pmrem = new THREE.PMREMGenerator(renderer);
      hdr.mapping = THREE.EquirectangularReflectionMapping;
      scene.environment = pmrem.fromEquirectangular(hdr).texture;
      scene.environmentIntensity = ctx.reflections ?? (night ? 0.6 : 0.28);
      hdr.dispose(); pmrem.dispose();
    }, undefined, () => { /* keep the generated sky reflections */ });
  }

  // Water: the ground drops away on one side and a lake, river or sea fills it
  const water = theme.water;
  const dir = water ? new THREE.Vector2(Math.cos(water.angle), Math.sin(water.angle)) : null;
  const inWater = (x, z) => {
    if (!dir) return false;
    const rel = (x - center.x) * dir.x + (z - center.z) * dir.y;
    return rel > radius * (1.1 - water.size * 0.5) && distTo(x, z) > 70;
  };

  // Ground colours, and flatter land for deserts and cities
  const pal = theme.palette.map((c) => new THREE.Color(c));
  const geo = terrain.mesh.geometry; const pos = geo.attributes.position; const col = geo.attributes.color;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i); const z = pos.getZ(i);
    const n1 = Math.sin(x / 37 + Math.cos(z / 53)) * 0.5 + 0.5;
    const n2 = Math.sin(z / 29 - x / 71) * 0.5 + 0.5;
    c.copy(pal[0]).lerp(pal[1], n1 * 0.8);
    if (n2 > 0.8) c.lerp(pal[2], (n2 - 0.8) * 3);
    if (theme.ground === "urban" && distTo(x, z) > 110) c.lerp(new THREE.Color("#3e4248"), 0.5);
    if (theme.street && distTo(x, z) > 14) c.set(distTo(x, z) < 60 ? "#8a8478" : "#6e6a62"); // paved city streets
    col.setXYZ(i, c.r, c.g, c.b);
    if (theme.ground === "desert" || theme.ground === "urban") {
      const d = distTo(x, z);
      if (d > 120) pos.setY(i, groundY - 1 + (pos.getY(i) - groundY) * 0.25);
    }
    if (theme.mountains) {
      const d = distTo(x, z);
      if (d > 500) pos.setY(i, pos.getY(i) + Math.min(1, (d - 500) / 900) * (90 + 60 * Math.sin(x / 300) * Math.cos(z / 260)));
    }
    if (inWater(x, z)) pos.setY(i, Math.min(pos.getY(i), groundY - 6));
  }
  col.needsUpdate = true; pos.needsUpdate = true; geo.computeVertexNormals();
  // Heights after the changes above, for anything placed from now on
  const groundAt = (x, z) => {
    let y = heightAt(x, z); const d = distTo(x, z);
    if ((theme.ground === "desert" || theme.ground === "urban") && d > 120) y = groundY - 1 + (y - groundY) * 0.25;
    if (theme.mountains && d > 500) y += Math.min(1, (d - 500) / 900) * (90 + 60 * Math.sin(x / 300) * Math.cos(z / 260));
    return y;
  };
  if (water) {
    const size = radius * 8;
    const plane = new THREE.PlaneGeometry(size, size);
    let w;
    if (!mobile && !ctx.calmWater && THREE.Water) {
      const normals = new THREE.TextureLoader().load("assets/waternormals.jpg", (t) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; });
      w = new THREE.Water(plane, { textureWidth: 512, textureHeight: 512, waterNormals: normals, sunDirection: sunDirection.clone(), sunColor: night ? 0x99aacc : 0xfff2dd, waterColor: night ? 0x040910 : 0x0a2a40, distortionScale: 1.4, size: 2, fog: true });
      animated.push((dt) => { w.material.uniforms.time.value += dt * 0.6; });
    } else {
      w = new THREE.Mesh(plane, new THREE.MeshStandardMaterial({ color: night ? "#071021" : "#1d4f6e", roughness: 0.08, metalness: 0.6 }));
    }
    w.rotation.x = -Math.PI / 2;
    w.position.set(center.x + dir.x * (radius * (1.1 - water.size * 0.5) + size / 2), groundY - 2.2, center.z + dir.y * (radius * (1.1 - water.size * 0.5) + size / 2));
    scene.add(w);
  }

  // Track verges and gravel in the local colours
  const verge = new THREE.Color(theme.palette[1]);
  const gravel = new THREE.Color(theme.ground === "desert" ? "#d8b682" : theme.ground === "urban" ? "#8f887a" : "#c9b48a");
  const oldVerge = new THREE.Color("#5f8f48"); const oldGravel = new THREE.Color("#c9b48a");
  trackGroup.traverse((o) => {
    const ca = o.geometry?.attributes?.color;
    if (!o.isMesh || !ca) return;
    for (let i = 0; i < ca.count; i += 1) {
      c.setRGB(ca.getX(i), ca.getY(i), ca.getZ(i));
      const isVerge = Math.abs(c.r - oldVerge.r) + Math.abs(c.g - oldVerge.g) + Math.abs(c.b - oldVerge.b) < 0.02;
      const isGravel = Math.abs(c.r - oldGravel.r) + Math.abs(c.g - oldGravel.g) + Math.abs(c.b - oldGravel.b) < 0.02;
      if (isVerge) ca.setXYZ(i, verge.r, verge.g, verge.b);
      else if (isGravel) ca.setXYZ(i, gravel.r, gravel.g, gravel.b);
    }
    ca.needsUpdate = true;
  });

  // Grandstands in the circuit's colours
  const mats = trackGroup.userData.standMats;
  if (mats && theme.stand) {
    mats.roof.color.set(theme.stand).lerp(new THREE.Color("#ffffff"), 0.25);
    mats.back.color.set(theme.stand).lerp(new THREE.Color("#ffffff"), 0.6);
    mats.concrete.color.set(theme.ground === "desert" ? "#c9b998" : "#a7adb8");
    if (night) { mats.roof.emissive = new THREE.Color("#ffffff"); mats.roof.emissiveIntensity = 0.06; }
  }

  // Horizon hills or mountains in local colours
  if (horizon && theme.horizon) horizon.children.forEach((m, i) => m.material.color.set(theme.horizon[i] || theme.horizon[0]));
  if (horizon && theme.mountains) horizon.children.forEach((m) => { m.scale.y = 2.4; });

  // Trees: palms, or the standard woods retinted and thinned
  let palms = null;
  if (theme.trees === "palm") {
    if (ctx.trees) ctx.trees.visible = false;
    palms = buildPalms(points, groundAt, (x, z) => (inWater(x, z) ? 0 : distTo(x, z)), Math.round((mobile ? 300 : ctx.ultra ? 1800 : 900) * (theme.treeMul || 1)));
    scene.add(palms);
  } else if (ctx.trees) {
    // Trees standing where the ground was lowered for water would float: remove them
    if (water) {
      const mm = new THREE.Matrix4(); const v = new THREE.Vector3(); const zero = new THREE.Matrix4().makeScale(0, 0, 0);
      ctx.trees.children.forEach((m) => {
        if (!m.isInstancedMesh) return;
        for (let k = 0; k < m.count; k += 1) { m.getMatrixAt(k, mm); v.setFromMatrixPosition(mm); if (inWater(v.x, v.z)) m.setMatrixAt(k, zero); }
        m.instanceMatrix.needsUpdate = true;
      });
    }
    const keepPine = theme.trees !== "broad"; const keepBroad = theme.trees !== "pine";
    ctx.trees.children.forEach((m, i) => {
      if (!m.isInstancedMesh || i > 1) return;
      if (i === 0 && !keepPine) m.count = Math.round(m.count * 0.25);
      if (i === 1 && !keepBroad) m.count = Math.round(m.count * 0.25);
      if (theme.treeMul && theme.treeMul < 1) m.count = Math.round(m.count * theme.treeMul);
      if (theme.sky === "golden" && m.instanceColor) {
        // Late-summer park: a few trees turning
        for (let k = 0; k < m.count; k += 4) { m.getColorAt(k, c); c.lerp(new THREE.Color("#8a6a2a"), 0.35); m.setColorAt(k, c); }
        m.instanceColor.needsUpdate = true;
      }
    });
    ctx.trees.userData.syncTrunks?.();
  }

  // A street circuit: buildings line the track and, at Baku, the old city wall
  if (theme.street) scene.add(buildStreetBlocks(points, theme.street, groundAt, distTo, night, mobile));

  // Skyline, landmarks and floodlights
  if (theme.skyline) scene.add(buildSkyline(theme.skyline, center, radius, groundY, distTo, night, mobile, ctx.cityFloors));
  for (const key of theme.landmarks || []) {
    const make = LANDMARKS[key]; if (!make) continue;
    const obj = make(night);
    const [factor, angle] = PLACE[key] || [1, 0];
    const at = spotAt(center, radius, angle, factor, distTo, key === "yas" ? 160 : key === "wing" || key === "wingStand" ? 75 : 140);
    obj.position.set(at.x, groundAt(at.x, at.z) - 1, at.z);
    // Face the circuit
    obj.rotation.y = Math.atan2(center.x - at.x, center.z - at.z);
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = !mobile; o.receiveShadow = true; } });
    scene.add(obj);
    if (obj.userData.spin) animated.push((dt) => { obj.userData.spin.rotation.z += dt * 0.03; });
  }
  const floods = theme.flood ? buildFloodlights(points, night) : null;
  if (floods) scene.add(floods);
  if (ctx.ultra && theme.ground !== "urban") scene.add(buildGrass(points, groundAt, (x, z) => (inWater(x, z) ? 0 : distTo(x, z)), theme, theme.ground === "desert" ? 9000 : 60000));

  return { tick: (dt) => animated.forEach((f) => f(dt)), night, lamps: floods?.userData.lamps || [], distTo, palms };
}

// ------------------------------------------------------------------ laptop "Ultra" extras

function bladeTexture(palette, dry) {
  return canvas(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    const cols = palette.map((c) => new THREE.Color(c));
    for (let k = 0; k < 34; k += 1) {
      const x = 4 + Math.random() * (w - 8); const top = h * (dry ? 0.35 : 0.08) + Math.random() * h * 0.4;
      const lean = (Math.random() - 0.5) * 22; const base = 2 + Math.random() * 2.5;
      const c = cols[Math.floor(Math.random() * cols.length)].clone().multiplyScalar(0.75 + Math.random() * 0.5);
      g.fillStyle = `#${c.getHexString()}`;
      g.beginPath(); g.moveTo(x - base, h); g.quadraticCurveTo(x + lean * 0.3, (h + top) / 2, x + lean, top); g.quadraticCurveTo(x + lean * 0.3 + 1, (h + top) / 2, x + base, h); g.closePath(); g.fill();
    }
  });
}

/** Tufts of 3D grass (or dry scrub) on the verges beside the track. */
function buildGrass(points, groundAt, distTo, theme, count) {
  const dry = theme.ground === "desert" || theme.ground === "dry" || theme.ground === "mediterranean";
  const tex = bladeTexture(theme.palette, dry);
  const tuft = THREE.mergeGeometries([0, 1, 2].map((k) => new THREE.PlaneGeometry(1.4, 0.75).translate(0, 0.37, 0).rotateY((k * Math.PI) / 3)));
  const mat = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.95 });
  const mesh = new THREE.InstancedMesh(tuft, mat, count);
  const m = new THREE.Matrix4(); const q = new THREE.Quaternion(); const sc = new THREE.Vector3(); const at = new THREE.Vector3(); const up = new THREE.Vector3(0, 1, 0);
  const n = points.length; let placed = 0; let tries = 0;
  while (placed < count && tries < count * 6) {
    tries += 1;
    const i = Math.floor(Math.random() * n); const a = points[(i - 1 + n) % n]; const b = points[(i + 1) % n];
    const tx = b.x - a.x; const tz = b.z - a.z; const l = Math.hypot(tx, tz) || 1;
    const side = Math.random() < 0.5 ? -1 : 1; const off = 21 + Math.pow(Math.random(), 0.7) * 70;
    const along = (Math.random() - 0.5) * 8;
    const x = points[i].x + (-tz / l) * off * side + (tx / l) * along; const z = points[i].z + (tx / l) * off * side + (tz / l) * along;
    if (distTo(x, z) < 20.5) continue;
    const s = (dry ? 0.6 : 0.8) + Math.random() * 0.7;
    q.setFromAxisAngle(up, Math.random() * Math.PI);
    m.compose(at.set(x, groundAt(x, z) - 0.05, z), q, sc.set(s, s * (0.8 + Math.random() * 0.5), s));
    mesh.setMatrixAt(placed, m); placed += 1;
  }
  mesh.count = placed; mesh.receiveShadow = true;
  return mesh;
}

/**
 * Rendering for laptops: multisampled HDR target, ambient occlusion so cars, walls
 * and stands sit in their surroundings, and at night a glow on lights.
 */
export function ultraPipeline(renderer, scene, camera, { night }) {
  const size = renderer.getSize(new THREE.Vector2());
  const target = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new THREE.EffectComposer(renderer, target);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.addPass(new THREE.RenderPass(scene, camera));
  const ao = new THREE.GTAOPass(scene, camera, size.x, size.y);
  ao.blendIntensity = 0.85;
  ao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 2, scale: 1, samples: 12 });
  ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
  // The occlusion pass draws the scene again for depth and normals; billboards such as
  // clouds, smoke, stars and lens glare would turn into solid blocks there, so hide them
  const baseRender = ao.render.bind(ao);
  ao.render = (...args) => {
    const hidden = [];
    scene.traverse((o) => { if ((o.isSprite || o.isPoints || o.isLensflare || o.material?.transparent) && o.visible) { o.visible = false; hidden.push(o); } });
    baseRender(...args);
    hidden.forEach((o) => { o.visible = true; });
  };
  composer.addPass(ao);
  if (night) composer.addPass(new THREE.UnrealBloomPass(size, 0.4, 0.4, 1.8));
  composer.addPass(new THREE.OutputPass());
  return {
    render: () => composer.render(),
    setSize: (w, h) => { composer.setSize(w, h); ao.setSize(w, h); },
    /** Drop the occlusion if the laptop can't keep up. */
    lighter: () => { ao.enabled = false; },
  };
}
