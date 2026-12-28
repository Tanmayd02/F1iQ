// The Blueprint Explorer for one car: four drawings and a 3D car, with every part selectable.
import { eraOf } from "../blueprint/eras.js";
import { DEFS, LINES } from "../blueprint/draw.js";
import { COMPONENTS, CONCEPTS, REASONS, component } from "./components.js";
import { FRAMES, VIEWS, art, carShape, features, zones } from "./carshape.js";
import { INSIDE, drawingArt, drawingZones, loadDrawing, pictureData, zoneOf } from "./drawing.js";
import { modelCredit, modelFor } from "./models.js";
import { specSheet } from "./specs.js";
import { countBy } from "./store.js";
import { namesOf } from "./record.js";
import { esc, fullName, onVoice, out, shortGp, standardScheme, trust, voice, voiceToggle } from "./ui.js";

const ROD = { push: "push-rod", pull: "pull-rod" };

/** What this drawing shows that is true of this car, in short lines. */
export function ownLines(car) {
  const f = features(car); const lines = [];
  lines.push(car.front || car.rear ? `Suspension rods, in yellow from the front and rear: ${[car.front && `${ROD[car.front]} at the front`, car.rear && `${ROD[car.rear]} at the rear`].filter(Boolean).join(", ")}` : "Suspension rods left off, because no public source names them");
  if (f.actuators) lines.push(f.actuators === "sides" ? "Wing actuators on both sides (red dots)" : "Wing actuator on the centre line (red dot)");
  if (f.pylons) lines.push("Front wing hung from pylons");
  if (f.pod) lines.push({ downwash: "Sidepods that slope down to the back", steep: "Steeply sloping sidepods", undercut: "High sidepods over a deep undercut" }[f.pod]);
  if (f.fin) lines.push("Large engine cover fin");
  return lines;
}

/**
 * options: updates (this car's upgrades), calendar, isCurrent, scheme, part.
 * Returns { setScheme } so a livery picker can repaint it.
 */
/** Moves a number up until it no longer covers one already placed. */
function clear(x, y, r, placed) {
  while (placed.some(([a, b]) => Math.hypot(a - x, b - y) < r * 1.9)) y += r / 2;
  placed.push([x, y]);
  return [x, y];
}

