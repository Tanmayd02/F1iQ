// A large 3D car with buttons for the usual angles, full screen and its maker's credit.
import { modelCredit } from "./models.js";
import { esc } from "./ui.js";

const ANGLES = { quarter: ["Three-quarter", {}], side: ["Side", { yaw: Math.PI / 2, pitch: 0.05 }], front: ["Front", { yaw: 0, pitch: 0.12, dist: 6.2 }], rear: ["Rear", { yaw: Math.PI, pitch: 0.14, dist: 6.4 }], top: ["Top", { yaw: Math.PI / 2, pitch: 1.5, dist: 9.4 }] };

/** Close looks at one place. They need the parts to be where our own cars have them, so older cars don't get them. */
const CLOSE = {
  cockpit: ["Cockpit", { yaw: Math.PI, pitch: 0.95, dist: 1.4, at: [0, 0.62, 0.68] }], wheel: ["Front wheel", { yaw: 1.15, pitch: 0.1, dist: 2.6, at: [0.75, 0.36, 1.78] }],
  pod: ["Sidepod", { yaw: 0.95, pitch: 0.3, dist: 3.1, at: [0.45, 0.42, 0.1] }], wing: ["Rear wing", { yaw: 2.5, pitch: 0.2, dist: 3.3, at: [0, 0.62, -2.1] }],
};
/** The film: slow shots that follow the car's lines. The first and last keep the whole car in view. */
const FILM = [
  { secs: 7, from: { yaw: 0.35, pitch: 0.06, dist: 7.4 }, to: { yaw: 0.85, pitch: 0.1, dist: 6.6 } },
  { secs: 6, from: { yaw: 0.5, pitch: 0.12, dist: 2.7, at: [0.3, 0.3, 2.3] }, to: { yaw: 0.95, pitch: 0.16 } },
  { secs: 6, from: { yaw: 1.45, pitch: 0.12, dist: 3.4, at: [0.4, 0.42, 1.2] }, to: { yaw: 1.65, at: [0.4, 0.42, -1.4] } },
  { secs: 6, from: { yaw: 0.5, pitch: 0.6, dist: 3.2, at: [0, 0.65, 0.7] }, to: { yaw: 0.05, pitch: 0.75, dist: 2.5 } },
  { secs: 6, from: { yaw: 2.35, pitch: 0.1, dist: 3.6, at: [0, 0.5, -2] }, to: { yaw: 2.85, pitch: 0.2 } },
  { secs: 7, from: { yaw: 3.7, pitch: 0.14, dist: 7.2 }, to: { yaw: 4.3, pitch: 0.3, dist: 8 } },
];

/** title: shown on the stage. tag: a line under it. */
export function showroomHtml({ title, tag = "", model = null, note = "" }) {
  return `<section class="g-show" aria-label="3D car"><div class="car-stage g-show-stage" data-stage></div>
    <div class="g-show-head"><b>${esc(title)}</b>${tag ? `<span>${esc(tag)}</span>` : ""}</div>
    <div class="g-show-tools" role="group" aria-label="Camera and lights">${Object.entries(ANGLES).map(([k, [l]]) => `<button class="btn" data-angle="${k}">${l}</button>`).join("")}<span class="g-close">${Object.entries(CLOSE).map(([k, [l]]) => `<button class="btn" data-close="${k}">${l}</button>`).join("")}</span><button class="btn" data-film aria-pressed="false">Play film</button><button class="btn" data-dim aria-pressed="false">Dim the lights</button><button class="btn" data-full>Full screen</button></div>
    <p class="credit">${model ? modelCredit(model) : "A simple 3D car by F1iQ in the season's shape. We have no detailed model of it."}${model?.note ? ` ${model.note}` : ""}${note ? ` ${note}` : ""}</p></section>`;
}

/** Fills the showroom inside box. Resolves to the viewer, or null. what: { car } or { model }, plus scheme and original. */
export async function mountShowroom(box, { car = null, model = null, scheme = null, original = true, isCurrent = () => true }) {
  const root = box.querySelector(".g-show"); const stage = root.querySelector("[data-stage]");
  const full = root.querySelector("[data-full]"); if (!root.requestFullscreen) full.hidden = true;
  full.addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen().catch(() => {}); });
  root.addEventListener("fullscreenchange", () => { full.textContent = document.fullscreenElement ? "Close" : "Full screen"; });
  if (!car) root.querySelector(".g-close").hidden = true;
  const film = root.querySelector("[data-film]"); const dim = root.querySelector("[data-dim]"); const press = (b, on, text) => { b.classList.toggle("primary", on); b.setAttribute("aria-pressed", String(on)); if (text) b.textContent = text; };
  let viewer = null; let playing = false; let dark = false;
  root.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b || !viewer) return;
    if (b.dataset.angle) viewer.look(ANGLES[b.dataset.angle][1]); else if (b.dataset.close) viewer.look(CLOSE[b.dataset.close][1]);
    else if (b === dim) { dark = !dark; viewer.dim(dark); press(dim, dark, dark ? "Lights up" : "Dim the lights"); }
    else if (b === film) { playing = !playing; if (playing) viewer.film(car ? FILM : [FILM[0], FILM.at(-1)], () => { playing = false; press(film, false, "Play film"); }); else viewer.film(null); press(film, playing, playing ? "Stop film" : "Play film"); }
  });
  try { const { mountCar } = await import("../carviewer.js"); if (!isCurrent() || !stage.isConnected) return null; viewer = mountCar(stage, scheme, { car, model, original }); } catch { /* offline */ }
  if (!viewer) stage.innerHTML = '<p class="g-hint">3D needs WebGL, which this browser has switched off.</p>';
  return viewer;
}
