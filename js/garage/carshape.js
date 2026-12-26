// The drawing of one particular car. The outline is the season's shared one, because teams keep their real drawings secret.
// What makes it this car: its colours, which way its suspension rods run, and features its own team described
// (where the wing hangs from, where the actuator sits, how the sidepods slope). Everything is in millimetres.
import { SHAPES } from "../blueprint/shapes.js";
import { sideArt, topArt, frontArt, curve } from "../blueprint/draw.js";

const ERA = { 2025: "2022", 2026: "2026" };
/** Features stated by the team at the first race, or by a source on the car's page. */
const FEATURES = {
  "2026/mercedes": { pod: "downwash" }, "2026/audi": { pod: "steep", actuators: "sides" }, "2026/aston-martin": { pod: "undercut", pylons: true },
  "2026/red-bull": { actuators: "centre" }, "2026/ferrari": { actuators: "centre" }, "2026/haas": { actuators: "centre", fin: "large" },
};
const PODS = {
  downwash: [[1060, 600], [1140, 640], [1600, 560], [2150, 360], [2700, 190], [2950, 130], [2600, 100], [1700, 130], [1200, 260], [1080, 430]],
  steep: [[1060, 590], [1140, 630], [1500, 540], [1950, 330], [2500, 170], [2950, 120], [2600, 95], [1700, 120], [1200, 240], [1080, 410]],
  undercut: [[1060, 610], [1150, 650], [1650, 590], [2200, 420], [2750, 240], [2950, 150], [2600, 130], [1800, 240], [1300, 390], [1090, 480]],
};

export const features = (car) => FEATURES[`${car.season}/${car.id}`] || {};

/** scheme: { base, second, accent } colours to paint it in. */
export function carShape(car, scheme) {
  const base = SHAPES[ERA[car.season]]; const f = features(car);
  const side = { ...base.side };
  if (f.pod) side.pod = PODS[f.pod];
  if (f.fin === "large") side.fin = [[1500, 960], [2300, 950], [2950, 900], [3050, 560]];
  return { ...base, side, paint: [scheme.base, scheme.second, scheme.accent], car };
}

// ------------------------------------------------------------------ this car's own lines

const line = (pts, cls = "rod") => `<polyline class="${cls}" points="${pts.map(([x, y]) => `${Math.round(x)},${Math.round(-y)}`).join(" ")}"/>`;
const dot = (x, y, r = 34, cls = "act") => `<circle class="${cls}" cx="${x}" cy="${-y}" r="${r}"/>`;

/** Push-rods climb from the bottom of the wheel to the top of the chassis. Pull-rods run the other way. */
function rods(shape, kind, front) {
  if (!kind) return "";
  const half = shape.width / 2; const tyre = front ? shape.tyreF : shape.tyreR; const hub = tyre[0] / 2; const inner = half - tyre[1];
  const body = front ? 170 : 150; const up = front ? 560 : 440; const low = front ? 270 : 190;
  const [from, to] = kind === "push" ? [hub - 120, up] : [hub + 120, low];
  return [1, -1].map((k) => line([[k * inner, from], [k * body, to]])).join("");
}

