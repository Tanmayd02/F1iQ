// Blueprint drawings of a car as plain SVG text, in real millimetres.
// The numbers on them come from the FIA rules and published specs. The outline is
// a generic car inside those limits: teams never publish their real drawings.
// No page access here, so it can be tested and downloaded as a file.
import { RULES } from "./cardata.js";

const INK = "#e6efff"; const SOFT = "#8fb0ea"; const DIM = "#ffd27a"; const PAPER = "#0c2a5e";
const FONT = "font-family=\"'Titillium Web', system-ui, sans-serif\"";
const TEXT = 74;

const r1 = (v) => Math.round(v * 10) / 10;
const fmt = (n) => Number(n).toLocaleString("en-GB");
const safe = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
/** Default pen, unless the caller sets that attribute itself (a repeated attribute is invalid SVG). */
const pen = (attrs, defaults) => {
  const extra = Object.entries({ stroke: INK, "stroke-width": 11, "stroke-linejoin": "round", ...defaults })
    .filter(([k]) => !new RegExp(`(^|\\s)${k}=`).test(attrs)).map(([k, v]) => `${k}="${v}"`).join(" ");
  return `${attrs} ${extra}`;
};
const points = (pts) => pts.map(([x, y]) => `${r1(x)},${r1(-y)}`).join(" ");
const line = (pts, attrs = "") => `<polyline points="${points(pts)}" ${pen(attrs, { fill: "none", "stroke-linecap": "round" })}/>`;
const poly = (pts, attrs = "") => `<polygon points="${points(pts)}" ${pen(attrs, {})}/>`;

/** Smooth curve through the points (Catmull-Rom as Béziers). y is up. */
function curve(pts, close = false) {
  const n = pts.length; const at = (i) => (close ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${r1(pts[0][0])},${r1(-pts[0][1])}`;
  for (let i = 0; i < (close ? n : n - 1); i += 1) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${r1(b[0] + (c[0] - a[0]) / 6)},${r1(-(b[1] + (c[1] - a[1]) / 6))} ${r1(c[0] - (e[0] - b[0]) / 6)},${r1(-(c[1] - (e[1] - b[1]) / 6))} ${r1(c[0])},${r1(-c[1])}`;
  }
  return d + (close ? "Z" : "");
}
const path = (d, attrs = "") => `<path d="${d}" ${pen(attrs, {})}/>`;
const text = (x, y, label, { anchor = "middle", color = INK, size = TEXT, weight = 600 } = {}) => `<text x="${r1(x)}" y="${r1(-y)}" text-anchor="${anchor}" fill="${color}" font-size="${size}" font-weight="${weight}" ${FONT}>${safe(label)}</text>`;

function arrow(x, y, dx, dy) {
  const s = 34; const px = -dy; const py = dx;
  return `<polygon points="${[[x, y], [x - dx * s * 2 + px * s * 0.7, y - dy * s * 2 + py * s * 0.7], [x - dx * s * 2 - px * s * 0.7, y - dy * s * 2 - py * s * 0.7]].map(([a, b]) => `${r1(a)},${r1(-b)}`).join(" ")}" fill="${DIM}"/>`;
}
const thin = (x1, y1, x2, y2, extra = "") => `<line x1="${r1(x1)}" y1="${r1(-y1)}" x2="${r1(x2)}" y2="${r1(-y2)}" stroke="${DIM}" stroke-width="6" ${extra}/>`;

/** A horizontal measurement at height y, with guide lines from (x, from). */
function across(x1, x2, y, label, from1, from2 = from1) {
  const small = x2 - x1 < 520;
  const guides = thin(x1, from1, x1, y, 'stroke-dasharray="22 18" opacity=".7"') + thin(x2, from2, x2, y, 'stroke-dasharray="22 18" opacity=".7"');
  return guides + thin(x1, y, x2, y) + arrow(x1, y, -1, 0) + arrow(x2, y, 1, 0)
    + (small ? text(x2 + 45, y - 25, label, { color: DIM, anchor: "start" }) : text((x1 + x2) / 2, y + 28, label, { color: DIM }));
}
/** A vertical measurement at x. */
function upright(y1, y2, x, label = "", side = 1) {
  return thin(x, y1, x, y2) + arrow(x, y1, 0, -1) + arrow(x, y2, 0, 1) + (label && text(x + side * 45, (y1 + y2) / 2 - 25, label, { color: DIM, anchor: side > 0 ? "start" : "end" }));
}
const wheel = (x, dia) => `<circle cx="${x}" cy="${-dia / 2}" r="${dia / 2}" fill="#0a1a38" stroke="${INK}" stroke-width="13"/><circle cx="${x}" cy="${-dia / 2}" r="231" fill="none" stroke="${INK}" stroke-width="9"/><circle cx="${x}" cy="${-dia / 2}" r="46" fill="none" stroke="${INK}" stroke-width="9"/>${[0, 72, 144, 216, 288].map((a) => { const t = (a * Math.PI) / 180; return `<line x1="${r1(x + Math.cos(t) * 50)}" y1="${r1(-dia / 2 + Math.sin(t) * 50)}" x2="${r1(x + Math.cos(t) * 226)}" y2="${r1(-dia / 2 + Math.sin(t) * 226)}" stroke="${SOFT}" stroke-width="8"/>`; }).join("")}`;

