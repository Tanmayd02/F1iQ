// One page for each set of rules: the car drawn to scale, the rules pinned to its parts, and the cars built to them.
import { load, esc } from "../data.js";
import { cleanup } from "../lifecycle.js";
import { wikiPhotos, wikiProfile, photoCredit } from "../wiki.js";
import { carsOf, carName } from "../cars/cardata.js";
import { plain } from "../cars/catalog.js";
import { photoFor, photoUrl } from "../cars/photos.js";
import { ERAS, SOURCES, findEra, yearsOf, seasonsOf } from "../blueprint/eras.js";
import { CHAMPION_CARS, CHAMPION_VERSIONS } from "../blueprint/champions.js";
import { sideArt, topArt, frontArt, shapeOf, extent, DEFS } from "../blueprint/draw.js";
import { SPAN, sideFrame, placePins, zoomFrame, poster } from "../blueprint/sheet.js";
import { RULES as REGS } from "../regs/regdata.js";
import { classicHref } from "../garage/classics.js";
import { drawingArt, loadDrawing, pictureData } from "../garage/drawing.js";
import { classicModel, classicTitles, modelCredit, modelFor } from "../garage/models.js";
import { mountShowroom, showroomHtml } from "../garage/showroom.js";
import { fullName, standardScheme } from "../garage/ui.js";
import { garageNav } from "../garage/ui.js";

