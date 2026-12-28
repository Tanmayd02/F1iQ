// A detailed low-poly Formula 1 car built from code (no external models).
// Coordinates: +Z forward, +Y up, metres. About 5.6 m long and 2 m wide.
// Colours are styled on the team's colours; this is not official livery artwork.
import * as THREE from "../../vendor/three.min.js";

const { mergeGeometries } = THREE;

// ------------------------------------------------------------------ shared textures and materials

let shared = null;

function canvasTex(w, h, paint, repeat = true) {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  paint(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = 8;
  return t;
}

function sharedMaterials() {
  if (shared) return shared;
  const carbon = canvasTex(64, 64, (ctx, w) => {
    ctx.fillStyle = "#151519"; ctx.fillRect(0, 0, w, w);
    for (let y = 0; y < w; y += 8) for (let x = 0; x < w; x += 8) {
      ctx.fillStyle = (x + y) % 16 === 0 ? "#26262c" : "#1b1b20";
      ctx.fillRect(x, y, 8, 4);
      ctx.fillStyle = (x + y) % 16 === 0 ? "#1b1b20" : "#26262c";
      ctx.fillRect(x, y + 4, 8, 4);
    }
  });
  carbon.repeat.set(6, 6);
  const tyreWall = canvasTex(512, 16, (ctx, w, h) => {
    ctx.fillStyle = "#161616"; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#cfcfcf"; ctx.font = "bold 12px sans-serif";
    for (let x = 10; x < w; x += 128) ctx.fillText("F1IQ", x, 12);
  });
  shared = {
    carbon: new THREE.MeshStandardMaterial({ map: carbon, roughness: 0.35, metalness: 0.4 }),
    tyre: new THREE.MeshStandardMaterial({ color: "#1a1a1a", roughness: 0.85, metalness: 0 }),
    tyreWall: new THREE.MeshStandardMaterial({ map: tyreWall, roughness: 0.8, metalness: 0 }),
    rim: new THREE.MeshStandardMaterial({ color: "#2a2a30", roughness: 0.25, metalness: 0.9 }),
    dark: new THREE.MeshStandardMaterial({ color: "#0b0b0d", roughness: 0.6, metalness: 0.2 }),
    metal: new THREE.MeshStandardMaterial({ color: "#9a9aa2", roughness: 0.3, metalness: 1 }),
    visor: new THREE.MeshPhysicalMaterial({ color: "#111", roughness: 0.05, metalness: 0.6, clearcoat: 1 }),
  };
  for (const [m, finish] of [["carbon", "carbon"], ["dark", "carbon"], ["tyre", "rubber"], ["rim", "metal"], ["metal", "metal"]]) shared[m].userData.finish = finish; // for garage/finish.js
  return shared;
}

const paintMaterial = () => new THREE.MeshPhysicalMaterial({
  vertexColors: true, roughness: 0.32, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08, userData: { finish: "paint" },
});

/** Tyre sidewall: rubber with lettering and a stripe in the compound colour. */
const sidewallCache = new Map();
function sidewallMaterial(color) {
  if (sidewallCache.has(color)) return sidewallCache.get(color);
  const size = 512; const c = document.createElement("canvas"); c.width = c.height = size;
  const g = c.getContext("2d"); const mid = size / 2;
  const R = (r) => (r / 0.352) * mid; // metres to pixels
  g.fillStyle = "#121214"; g.beginPath(); g.arc(mid, mid, R(0.352), 0, Math.PI * 2); g.fill();
  g.strokeStyle = color; g.lineWidth = R(0.012); g.beginPath(); g.arc(mid, mid, R(0.318), 0, Math.PI * 2); g.stroke();
  g.fillStyle = "#d8d8dc"; g.font = `900 ${Math.round(R(0.03))}px system-ui, sans-serif`; g.textAlign = "center"; g.textBaseline = "middle";
  for (const start of [0, Math.PI]) {
    const text = "F1IQ  RACING";
    for (let k = 0; k < text.length; k += 1) {
      const a = start + (k - text.length / 2) * 0.075;
      g.save(); g.translate(mid + Math.cos(a) * R(0.282), mid + Math.sin(a) * R(0.282)); g.rotate(a + Math.PI / 2);
      g.fillStyle = k < 4 ? color : "#d8d8dc"; g.fillText(text[k], 0, 0); g.restore();
    }
  }
  g.globalCompositeOperation = "destination-out"; g.beginPath(); g.arc(mid, mid, R(0.232), 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide });
  sidewallCache.set(color, mat);
  return mat;
}