export function mountBlueprint(box, car, { updates, calendar, isCurrent, scheme = standardScheme(car), original = true, part = "" }) {
  const names = namesOf(calendar); const last = calendar.length; const sheet = specSheet(car); const concept = CONCEPTS[`${car.season}/${car.id}`] || [];
  let view = "side"; let picked = component(part) ? part : ""; let round = last; let map = false; let shape = carShape(car, scheme); let model = null; let exploded = 0; let body = true; let alone = false; let inside = false; let drawing = null; let paint = null; let keep = original;
  const zonesNow = () => (drawing ? drawingZones(drawing, shape, view, inside) : Object.fromEntries(Object.entries(zones(shape, view)).map(([id, list]) => [id, zoneOf(list)])));
  const under = (id) => INSIDE.includes(id);
  box.innerHTML = `
    <div class="sheet g-sheet">
      <div class="sheet-bar"><div class="toggle g-views" role="group" aria-label="View">${[...Object.entries(VIEWS), ["3d", "3D"]].map(([k, l]) => `<button data-view="${k}">${l}</button>`).join("")}</div>
        <div class="g-tools"><button class="btn" data-inside aria-pressed="false" hidden>See inside</button><button class="btn" data-map aria-pressed="false">Upgrade map</button><button class="btn" data-save>Download</button></div></div>
      <div class="g-split"><div class="g-stage-wrap">
        <div class="g-stage" id="g-stage"></div>
        <div class="g-3d-tools" hidden><label>Pull apart <input type="range" min="0" max="100" value="0" data-explode aria-label="Pull the car apart"></label><button class="btn" data-play>Take it apart</button><button class="btn" data-body aria-pressed="false">Hide bodywork</button><button class="btn" data-alone aria-pressed="false" disabled>Only this part</button></div>
        <div class="g-map-tools" hidden><label><span></span><input type="range" min="1" max="${last}" value="${last}" data-round aria-label="Up to which race"></label></div>
        <div class="g-parts" role="group" aria-label="Parts">${COMPONENTS.map((c) => `<button data-part-id="${c.id}" style="--c:${c.colour}"><i></i>${c.name}</button>`).join("")}</div>
      </div><aside class="g-panel" id="g-panel" aria-live="polite"></aside></div>
      <p class="sheet-note">${trust("drawn")} <span id="g-made">${modelFor(car) ? "" : `Every ${car.season} car shares this outline, because teams keep their real drawings secret.`}</span> True of the ${esc(car.chassis)}: ${esc(ownLines(car).map((l) => l[0].toLowerCase() + l.slice(1)).join("; "))}.</p>
    </div>`;
  const $ = (q) => box.querySelector(q); const stage = $("#g-stage"); const panel = $("#g-panel");
  const until = () => updates.filter((u) => u.round <= round);

  const draw2d = () => {
    const z = zonesNow(); const count = countBy(until(), "part"); const most = Math.max(1, ...Object.values(countBy(updates, "part")));
    const f = FRAMES[view]; stage.style.aspectRatio = `${f[2]} / ${f[3]}`;
    const placed = [];
    const badge = f[2] > 3000 ? 95 : 62;
    stage.innerHTML = `<svg viewBox="${f.join(" ")}" role="group" aria-label="${VIEWS[view]} view of the ${esc(car.chassis)}">${DEFS}${drawing ? drawingArt(drawing, shape, view, { paint: paint?.[view], inside }) : art(shape, view)}
      <g class="zones${map ? " heat" : ""}">${Object.entries(z).map(([id, list]) => { const c = component(id); const n = count[id] || 0;
        return `<g data-zone="${id}" class="${id === picked ? "on" : ""}" style="--c:${c.colour};--h:${map && n ? (0.25 + 0.55 * (n / most)).toFixed(2) : 0}"><title>${c.name}</title>${list.art}</g>`; }).join("")}</g>
      ${map ? `<g class="counts">${Object.entries(z).filter(([id]) => count[id]).map(([id, list]) => { const [x, y] = clear(...list.at, badge, placed); return `<g><circle cx="${x}" cy="${y}" r="${badge}"/><text x="${x}" y="${y + badge * 0.38}" font-size="${badge * 1.15}">${count[id]}</text></g>`; }).join("")}</g>` : ""}</svg>`;
  };
  const draw3d = async () => {
    stage.style.aspectRatio = ""; stage.innerHTML = '<p class="g-hint">Loading the 3D car…</p>';
    let mountExploded; try { ({ mountExploded } = await import("./explode3d.js")); } catch { /* offline */ }
    if (!isCurrent() || view !== "3d") return;
    stage.innerHTML = '<p class="g-hint">Drag to turn. Tap a part to pick it.</p>';
    model = mountExploded?.(stage, car, scheme, (id) => pick(id), { original: keep }) || null;
    if (!model) { stage.innerHTML = '<p class="g-hint">3D needs WebGL, which this browser has switched off. The drawings still work.</p>'; return; }
    model.explode(exploded / 100); caption(); model.bodywork(body); model.select(picked || null); if (alone && picked) model.isolate(picked);
  };
  /** The part's name on the stage while it is shown alone. */
  const caption = () => { stage.querySelector(".g-alone")?.remove(); const c = alone && component(picked); if (c && view === "3d") stage.insertAdjacentHTML("beforeend", `<div class="g-alone" style="--c:${c.colour}"><b>${c.name}</b><span>${esc(c.material)}</span></div>`); };
  const playText = () => { $("[data-play]").textContent = exploded > 50 ? "Put it back together" : "Take it apart"; };
  const draw = () => {
    if (view !== "3d" || !model) { model?.stop(); model = null; if (view === "3d") draw3d(); else draw2d(); }
    stage.classList.toggle("is-3d", view === "3d");
    box.querySelectorAll("[data-view]").forEach((b) => { const on = b.dataset.view === view; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); });
    $(".g-3d-tools").hidden = view !== "3d"; $(".g-map-tools").hidden = !map || view === "3d"; $("[data-map]").hidden = view === "3d"; $("[data-inside]").hidden = !drawing || (view !== "side" && view !== "top"); $("[data-inside]").classList.toggle("primary", inside); $("[data-inside]").setAttribute("aria-pressed", String(inside)); $("[data-save]").hidden = view === "3d";
    $("[data-map]").classList.toggle("primary", map); $("[data-map]").setAttribute("aria-pressed", String(map));
    $(".g-map-tools span").textContent = round === last ? `Upgrades over the whole season: ${updates.length}` : `Up to the ${names[round]}: ${until().length}`;
    const count = countBy(updates, "part");
    box.querySelectorAll("[data-part-id]").forEach((b) => { const on = b.dataset.partId === picked; b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.title = `${count[b.dataset.partId] || 0} upgrades`; });
    $("[data-alone]").disabled = !picked; $("[data-alone]").classList.toggle("primary", alone); $("[data-alone]").setAttribute("aria-pressed", String(alone)); $("[data-body]").textContent = body ? "Hide bodywork" : "Show bodywork"; $("[data-body]").setAttribute("aria-pressed", String(!body)); playText(); caption();
  };

  const drawPanel = () => {
    const c = component(picked);
    if (!c) {
      const count = Object.entries(countBy(updates, "part")).sort((a, b) => b[1] - a[1]).slice(0, 3).filter(([id]) => component(id));
      panel.innerHTML = `<h3>${esc(fullName(car))}</h3><p>Tap any part of the car to see what it does, what it is made of and how this team changed it.</p>
        ${concept.length ? `<h4>How the team described it at the first race</h4><ul class="g-own">${concept.map((x) => `<li><button class="link" data-part-id="${x.part}">${component(x.part).name}</button> ${esc(x.text)}</li>`).join("")}</ul>` : ""}
        ${count.length ? `<h4>Changed most in ${car.season}</h4><ul class="g-own">${count.map(([id, n]) => `<li><button class="link" data-part-id="${id}">${component(id).name}</button> ${n} ${n === 1 ? "upgrade" : "upgrades"}</li>`).join("")}</ul>` : ""}`;
      return;
    }
    const rows = c.spec.flatMap(([g, k]) => { const group = sheet.find((x) => x.id === g); return k === "*" ? group.rows : group.rows.filter((r) => r.key === k); }).filter((r) => r.value).slice(0, 8);
    const mine = updates.filter((u) => u.part === c.id); const note = concept.find((x) => x.part === c.id); const url = note && updates.find((u) => u.round === 1)?.url.replace(/#.*/, `#page=${note.page}`);
    panel.innerHTML = `<div class="g-panel-top"><h3 style="--c:${c.colour}">${c.name}</h3><button class="car-close" data-clear aria-label="Close this part">×</button></div>${voiceToggle()}
      <p>${esc(voice() === "fan" ? c.fan : c.engineer)}</p>
      ${note ? `<h4>On this car</h4><p>${esc(note.text)} ${out(url, "FIA document")}</p>` : ""}
      ${rows.length ? `<dl class="g-mini">${rows.map((r) => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)} ${trust(r.status)}</dd></div>`).join("")}</dl>` : ""}
      <h4>Made of</h4><p>${esc(c.material)}</p>
      <h4>${car.season === 2026 ? "What the 2026 rules changed" : "In 2025"}</h4><p>${esc(c[car.season])}${car.season === 2026 ? ` <span class="muted">In 2025: ${esc(c[2025])}</span>` : ""}</p>
      <h4>${mine.length ? `${mine.length} ${mine.length === 1 ? "upgrade" : "upgrades"} in ${car.season}` : `No upgrade declared in ${car.season}`}</h4>
      ${mine.length ? `<ul class="g-ups">${mine.slice(-4).reverse().map((u) => `<li><b>${esc(shortGp(names[u.round]))}</b> ${esc(u.change)} <span class="muted">(${u.reasons.map((r) => REASONS[r][0].toLowerCase()).join(", ")})</span> ${out(u.url, "FIA")}</li>`).join("")}</ul>${mine.length > 4 ? `<a class="btn" href="#/garage/car/${car.season}/${car.id}/evolution/${c.id}">All ${mine.length} upgrades</a>` : ""}` : ""}
      <h4>Works with</h4><div class="chips">${c.related.map((id) => `<button class="chip" data-part-id="${id}">${component(id).name}</button>`).join("")}</div>
      <p class="g-links"><a href="#/garage/car/${car.season}/${car.id}/gallery">Photos of this car</a> · <a href="#/blueprint/${eraOf(car.season).id}">The rules for this era</a></p>`;
    panel.scrollTop = 0;
  };
  const pick = (id) => {
    picked = id; if (!id) alone = false;
    if (id && view !== "3d") { if (drawing && under(id)) { inside = true; if (view !== "top") view = "side"; } else if (drawing && inside) inside = false; if (!zonesNow()[id]) view = "side"; }
    draw(); if (view !== "3d") draw2d(); else { model?.select(picked || null); model?.isolate(alone && picked ? picked : null); }
    drawPanel();
  };

  box.addEventListener("click", (e) => {
    const t = (q) => e.target.closest(q); let b;
    if ((b = t("[data-view]"))) { view = b.dataset.view; if (view === "3d") map = false; if (view !== "3d" && picked && !zonesNow()[picked]) { picked = ""; drawPanel(); } draw(); }
    else if ((b = t("[data-zone]"))) pick(b.dataset.zone === picked ? "" : b.dataset.zone);
    else if ((b = t("[data-part-id]"))) { const again = b.closest(".g-parts") && b.dataset.partId === picked; pick(again ? "" : b.dataset.partId); }
    else if (t("[data-clear]")) pick("");
    else if (t("[data-inside]")) { inside = !inside; if (!inside && under(picked)) pick(""); else draw(); }
    else if (t("[data-map]")) { map = !map; draw(); }
    else if (t("[data-play]")) { const to = exploded > 50 ? 0 : 1; if (alone) { alone = false; model?.isolate(null); draw(); } model?.play(to, (k) => { exploded = Math.round(k * 100); $("[data-explode]").value = exploded; if (k === to) playText(); }); }
    else if (t("[data-body]")) { body = !body; model?.bodywork(body); draw(); }
    else if (t("[data-alone]")) { alone = !alone; model?.isolate(alone ? picked : null); draw(); }
    else if (t("[data-save]")) save();
  });
  box.addEventListener("input", (e) => {
    if (e.target.matches("[data-explode]")) { exploded = Number(e.target.value); model?.explode(exploded / 100); playText(); }
    if (e.target.matches("[data-round]")) { round = Number(e.target.value); draw(); }
  });
  onVoice(box, drawPanel);
  // Everything about the drawing on one sheet, to keep.
  const save = async () => {
    let href = {}; if (drawing) { try { href = await pictureData(drawing); } catch { return; } }
    const at = { side: [150, 420], top: [150, 1950], front: [6250, 420], rear: [6250, 2350] };
    const label = (x, y, size, text, color = "#e6efff", weight = 400) => `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}">${esc(text)}</text>`;
    const svg = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8900 4600" font-family="'Titillium Web', system-ui, sans-serif"><style>${LINES}.rod{fill:none;stroke:#ffd23f;stroke-width:30;stroke-linecap:round}.rod.thin{stroke-width:18}.act{fill:#ff5a3c}.rain{fill:#ff2020}.ground{stroke:#8fb0ea;stroke-width:8}</style>${DEFS}<rect width="8900" height="4600" fill="#0c2a5e"/>
      ${label(150, 260, 190, `${car.season} ${fullName(car)}`, "#fff", 900)}
      ${Object.entries(at).map(([v, [x, y]]) => `<svg x="${x}" y="${y}" width="${FRAMES[v][2]}" height="${FRAMES[v][3]}" viewBox="${FRAMES[v].join(" ")}">${drawing ? drawingArt(drawing, shape, v, { paint: paint?.[v], href: href[v] }) : art(shape, v)}</svg>${label(x, y + FRAMES[v][3] + 90, 80, VIEWS[v], "#8fb0ea")}`).join("")}
      ${ownLines(car).flatMap((l) => l.replace(/(.{1,62})(\s|$)/g, "$1\n").trim().split("\n")).map((l, i) => label(6250, 3930 + i * 95, 72, l, "#ffd27a")).join("")}${label(150, 4500, 66, `Illustrative drawing by F1iQ${drawing ? `, from the 3D model "${drawing.title}" by ${drawing.artist} (${drawing.url}), ${drawing.license}, changed` : " on the season's shared outline"}. Not a team drawing. Unofficial fan project, not affiliated with Formula 1.`, "#8fb0ea")}</svg>`;
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" })); a.download = `${car.chassis.replace(/\W+/g, "-")}-blueprint.svg`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  // The 3D code is only fetched for the paint once the lines are up, so the drawing appears first.
  const repaint = async () => { const mine = scheme; paint = null; try { const { paintPicture } = await import("./realmodel.js"); if (mine !== scheme || !isCurrent()) return; paint = Object.fromEntries(Object.keys(VIEWS).map((v) => [v, paintPicture(scheme, v)])); if (view !== "3d") draw2d(); } catch { /* the flat colours stay */ } };
  const ready = () => { draw(); drawPanel(); };
  if (modelFor(car)) {
    stage.style.aspectRatio = `${FRAMES.side[2]} / ${FRAMES.side[3]}`; stage.innerHTML = '<p class="g-hint">Loading the blueprint…</p>'; drawPanel();
    loadDrawing(car).then((d) => {
      if (!isCurrent()) return; drawing = d; if (under(picked)) inside = true;
      $("#g-made").innerHTML = d ? `${modelCredit(d, "Lines traced from a fan-made 3D model")} The engine, battery and gearbox are our own rough sketch.` : "The detailed drawing didn't load, so this is the season's shared outline."; ready(); if (d) repaint();
    });
  } else ready();
  return { setScheme: (s, { original: own = false } = {}) => { scheme = s; keep = own; shape = carShape(car, s); if (drawing) repaint(); if (view === "3d") model?.setScheme(s, { original: own }); else draw2d(); } };
}
