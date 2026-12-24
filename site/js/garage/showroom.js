// A large 3D car with buttons for the usual angles, full screen and its maker's credit.
import { modelCredit } from "./models.js";
import { esc } from "./ui.js";

const ANGLES = { quarter: ["Three-quarter", {}], side: ["Side", { yaw: Math.PI / 2, pitch: 0.05 }], front: ["Front", { yaw: 0, pitch: 0.12, dist: 6.2 }], rear: ["Rear", { yaw: Math.PI, pitch: 0.14, dist: 6.4 }], top: ["Top", { yaw: Math.PI / 2, pitch: 1.5, dist: 9.4 }] };

/** title: shown on the stage. tag: a line under it. */
export function showroomHtml({ title, tag = "", model = null, note = "" }) {
  return `<section class="g-show" aria-label="3D car"><div class="car-stage g-show-stage" data-stage></div>
    <div class="g-show-head"><b>${esc(title)}</b>${tag ? `<span>${esc(tag)}</span>` : ""}</div>
    <div class="g-show-tools" role="group" aria-label="Angle">${Object.entries(ANGLES).map(([k, [l]]) => `<button class="btn" data-angle="${k}">${l}</button>`).join("")}<button class="btn" data-full>Full screen</button></div>
    <p class="credit">${model ? modelCredit(model) : "A simple 3D car by F1iQ in the season's shape. We have no detailed model of it."}${model?.note ? ` ${model.note}` : ""}${note ? ` ${note}` : ""}</p></section>`;
}

/** Fills the showroom inside box. Resolves to the viewer, or null. what: { car } or { model }, plus scheme and original. */
export async function mountShowroom(box, { car = null, model = null, scheme = null, original = true, isCurrent = () => true }) {
  const root = box.querySelector(".g-show"); const stage = root.querySelector("[data-stage]");
  const full = root.querySelector("[data-full]"); if (!root.requestFullscreen) full.hidden = true;
  full.addEventListener("click", () => { if (document.fullscreenElement) document.exitFullscreen(); else root.requestFullscreen().catch(() => {}); });
  root.addEventListener("fullscreenchange", () => { full.textContent = document.fullscreenElement ? "Close" : "Full screen"; });
  let viewer = null; root.addEventListener("click", (e) => { const b = e.target.closest("[data-angle]"); if (b) viewer?.look(ANGLES[b.dataset.angle][1]); });
  try { const { mountCar } = await import("../carviewer.js"); if (!isCurrent() || !stage.isConnected) return null; viewer = mountCar(stage, scheme, { car, model, original }); } catch { /* offline */ }
  if (!viewer) stage.innerHTML = '<p class="g-hint">3D needs WebGL, which this browser has switched off.</p>';
  return viewer;
}