// ------------------------------------------------------------------ geometry helpers

/**
 * Loft a smooth body through cross-sections along Z. Each station is
 * { z, w: half width, yb: bottom, yt: top, x: centre x (default 0), n: squareness (2 = ellipse) }.
 * paint(x, y, z) returns a THREE.Color for each vertex.
 */
function loft(input, paint, segments = 20, subdivide = 4) {
  // Add in-between stations so paint splits and curves stay crisp.
  const stations = [];
  for (let i = 0; i < input.length - 1; i += 1) {
    const a = input[i]; const b = input[i + 1];
    for (let k = 0; k < subdivide; k += 1) {
      const t = k / subdivide;
      const mix = (key, def) => (a[key] ?? def) + ((b[key] ?? def) - (a[key] ?? def)) * t;
      stations.push({ z: mix("z", 0), w: mix("w", 0), yb: mix("yb", 0), yt: mix("yt", 0), x: mix("x", 0), n: mix("n", 3) });
    }
  }
  stations.push(input[input.length - 1]);
  const positions = []; const colors = []; const index = [];
  const ring = segments;
  stations.forEach((s, i) => {
    const n = s.n ?? 3;
    const cx = s.x ?? 0;
    const yc = (s.yb + s.yt) / 2;
    const h = (s.yt - s.yb) / 2;
    for (let k = 0; k < ring; k += 1) {
      const a = (k / ring) * Math.PI * 2;
      const c = Math.cos(a); const sn = Math.sin(a);
      const x = cx + s.w * Math.sign(c) * Math.abs(c) ** (2 / n);
      const y = yc + h * Math.sign(sn) * Math.abs(sn) ** (2 / n);
      positions.push(x, y, s.z);
      const col = paint(x - cx, y, s.z, sn);
      colors.push(col.r, col.g, col.b);
    }
    if (i < stations.length - 1) {
      for (let k = 0; k < ring; k += 1) {
        const a = i * ring + k; const b = i * ring + ((k + 1) % ring);
        const c2 = a + ring; const d = b + ring;
        index.push(a, c2, b, b, c2, d);
      }
    }
  });
  // End caps
  for (const [i, flip] of [[0, true], [stations.length - 1, false]]) {
    const s = stations[i];
    const centre = positions.length / 3;
    positions.push(s.x ?? 0, (s.yb + s.yt) / 2, s.z);
    const col = paint(0, (s.yb + s.yt) / 2, s.z, 0);
    colors.push(col.r, col.g, col.b);
    for (let k = 0; k < ring; k += 1) {
      const a = i * ring + k; const b = i * ring + ((k + 1) % ring);
      if (flip) index.push(centre, b, a); else index.push(centre, a, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** A thin aerofoil-like plate spanning X, chord along Z, with optional camber and sweep. */
function plate(span, chord, thick, { camber = 0.03, sweep = 0, twist = 0 } = {}) {
  const g = new THREE.BoxGeometry(span, thick, chord, 12, 1, 4);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i); const z = p.getZ(i);
    const u = z / chord + 0.5; // 0 at trailing edge, 1 at leading edge
    const t = x / (span / 2);
    p.setY(i, p.getY(i) + camber * Math.sin(Math.PI * u) + twist * z);
    p.setZ(i, z + sweep * t * t);
    if (u > 0.85) p.setY(i, p.getY(i) * (1 - (u - 0.85) * 2)); // rounded leading edge
  }
  g.computeVertexNormals();
  return g;
}

function boxG(w, h, l, x = 0, y = 0, z = 0) {
  return new THREE.BoxGeometry(w, h, l).translate(x, y, z);
}

function rod(a, b, r = 0.018) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const g = new THREE.CylinderGeometry(r, r, dir.length(), 6);
  g.translate(0, dir.length() / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g;
}

function numberTexture(number, colors) {
  return canvasTex(256, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.font = "italic 900 104px 'Titillium Web', Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.lineWidth = 10; ctx.strokeStyle = colors.outline;
    ctx.strokeText(String(number), w / 2, h / 2 + 4);
    ctx.fillStyle = colors.fill;
    ctx.fillText(String(number), w / 2, h / 2 + 4);
  }, false);
}

const luminance = (hex) => {
  const c = new THREE.Color(hex);
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};

// ------------------------------------------------------------------ the car

const geometryCache = new Map();

/** Whether a pattern paints this spot. u runs along the car, v up it, both in metres. */
function inPattern({ type, size = 0.2, fill = 0.5 }, u, v) {
  const cell = (n) => ((n % 1) + 1) % 1;
  if (type === "stripes") return cell((u + v) / size) < fill;
  if (type === "grid") return cell(u / size) < fill || cell(v / size) < fill;
  if (type === "dots") return Math.hypot(cell(u / size) - 0.5, cell(v / size) - 0.5) < fill / 2;
  if (type === "blobs") return Math.sin((u * 6.3) / size + 1.7 * Math.sin((v * 5) / size)) + Math.sin((v * 7.1) / size + 2.1 * Math.sin((u * 3.7) / size)) > 2 - 4 * fill;
  return true;
}

/** The colours of a scheme, and which one each spot on the car gets. */
export function painter(scheme) {
  const base = new THREE.Color(scheme.base);
  const second = new THREE.Color(scheme.second);
  const accent = new THREE.Color(scheme.accent);
  // Two-tone paint: the team colour on top, the second colour low down and at the back.
  const defaultBody = (x, y, z) => {
    const split = 0.34 + 0.12 * Math.max(0, Math.min(1, (z + 0.5) / 2));
    return y < split || z < -1.75 ? second : base;
  };
  const defaultPod = (x, y, z) => (y > 0.42 && z > -0.2 ? base : y < 0.22 ? second : (z < -0.6 ? second : base));
  // A team's paint pattern: rules of where each colour goes, first match wins.
  const named = { base, second, accent, extra: new THREE.Color(scheme.extra || scheme.accent) };
  const colour = (c) => named[c] || (named[c] = new THREE.Color(c));
  const byRules = (part, fallback, at = 0) => (x, y, z) => {
    for (const r of scheme.rules || []) {
      if (r.part && r.part !== part) continue;
      const along = z + (r.slant || 0) * (y - 0.4); // slant leans the edge
      if (r.z && (along < r.z[0] || along > r.z[1])) continue;
      if (r.y && (y < r.y[0] || y > r.y[1])) continue;
      if (r.x && (Math.abs(x) < r.x[0] || Math.abs(x) > r.x[1])) continue;
      if (r.side && (x + at) * r.side <= 0) continue;
      if (r.pattern && !inPattern(r.pattern, z, y + Math.abs(x))) continue;
      return colour(r.c);
    }
    return scheme.rules ? base : fallback(x, y, z);
  };
  const bodyPaint = byRules("body", defaultBody);
  // Single-colour parts, unless the scheme names a colour for them.
  const partPaint = (name, fallback) => (scheme.parts?.[name] ? colour(scheme.parts[name]) : fallback);
  return { base, second, accent, colour, byRules, bodyPaint, defaultPod, partPaint };
}

/** Build the car. options: { number, compoundColor, lod: "high" | "low" | "show" }; "show" has sharper paint edges for close-ups. */
export function buildCar(scheme, compoundColor = "#e8e8e8", options = {}) {
  const m = sharedMaterials();
  const { base, second, accent, colour, byRules, bodyPaint, defaultPod, partPaint } = painter(scheme);
  const car = new THREE.Group();
  const low = options.lod === "low";
  const show = options.lod === "show";
  const seg = low ? 12 : show ? 88 : 22;

  const paintParts = [];
  const carbonParts = [];
  const darkParts = [];

  // Monocoque, nose and engine cover in one smooth body.
  paintParts.push(loft([
    { z: 2.78, w: 0.05, yb: 0.17, yt: 0.25, n: 2 },
    { z: 2.55, w: 0.11, yb: 0.15, yt: 0.31, n: 2.2 },
    { z: 2.15, w: 0.17, yb: 0.13, yt: 0.42, n: 2.4 },
    { z: 1.65, w: 0.23, yb: 0.12, yt: 0.55, n: 2.8 },
    { z: 1.15, w: 0.3, yb: 0.11, yt: 0.66, n: 3 },
    { z: 0.75, w: 0.36, yb: 0.1, yt: 0.7, n: 3.2 },
    { z: 0.2, w: 0.4, yb: 0.1, yt: 0.72, n: 3.4 },
    { z: -0.15, w: 0.4, yb: 0.1, yt: 0.98, n: 3 },
    { z: -0.55, w: 0.33, yb: 0.11, yt: 0.95, n: 2.8 },
    { z: -1.05, w: 0.26, yb: 0.13, yt: 0.8, n: 2.6 },
    { z: -1.6, w: 0.17, yb: 0.16, yt: 0.58, n: 2.4 },
    { z: -2.05, w: 0.1, yb: 0.22, yt: 0.42, n: 2.2 },
    { z: -2.28, w: 0.06, yb: 0.27, yt: 0.36, n: 2 },
  ], bodyPaint, seg, show ? 20 : 4));

  // Sidepods with the undercut, both sides.
  for (const side of [-1, 1]) {
    paintParts.push(loft([
      { z: 0.75, x: side * 0.56, w: 0.2, yb: 0.2, yt: 0.5, n: 4 },
      { z: 0.55, x: side * 0.6, w: 0.26, yb: 0.16, yt: 0.56, n: 4 },
      { z: 0.0, x: side * 0.58, w: 0.27, yb: 0.2, yt: 0.55, n: 3.4 },
      { z: -0.6, x: side * 0.52, w: 0.22, yb: 0.17, yt: 0.47, n: 3 },
      { z: -1.2, x: side * 0.4, w: 0.14, yb: 0.14, yt: 0.36, n: 2.6 },
      { z: -1.55, x: side * 0.3, w: 0.07, yb: 0.14, yt: 0.26, n: 2.2 },
    ], byRules("pod", defaultPod, side * 0.6), low ? 10 : show ? 80 : 24, low ? 4 : show ? 30 : 10));
    // Radiator inlet
    darkParts.push(boxG(0.36, 0.18, 0.04, side * 0.6, 0.43, 0.77));
    // Mirrors on stalks
    if (!low) {
      paintParts.push(colorize(boxG(0.16, 0.07, 0.05, side * 0.6, 0.78, 0.82), partPaint("mirrors", base)));
      carbonParts.push(rod(new THREE.Vector3(side * 0.36, 0.62, 0.85), new THREE.Vector3(side * 0.55, 0.76, 0.82), 0.012));
    }
  }

  // Floor with edge wings and diffuser
  const floorShape = new THREE.Shape();
  floorShape.moveTo(-0.3, 1.35);
  floorShape.lineTo(-0.82, 0.75); floorShape.lineTo(-0.82, -1.3); floorShape.lineTo(-0.5, -2.1);
  floorShape.lineTo(0.5, -2.1); floorShape.lineTo(0.82, -1.3); floorShape.lineTo(0.82, 0.75); floorShape.lineTo(0.3, 1.35);
  const floor = new THREE.ExtrudeGeometry(floorShape, { depth: 0.035, bevelEnabled: false });
  floor.rotateX(Math.PI / 2);
  floor.translate(0, 0.09, 0);
  carbonParts.push(floor);
  // Diffuser: a ramp that kicks up behind the rear axle, split by strakes, with side fences
  const ramp = plate(1.0, 0.62, 0.02, { camber: 0.0 });
  ramp.rotateX(0.36); ramp.translate(0, 0.2, -1.92);
  carbonParts.push(ramp);
  for (const x of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]) {
    const strake = new THREE.Shape();
    strake.moveTo(0, 0); strake.lineTo(0.62, 0); strake.lineTo(0.62, 0.26); strake.quadraticCurveTo(0.3, 0.1, 0, 0.03);
    const sg = new THREE.ExtrudeGeometry(strake, { depth: 0.012, bevelEnabled: false });
    sg.rotateY(-Math.PI / 2); sg.translate(x + 0.006, 0.09, -2.24);
    carbonParts.push(sg);
  }
  // Rear crash structure under the wing
  carbonParts.push(new THREE.CylinderGeometry(0.05, 0.08, 0.36, 10).rotateX(Math.PI / 2).translate(0, 0.33, -2.18));

  // Cockpit opening and headrest
  darkParts.push(loft([
    { z: 0.78, w: 0.18, yb: 0.66, yt: 0.73, n: 2 },
    { z: 0.45, w: 0.28, yb: 0.66, yt: 0.745, n: 2.6 },
    { z: 0.05, w: 0.27, yb: 0.66, yt: 0.745, n: 2.6 },
    { z: -0.05, w: 0.2, yb: 0.66, yt: 0.73, n: 2 },
  ], () => new THREE.Color("#0b0b0d"), 14));

  // Airbox intake and roll hoop
  darkParts.push(loft([
    { z: -0.06, w: 0.13, yb: 0.82, yt: 1.0, n: 2.4 },
    { z: -0.16, w: 0.11, yb: 0.84, yt: 0.98, n: 2.4 },
  ], () => new THREE.Color("#050505"), 12));

  // Shark fin
  const fin = new THREE.Shape();
  fin.moveTo(0, 0); fin.lineTo(1.25, 0); fin.lineTo(1.25, 0.08); fin.quadraticCurveTo(0.6, 0.22, 0, 0.3);
  const finG = new THREE.ExtrudeGeometry(fin, { depth: 0.015, bevelEnabled: false });
  finG.rotateY(Math.PI / 2);
  finG.translate(-0.0075, 0.7, -0.45);
  paintParts.push(colorize(finG, partPaint("fin", accent)));

  // T-camera on top of the airbox
  darkParts.push(boxG(0.09, 0.05, 0.16, 0, 1.02, -0.2));

  // Halo
  const halo = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.33, 0.72, -0.02),
    new THREE.Vector3(-0.35, 0.92, 0.25),
    new THREE.Vector3(-0.22, 0.98, 0.62),
    new THREE.Vector3(0, 0.99, 0.74),
    new THREE.Vector3(0.22, 0.98, 0.62),
    new THREE.Vector3(0.35, 0.92, 0.25),
    new THREE.Vector3(0.33, 0.72, -0.02),
  ]);
  carbonParts.push(new THREE.TubeGeometry(halo, low ? 16 : 40, 0.028, 8, false));
  carbonParts.push(rod(new THREE.Vector3(0, 0.7, 0.95), new THREE.Vector3(0, 0.985, 0.75), 0.03));

  // Driver helmet with visor
  const helmet = new THREE.SphereGeometry(0.15, low ? 10 : 18, low ? 8 : 14);
  helmet.scale(0.95, 1, 1.1);
  helmet.translate(0, 0.83, 0.32);
  paintParts.push(colorize(helmet, partPaint("helmet", luminance(scheme.base) > 0.6 ? second : base)));
  darkParts.push(new THREE.TorusGeometry(0.135, 0.03, 6, 18, Math.PI * 0.9).rotateY(Math.PI / 2).rotateX(-Math.PI / 2).rotateZ(Math.PI / 2).translate(0, 0.85, 0.35));

  // Front wing: three elements with sweep and endplates
  const fwPaint = [partPaint("frontWing", second), partPaint("frontFlap", accent), partPaint("frontTop", base)];
  [[0.06, 0.32, 2.88], [0.13, 0.22, 2.7], [0.2, 0.16, 2.58]].forEach(([y, chord, z], i) => {
    const g = plate(1.86 - i * 0.18, chord, 0.025, { camber: 0.02 + i * 0.01, sweep: -0.14, twist: -0.12 });
    g.translate(0, y, z);
    paintParts.push(colorize(g, fwPaint[i]));
  });
  for (const side of [-1, 1]) {
    carbonParts.push(boxG(0.02, 0.26, 0.6, side * 0.95, 0.15, 2.72));
    carbonParts.push(boxG(0.16, 0.02, 0.4, side * 0.88, 0.27, 2.62));
    carbonParts.push(boxG(0.03, 0.14, 0.18, side * 0.09, 0.16, 2.55)); // nose pylons
  }

  // Rear wing: mainplane, flap (DRS), endplates, beam wing, swan neck
  const main = plate(1.0, 0.34, 0.03, { camber: 0.05, twist: 0.1 });
  main.translate(0, 0.86, -2.3);
  paintParts.push(colorize(main, partPaint("rearWing", second)));
  const flap = plate(1.0, 0.2, 0.025, { camber: 0.03, twist: 0.35 });
  flap.translate(0, 0.98, -2.18);
  paintParts.push(colorize(flap, partPaint("rearFlap", base)));
  const beam = plate(0.8, 0.18, 0.02, { camber: 0.02 });
  beam.translate(0, 0.42, -2.25);
  carbonParts.push(beam);
  for (const side of [-1, 1]) {
    const ep = new THREE.Shape();
    ep.moveTo(0.08, 0); ep.lineTo(0.5, 0); ep.quadraticCurveTo(0.6, 0.2, 0.6, 0.5);
    ep.quadraticCurveTo(0.58, 0.68, 0.38, 0.7); ep.quadraticCurveTo(0.12, 0.66, 0.02, 0.58);
    ep.quadraticCurveTo(-0.02, 0.3, 0.08, 0);
    const epG = new THREE.ExtrudeGeometry(ep, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 1, curveSegments: low ? 4 : 10 });
    epG.rotateY(-Math.PI / 2);
    epG.translate(side * 0.51 + 0.01, 0.4, -2.62);
    paintParts.push(colorize(epG, partPaint("endplates", luminance(scheme.base) > 0.75 ? second : base)));
  }
  carbonParts.push(boxG(0.03, 0.42, 0.06, -0.06, 0.66, -2.2));
  carbonParts.push(boxG(0.03, 0.42, 0.06, 0.06, 0.66, -2.2));
  darkParts.push(boxG(0.08, 0.08, 0.12, 0, 1.03, -2.1)); // DRS pod
  darkParts.push(boxG(0.98, 0.025, 0.012, 0, 1.03, -2.09)); // gurney flap on the top flap
  if (!low) {
    // Brake ducts and winglets inside each rear wheel, and bargeboard fins ahead of the sidepods
    for (const side of [-1, 1]) {
      carbonParts.push(boxG(0.1, 0.2, 0.34, side * 0.6, 0.36, -1.6));
      carbonParts.push(plate(0.14, 0.16, 0.012, { camber: 0.01 }).translate(side * 0.62, 0.52, -1.62));
      for (let k = 0; k < 3; k += 1) carbonParts.push(boxG(0.012, 0.18 - k * 0.03, 0.22, side * (0.42 + k * 0.07), 0.2, 1.0 - k * 0.12));
    }
  }

  // Rain light
  const rain = boxG(0.12, 0.05, 0.02, 0, 0.33, -2.3);

  // Wheels with tyres, rims, covers and compound bands; suspension arms
  const wheels = new THREE.Group();
  const tyreGeom = (width) => {
    const key = `tyre${width}${low}`;
    if (geometryCache.has(key)) return geometryCache.get(key);
    const r = 0.36; const rr = 0.23; const half = width / 2;
    const pts = [];
    pts.push(new THREE.Vector2(rr, -half));
    pts.push(new THREE.Vector2(r - 0.04, -half));
    pts.push(new THREE.Vector2(r - 0.005, -half + 0.03));
    pts.push(new THREE.Vector2(r, -half + 0.06));
    pts.push(new THREE.Vector2(r, half - 0.06));
    pts.push(new THREE.Vector2(r - 0.005, half - 0.03));
    pts.push(new THREE.Vector2(r - 0.04, half));
    pts.push(new THREE.Vector2(rr, half));
    const g = new THREE.LatheGeometry(pts, low ? 18 : 36);
    g.rotateZ(Math.PI / 2);
    geometryCache.set(key, g);
    return g;
  };
  const bandMat = new THREE.MeshStandardMaterial({ color: compoundColor, roughness: 0.6 });
  const rimMat = scheme.parts?.rim ? new THREE.MeshStandardMaterial({ color: colour(scheme.parts.rim), roughness: 0.35, metalness: 0.6 }) : m.rim;
  const wallMat = low ? null : sidewallMaterial(compoundColor);
  const wheelDefs = [[-0.86, 1.78, 0.3], [0.86, 1.78, 0.3], [-0.84, -1.6, 0.4], [0.84, -1.6, 0.4]];
  for (const [x, z, w] of wheelDefs) {
    const wheel = new THREE.Group();
    wheel.add(new THREE.Mesh(tyreGeom(w), m.tyre));
    const side = Math.sign(x);
    // Rim with spokes, and a wheel cover on the outside
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, w * 0.9, low ? 12 : 24, 1, true).rotateZ(Math.PI / 2), rimMat);
    wheel.add(rim);
    const cover = new THREE.Mesh(new THREE.CircleGeometry(0.225, low ? 12 : 24).rotateY(side * Math.PI / 2).translate(side * (w / 2 - 0.02), 0, 0), scheme.parts?.rim ? rimMat : m.dark);
    wheel.add(cover);
    if (!low) {
      for (let k = 0; k < 6; k += 1) {
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.42, 0.035), scheme.parts?.rim ? rimMat : m.metal);
        spoke.rotation.x = (k / 6) * Math.PI;
        spoke.position.x = side * (w / 2 - 0.04);
        wheel.add(spoke);
      }
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.012, 6, 36).rotateY(Math.PI / 2).translate(side * (w / 2 + 0.002), 0, 0), bandMat);
      wheel.add(band);
      // Sidewall lettering in the compound colour, on both faces of the tyre
      for (const face of [-1, 1]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.232, 0.352, 48, 1).rotateY(face * Math.PI / 2).translate(face * (w / 2 + 0.003), 0, 0), wallMat);
        wheel.add(ring);
      }
    }
    wheel.position.set(x, 0.36, z);
    wheel.userData.wheel = true;
    wheels.add(wheel);
    // Wishbones from the chassis to the hub
    const hub = new THREE.Vector3(x - side * 0.12, 0.36, z);
    for (const [cy, dz] of [[0.32, 0.22], [0.32, -0.2], [0.2, 0.18], [0.2, -0.22]]) {
      carbonParts.push(rod(new THREE.Vector3(side * (z > 0 ? 0.2 : 0.18), cy + (z > 0 ? 0.08 : 0.05), z + dz), hub.clone().setY(cy + 0.08), 0.016));
    }
    if (z > 0) carbonParts.push(rod(new THREE.Vector3(side * 0.22, 0.25, z - 0.05), hub.clone().setY(0.26), 0.012)); // track rod
  }
  car.add(wheels);
  car.userData.wheels = wheels.children;

  // Merge each material's parts so the car is a handful of draw calls.
  const paint = new THREE.Mesh(mergeGeometries(paintParts.map(ensureColor)), paintMaterial());
  const carbonMesh = new THREE.Mesh(mergeGeometries(carbonParts.map(stripForMerge)), m.carbon);
  const darkMesh = new THREE.Mesh(mergeGeometries(darkParts.map(stripForMerge)), m.dark);
  const rainMesh = new THREE.Mesh(rain, new THREE.MeshStandardMaterial({ color: "#ff2020", emissive: "#ff2020", emissiveIntensity: 1.5 }));
  car.add(paint, carbonMesh, darkMesh, rainMesh);

  // Race number on the nose and the engine cover
  if (options.number && !low) {
    const light = luminance(scheme.base) > 0.55;
    const tex = numberTexture(options.number, { fill: light ? "#111" : "#fff", outline: light ? "#fff" : "#111" });
    const decal = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    const nose = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.17), decal);
    nose.rotation.x = -Math.PI / 2 + 0.28;
    nose.position.set(0, 0.47, 1.95);
    car.add(nose);
    for (const side of [-1, 1]) {
      const plateMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.21), decal);
      plateMesh.rotation.y = side * Math.PI / 2;
      plateMesh.position.set(side * 0.305, 0.64, -0.95);
      car.add(plateMesh);
    }
  }

  car.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = !low; } });
  return car;
}

