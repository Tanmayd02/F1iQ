// Pieces every Garage page shares: menu, labels, photos, colours, links.
import { esc } from "../data.js";
import { livery } from "../liveries.js";
import { SOURCES, carName, findCar } from "../cars/cardata.js";
import { photoFor, photoUrl } from "../cars/photos.js";
import { TRUST } from "./specs.js";
import { galleryOf } from "./store.js";

export { esc, carName };

const MENU = [["home", "#/garage", "Garage"], ["cars", "#/garage/cars", "Cars"], ["liveries", "#/garage/liveries", "Liveries"], ["blueprint", "#/garage/blueprint", "Blueprints"], ["evolution", "#/garage/evolution", "Evolution"],
  ["compare", "#/garage/compare", "Compare"], ["engines", "#/garage/engines", "Engines"], ["history", "#/garage/history", "Since 1950"], ["eras", "#/blueprint", "Rule eras"], ["rules", "#/rules", "Rulebook"]];

/** The Garage's own menu, on every page of it. trail: [label, href] steps after "Garage". */
export function garageNav(active, trail = []) {
  setTimeout(() => { const on = document.querySelector(".g-menu .active"); if (on) on.parentElement.scrollLeft = on.offsetLeft - 60; });
  return `<nav class="g-menu" aria-label="Garage">${MENU.map(([k, href, label]) => `<a href="${href}" class="${k === active ? "active" : ""}"${k === active ? ' aria-current="page"' : ""}>${label}</a>`).join("")}</nav>
    ${trail.length ? `<nav class="crumbs" aria-label="Breadcrumb"><a href="#/garage">Garage</a>${trail.map(([label, href]) => `<span aria-hidden="true">/</span>${href ? `<a href="${href}">${esc(label)}</a>` : `<span aria-current="page">${esc(label)}</span>`}`).join("")}</nav>` : ""}`;
}