const mm = (n) => `${n.toLocaleString("en-GB")} mm`;
const out = (url, label) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>`;
const wikiUrl = (title) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;

const thumb = (id) => { const s = shapeOf(id); return `<svg viewBox="-1450 -1330 6000 1400" aria-hidden="true">${sideArt(id)}</svg><b>${findEra(id).from}</b><span>${esc(s ? findEra(id).name : "")}</span>`; };

export async function renderBlueprint(app, { id, latest, isCurrent }) {
  const era = id ? findEra(id) : ERAS[ERAS.length - 1];
  if (!era) throw new Error("404");
  const [history, list] = await Promise.all([load("history/index.json").catch(() => null), import("../blueprint/carlist.js").then((m) => m.CAR_LIST)]);
  const sketch = era.id === "2026" ? await loadDrawing({ season: 2026, id: "" }) : null;
  if (!isCurrent()) return;
  const shape = shapeOf(era.id);
  const blank = { ...shape, car: { season: 2026, id: "" } }; const fine = (view) => drawingArt(sketch, blank, view);
  const at = ERAS.indexOf(era); const prev = ERAS[at - 1]; const next = ERAS[at + 1];
  const seasons = seasonsOf(era, latest);
  const regSeason = era.id === "2026" ? 2026 : 2025;
  const champion = Object.fromEntries((history?.seasons || []).map((s) => [s.season, s.champion]));
  const stats = [["Seasons", yearsOf(era)], ["Engine", era.stats.engine], ["Minimum weight", era.stats.weight || "See the FIA rules"], ["Wheelbase drawn", mm(shape.wheelbase)]].filter(([, v]) => v !== "See the FIA rules");
  const srcs = [...new Set(["history", ...era.rules.map((r) => r.src).filter(Boolean)])];
  const regOf = (r) => r.reg && REGS.find((x) => x.id === r.reg);

  app.innerHTML = `
    <svg width="0" height="0" style="position:absolute" aria-hidden="true">${DEFS}</svg>
    ${garageNav("eras")}
    <div class="era-strip" id="era-strip" role="navigation" aria-label="Rule eras">${ERAS.map((e) => `<a href="#/blueprint/${e.id}" class="era-chip ${e === era ? "active" : ""}" ${e === era ? 'aria-current="page"' : ""} title="${esc(e.name)}">${thumb(e.id)}</a>`).join("")}</div>
    <div class="era-head"><div class="eyebrow">${era.to ? `Rules of ${yearsOf(era)}` : `Rules from ${era.from}`}</div><h1>${esc(era.name)}</h1><p>${esc(era.line)}</p></div>

    <section class="sheet" aria-label="Blueprint">
      <div class="sheet-bar">
        <label>Compare size with <select id="ghost"><option value="">nothing</option>${ERAS.filter((e) => e !== era).map((e) => `<option value="${e.id}">${yearsOf(e)}: ${esc(e.name)}</option>`).join("")}</select></label>
        <button class="btn" id="bp-save">Download</button>
      </div>
      <div class="stage" id="stage"><svg id="side" role="img" aria-label="Side view of a typical ${yearsOf(era)} car"></svg><div id="pins"></div><button class="btn stage-back" id="stage-back" hidden>Whole car</button></div>
      <div class="rule-now" id="rule-now" aria-live="polite"></div>
      <div class="sheet-views">
        <figure><svg viewBox="-1450 -1130 ${SPAN} 2260" role="img" aria-label="From above">${sketch ? fine("top") : topArt(era.id)}</svg><figcaption>From above</figcaption></figure>
        <figure><svg viewBox="-1130 -1400 2260 1630" role="img" aria-label="From the front">${sketch ? fine("front") : frontArt(era.id)}
          <g class="dim"><path d="M${-shape.width / 2} 40V130M${shape.width / 2} 40V130M${-shape.width / 2} 100H${shape.width / 2}"/></g></svg><figcaption>From the front · ${mm(shape.width)} wide</figcaption></figure>
      </div>
      <dl class="sheet-stats">${stats.map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <p class="sheet-note">${sketch ? `${modelCredit(sketch, "Lines traced from a fan-made 3D model").replace(/ and repainted.*$/, ".")} It isn't a team drawing.` : `Drawn to scale by eye, following ${esc(shape.after)}. It isn't a team drawing, and the parts inside are placed roughly.`}</p>
    </section>

    <div id="era-3d"></div>
    <h2 class="era-h">The rules</h2>
    <div class="rule-grid" id="rules">${era.rules.map((r, i) => {
    const reg = regOf(r); const src = SOURCES[r.src || "history"];
    return `<article class="rule-card" data-i="${i}"><button class="rule-pick" aria-label="Show ${esc(r.title)} on the car"><span class="pin-n">${i + 1}</span><span><small>${esc(r.title)}</small><b>${esc(r.value)}</b></span></button><p>${esc(r.text)}</p>
      <p class="reg-src">${reg ? `<a href="#/rules/${regSeason}/${reg.topic}">Full ${regSeason} rule with the FIA article</a>` : out(...src.slice().reverse())}</p></article>`;
  }).join("")}</div>
    ${regSeason === 2026 || era.to === 2025 ? `<p style="margin-top:12px"><a class="btn" href="#/rules/${regSeason}">All ${regSeason} rules, from points to penalties</a></p>` : ""}

    <h2 class="era-h">Cars built to these rules</h2>
    <div class="champ-grid" id="champs"></div>
    <div class="panel" id="all-cars" style="margin-top:16px"></div>

    <div class="controls" style="justify-content:space-between;margin-top:20px">${prev ? `<a class="btn" href="#/blueprint/${prev.id}">← ${esc(prev.name)}</a>` : "<span></span>"}${next ? `<a class="btn" href="#/blueprint/${next.id}">${esc(next.name)} →</a>` : ""}</div>
    <p class="note">Sources: ${srcs.map((k) => out(SOURCES[k][1], SOURCES[k][0])).join(" · ")}. Car facts and photos come from Wikipedia and Wikimedia Commons.</p>
    <dialog class="car-dialog" id="car-dialog"></dialog>`;

  const $ = (q) => app.querySelector(q);
  const strip = $("#era-strip"); const chip = strip.querySelector(".active");
  strip.scrollLeft = chip.offsetLeft - (strip.clientWidth - chip.offsetWidth) / 2;

  drawStage($, era, shape, sketch && fine("side"));
  eraShowroom($, era, isCurrent);
  const cars = garageCars(era, list, seasons);
  renderChampions($, { era, cars, seasons, champion, isCurrent });
  renderAllCars($, { era, cars, seasons });

  $("#bp-save").addEventListener("click", async () => {
    let art = null;
    if (sketch) { try { const href = await pictureData(sketch); const draw = (v) => drawingArt(sketch, blank, v, { href: href[v] }); art = { side: draw("side"), top: draw("top"), front: draw("front"), credit: `From the 3D model "${sketch.title}" by ${sketch.artist}, ${sketch.license}, changed` }; } catch { /* our own drawing will do */ } }
    const url = URL.createObjectURL(new Blob([poster(era, art)], { type: "image/svg+xml" }));
    const a = document.createElement("a"); a.href = url; a.download = `f1-blueprint-${era.from}.svg`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });
}

// ------------------------------------------------------------------ the drawing

/** Real cars of the era in 3D, where we have models: the 2026 grid and the cars of 2010. */
function eraShowroom($, era, isCurrent) {
  const list = era.id === "2026" ? carsOf(2026).map((c) => ({ name: fullName(c), href: `#/garage/car/2026/${c.id}`, what: { car: c, scheme: standardScheme(c) }, model: modelFor(c) }))
    : era.from <= 2010 && era.to >= 2010 ? classicTitles.map((t) => ({ name: t, href: classicHref({ title: t }), what: { model: classicModel(t) }, model: classicModel(t) })).sort((a, b) => a.name.localeCompare(b.name)) : [];
  const box = $("#era-3d"); if (!list.length) return; let turn = 0;
  box.innerHTML = `<h2 class="era-h">${era.id === "2026" ? "The 2026 cars in 3D" : "The cars of 2010 in 3D"}</h2><div class="chips g-filter" role="group" aria-label="Car">${list.map((c, i) => `<button class="chip" data-car3d="${i}">${esc(c.name)}</button>`).join("")}</div><div id="room"></div><p><a class="btn" id="room-link"></a></p>`;
  const show = (i) => { const c = list[i]; const mine = turn += 1; box.querySelectorAll("[data-car3d]").forEach((b, k) => { b.classList.toggle("on", k === i); b.setAttribute("aria-pressed", String(k === i)); }); box.querySelector("#room").innerHTML = showroomHtml({ title: c.name, tag: "Drag to turn it, pinch to zoom", model: c.model }); const a = box.querySelector("#room-link"); a.href = c.href; a.textContent = `Everything about the ${c.name}`; mountShowroom(box.querySelector("#room"), { ...c.what, isCurrent: () => isCurrent() && mine === turn }); };
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-car3d]"); if (b) show(Number(b.dataset.car3d)); });
  show(era.id === "2026" ? 0 : list.findIndex((c) => c.name === "Red Bull RB6"));
}

