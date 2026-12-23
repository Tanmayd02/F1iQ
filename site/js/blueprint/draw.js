// Draws a car from shapes.js as SVG, in real millimetres. No page access here, so it can be tested on its own.
// Every piece sits in a group named after the part it belongs to (data-part), so the page can light it up.
import { SHAPES } from "./shapes.js";

const r1 = (v) => Math.round(v * 10) / 10;
const pt = ([x, y]) => `${r1(x)},${r1(-y)}`;
const attrs = (o) => Object.entries(o.class === "bf" && !o.fill ? { ...o, fill: "#17315f" } : o).filter(([, v]) => v != null && v !== "").map(([k, v]) => ` ${k}="${v}"`).join("");
const seg = (pts, a = {}) => `<polyline points="${pts.map(pt).join(" ")}"${attrs({ class: "bl", ...a })}/>`;
const area = (pts, a = {}) => `<polygon points="${pts.map(pt).join(" ")}"${attrs({ class: "bf", ...a })}/>`;
const circle = (x, y, r, a = {}) => `<circle cx="${r1(x)}" cy="${r1(-y)}" r="${r1(r)}"${attrs({ class: "bl", ...a })}/>`;
const box = (x1, x2, y1, y2, a = {}, rx = 24) => `<rect x="${r1(x1)}" y="${r1(-y2)}" width="${r1(x2 - x1)}" height="${r1(y2 - y1)}" rx="${rx}"${attrs({ class: "bf", ...a })}/>`;

/** Smooth curve through the points (Catmull-Rom as Béziers), softened so that tight corners don't bulge. */
export function curve(pts, close = false, move = "M") {
  const n = pts.length; const at = (i) => (close ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  const reach = (a, b, c) => { // how far the handle at b goes, kept short beside a much shorter neighbour
    const near = Math.hypot(b[0] - a[0], b[1] - a[1]); const far = Math.hypot(c[0] - b[0], c[1] - b[1]);
    return near + far ? (Math.min(near, far) / (near + far)) * 0.72 : 0;
  };
  let d = `${move}${pt(pts[0])}`;
  for (let i = 0; i < (close ? n : n - 1); i += 1) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const k1 = reach(a, b, c) / 1.6; const k2 = reach(b, c, e) / 1.6;
    d += `C${pt([b[0] + (c[0] - a[0]) * k1, b[1] + (c[1] - a[1]) * k1])} ${pt([c[0] - (e[0] - b[0]) * k2, c[1] - (e[1] - b[1]) * k2])} ${pt(c)}`;
  }
  return d + (close ? "Z" : "");
}
const path = (d, a = {}) => `<path d="${d}"${attrs({ class: "bf", ...a })}/>`;
const smooth = (pts, a = {}) => path(curve(pts), { class: "bl", ...a });
const part = (name, ...items) => { const body = items.flat(9).filter(Boolean).join(""); return body && `<g data-part="${name}">${body}</g>`; };
const mirror = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [x, -y])];
/** Mirror a half-shape across the car's centre line, for the front view. */
const both = (pts) => [...pts, ...pts.slice().reverse().filter(([x]) => x !== 0).map(([x, y]) => [-x, y])];

/** A drawing by its era id. A shape of its own (see garage/carshape.js) also works anywhere an id does. */
export const shapeOf = (id) => (typeof id === "object" ? id : SHAPES[id]);
/** How far the drawing reaches: front and back in the side view, and the highest point. */
export function extent(id) {
  const s = shapeOf(id); const xs = []; const ys = [];
  const walk = (v) => { if (Array.isArray(v) && typeof v[0] === "number" && v.length === 2) { xs.push(v[0]); ys.push(v[1]); } else if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === "object") Object.values(v).forEach(walk); };
  for (const k of ["upper", "lower", "frontWing", "rearWing", "airbox", "exhaust", "pod", "haloBar", "rollbar"]) walk(s.side[k]);
  xs.push(-s.tyreF[0] / 2, s.wheelbase + s.tyreR[0] / 2);
  if (s.side.driver) ys.push(s.side.driver[1] + 130);
  return { front: Math.min(...xs), back: Math.max(...xs), top: Math.max(...ys) };
}