/** The back of the car, which the era drawings don't have. */
export function rearArt(shape) {
  const s = shape; const half = s.width / 2; const v = s.front; const [base, second] = s.paint; const next = s.car.season === 2026;
  const [rw, , rt] = v.rearWing; const P = (pts, a) => `<path d="${curve(pts, true)}" ${a}/>`;
  const box = (x1, x2, y1, y2, a, r = 10) => `<rect x="${x1}" y="${-y2}" width="${x2 - x1}" height="${y2 - y1}" rx="${r}" ${a}/>`;
  const tyre = ([dia, w], k, cls) => box(k > 0 ? half - w : -half, k > 0 ? half : -half + w, 0, dia, `class="${cls}"`, 70) + [0.3, 0.7].map((t) => line([[k * (half - w * t), 40], [k * (half - w * t), dia - 40]], "bs")).join("");
  const hub = s.tyreR[0] / 2; const inner = half - s.tyreR[1];
  const fill = (c, o) => `class="bf" fill="${c}" fill-opacity="${o}"`;
  const slats = next ? [0, 60, 105] : [0, 95];
  return [
    `<g data-part="tyres">${[1, -1].map((k) => tyre(s.tyreF, k, "bt far")).join("")}</g>`,
    `<g data-part="pod">${[1, -1].map((k) => P(v.pod.map(([x, y]) => [k * x * 0.94, y * 0.95]), fill(second, 0.45))).join("")}</g>`,
    `<g data-part="body">${P([[0, 955], [80, 930], [150, 760], [190, 520], [190, 230], [-190, 230], [-190, 520], [-150, 760], [-80, 930]], fill(base, 0.6))}</g>`,
    `<g data-part="suspension">${[1, -1].map((k) => line([[k * inner, hub + 110], [k * 150, 420]], "bl") + line([[k * inner, hub - 130], [k * 150, 210]], "bl") + line([[k * inner, hub], [k * 110, 300]], "bs")).join("")}</g>`,
    `<g data-part="floor">${P([[-(half - 420), 60], [-(half - 420), 90], [half - 420, 90], [half - 420, 60]], fill("#0c2a5e", 0.9))}
      ${`<polygon class="bf" fill="#0c2a5e" fill-opacity=".85" points="${[[-520, 60], [-500, next ? 300 : 340], [-150, next ? 320 : 360], [150, next ? 320 : 360], [500, next ? 300 : 340], [520, 60]].map(([x, y]) => `${x},${-y}`).join(" ")}"/>`}
      ${(next ? [-330, 330] : [-380, -220, 220, 380]).map((x) => line([[x, 60], [x * 0.97, 290]], "bl")).join("")}</g>`,
    `<g data-part="gearbox">${box(-90, 90, 250, 420, 'class="bw"', 40)}${box(-45, 45, 290, 350, 'class="rain"', 10)}</g>`,
    `<g data-part="exhaust"><circle class="bt" cx="0" cy="-455" r="62"/></g>`,
    `<g data-part="rear-wing">${next ? "" : box(-rw * 0.9, rw * 0.9, 440, 475, fill(second, 0.7), 8)}${[-1, 1].map((k) => line([[k * 60, 420], [k * 60, rt - 170]], "bk")).join("")}
      ${slats.map((d, i) => box(-rw, rw, rt - 185 + d, rt - 185 + d + (next ? 40 : 75), fill(i ? base : second, 0.75), 6)).join("")}${[1, -1].map((k) => box(k * rw - 12, k * rw + 12, v.rearWing[1], rt, fill(second, 0.95), 4)).join("")}</g>`,
    `<g data-part="tyres">${[1, -1].map((k) => tyre(s.tyreR, k, "bt")).join("")}</g>`,
  ].join("");
}

/** The parts drawn for this car only, over the shared outline. */
export function own(shape, view) {
  const { car } = shape; const f = features(car);
  if (view === "front") {
    const y = shape.front.frontWing[1] + 95;
    return `${rods(shape, car.front, true)}${f.pylons ? [1, -1].map((k) => line([[k * 70, 210], [k * 95, 130]], "rod thin")).join("") : ""}${f.actuators === "centre" ? dot(0, y) : ""}${f.actuators === "sides" ? dot(-230, y) + dot(230, y) : ""}`;
  }
  if (view === "rear") return rods(shape, car.rear, false);
  if (view === "top") return f.actuators === "centre" ? dot(-720, 0) : f.actuators === "sides" ? dot(-700, 230) + dot(-700, -230) : "";
  return f.actuators ? dot(-640, 250, 28) : "";
}

const ART = { side: sideArt, top: topArt, front: frontArt, rear: rearArt };
export const VIEWS = { side: "Side", top: "Top", front: "Front", rear: "Rear" };
/** viewBox of each view: x, y, width, height in mm. */
export const FRAMES = { side: [-1300, -1240, 5900, 1420], top: [-1300, -1120, 5900, 2240], front: [-1200, -1250, 2400, 1360], rear: [-1200, -1250, 2400, 1360] };

export const art = (shape, view) => `${view === "top" ? "" : '<line x1="-6000" x2="9000" y1="0" y2="0" class="ground"/>'}${ART[view](shape)}<g class="own">${own(shape, view)}</g>`;