function frame(id, x, y, w, h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x} ${y} ${w} ${h}" role="img" aria-label="${safe(title)}">
    <defs><pattern id="grid-${id}" width="200" height="200" patternUnits="userSpaceOnUse"><path d="M200 0H0V200" fill="none" stroke="#6d97e6" stroke-opacity=".2" stroke-width="4"/></pattern></defs>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PAPER}"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#grid-${id})"/>
    ${body}</svg>`;
}

/** Key positions along the car in mm, measured from the front axle. */
export function layout(car) {
  const rules = RULES[car.season];
  const s = rules.wheelbase - 3400; // the 2025 cars are 200 mm longer between the axles
  const cell = -75; // the front of the survival cell sits 0 to 150 mm ahead of the front axle
  const cockpit = cell + 1930; // rules: 1,830 to 2,030 mm behind the front of the cell
  return { rules, s, cell, cockpit, engine: cockpit + 400 + s, rearAxle: rules.wheelbase, nose: -1100, tail: rules.wheelbase + 940 };
}

export function sideView(car, { scheme, inside = false, open = false } = {}) {
  const { rules, s, cell, cockpit, engine, rearAxle: R, nose, tail } = layout(car);
  const active = car.season >= 2026;
  const fill = (c, o = 0.55) => `fill="${c}" fill-opacity="${inside ? 0.12 : o}"`;
  const B = scheme.base; const S = scheme.second; const A = scheme.accent;
  const frontOpen = open && active;
  const body = [
    // rear wing, behind everything
    poly([[R + 480, 905], [tail, 915], [tail, 600], [R + 700, 430], [R + 560, 470]], fill(S, 0.5)),
    line([[R + 330, 440], [R + 600, 745]]),
    path(curve([[R + 500, 735], [R + 640, 715], [R + 800, 765]]), 'fill="none"'),
    path(curve(open ? [[R + 760, 800], [R + 850, 812], [tail - 5, 826]] : [[R + 770, 790], [R + 850, 822], [tail - 25, 900]]), `fill="none" stroke-width="20" ${open ? `style="stroke:${DIM}"` : ""}`),
    // floor and diffuser
    line([[820, 45], [R - 250, 45], [R + 60, 210]], 'stroke-width="16"'),
    // body
    path(`${curve([[-1000, 200], [-880, 300], [-600, 410], [-200, 520], [250, 610], [780, 665], [1250, 672], [1640, 700], [1730, 830], [1850, 955], [2050, 940], [2500 + s, 790], [2950 + s, 620], [R, 500], [R + 395, 440]])} L${R + 640},${-385} L${R + 640},${-335} ${curve([[R + 395, 330], [R + 60, 230], [R - 300, 70], [2000, 60], [900, 60], [300, 120], [-300, 170], [-900, 145], [-1000, 200]]).replace("M", "L")}Z`, fill(B)),
    // engine cover fin
    path(`${curve([[2150, 912], [2700 + s, 840], [3250 + s, 700]])} L${3250 + s},${-538}`, fill(A, 0.6)),
    // sidepod
    path(curve([[1130, 565], [1500, 575], [2200, 510], [2850 + s, 360], [2950 + s, 220], [2200, 120], [1600, 130], [1280, 260], [1130, 370]], true), fill(S, 0.6)),
    path(curve([[1130, 550], [1165, 470], [1130, 385]]), 'fill="none" stroke-width="22"'),
    // cockpit, helmet, halo
    `<circle cx="1420" cy="-765" r="125" ${fill(A, 0.9)} stroke="${INK}" stroke-width="11"/>`,
    path(curve([[1310, 800], [1370, 790], [1430, 775]]), 'fill="none"'),
    path(curve([[1690, 740], [1600, 905], [1250, 925], [960, 880], [800, 680]]), 'fill="none" stroke-width="40"'),
    // airbox and camera
    line([[1770, 905], [1800, 800], [1880, 800]]), poly([[1850, 958], [1850, 980], [1990, 980], [1990, 950]], 'fill="#0a1a38"'),
    // front wing
    poly([[nose, 70], [nose, 235], [-900, 300], [-640, 300], [-620, 70]], fill(S, 0.35)),
    line([[nose + 15, 110], [-820, 140]], 'stroke-width="18"'),
    path(curve(frontOpen ? [[-830, 150], [-730, 172], [-630, 190]] : [[-830, 150], [-720, 200], [-650, 285]]), `fill="none" stroke-width="20" ${frontOpen ? `style="stroke:${DIM}"` : ""}`),
    wheel(0, rules.tyreFront[0]), wheel(R, rules.tyreRear[0]),
    `<line x1="${nose - 120}" y1="0" x2="${tail + 120}" y2="0" stroke="${SOFT}" stroke-width="8"/>`,
  ];
  if (inside) {
    const box = (x1, x2, y1, y2, label, color, dy = 0) => `<rect x="${x1}" y="${-y2}" width="${x2 - x1}" height="${y2 - y1}" rx="26" fill="${color}" fill-opacity=".62" stroke="${INK}" stroke-width="8"/>${label ? text((x1 + x2) / 2, (y1 + y2) / 2 - 24 + dy, label, { size: 62, weight: 700 }) : ""}`;
    body.push(
      `<path d="M${cell},-140 L${cell},-480 L700,-620 L${cockpit},-640 L${engine},-640 L${engine},-90 L300,-90 Z" fill="none" stroke="${SOFT}" stroke-width="12" stroke-dasharray="44 26"/>`,
      text(560, 330, "Survival cell", { color: SOFT, size: 66 }),
      box(cockpit - 30, engine - 25, 270, 600, "Fuel", "#2fa36b"),
      box(cockpit - 30, engine - 25, 100, 250, "Battery", "#19a3b8"),
      box(engine, engine + 520, 130, 560, "V6", "#d6472f"),
      box(engine + 60, engine + 330, 575, 720, "Turbo", "#8b5cf6"),
      box(engine + 540, R + 130, 170, 430, "Gearbox", "#5f7196"),
      box(engine + 130, engine + 440, 62, 122, "", "#d99a1c"),
      thin(engine + 285, 92, engine + 285, -190), text(engine + 285, -270, rules.mguh ? "Electric motor (MGU-K)" : "350 kW electric motor (MGU-K)", { color: DIM }),
      line([[engine + 330, 650], [R + 100, 470], [R + 395, 415]], `stroke-width="34" style="stroke:${DIM}" opacity=".85"`),
    );
  } else {
    body.push(
      across(0, R, -230, `Wheelbase up to ${fmt(rules.wheelbase)} mm`, 0),
      upright(0, rules.tyreFront[0], -470), text(-470, -100, `Tyre ${rules.tyreFront[0]} mm`, { color: DIM }),
      upright(0, rules.tyreRear[0], R + 430), text(R + 450, -100, `Tyre ${rules.tyreRear[0]} mm`, { color: DIM }),
    );
    if (car.season >= 2026) body.push(across(cell, cockpit, 1130, "Survival cell to back of cockpit 1,830–2,030 mm", 500, 955), `<circle cx="${R + 395}" cy="-415" r="34" fill="${DIM}"/>`, thin(R + 395, 415, R + 250, 1090), text(R + 250, 1115, "Tailpipe 390–400 mm behind axle", { color: DIM }));
    if (car.length) body.push(across(nose, tail, -470, `Overall length ${fmt(car.length)} mm`, 60, 600));
    if (car.height) body.push(upright(0, car.height, tail + 230, `Height ${car.height} mm`, 1), thin(1990, 980, tail + 230, 980, 'stroke-dasharray="22 18" opacity=".7"'));
  }
  if (open) body.push(text(tail - 40, 1000, active ? "Rear flap flat" : "DRS flap open", { color: DIM, anchor: "end" }), frontOpen ? text(-900, 420, "Front flap flat", { color: DIM }) : "");
  const bottom = car.length && !inside ? 640 : 420;
  return frame("side", nose - 330, -1290, tail - nose + (car.height ? 1180 : 760), 1290 + bottom, `Side view of the ${car.season} ${car.chassis}`, body.join(""));
}

export function topView(car, { scheme, inside = false } = {}) {
  const { rules, s, cockpit, engine, rearAxle: R, nose, tail } = layout(car);
  const half = rules.width / 2; const f = rules.floorHalf;
  const op = inside ? 0.12 : 0.55;
  const both = (pts) => [...pts, ...pts.slice().reverse().map(([x, y]) => [x, -y])];
  const tyre = (x, dia, w, side) => `<rect x="${x - dia / 2}" y="${side > 0 ? -half : half - w}" width="${dia}" height="${w}" rx="46" fill="#0a1a38" stroke="${INK}" stroke-width="12"/>`;
  const podW = f - 35;
  const body = [
    poly(both([[830, 260], [1150, f], [R - 420, f], [R - 330, 540], [R + 60, 520]]), `fill="${PAPER}" stroke-dasharray="40 22"`),
    ...[1, -1].flatMap((k) => [
      line([[-120, k * 175], [0, k * (half - rules.tyreFront[1])]]), line([[330, k * 240], [30, k * (half - rules.tyreFront[1])]]),
      line([[R - 420, k * 230], [R - 40, k * (half - rules.tyreRear[1])]]), line([[R + 110, k * 120], [R + 20, k * (half - rules.tyreRear[1])]]),
    ]),
    poly(both([[nose + 130, 0], [nose + 30, 480], [nose + 60, 880], [-640, 900], [-640, 300], [-730, 0]]), `fill="${scheme.second}" fill-opacity="${op}"`),
    poly(both([[R + 480, 560], [tail, 560]]), `fill="${scheme.second}" fill-opacity="${op}"`),
    line([[R + 790, 560], [R + 790, -560]]),
    path(curve(both([[1130, 330], [1140, podW], [1700, podW], [2300, podW - 90], [2850 + s, 360], [3100 + s, 190]]), true), `fill="${scheme.second}" fill-opacity="${op}"`),
    path(curve(both([[-1000, 55], [-600, 125], [0, 180], [500, 250], [1000, 330], [1500, 350], [2000, 290], [2600 + s, 190], [R, 110], [R + 620, 50]]), true), `fill="${scheme.base}" fill-opacity="${op}"`),
    path(curve(both([[820, 60], [930, 200], [1350, 260], [1700, 200]]), true), 'fill="#0a1a38"'),
    `<ellipse cx="1420" cy="0" rx="135" ry="112" fill="${scheme.accent}" fill-opacity=".9" stroke="${INK}" stroke-width="11"/>`,
    path(curve([[1700, 300], [1250, 285], [900, 120], [820, 0], [900, -120], [1250, -285], [1700, -300]]), 'fill="none" stroke-width="38"'),
    line([[800, 0], [620, 0]], 'stroke-width="38"'),
    inside ? "" : line([[2000, 0], [3250 + s, 0]], `stroke-width="24" style="stroke:${scheme.accent}"`),
    tyre(0, ...rules.tyreFront, 1), tyre(0, ...rules.tyreFront, -1), tyre(R, ...rules.tyreRear, 1), tyre(R, ...rules.tyreRear, -1),
    `<line x1="${nose - 200}" y1="0" x2="${tail + 160}" y2="0" stroke="${SOFT}" stroke-width="6" stroke-dasharray="90 26 20 26"/>`,
  ];
  if (inside) {
    const box = (x1, x2, h, label, color) => `<rect x="${x1}" y="${-h}" width="${x2 - x1}" height="${h * 2}" rx="26" fill="${color}" fill-opacity=".62" stroke="${INK}" stroke-width="8"/>${text((x1 + x2) / 2, -24, label, { size: 62, weight: 700 })}`;
    body.push(box(cockpit - 30, engine - 25, 270, "Fuel", "#2fa36b"), box(engine, engine + 520, 230, "V6", "#d6472f"), box(engine + 540, R + 130, 130, "Gearbox", "#5f7196"));
    for (const k of [1, -1]) body.push(poly([[1230, k * 400], [1230, k * (podW - 50)], [1950, k * (podW - 110)], [1950, k * 400]], 'fill="#19a3b8" fill-opacity=".45"'), text(1590, k * 540 - 24, "Cooling", { size: 62, weight: 700 }));
  } else {
    body.push(
      thin(tail + 260, half, tail + 260, -half) + arrow(tail + 260, half, 0, 1) + arrow(tail + 260, -half, 0, -1),
      thin(R, half, tail + 260, half, 'stroke-dasharray="22 18" opacity=".7"'), thin(R, -half, tail + 260, -half, 'stroke-dasharray="22 18" opacity=".7"'),
      text(tail + 310, -25, `${fmt(rules.width)} mm`, { color: DIM, anchor: "start" }),
      text(0, half + 45, `Tyre ${rules.tyreFront[1]} mm wide`, { color: DIM }), text(R, half + 45, `Tyre ${rules.tyreRear[1]} mm wide`, { color: DIM }),
    );
  }
  return frame("top", nose - 330, -half - 210, tail - nose + 1040, half * 2 + 330, `Top view of the ${car.season} ${car.chassis}`, body.join(""));
}

/** The front view shows the one thing here that really differs by team: push-rod or pull-rod. */
export function frontView(car, { scheme, inside = false } = {}) {
  const { rules } = layout(car);
  const half = rules.width / 2; const [dia, w] = rules.tyreFront; const inner = half - w;
  const op = inside ? 0.12 : 0.55; const pod = rules.floorHalf - 35;
  const body = [
    poly([[-560, 915], [560, 915], [560, 600], [520, 600], [520, 760], [-520, 760], [-520, 600], [-560, 600]], `fill="${scheme.second}" fill-opacity="${op * 0.7}"`),
    path(curve([[-pod, 200], [-pod + 10, 480], [-330, 590], [330, 590], [pod - 10, 480], [pod, 200], [400, 70], [-400, 70]], true), `fill="${scheme.second}" fill-opacity="${op}"`),
    path(curve([[-300, 330], [-280, 620], [-150, 830], [-110, 950], [110, 950], [150, 830], [280, 620], [300, 330], [180, 110], [-180, 110]], true), `fill="${scheme.base}" fill-opacity="${op}"`),
    path(curve([[-85, 930], [0, 960], [85, 930], [60, 850], [-60, 850]], true), 'fill="#0a1a38"'),
    `<circle cx="0" cy="-755" r="112" fill="${scheme.accent}" fill-opacity=".9" stroke="${INK}" stroke-width="11"/>`,
    path(curve([[-300, 700], [-270, 880], [0, 925], [270, 880], [300, 700]]), 'fill="none" stroke-width="36"'), line([[0, 905], [0, 640]], 'stroke-width="32"'),
    path(curve([[-120, 200], [-110, 330], [0, 385], [110, 330], [120, 200], [0, 150]], true), `fill="${scheme.base}" fill-opacity="${inside ? 0.2 : 0.95}"`),
    poly([[-900, 75], [-900, 290], [-870, 290], [-560, 130], [560, 130], [870, 290], [900, 290], [900, 75]], `fill="${scheme.second}" fill-opacity="${op}"`),
  ];
  for (const k of [1, -1]) {
    body.push(line([[k * (inner + 10), 510], [k * 235, 560]]), line([[k * (inner + 10), 230], [k * 190, 330]]));
    if (car.front) body.push(line(car.front === "push" ? [[k * (inner - 10), 255], [k * 250, 600]] : [[k * (inner - 10), 490], [k * 195, 275]], `stroke-width="26" style="stroke:${DIM}"`));
    body.push(`<rect x="${k > 0 ? inner : -half}" y="${-dia}" width="${w}" height="${dia}" rx="52" fill="#0a1a38" stroke="${INK}" stroke-width="12"/>`);
  }
  body.push(`<line x1="${-half - 160}" y1="0" x2="${half + 160}" y2="0" stroke="${SOFT}" stroke-width="8"/>`, across(-half, half, -200, `Width ${fmt(rules.width)} mm`, 0));
  body.push(text(0, 1085, car.front ? `${car.front === "push" ? "Push-rod" : "Pull-rod"} front suspension` : "Front suspension type not confirmed", { color: DIM }));
  return frame("front", -half - 200, -1230, rules.width + 400, 1530, `Front view of the ${car.season} ${car.chassis}`, body.join(""));
}

/** All three views on one sheet, for download. */
export function sheet(car, options, title) {
  const place = (svg, x, y, w) => {
    const [, , vw, vh] = svg.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
    const h = (w * vh) / vw;
    return [svg.replace("<svg ", `<svg x="${x}" y="${y}" width="${w}" height="${r1(h)}" `), h];
  };
  const [side, sh] = place(sideView(car, options), 60, 260, 6480);
  const [top, th] = place(topView(car, options), 60, 260 + sh + 60, 4300);
  const [front] = place(frontView(car, options), 4420, 260 + sh + 60, 2120);
  const H = Math.ceil(260 + sh + 60 + th + 260);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 6600 ${H}"><rect width="6600" height="${H}" fill="${PAPER}"/>${text(90, -160, title, { anchor: "start", size: 130, weight: 900 })}${side}${top}${front}${text(90, -(H - 90), "Generic outline inside the FIA limits, not a team drawing. Unofficial fan project, not affiliated with Formula 1.", { anchor: "start", color: SOFT })}</svg>`;
}