// ------------------------------------------------------------------ side view

const RIMS = { wire: 40, mag: 6, multi: 12, cover: 0 };
function sideWheel(x, [dia, , rim], kind, grooves) {
  const y = dia / 2; const out = [circle(x, y, y, { class: "bt" }), circle(x, y, y - 26, { class: "bs" }), circle(x, y, rim, { class: "bw" })];
  const spoke = (a, r0, r1_, turn = 0) => seg([[x + Math.cos(a) * r0, y + Math.sin(a) * r0], [x + Math.cos(a + turn) * r1_, y + Math.sin(a + turn) * r1_]], { class: kind === "wire" ? "bs" : "bl" });
  const n = RIMS[kind];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2 + 0.26;
    if (kind === "wire") out.push(spoke(a, 40, rim - 8, i % 2 ? 0.45 : -0.45));
    else if (kind === "mag") out.push(spoke(a - 0.12, 48, rim - 14), spoke(a + 0.12, 48, rim - 14));
    else out.push(spoke(a, 44, rim - 12));
  }
  if (kind === "cover") out.push(circle(x, y, rim - 26, { class: "bs" }), circle(x, y, rim * 0.62, { class: "bs" }));
  if (kind !== "wire") out.push(circle(x, y, rim - 12, { class: "bs" }));
  out.push(circle(x, y, kind === "wire" ? 38 : 34, { class: "bf" }), circle(x, y, 12, { class: "bs" }));
  if (grooves) for (const a of [0.5, 1.1, 1.7, 2.3]) out.push(seg([[x + Math.cos(a) * (y - 30), y + Math.sin(a) * (y - 30)], [x + Math.cos(a) * y, y + Math.sin(a) * y]], { class: "bs" }));
  return out;
}

function driver([x, y, pose], [wx, wy], tint) {
  const torso = pose === "upright" ? [[x - 90, y - 110], [x + 80, y - 120], [x + 170, y - 380], [x - 130, y - 380]]
    : [[x - 60, y - 105], [x + 110, y - 80], [x + 170, y - 270], [x - 180, y - 270]];
  return [
    path(curve(torso, true), { class: "bf", fill: "#dfe8ff", "fill-opacity": 0.16 }),
    seg([[x - 40, y - 190], [(x + wx) / 2, wy - (pose === "upright" ? 60 : 45)], [wx + 10, wy - 10]], { class: "bl" }),
    seg([[wx - 35, wy + 85], [wx + 45, wy - 85]], { class: "bk" }),
    path(curve([[x - 128, y - 20], [x - 95, y + 85], [x + 10, y + 124], [x + 112, y + 70], [x + 122, y - 50], [x + 60, y - 112], [x - 70, y - 112]], true), { fill: tint, "fill-opacity": 0.95 }),
    path(curve([[x - 128, y - 5], [x - 112, y + 48], [x - 20, y + 46], [x - 5, y - 8], [x - 60, y - 34]], true), { class: "bt" }),
  ];
}

const hatch = (x1, x2, y1, y2, n) => Array.from({ length: n }, (_, i) => { const x = x1 + ((x2 - x1) * (i + 0.5)) / n; return seg([[x - 12, y1], [x + 28, y2]], { class: "bs" }); });

