// Lays out the blueprint: how much of the drawing to show, where the numbers go, and a poster to download.
// No page access here, so it can be tested on its own.
import { yearsOf } from "./eras.js";
import { sideArt, topArt, frontArt, shapeOf, extent, DEFS, LINES } from "./draw.js";

export const SPAN = 5900; // mm across every drawing, so all the cars are to the same scale
const HEAD = 1380; // mm above the ground, enough for the tallest car
const PIN = 44; // px a number needs so that a thumb can hit it

/** The frame of the side view at a width in px. k is mm per px. */
export function sideFrame(id, width) {
  const { front, back } = extent(id); const k = SPAN / width;
  const top = HEAD + PIN * k; const under = (34 + PIN) * k;
  return { k, box: [(front + back) / 2 - SPAN / 2, -top, SPAN, top + under], ground: top / k, height: (top + under) / k };
}

/** Spread values out so that they are at least `gap` apart, staying as near as possible to where they were. */
export function spread(values, gap, min, max) {
  const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
  const room = Math.min(gap, order.length > 1 ? (max - min) / (order.length - 1) : gap);
  const at = order.map(([v]) => Math.max(min, Math.min(max, v)));
  for (let pass = 0; pass < 200; pass += 1) {
    let moved = false;
    for (let i = 1; i < at.length; i += 1) {
      const short = room - (at[i] - at[i - 1]);
      if (short > 0.01) { at[i - 1] -= short / 2; at[i] += short / 2; moved = true; }
    }
    if (at.length && at[0] < min) { at[0] = min; moved = true; }
    if (at.length && at[at.length - 1] > max) { at[at.length - 1] = max; moved = true; }
    if (!moved) break;
  }
  const result = [];
  order.forEach(([, i], n) => { result[i] = at[n]; });
  return result;
}

/** Numbers go in a row above the car or below it, whichever is nearer to what they point at. */
export function placePins(rules, f, width) {
  const row = rules.map((r) => (r.at[1] > 400 ? "top" : "low")); const spots = [];
  for (const side of ["top", "low"]) {
    const which = rules.map((_, i) => i).filter((i) => row[i] === side);
    const xs = spread(which.map((i) => (rules[i].at[0] - f.box[0]) / f.k), PIN, 20, width - 20);
    which.forEach((i, n) => {
      const y = side === "top" ? 22 : f.height - 20;
      spots[i] = { x: Math.round(xs[n] * 10) / 10, y, mx: f.box[0] + xs[n] * f.k, my: f.box[1] + (y + (side === "top" ? 14 : -14)) * f.k };
    });
  }
  return spots;
}

/** Half the width, around one spot, for small screens. */
export function zoomFrame({ box: [x, y, w, h] }, [ax, ay]) {
  const W = w * 0.48; const H = h * 0.48;
  return [Math.max(x, Math.min(x + w - W, ax - W / 2)), Math.max(y, Math.min(y + h - H, -ay - H / 2)), W, H];
}

// ------------------------------------------------------------------ poster

const safe = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const words = (t, max) => t.split(" ").reduce((lines, w) => { const last = lines[lines.length - 1]; if (`${last} ${w}`.length > max) lines.push(w); else lines[lines.length - 1] = last ? `${last} ${w}` : w; return lines; }, [""]);

/** Everything on one sheet, as an SVG file. art: { side, top, front, credit } to use instead of our own drawings. */
export function poster(era, art = null) {
  const W = 6600; const s = shapeOf(era.id); const put = (x, y, size, t, color = "#e6efff", weight = 400, anchor = "start") => `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${safe(t)}</text>`;
  const place = (x, y, box, body) => `<svg x="${x}" y="${y}" width="${box[2]}" height="${box[3]}" viewBox="${box.join(" ")}">${body}</svg>`;
  const f = sideFrame(era.id, 1100); const spots = placePins(era.rules, f, 1100); const sideY = 560;
  const pins = era.rules.map((r, i) => { const [ax, ay] = [r.at[0] - f.box[0] + 350, sideY - r.at[1] - f.box[1]]; const [px, py] = [spots[i].x * f.k + 350, sideY + spots[i].y * f.k];
    return `<line x1="${px}" y1="${py}" x2="${ax}" y2="${ay}" stroke="#ffd23f" stroke-width="7"/><circle cx="${ax}" cy="${ay}" r="20" fill="#ffd23f"/><circle cx="${px}" cy="${py}" r="80" fill="#ffd23f"/>${put(px, py + 32, 92, i + 1, "#0a1a38", 800, "middle")}`; }).join("");
  const midY = sideY + f.box[3] + 60;
  let y = midY + 2160; const rows = []; const col = (W - 400) / 3;
  for (let i = 0; i < era.rules.length; i += 3) {
    let tall = 0;
    era.rules.slice(i, i + 3).forEach((r, n) => {
      const x = 200 + n * col; const lines = words(r.text, 46); const title = words(r.value, 33);
      rows.push(put(x, y, 72, `${i + n + 1}. ${r.title}`, "#8fb0ea", 700), ...title.map((t, j) => put(x, y + 110 + j * 105, 96, t, "#ffd27a", 800)), ...lines.map((t, j) => put(x, y + 110 + title.length * 105 + j * 82, 68, t)));
      tall = Math.max(tall, 110 + title.length * 105 + lines.length * 82);
    });
    y += tall + 130;
  }
  const H = Math.ceil(y + 160);
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="'Titillium Web', system-ui, sans-serif"><style>${LINES}</style>${DEFS}
<rect width="${W}" height="${H}" fill="#0c2a5e"/>${put(200, 270, 190, `${yearsOf(era)}: ${era.name}`, "#fff", 900)}${put(200, 420, 92, era.line, "#bcd2ff")}
${place(350, sideY, f.box, `<line x1="-3000" x2="9000" y1="0" y2="0" stroke="#8fb0ea" stroke-width="8"/>${art?.side || sideArt(era.id)}`)}${pins}${put(350 - f.box[0] + s.wheelbase / 2, sideY - f.box[1] + 110, 80, `Wheelbase ${s.wheelbase.toLocaleString("en-GB")} mm`, "#ffd27a", 700, "middle")}
${`<g transform="translate(200 ${midY}) scale(.72)">${place(0, 0, [-1450, -1130, SPAN, 2260], art?.top || topArt(era.id))}</g>`}${place(4300, midY - 60, [-1130, -1400, 2260, 1500], art?.front || frontArt(era.id))}${put(5430, midY + 1530, 80, `${s.width.toLocaleString("en-GB")} mm wide`, "#ffd27a", 700, "middle")}
${rows.join("")}${put(200, H - 90, 62, `${art?.credit || `Drawn by eye, following ${s.after}`}. Not a team drawing. Unofficial fan project, not affiliated with Formula 1.`, "#8fb0ea")}</svg>`;
}