export const carHref = (car, tab = "") => `#/garage/car/${car.season}/${car.id}${tab ? `/${tab}` : ""}`;
export const fullName = (car) => `${carName(car)} ${car.chassis}`;
export const out = (url, text) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(text)}</a>`;
export const sourceLinks = (ids) => ids.filter((id) => SOURCES[id]).map((id) => out(SOURCES[id][1], SOURCES[id][0])).join(" · ");
export const trust = (status, label = TRUST[status][0]) => `<span class="trust ${status}" title="${esc(TRUST[status][1])}">${esc(label)}</span>`;
export const trustLegend = (keys = Object.keys(TRUST)) => `<ul class="fact-legend">${keys.map((k) => `<li>${trust(k)} ${esc(TRUST[k][1])}</li>`).join("")}</ul>`;

// liveries.js holds the 2026 paint. These three teams looked different in 2025.
const PAINT_2025 = {
  mclaren: { base: "#ff8000", second: "#1d1d21", accent: "#ff8000", rules: [{ part: "body", z: [2.35, 3], c: "second" }, { part: "body", y: [0, 0.3], c: "second" }, { part: "pod", y: [0, 0.36], c: "second" }, { part: "pod", z: [-3, -0.7], c: "second" }, { part: "body", z: [-3, -1.5], y: [0, 0.5], c: "second" }] },
  "racing-bulls": { base: "#f4f5f7", second: "#1634cb", accent: "#e30613", rules: [{ part: "pod", y: [0, 0.4], c: "second" }, { part: "body", y: [0, 0.3], c: "second" }, { part: "pod", y: [0.4, 0.44], c: "accent" }, { part: "body", z: [2.4, 3], c: "second" }] },
  "red-bull": { base: "#16213e", second: "#db0a40", accent: "#ffc906", extra: "#0f1830", rules: [{ part: "body", z: [2.45, 3], c: "accent" }, { part: "pod", z: [-0.2, 0.9], y: [0.28, 0.5], c: "second" }, { part: "body", z: [-1.3, -0.3], y: [0.55, 0.8], c: "second" }, { part: "body", y: [0, 0.26], c: "extra" }, { part: "pod", y: [0, 0.26], c: "extra" }] },
};
const teamPaint = (car) => (car.season === 2025 ? PAINT_2025[car.id] || { ...livery(car.team), parts: undefined } : livery(car.team));
export const standardScheme = (car) => car.scheme || teamPaint(car);
/** The team's paint layout in another livery's colours. The season's own extra colours don't carry over. */
export const schemeFor = (car, special) => (special?.scheme ? { ...standardScheme(car), extra: special.scheme.second, parts: undefined, rules: teamPaint(car).rules, ...special.scheme } : standardScheme(car));
export const swatch = (s) => (s ? `<span class="cg-swatch" aria-hidden="true"><i style="background:${s.base}"></i><i style="background:${s.second}"></i><i style="background:${s.accent}"></i></span>` : '<span class="cg-swatch unknown" aria-hidden="true"></span>');

export const credit = (p) => `Photo: ${out(p.page, p.artist)}, ${p.licenseUrl ? out(p.licenseUrl, p.license) : esc(p.license)}, via Wikimedia Commons`;
export const photoImg = (p, width, cls = "", alt = "") => `<img class="${cls}" src="${photoUrl(p, width)}" alt="${esc(alt || p.caption || "")}" loading="lazy" style="object-position:${p.focus || "50% 60%"}">`;
/** A photo that won't load (offline, or removed) gives way to what is behind it. */
export const dropBrokenPhotos = (box) => box.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => {
  // Where the photo is the content, say so; elsewhere the colours behind it are enough.
  if (!img.closest(".g-shot, .g-gallery, .livery-card")) { img.remove(); return; }
  const note = document.createElement("span"); note.className = "g-nophoto"; note.textContent = "Photo didn't load"; img.replaceWith(note);
}, { once: true }));

/** The best photo of a livery: a picked one, or one taken at a race where it ran. */
export function liveryPhoto(entry, gallery, names = {}) {
  const picked = photoFor(entry.car, entry.special); if (picked) return picked;
  if (!entry.rounds.length) return null;
  const p = galleryOf(gallery, entry.car).find((x) => entry.rounds.includes(x.round));
  return p ? { ...p, caption: `${fullName(entry.car)} at the ${entry.car.season} ${names[p.round] || "race"}`, weekend: true } : null;
}

/** Engineer or Fan: how the Garage explains things. Remembered between visits. */
const KEY = "f1iq:garage-voice";
export const voice = () => { try { return localStorage.getItem(KEY) === "fan" ? "fan" : "engineer"; } catch { return "engineer"; } };
const setVoice = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private window */ } };
export const voiceToggle = () => `<div class="toggle voice" role="group" aria-label="How to explain it">${[["engineer", "Engineer"], ["fan", "Fan"]].map(([k, l]) => `<button data-voice="${k}" class="${voice() === k ? "active" : ""}" aria-pressed="${voice() === k}">${l}</button>`).join("")}</div>`;
/** Calls redraw() when any toggle in the box is used. */
export function onVoice(box, redraw) {
  box.addEventListener("click", (e) => {
    const b = e.target.closest("[data-voice]"); if (!b || b.dataset.voice === voice()) return;
    setVoice(b.dataset.voice);
    box.querySelectorAll("[data-voice]").forEach((x) => { const on = x.dataset.voice === b.dataset.voice; x.classList.toggle("active", on); x.setAttribute("aria-pressed", String(on)); });
    redraw();
  });
}

/** One card for a car, used by the encyclopedia and the front page. */
export function carCard(car, { extra = "", photo = photoFor(car) } = {}) {
  const s = standardScheme(car);
  return `<a class="team-card g-car" href="${carHref(car)}" style="--b:${s.base};--s:${s.second};--a:${s.accent}">
    <div class="tc-livery${photo ? " has-photo" : ""}"><span></span><span></span><span></span>${photo ? photoImg(photo, 500, "tc-photo") : ""}</div>
    <div class="tc-body"><div class="pc-pos">${car.season} · ${esc(carName(car))}</div><div class="pc-name">${esc(car.chassis)}</div><div class="pc-team">${esc(car.engine.name)}</div>${extra}</div></a>`;
}

/** Previous and next choices, and picking a car by its "2026/ferrari" name. */
export const carFrom = (text) => { const m = /^(\d{4})[/-](.+)$/.exec(text || ""); return m ? findCar(Number(m[1]), m[2]) : null; };
export const shortGp = (name) => String(name || "").replace(" Grand Prix", "");
export const bar = (value, max, color = "") => `<span class="g-bar" aria-hidden="true"><i style="width:${max ? Math.round((value / max) * 100) : 0}%${color ? `;background:${color}` : ""}"></i></span>`;

export const HELMET_NOTE = "Helmets are F1iQ's own design in the team's colours, not the drivers' real artwork.";