/** The car from the left. `ghost` gives only its outline, to lay over another car. */
export function sideArt(id, { ghost = false } = {}) {
  const s = shapeOf(id); const v = s.side; const R = s.wheelbase; const [base, second, accent] = s.paint;
  const outline = `${curve(v.upper)}${curve(v.lower, false, "L")}Z`;
  if (ghost) {
    return `<g class="ghost">${path(outline)}${v.pod ? path(curve(v.pod, true)) : ""}${circle(0, s.tyreF[0] / 2, s.tyreF[0] / 2)}${circle(R, s.tyreR[0] / 2, s.tyreR[0] / 2)}
      ${[v.frontWing, v.rearWing].filter(Boolean).map((w) => area(w.plate)).join("")}${v.haloBar ? smooth(v.haloBar) : ""}</g>`;
  }
  const wing = (w, tint) => w && [(w.struts || []).map((q) => seg(q)), area(w.plate, { fill: tint, "fill-opacity": 0.34 }), w.planes.map((q, i) => smooth(q, { class: w.moving && i >= w.moving ? "bk moving" : "bk" }))];
  const engine = () => {
    const [x1, x2, y1, y2] = v.engine; const h = y2 - y1; const n = 4; const w = (x2 - x1) / n;
    return [box(x1, x2, y1, y2, { class: "bi" }), box(x1 + 20, x2 - 20, y1 + h * 0.62, y2 - 15, { class: "bi" }, 14),
      Array.from({ length: n }, (_, i) => [circle(x1 + w * (i + 0.5), y1 + h * 0.8, Math.min(34, w * 0.26), { class: "bs" }), seg([[x1 + w * (i + 0.5), y1 + h * 0.6], [x1 + w * (i + 0.5), y1 + h * 0.2]], { class: "bs" })])];
  };
  const trumpets = () => { const [x1, x2, y, n] = v.trumpets; return Array.from({ length: n }, (_, i) => { const x = x1 + ((x2 - x1) * (i + 0.5)) / n; return area([[x - 22, y - 30], [x - 38, y + 95], [x + 38, y + 95], [x + 22, y - 30]], { class: "bf" }); }); };
  const arms = (x, y, to) => [seg([[x, y + 40], [x + to, y + 95]]), seg([[x, y - 60], [x + to, y - 40]]), seg([[x, y - 60], [x - to * 0.7, y - 40]])];
  const layers = [
    part("rear-wing", wing(v.rearWing, second)),
    part("exhaust", v.exhaust && !v.pipes && smooth(v.exhaust, { class: "bp" })),
    part("suspension", arms(0, s.tyreF[0] / 2, 330), arms(R, s.tyreR[0] / 2, -360), (v.radius || []).length ? seg(v.radius) : ""),
    part("floor", v.tunnel && smooth(v.tunnel, { class: "bd" })),
    part("airbox", v.airbox && path(curve(v.airbox, true), { fill: accent, "fill-opacity": 0.45 })),
    part("body", path(outline, { fill: base, "fill-opacity": 0.62 }), path(outline, { class: "sheen", fill: "url(#sheen)" })),
    part("body", v.fin && path(`${curve(v.fin)}`, { fill: second, "fill-opacity": 0.6 }), v.horns && path(curve(v.horns, true), { fill: accent, "fill-opacity": 0.6 }), v.noseWinglet && path(curve(v.noseWinglet, true), { fill: accent, "fill-opacity": 0.6 })),
    part("tank", v.tank && box(...v.tank, { class: "bi" })),
    part("engine", engine(), v.trumpets && trumpets()),
    part("gearbox", v.gearbox && box(...v.gearbox, { class: "bi" }, 40)),
    part("battery", v.battery && box(...v.battery, { class: "bi" }), v.mguk && box(...v.mguk, { class: "bi" })),
    part("turbo", v.turbo && [box(...v.turbo, { class: "bi" }), circle((v.turbo[0] + v.turbo[1]) / 2, (v.turbo[2] + v.turbo[3]) / 2, (v.turbo[1] - v.turbo[0]) * 0.36, { class: "bs" })]),
    part("cockpit", v.headrest && path(curve(v.headrest, true), { class: "bt" })),
    part("driver", driver(v.driver, v.wheelAt, accent)),
    part("cockpit", v.screen && smooth(v.screen, { class: "bl" }), v.rollbar && smooth(v.rollbar, { class: "bk" })),
    part("rollhoop", v.intake && box(v.intake[0], v.intake[0] + 55, v.intake[1], v.intake[2], { class: "bt" }, 20)),
    part("pod", v.pod && path(curve(v.pod, true), { fill: second, "fill-opacity": 0.5 }), v.pod && path(curve(v.pod, true), { class: "sheen", fill: "url(#sheen)" }), v.podInlet && smooth([[v.pod[0][0] + 45, v.pod[0][1] - 5], [v.pod[0][0] + 90, v.pod[0][1] - 95], [v.pod[0][0] + 60, v.pod[0][1] - 190]], { class: "bk" }),
      v.chimney && path(curve(v.chimney, true), { fill: second, "fill-opacity": 0.8 }), v.flick && path(curve(v.flick, true), { fill: second, "fill-opacity": 0.8 })),
    part("body", v.barge && area(v.barge, { fill: second, "fill-opacity": 0.35 }), v.barge && smooth(v.barge.slice(0, 2).map(([x, y], i) => [x + 120 + i * 30, y - i * 30])),
      v.louvres && hatch(v.louvres[0], v.louvres[1], v.louvres[2], v.louvres[3], 13)),
    part("grille", v.grille && [0, 1, 2, 3, 4].map((i) => seg([[v.grille[0] + 18 + i * 20, v.grille[1] + i * 4], [v.grille[0] + 18 + i * 24, v.grille[2] + i * 8]], { class: "bs" }))),
    part("floor", v.floor && smooth(v.floor, { class: "bk" }), v.floorEdge && smooth(v.floorEdge), v.skirt && area([[v.skirt[0][0], 70], [v.skirt[1][0], 70], [v.skirt[1][0], 12], [v.skirt[0][0], 12]], { class: "bt" })),
    part("plank", v.plank && area([[v.plank[0], 42], [v.plank[1], 42], [v.plank[1], 24], [v.plank[0], 24]], { class: "bk" })),
    part("exhaust", v.pipes && [v.pipes.map((p) => smooth([p, [p[0] + 40, p[1] - 90], [p[0] + 190, v.exhaust[2][1] + 10]], { class: "bp" })), smooth(v.exhaust, { class: "bp" })]),
    part("halo", v.haloBar && [smooth(v.haloBar, { class: "halo-out" }), smooth(v.haloBar, { class: "halo-in" })]),
    part("front-wing", wing(v.frontWing, second)),
    part("tyres", sideWheel(0, s.tyreF, s.wheel, s.grooves), sideWheel(R, s.tyreR, s.wheel, s.grooves)),
  ];
  return layers.join("");
}