// ------------------------------------------------------------------ zones to tap

const poly = (pts) => ({ pts });
const rect = (x1, x2, y1, y2) => poly([[x1, y1], [x1, y2], [x2, y2], [x2, y1]]);
const twin = (pts) => [poly(pts), poly(pts.map(([x, y]) => [-x, y]))];
const flip = (pts) => [poly(pts), poly(pts.map(([x, y]) => [x, -y]))];

/** Where each component sits in a view: a list of outlines. Later ones are on top. */
export function zones(shape, view) {
  const s = shape; const v = s.side; const R = s.wheelbase; const half = s.width / 2; const rf = s.tyreF[0] / 2; const rr = s.tyreR[0] / 2;
  const ring = (x, y, r) => ({ circle: [x, y, r] });
  if (view === "side") {
    const [g1, g2, g3, g4] = v.gearbox; const [e1, e2, e3, e4] = v.engine; const [b1, b2, b3, b4] = v.battery;
    const tail = v.upper.filter(([x]) => x >= 1430);
    return {
      cockpit: [poly([[430, 640], [620, 720], [1180, 830], [1240, 700], [1230, 260], [450, 250]])],
      nose: [poly([...v.upper.filter(([x]) => x <= 430), [430, 250], [-200, 320], [-750, 200]])],
      sidepods: [poly([[1240, 930], ...tail.filter(([x]) => x < 3100), [2950, 460], [1300, 640]]), poly(v.pod)],
      floor: [poly([[740, 20], [740, 120], [2950, 130], [3000, 20]])],
      diffuser: [poly([[3000, 20], [2950, 140], [3420, 260], [3620, 330], [3560, 120]])],
      "energy-store": [rect(b1, b2, b3, b4 + 30), rect(...v.mguk)],
      "power-unit": [rect(e1, e2, e3 + 90, e4), rect(...v.turbo)],
      gearbox: [rect(g1, g2 - 350, g3 + 40, g4)],
      "rear-structure": [rect(g2 - 300, g2 + 330, g3 + 100, g4 + 40)],
      "rear-wing": [poly(v.rearWing.plate)], "front-wing": [poly(v.frontWing.plate)],
      halo: [poly([...v.haloBar.map(([x, y]) => [x, y + 45]), ...v.haloBar.slice().reverse().map(([x, y]) => [x + 10, y - 45])])],
      tyres: [ring(0, rf, rf), ring(R, rr, rr)],
      "front-suspension": [poly([[130, 270], [150, 480], [360, 500], [360, 260]])], "rear-suspension": [poly([[R - 130, 260], [R - 150, 470], [R - 400, 490], [R - 400, 250]])],
      "brake-ducts": [ring(0, rf, 190), ring(R, rr, 190)],
    };
  }
  if (view === "top") {
    const t = s.top; const [e1, e2] = v.engine; const [c1, c2, cw] = t.cockpit; const w = (x) => { const b = t.body; let i = 1; while (i < b.length - 1 && b[i][0] < x) i += 1; const k = (x - b[i - 1][0]) / (b[i][0] - b[i - 1][0]); return b[i - 1][1] + (b[i][1] - b[i - 1][1]) * k; };
    return {
      floor: flip([[760, 240], [930, half - 225], [2850, half - 225], [2900, 200], [2300, 540], [1700, 690], [1060, 690]]),
      diffuser: [rect(2950, 3560, -500, 500)],
      sidepods: flip([[1060, 200], [1060, 690], [1700, 690], [2250, 540], [2850, 250], [2850, 90], [1900, 170]]),
      nose: [poly([[-1040, 70], [-650, 120], [100, 190], [100, -190], [-650, -120], [-1040, -70]])],
      "energy-store": [rect(v.battery[0], v.battery[1], -170, 170)], "power-unit": [rect(v.turbo[0], e2, -w(e2), w(e2))],
      cockpit: [rect(c1 - 200, c2, -cw, cw)], halo: [poly([[c1 - 200, 30], [c1 + 60, 170], [c1 + 330, 290], [c2 + 90, 290], [c2 + 90, 200], [c1 + 330, 200], [c1 + 90, 60], [c1 + 90, -60], [c1 + 330, -200], [c2 + 90, -200], [c2 + 90, -290], [c1 + 330, -290], [c1 + 60, -170], [c1 - 200, -30]])],
      gearbox: [rect(v.gearbox[0], v.gearbox[1] - 300, -110, 110)], "rear-structure": [rect(v.gearbox[1] - 260, v.gearbox[1] + 350, -80, 80)],
      "rear-wing": [rect(t.rearWing[0], t.rearWing[1], -t.rearWing[2], t.rearWing[2])],
      "front-wing": [poly([...t.frontWing, ...t.frontWing.slice().reverse().map(([x, y]) => [x, -y])])],
      tyres: [1, -1].flatMap((k) => [rect(-rf, rf, k * (half - s.tyreF[1]), k * half), rect(R - rr, R + rr, k * (half - s.tyreR[1]), k * half)]),
      "front-suspension": flip([[-250, 190], [-60, half - s.tyreF[1]], [60, half - s.tyreF[1]], [270, 210]]),
      "rear-suspension": flip([[R - 270, 90], [R - 60, half - s.tyreR[1]], [R + 50, half - s.tyreR[1]], [R + 200, 90]]),
      "brake-ducts": flip([[-150, half - s.tyreF[1] - 90], [-150, half - s.tyreF[1] + 20], [150, half - s.tyreF[1] + 20], [150, half - s.tyreF[1] - 90]]).concat(flip([[R - 160, half - s.tyreR[1] - 90], [R - 160, half - s.tyreR[1] + 20], [R + 160, half - s.tyreR[1] + 20], [R + 160, half - s.tyreR[1] - 90]])),
    };
  }
  const f = s.front; const back = view === "rear"; const T = back ? s.tyreR : s.tyreF; const inn = half - T[1]; const hub = T[0] / 2; const rw = f.rearWing;
  const common = {
    "rear-wing": [rect(-rw[0], rw[0], rw[2] - 190, rw[2])],
    sidepods: twin(f.pod),
    tyres: twin([[inn, 0], [inn, T[0]], [half, T[0]], [half, 0]]),
    [back ? "rear-suspension" : "front-suspension"]: twin([[170, 180], [150, 590], [inn - 80, hub + 170], [inn - 80, hub - 180]]),
    "brake-ducts": twin([[inn - 95, hub - 170], [inn - 95, hub + 170], [inn + 5, hub + 170], [inn + 5, hub - 170]]),
  };
  return back ? { ...common, floor: twin([[520, 40], [520, 110], [half - 400, 110], [half - 400, 40]]), "power-unit": [ring(0, 455, 80)], diffuser: [poly([[-520, 60], [-500, 250], [500, 250], [520, 60]])], gearbox: [rect(-150, 150, 520, 740)], "rear-structure": [rect(-100, 100, 240, 400)] }
    : { ...common, floor: twin([[260, 40], [260, 120], [half - 260, 120], [half - 260, 40]]), cockpit: [poly([[-240, 360], [-240, 640], [240, 640], [240, 360]]), ring(0, f.driverY, 130)], halo: [poly([[-310, 660], [-260, 880], [0, 950], [260, 880], [310, 660], [250, 660], [210, 830], [0, 880], [-210, 830], [-250, 660]])], nose: [rect(-120, 120, 150, 330)], "front-wing": [rect(-f.frontWing[0], f.frontWing[0], f.frontWing[1] - 15, f.frontWing[2] - 40)] };
}

export function zoneArt(list) {
  return list.map((z) => (z.circle ? `<circle cx="${z.circle[0]}" cy="${-z.circle[1]}" r="${z.circle[2]}"/>` : `<polygon points="${z.pts.map(([x, y]) => `${Math.round(x)},${Math.round(-y)}`).join(" ")}"/>`)).join("");
}
/** The middle of a zone's first outline, where its marker goes. */
export function centre(list) {
  const z = list[0]; if (z.circle) return [z.circle[0], z.circle[1]];
  const xs = z.pts.map((p) => p[0]); const ys = z.pts.map((p) => p[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
}