function drawStage($, era, shape, fine) {
  const stage = $("#stage"); const svg = $("#side"); const pins = $("#pins"); const now = $("#rule-now"); const rules = era.rules;
  let picked = 0; let zoomed = false; let ghost = ""; let view = null; let frame = 0;
  const small = () => stage.clientWidth < 640;

  const apply = (v) => { view = v; svg.setAttribute("viewBox", v.map((n) => Math.round(n * 10) / 10).join(" ")); };
  const glide = (to) => {
    cancelAnimationFrame(frame);
    if (!view || matchMedia("(prefers-reduced-motion: reduce)").matches) { apply(to); return; }
    const from = view; const start = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - start) / 380); const e = 1 - (1 - p) ** 3;
      apply(from.map((n, i) => n + (to[i] - n) * e));
      if (p < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
  };

  const draw = (move = false) => {
    const w = stage.clientWidth; if (!w) return;
    const f = sideFrame(era.id, w); const k = f.k;
    const spots = placePins(rules, f, w);
    stage.style.height = `${f.height}px`;
    svg.innerHTML = `<line x1="${f.box[0] - 4000}" x2="${f.box[0] + 12000}" y1="0" y2="0" class="ground"/>${fine || sideArt(era.id)}${ghost ? sideArt(ghost, { ghost: true }) : ""}
      <g class="dim"><path d="M0 30V${24 * k}M${shape.wheelbase} 30V${24 * k}M0 ${18 * k}H${shape.wheelbase}"/></g>
      <g class="leads">${spots.map((s, i) => `<g class="${i === picked ? "on" : ""}"><line x1="${s.mx}" y1="${s.my}" x2="${rules[i].at[0]}" y2="${-rules[i].at[1]}"/><circle cx="${rules[i].at[0]}" cy="${-rules[i].at[1]}" r="${(i === picked ? 6 : 3.5) * k * (zoomed ? 0.55 : 1)}"/></g>`).join("")}</g>`;
    pins.innerHTML = `${spots.map((s, i) => `<button class="pin ${i === picked ? "on" : ""}" data-i="${i}" style="left:${s.x}px;top:${s.y}px" aria-label="Rule ${i + 1}: ${esc(rules[i].title)}" aria-pressed="${i === picked}">${i + 1}</button>`).join("")}
      <span class="stage-dim" style="left:${(shape.wheelbase / 2 - f.box[0]) / k}px;top:${f.ground + 18}px">${mm(shape.wheelbase)}</span>`;
    stage.classList.toggle("zoomed", zoomed); $("#stage-back").hidden = !zoomed;
    svg.querySelectorAll("[data-part]").forEach((g) => g.classList.toggle("on", g.dataset.part === rules[picked].part));
    document.querySelectorAll(".sheet-views [data-part]").forEach((g) => g.classList.toggle("on", g.dataset.part === rules[picked].part));
    const to = zoomed ? zoomFrame(f, rules[picked].at) : f.box;
    if (move) glide(to); else { cancelAnimationFrame(frame); apply(to); }
  };

  const pick = (i, { zoom = small() } = {}) => {
    picked = (i + rules.length) % rules.length; zoomed = zoom;
    const r = rules[picked];
    now.innerHTML = `<button class="step" data-d="-1" aria-label="Previous rule">‹</button><div><small><span class="pin-n">${picked + 1}</span> ${esc(r.title)}</small><b>${esc(r.value)}</b><p>${esc(r.text)}</p></div><button class="step" data-d="1" aria-label="Next rule">›</button>`;
    document.querySelectorAll(".rule-card").forEach((c) => c.classList.toggle("on", Number(c.dataset.i) === picked));
    draw(true);
  };

  pins.addEventListener("click", (e) => { const b = e.target.closest(".pin"); if (b) { pick(Number(b.dataset.i)); if (!zoomed) pins.querySelector(`[data-i="${picked}"]`)?.focus({ preventScroll: true }); } });
  now.addEventListener("click", (e) => { const b = e.target.closest(".step"); if (b) { const d = b.dataset.d; pick(picked + Number(d)); now.querySelector(`[data-d="${d}"]`).focus({ preventScroll: true }); } });
  $("#stage-back").addEventListener("click", () => { zoomed = false; draw(true); });
  $("#ghost").addEventListener("change", (e) => { ghost = e.target.value; zoomed = false; draw(true); });
  $("#rules").addEventListener("click", (e) => {
    const card = e.target.closest(".rule-pick")?.closest(".rule-card"); if (!card) return;
    pick(Number(card.dataset.i));
    $(".sheet").scrollIntoView({ behavior: "smooth", block: "start" });
  });
  pick(0, { zoom: false });
  let width = stage.clientWidth;
  const observer = new ResizeObserver(() => { if (stage.clientWidth !== width) { width = stage.clientWidth; draw(); } });
  observer.observe(stage);
  cleanup.push(() => { observer.disconnect(); cancelAnimationFrame(frame); });
}