// ------------------------------------------------------------------ from above

export function topArt(id) {
  const s = shapeOf(id); const v = s.top; const R = s.wheelbase; const half = s.width / 2; const [base, second, accent] = s.paint;
  const tyre = (x, [dia, w], k) => {
    const y = k * (half - w / 2);
    const lines = s.grooves ? [-1.5, -0.5, 0.5, 1.5].map((g) => seg([[x - dia / 2 + 10, y + (g * w) / 5], [x + dia / 2 - 10, y + (g * w) / 5]], { class: "bs" })) : [seg([[x - dia / 2 + 40, y + w * 0.38], [x + dia / 2 - 40, y + w * 0.38]], { class: "bs" }), seg([[x - dia / 2 + 40, y - w * 0.38], [x + dia / 2 - 40, y - w * 0.38]], { class: "bs" })];
    return [box(x - dia / 2, x + dia / 2, y - w / 2, y + w / 2, { class: "bt" }, Math.min(60, w / 3)), ...lines];
  };
  const widthAt = (x) => { const p = v.body; for (let i = 1; i < p.length; i += 1) if (x <= p[i][0]) { const t = (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t; } return p[p.length - 1][1]; };
  const arm = (x, w, spread) => [1, -1].map((k) => { const hub = k * (half - w + 10); const inn = k * widthAt(x) * 0.8; return [seg([[x - 10, hub], [x - spread, inn]]), seg([[x - 10, hub], [x + spread, inn]]), seg([[x + 40, hub], [x + spread * 0.4, inn]], { class: "bs" })]; });
  const [cx1, cx2, ch] = v.cockpit; const e = s.side.engine;
  const rearArm = 260;
  return [
    part("floor", v.floor && area(mirror(v.floor), { class: "bd", fill: "#0c2a5e" })),
    part("suspension", arm(0, s.tyreF[1], 260), arm(R, s.tyreR[1], -rearArm), R > v.body[v.body.length - 1][0] - 300 ? seg([[R, half - s.tyreR[1]], [R, -(half - s.tyreR[1])]]) : ""),
    part("gearbox", v.gearTop && box(v.gearTop[0], v.gearTop[1], -v.gearTop[2], v.gearTop[2], { class: "bf" }, 40)),
    part("exhaust", v.exhaustY != null && s.side.exhaust && (v.exhaustY ? [1, ...(s.wheel === "wire" ? [] : [-1])] : [0]).map((k) => { const p = s.side.exhaust; return smooth([[p[0][0], k * v.exhaustY * 0.8], [p[1][0], k * v.exhaustY], [p[p.length - 1][0], k * v.exhaustY]], { class: "bp" }); })),
    part("front-wing", v.frontWing && area(mirror(v.frontWing), { fill: second, "fill-opacity": 0.5 }), v.frontWing && [1, -1].map((k) => { const w = Math.max(...v.frontWing.map((p) => p[1])); const x2 = Math.max(...v.frontWing.map((p) => p[0])); return [seg([[x2 - 130, k * w * 0.97], [x2 - 160, k * w * 0.45]], { class: "bs" }), seg([[x2 - 260, k * w * 0.97], [x2 - 290, k * w * 0.45]], { class: "bs" })]; })),
    part("rear-wing", v.rearWing && [box(v.rearWing[0], v.rearWing[1], -v.rearWing[2], v.rearWing[2], { fill: second, "fill-opacity": 0.5 }, 8), seg([[v.rearWing[0] + (v.rearWing[1] - v.rearWing[0]) * 0.62, v.rearWing[2]], [v.rearWing[0] + (v.rearWing[1] - v.rearWing[0]) * 0.62, -v.rearWing[2]]]), [1, -1].map((k) => seg([[v.rearWing[0] - 40, k * v.rearWing[2]], [v.rearWing[1] + 10, k * v.rearWing[2]]], { class: "bk" }))]),
    part("pod", v.pod && path(curve(mirror(v.pod), true), { fill: second, "fill-opacity": 0.5 })),
    part("body", path(curve(mirror(v.body), true), { fill: base, "fill-opacity": 0.62 })),
    part("engine", v.engineTop ? [box(v.engineTop[0], v.engineTop[1], -v.engineTop[2], v.engineTop[2], { class: "bi" }), [0, 1, 2, 3].flatMap((i) => [1, -1].map((k) => circle(v.engineTop[0] + ((i + 0.5) * (v.engineTop[1] - v.engineTop[0])) / 4, k * 70, 34, { class: "bf" })))] : box(e[0], e[1], -Math.min(210, widthAt(e[1]) * 0.8), Math.min(210, widthAt(e[1]) * 0.8), { class: "bi" })),
    part("tank", s.side.tank && box(s.side.tank[0], s.side.tank[1], -widthAt(s.side.tank[1]) * 0.75, widthAt(s.side.tank[1]) * 0.75, { class: "bi" })),
    part("airbox", v.airboxTop && path(curve(mirror([[v.airboxTop[0], v.airboxTop[2]], [(v.airboxTop[0] + v.airboxTop[1]) / 2, v.airboxTop[2]], [v.airboxTop[1], 60]]), true), { fill: accent, "fill-opacity": 0.4 })),
    part("cockpit", path(curve(mirror([[cx1, ch * 0.5], [cx1 + 130, ch * 0.9], [(cx1 + cx2) / 2 + 60, ch], [cx2, ch * 0.75]]), true), { class: "bt" })),
    part("driver", path(curve(mirror([[v.seat - 30, 215], [v.seat + 90, 200], [v.seat + 130, 100]]), true), { fill: "#dfe8ff", "fill-opacity": 0.2 }), `<ellipse cx="${v.seat}" cy="0" rx="128" ry="108" class="bf" fill="${accent}" fill-opacity=".95"/>`, seg([[s.side.wheelAt[0], 130], [s.side.wheelAt[0], -130]], { class: "bk" })),
    part("halo", s.halo && ["halo-out", "halo-in"].map((cls) => smooth([[cx2 + 90, 270], [cx1 + 330, 255], [cx1 + 60, 120], [cx1 - 30, 0], [cx1 + 60, -120], [cx1 + 330, -255], [cx2 + 90, -270]], { class: cls }) + seg([[cx1 - 30, 0], [cx1 - 190, 0]], { class: cls }))),
    part("body", s.side.fin && seg([[s.side.fin[0][0], 0], [s.side.fin[s.side.fin.length - 1][0], 0]], { class: "bk" })),
    part("tyres", [1, -1].flatMap((k) => [...tyre(0, s.tyreF, k), ...tyre(R, s.tyreR, k)])),
  ].join("");
}

// ------------------------------------------------------------------ head on

export function frontArt(id) {
  const s = shapeOf(id); const v = s.front; const half = s.width / 2; const [base, second, accent] = s.paint;
  const tyre = ([dia, w], k, cls) => [box(k > 0 ? half - w : -half, k > 0 ? half : -half + w, 0, dia, { class: cls }, Math.min(70, w / 2.6)),
    cls === "bt" && s.grooves ? [1, 2, 3, 4].map((i) => seg([[k * (half - (w * i) / 5), 30], [k * (half - (w * i) / 5), dia - 30]], { class: "bs" })) : ""];
  const inner = half - s.tyreF[1];
  const hub = s.tyreF[0] / 2;
  return [
    part("rear-wing", v.rearWing && [box(-v.rearWing[0], v.rearWing[0], v.rearWing[2] - 170, v.rearWing[2] - 20, { fill: second, "fill-opacity": 0.5 }, 6), [1, -1].map((k) => box(k * v.rearWing[0] - 12, k * v.rearWing[0] + 12, v.rearWing[1], v.rearWing[2], { fill: second, "fill-opacity": 0.8 }, 4))]),
    part("tyres", [1, -1].map((k) => tyre(s.tyreR, k, "bt far"))),
    part("floor", v.tunnels && [1, -1].map((k) => smooth([[k * 250, 60], [k * 400, 230], [k * 640, 200], [k * 780, 60]], { class: "bk" }))),
    part("pod", v.pod && [1, -1].map((k) => [path(curve(v.pod.map(([x, y]) => [k * x, y]), true), { fill: second, "fill-opacity": 0.5 }), box(Math.min(k * (v.pod[1][0] * 0.9), k * (v.pod[0][0] + 60)), Math.max(k * (v.pod[1][0] * 0.9), k * (v.pod[0][0] + 60)), v.pod[3][1] - 190, v.pod[3][1] - 50, { class: "bt" }, 40)])),
    part("airbox", v.airbox && path(curve([[-v.airbox[0], v.airbox[1]], [-v.airbox[0], v.airbox[2] - 40], [0, v.airbox[2]], [v.airbox[0], v.airbox[2] - 40], [v.airbox[0], v.airbox[1]]], true), { class: "bt" })),
    part("body", path(curve(both(v.body), true), { fill: base, "fill-opacity": 0.62 }), path(curve(both(v.body), true), { class: "sheen", fill: "url(#sheen)" })),
    part("rollhoop", v.intake && box(-v.intake[0] * 0.85, v.intake[0] * 0.85, v.intake[1], v.intake[2], { class: "bt" }, 40)),
    part("cockpit", v.rollbar && smooth([[-v.rollbar[0], 640], [-v.rollbar[0] * 0.8, v.rollbar[1] - 30], [0, v.rollbar[1]], [v.rollbar[0] * 0.8, v.rollbar[1] - 30], [v.rollbar[0], 640]], { class: "bk" })),
    part("driver", path(curve([[-60, v.driverY - 90], [-210, v.driverY - 190], [-240, v.driverY - 330], [240, v.driverY - 330], [210, v.driverY - 190], [60, v.driverY - 90]], true), { class: "bf", fill: "#dfe8ff", "fill-opacity": 0.16 }), circle(0, v.driverY, 118, { class: "bf", fill: accent, "fill-opacity": 0.95 }), box(-88, 88, v.driverY - 20, v.driverY + 40, { class: "bt" }, 30)),
    part("halo", s.halo && ["halo-out", "halo-in"].map((cls) => smooth([[-290, 660], [-255, 850], [0, 915], [255, 850], [290, 660]], { class: cls }) + seg([[0, 910], [0, 640]], { class: cls }))),
    part("suspension", [1, -1].map((k) => [seg([[k * inner, hub + 110], [k * v.arms[0][0], v.arms[0][1]]]), seg([[k * inner, hub - 130], [k * v.arms[1][0], v.arms[1][1]]]), seg([[k * inner, hub - 110], [k * v.arms[0][0], v.arms[0][1] - 20]], { class: "bs" })])),
    part("body", path(curve(both(v.nose), true), { fill: base, "fill-opacity": 0.95 })),
    part("grille", v.grille && [-2, -1, 0, 1, 2].map((i) => seg([[i * 40, v.nose[3][1] + 20], [i * 40, v.nose[1][1] - 25]], { class: "bs" }))),
    part("front-wing", v.frontWing && [area(both([[0, v.frontWing[1] + 60], [v.frontWing[0] * 0.3, v.frontWing[1] + 50], [v.frontWing[0], v.frontWing[2] - 40], [v.frontWing[0], v.frontWing[1]], [0, v.frontWing[1] + 10]]), { fill: second, "fill-opacity": 0.6 }), [1, -1].map((k) => [box(k * v.frontWing[0] - 12, k * v.frontWing[0] + 12, v.frontWing[1] - 15, v.frontWing[2], { fill: second, "fill-opacity": 0.9 }, 4), seg([[k * v.frontWing[0], v.frontWing[1] + (v.frontWing[2] - v.frontWing[1]) * 0.45], [k * v.frontWing[0] * 0.32, v.frontWing[1] + 55]], { class: "bs" })])]),
    part("tyres", [1, -1].map((k) => tyre(s.tyreF, k, "bt"))),
  ].join("");
}

/** Shared paint for the drawings, and their line styles for when they leave the page as a file. */
export const DEFS = '<defs><linearGradient id="sheen" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".35" stop-color="#fff" stop-opacity=".04"/><stop offset="1" stop-color="#03102b" stop-opacity=".5"/></linearGradient></defs>';
export const LINES = `.bl{fill:none;stroke:#e6efff;stroke-width:10;stroke-linejoin:round;stroke-linecap:round}.bf{stroke:#e6efff;stroke-width:10;stroke-linejoin:round}
.bs{fill:none;stroke:#8fb0ea;stroke-width:6;stroke-linecap:round}.bk{fill:none;stroke:#e6efff;stroke-width:20;stroke-linejoin:round;stroke-linecap:round}.bt{fill:#071734;stroke:#e6efff;stroke-width:12}.bt.far{fill:#0d2650;stroke:#8fb0ea}
.bw{fill:#17315f;stroke:#e6efff;stroke-width:10}.bi{fill:#8fb0ea;fill-opacity:.1;stroke:#bcd2ff;stroke-width:7;stroke-dasharray:26 16}.bd{fill:none;stroke:#8fb0ea;stroke-width:9;stroke-dasharray:34 20}
.bp{fill:none;stroke:#c9d6f2;stroke-width:30;stroke-linecap:round;stroke-linejoin:round}.sheen{stroke:none}.halo-out{fill:none;stroke:#e6efff;stroke-width:50;stroke-linecap:round;stroke-linejoin:round}.halo-in{fill:none;stroke:#0f2347;stroke-width:32;stroke-linecap:round;stroke-linejoin:round}
.ghost *{fill:none;stroke:#ffd27a;stroke-width:9;stroke-dasharray:36 22}`;