/** Free a car made by buildCar. The textures and materials every car shares are kept. */
export function disposeCar(car) {
  const keep = new Set([...Object.values(shared || {}), ...sidewallCache.values()]);
  const cached = new Set(geometryCache.values());
  car.traverse((o) => {
    if (!o.isMesh) return;
    if (!cached.has(o.geometry)) o.geometry.dispose();
    if (!keep.has(o.material)) { o.material.map?.dispose(); o.material.dispose(); }
  });
}

function colorize(geometry, color) {
  const g = geometry.index ? geometry : geometry;
  const n = g.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) { colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b; }
  g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return g;
}

/** Make every geometry indexed with position, normal, uv and color so they can be merged. */
function normalise(g, withColor) {
  let out = g.index ? g : g;
  if (!out.index) {
    const idx = Array.from({ length: out.attributes.position.count }, (_, i) => i);
    out.setIndex(idx);
  }
  if (!out.attributes.normal) out.computeVertexNormals();
  if (!out.attributes.uv) out.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(out.attributes.position.count * 2), 2));
  for (const name of Object.keys(out.attributes)) {
    if (!["position", "normal", "uv", ...(withColor ? ["color"] : [])].includes(name)) out.deleteAttribute(name);
  }
  out.morphAttributes = {};
  return out;
}

function ensureColor(g) {
  if (!g.attributes.color) colorize(g, new THREE.Color("#888"));
  return normalise(g, true);
}

function stripForMerge(g) {
  if (g.attributes.color) g.deleteAttribute("color");
  return normalise(g, false);
}

// The exploded view (garage/explode3d.js) builds its parts from the same pieces.
export { loft, plate, boxG, rod, colorize, luminance, sharedMaterials, paintMaterial, sidewallMaterial };