// ------------------------------------------------------------------ the cars

/** Every car of the era: from the Wikipedia list, plus our own pages for 2025 and 2026. */
function garageCars(era, list, seasons) {
  const ours = seasons.flatMap((y) => carsOf(y)).map((c) => ({ title: "", name: `${carName(c)} ${c.chassis}`, engine: c.engine.name, years: [c.season], href: `#/garage/car/${c.season}/${c.id}`, car: c }));
  const covered = new Set(ours.flatMap((c) => c.years));
  const wiki = list.map((c) => ({ ...c, name: c.title.replace(/ \(.*\)$/, ""), years: c.years.filter((y) => seasons.includes(y) && !covered.has(y)) })).filter((c) => c.years.length);
  return [...wiki, ...ours].sort((a, b) => a.years[0] - b.years[0] || a.name.localeCompare(b.name));
}

const spanOf = (years) => years.reduce((runs, y) => { const last = runs[runs.length - 1]; if (last && last[1] === y - 1) last[1] = y; else runs.push([y, y]); return runs; }, []).map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(", ");

function renderChampions($, { era, cars, seasons, champion, isCurrent }) {
  // One card per car, with every title it took in this era.
  const found = new Map();
  for (const y of seasons) {
    const title = CHAMPION_CARS[y]; if (!title) continue;
    const ours = y >= 2025 && cars.find((c) => c.car?.season === y && title.endsWith(c.car.chassis));
    const key = ours ? ours.href : title;
    if (!found.has(key)) found.set(key, { title, ours, years: [] });
    found.get(key).years.push(y);
  }
  let cards = [...found.values()];
  const all = era.id === "2026"; // no finished era to look back on yet: show the whole grid instead
  if (all) cards = cars.map((c) => ({ title: c.name, ours: c, years: c.years }));
  const box = $("#champs");
  box.innerHTML = cards.map((c, i) => {
    const photo = c.ours && photoFor(c.ours.car);
    const inner = `<span class="champ-pic">${photo ? `<img src="${photoUrl(photo, 500)}" alt="" loading="lazy" style="object-position:${photo.focus || "50% 60%"}">` : ""}</span>
      <span class="champ-body">${all ? `<small>${esc(c.ours.engine)}</small>` : `<small>${c.years.map((y) => `${y} champion${champion[y] ? `: ${esc(champion[y])}` : ""}${CHAMPION_VERSIONS[y] ? ` (${CHAMPION_VERSIONS[y]})` : ""}`).join("<br>")}</small>`}<b>${esc(c.title)}</b></span>`;
    return `<div class="champ">${c.ours ? `<a href="${c.ours.href}">${inner}</a>` : `<button data-car="${esc(c.title)}">${inner}</button>`}<span class="champ-credit" data-c="${i}">${photo ? `Photo: ${out(photo.page, photo.artist)}, ${esc(photo.license)}` : ""}</span></div>`;
  }).join("");
  box.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => img.remove()));
  const want = cards.filter((c) => !c.ours).map((c) => c.title);
  if (want.length) {
    wikiPhotos(want, 500).then((photos) => {
      if (!isCurrent()) return;
      cards.forEach((c, i) => {
        const p = !c.ours && photos[c.title]; if (!p) return;
        const card = box.children[i];
        const img = new Image(); img.alt = ""; img.src = p.url; img.onerror = () => { img.remove(); card.querySelector(".champ-credit").textContent = ""; };
        card.querySelector(".champ-pic").append(img);
        card.querySelector(".champ-credit").innerHTML = photoCredit(p).replace(", via Wikimedia Commons", "");
      });
    });
  }
  const open = (e) => { const b = e.target.closest("[data-car]"); if (b) openCar($, cars.find((c) => c.title === b.dataset.car) || { title: b.dataset.car, name: b.dataset.car, years: [] }, isCurrent); };
  box.addEventListener("click", open);
  $("#all-cars").addEventListener("click", open);
}

