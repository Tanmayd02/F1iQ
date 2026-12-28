// A 3D car in a box on the page: turn it, zoom in, change its livery.
// 2026 cars use the detailed models. Older cars, and any model that fails to load, use the car drawn by code.
import { buildCar, disposeCar } from "./scene3d/car.js";
import { detailedParts, wholeCar } from "./garage/realmodel.js";
import { modelFor } from "./garage/models.js";
import { finish } from "./garage/finish.js";
import { sponsorNames } from "./garage/lettering.js";
import { studio, whenNear } from "./garage/studio.js";

/**
 * car: the catalogue entry, to pick its model. original: show the livery in the model's own textures, when it has one.
 * model: show this model as it is, for a car outside the catalogue. Returns { ready, setCar, setScheme, look, dim, film }, or null without WebGL.
 */
export function mountCar(box, scheme, { car = null, original = true, model = null, ...options } = {}) {
  let current = null; let turn = 0; let colours = scheme; let own = original;
  const view = studio(box, { label: car ? `3D ${car.chassis}. Drag or use the arrow keys to turn it.` : "3D car. Drag to turn it.", ...options }); if (!view) return null;
  const note = document.createElement("span"); note.className = "car-loading"; note.textContent = "Loading the 3D car…"; note.setAttribute("role", "status"); box.append(note);
  view.shade.visible = false; // no shadow before there is a car
  const clear = () => { current?.(); current = null; view.car.clear(); };
  const simple = () => { const c = buildCar(colours, "#ff3b3b", { lod: "show" }); clear(); const look = finish({ c }); view.lamps(look.lamps); view.car.add(c); current = () => { disposeCar(c); look.materials.forEach((m) => m.dispose()); }; };
  const draw = async () => {
    const mine = ++turn; let made = null;
    if (model) { try { made = await wholeCar(model); } catch { note.textContent = "This 3D car didn't load. Try again when you're online."; return; } }
    else if (car && modelFor(car)) { try { made = await detailedParts(car, colours, { original: own }); } catch { /* offline, or the file is missing: draw the simple car */ } }
    if (made && own && car && !model) made.groups.sponsors = sponsorNames(car, made.groups); // they belong to the standard livery only
    if (made && !model) { const look = finish(made.groups, (m) => made.info.paint.test(m.name)); made.materials.push(...look.materials); made.lamps = look.lamps; }
    if (made && mine === turn && !view.gone()) await view.prepare(Object.values(made.groups));
    if (mine !== turn || view.gone()) { made?.materials.forEach((m) => m.dispose()); return; }
    if (made) { clear(); view.lamps(made.lamps); view.car.add(...Object.values(made.groups)); current = () => made.materials.forEach((m) => m.dispose()); } else simple();
    note.remove(); view.shade.visible = true; view.wake(true);
  };
  const ready = new Promise((done) => { whenNear(box, () => draw().then(done, done)); });
  const setCar = (next, livery) => { car = next; colours = livery; own = true; view.canvas.setAttribute("aria-label", `3D ${car.chassis}. Drag or use the arrow keys to turn it.`); box.append(note); draw(); };
  return { ready, setCar, setScheme: (next, { original: keep = false } = {}) => { colours = next; own = keep; draw(); }, look: view.look, zoom: view.zoom, dim: view.dim, film: view.film };
}
