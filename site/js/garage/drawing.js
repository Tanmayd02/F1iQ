// The 2026 blueprints: line art made from the detailed 3D models by tools/car_drawings.mjs, painted in a car's colours,
// with the outline of every part so it can be tapped. 2025 cars, and any drawing that fails to load, use carshape.js.
import { sideArt, topArt } from "../blueprint/draw.js";
import { FRAMES, art, own, zones } from "./carshape.js";
import { modelFor } from "./models.js";

const files = new Map();
/** Loads the outlines once. Resolves to { file, own, outlines, title, ... }, or null when this car has no drawing. */
export async function loadDrawing(car) {
  const m = modelFor(car); if (!m) return null;
  if (!files.has(m.file)) files.set(m.file, fetch(`assets/blueprints/${m.file}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).catch((e) => { files.delete(m.file); throw e; }));
  try { return { ...m, outlines: await files.get(m.file) }; } catch { return null; }
}

export const pictureUrl = (d, view) => `assets/blueprints/${d.file}-${view}.webp`;
/** The line art as data URLs, so a downloaded file carries it along: { side, top, front, rear }. */
export async function pictureData(d) {
  const asData = (blob) => new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result); r.readAsDataURL(blob); });
  return Object.fromEntries(await Promise.all(Object.keys(FRAMES).map(async (v) => [v, await asData(await (await fetch(pictureUrl(d, v))).blob())])));
}
const path = (loops) => loops.map((p) => `M${p.map(([x, y]) => `${x} ${y}`).join("L")}Z`).join("");
/** What sits under the bodywork. The models don't show it, so it comes from our own schematic. */
export const INSIDE = ["power-unit", "energy-store", "gearbox"];
const INSIDE_ART = { engine: 1, battery: 1, turbo: 1, gearbox: 1, exhaust: 1 };

function insideArt(shape, view) {
  const make = { side: sideArt, top: topArt }[view]; if (!make) return "";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"); svg.innerHTML = make(shape);
  return `<g class="inside">${[...svg.children].filter((g) => INSIDE_ART[g.dataset.part]).map((g) => g.outerHTML).join("")}</g>`;
}

let nth = 0;
/**
 * The inside of one view's <svg>. paint: a picture of the livery for this view (see paintPicture), or null for flat colours.
 * href: where the line art comes from, so a downloaded file can carry it along. inside: show the engine and battery.
 */
export function drawingArt(d, shape, view, { paint = null, href = pictureUrl(d, view), inside = false } = {}) {
  const [x, y, w, h] = FRAMES[view]; const box = `x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"`; const [base, second] = shape.paint;
  const flat = { "front-wing": second, "rear-wing": second, halo: second }; const list = Object.entries(d.outlines[view].paint); const id = `cp${nth += 1}`;
  const body = list.filter(([p]) => !flat[p]).map(([, loops]) => path(loops)).join("");
  return `${view === "top" ? "" : '<line x1="-6000" x2="9000" y1="0" y2="0" class="ground"/>'}
    <g opacity="${inside ? 0.25 : 0.78}">${paint ? `<clipPath id="${id}"><path clip-rule="evenodd" d="${body}"/></clipPath><image ${box} href="${paint.body}" clip-path="url(#${id})"/>` : `<path fill-rule="evenodd" d="${body}" fill="${base}"/>`}
      ${list.filter(([p]) => flat[p]).map(([p, loops]) => `<path fill-rule="evenodd" d="${path(loops)}" fill="${paint?.[p] || flat[p]}"/>`).join("")}</g>
    <image ${box} href="${href}"${inside ? ' opacity=".45"' : ""}/>${inside ? insideArt(shape, view) : ""}<g class="own">${own(shape, view)}</g>`;
}

/** Just the outer line of the car, to lay over another one. */
export const drawingGhost = (d, view) => `<path class="g-ghost" d="${path(Object.values(d.outlines[view].parts).flat())}"/>`;

/** The parts to tap in a view: { id: { art, at: [x, y] } }, in svg coordinates, the hidden ones only when they are shown. */
export function drawingZones(d, shape, view, inside) {
  const out = {};
  for (const [id, loops] of Object.entries(d.outlines[view].parts)) {
    const big = loops.reduce((a, b) => (size(b) > size(a) ? b : a)); const xs = big.map((p) => p[0]); const ys = big.map((p) => p[1]);
    out[id] = { art: `<path fill-rule="evenodd" d="${path(loops)}"/>`, at: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] };
  }
  const old = zones(shape, view);
  for (const id of INSIDE) if (inside && old[id] && (view === "side" || view === "top")) out[id] = zoneOf(old[id]);
  return out;
}
function size(p) { const xs = p.map((q) => q[0]); const ys = p.map((q) => q[1]); return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys)); }

/** One zone of the older drawings, in the same form. */
export function zoneOf(list) {
  const shapeArt = list.map((z) => (z.circle ? `<circle cx="${z.circle[0]}" cy="${-z.circle[1]}" r="${z.circle[2]}"/>` : `<path d="${path([z.pts.map(([x, y]) => [Math.round(x), Math.round(-y)])])}"/>`)).join("");
  const z = list[0]; if (z.circle) return { art: shapeArt, at: [z.circle[0], -z.circle[1]] };
  const xs = z.pts.map((p) => p[0]); const ys = z.pts.map((p) => -p[1]); return { art: shapeArt, at: [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2] };
}

/** Whichever drawing this car has: the detailed one when it loaded, otherwise the season's shared outline. */
export const anyArt = (d, shape, view, options) => (d ? drawingArt(d, shape, view, options) : art(shape, view));