function renderAllCars($, { era, cars, seasons }) {
  const box = $("#all-cars"); const many = seasons.length > 1;
  box.innerHTML = `<h2>All ${cars.length} cars, ${yearsOf(era)}</h2>
    <div class="car-find"><input type="search" class="search" id="car-q" placeholder="Search by team, car or engine" aria-label="Search the cars" autocomplete="off">${many ? `<select id="car-y" aria-label="Season"><option value="">Every season</option>${seasons.map((y) => `<option>${y}</option>`).join("")}</select>` : ""}</div>
    <div class="car-rows" id="car-rows"></div>
    <p class="note">${era.id === "2026" ? "Tap a car for its photos, liveries and engine." : "These are the cars with their own Wikipedia page, so a few rare ones are missing. Wins are as Wikipedia counts them, over the car's whole life."}</p>`;
  const rows = box.querySelector("#car-rows"); let more = false; const FIRST = 24;
  const draw = () => {
    const words = plain(box.querySelector("#car-q").value).split(/\s+/).filter(Boolean); const y = Number(box.querySelector("#car-y")?.value || 0);
    const hits = cars.filter((c) => (!y || c.years.includes(y)) && words.every((w) => plain(`${c.name} ${c.engine || ""} ${c.team || ""}`).includes(w)));
    const shown = more ? hits : hits.slice(0, FIRST);
    rows.innerHTML = shown.map((c) => {
      const inner = `<b>${esc(c.name)}</b><small>${esc([spanOf(c.years), c.engine].filter(Boolean).join(" · "))}</small>${c.wins ? `<em>${c.wins} ${c.wins === 1 ? "win" : "wins"}</em>` : ""}`;
      return c.href ? `<a href="${c.href}">${inner}</a>` : `<button data-car="${esc(c.title)}">${inner}</button>`;
    }).join("") + (hits.length > shown.length ? `<button class="btn car-more" id="car-more">Show all ${hits.length}</button>` : "") || '<div class="empty">No car matches.</div>';
  };
  box.addEventListener("input", () => { draw(); });
  box.addEventListener("click", (e) => { if (e.target.id === "car-more") { more = true; draw(); } });
  draw();
}

function openCar($, car, isCurrent) {
  const box = $("#car-dialog");
  const facts = [["Raced", spanOf(car.years)], ["Engine", car.engine], ["Designed by", car.designer], ["Wheelbase", car.wheelbase && mm(car.wheelbase)], ["Wins", car.wins], ["Pole positions", car.poles]].filter(([, v]) => v || v === 0);
  const show = (profile) => {
    const p = profile?.photo;
    box.innerHTML = `<button class="car-close" aria-label="Close">×</button>
      ${p ? `<figure><img src="${esc(p.url)}" alt="${esc(car.name)}"><figcaption>${photoCredit(p)}</figcaption></figure>` : ""}
      <h2>${esc(car.name)}</h2><dl class="car-facts">${facts.map(([l, v]) => `<div><dt>${l}</dt><dd>${esc(String(v))}</dd></div>`).join("")}</dl>
      ${profile === undefined ? '<p class="muted">Loading…</p>' : (profile?.extract || "").split("\n\n").slice(0, 2).map((t) => `<p>${esc(t)}</p>`).join("")}
      <div class="controls"><a class="btn" href="${classicHref(car)}">Open its page</a>${out(wikiUrl(car.title), "Read more on Wikipedia")}</div>`;
    box.querySelector("img")?.addEventListener("error", (e) => e.target.closest("figure").remove());
    box.querySelector(".car-close").addEventListener("click", () => box.close());
  };
  show(undefined);
  box.onclick = (e) => { if (e.target === box) box.close(); };
  box.showModal();
  wikiProfile(car.title).then((profile) => { if (isCurrent() && box.open) show(profile); });
}
