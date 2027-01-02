// The Car Encyclopedia: the list of cars, and the page of each one.
import { load, num } from "../../data.js";
import { SOURCES, carSeasons, carsOf, findCar } from "../../cars/cardata.js";
import { NO_FILTERS, filterCars, isFiltered, matchingLiveries } from "../../cars/catalog.js";
import { TYPES, liveriesOf, roundsWorn } from "../../cars/liverymeta.js";
import { photoFor } from "../../cars/photos.js";
import { eraOf } from "../../blueprint/eras.js";
import { mountBlueprint, ownLines } from "../../garage/blueprintview.js";
import { COMPONENTS, REASONS, component } from "../../garage/components.js";
import { mountEngine, powerSplit } from "../../garage/engineview.js";
import { modelFor } from "../../garage/models.js";
import { HELMET_NOTE } from "../../garage/ui.js";
import { mountShowroom, showroomHtml } from "../../garage/showroom.js";
import { completeness, specSheet } from "../../garage/specs.js";
import { countBy, galleryOf, loadPhotos, loadUpdates, phases, updatesOf } from "../../garage/store.js";
import { namesOf, record } from "../../garage/record.js";
import { bar, carCard, carHref, carName, credit, dropBrokenPhotos, esc, fullName, garageNav, liveryPhoto, onVoice, out, photoImg, schemeFor, shortGp, sourceLinks, standardScheme, swatch, trust, trustLegend, voice, voiceToggle } from "../../garage/ui.js";

const seasonData = (year) => load(`${year}/season.json`).catch(() => null);
const driversIn = (data, car) => Object.values(data?.drivers || {}).filter((d) => d.team === car.team);

// ------------------------------------------------------------------ all cars

// Kept while the site is open, so coming back from a car shows the same list.
let filters = { ...NO_FILTERS };

export async function renderEncyclopedia(app, { season, isCurrent }) {
  const all = season === "all"; const years = all ? carSeasons : [season];
  const data = Object.fromEntries(await Promise.all(carSeasons.map(async (y) => [y, await seasonData(y)])));
  if (!isCurrent()) return;
  const place = (c) => data[c.season]?.team_standings.find((t) => t.team_name === c.team)?.standing_position || 99;
  const drivers = (c) => driversIn(data[c.season], c).map((d) => d.name);
  const cars = years.flatMap(carsOf).sort((a, b) => b.season - a.season || place(a) - place(b));
  const others = all ? [] : carSeasons.filter((y) => y !== season).flatMap(carsOf);
  const makers = [...new Set(cars.map((c) => c.engine.maker))].sort(); if (!makers.includes(filters.engine)) filters.engine = "";
  const select = (key, label, options) => `<label class="cf"><span>${label}</span><select data-f="${key}">${options.map(([v, l]) => `<option value="${esc(v)}"${v === filters[key] ? " selected" : ""}>${esc(l)}</option>`).join("")}</select></label>`;
  app.innerHTML = `${garageNav("cars", [["Cars"]])}
    <div class="g-title"><div><h1>Car Encyclopedia</h1><p>Every ${all ? "2025 and 2026" : season} car, with its engine, technical sheet, liveries and upgrades.</p></div>
      <div class="toggle">${[...carSeasons, "all"].map((y) => `<a href="#/garage/cars/${y}" class="${y === season ? "active" : ""}">${y === "all" ? "Both" : y}</a>`).join("")}</div></div>
    <div class="panel car-filters" id="car-filters" role="search">
      <label class="cf cf-search"><span>Search</span><input type="search" class="search" data-f="query" value="${esc(filters.query)}" placeholder="Team, driver, car, engine, livery or race" autocomplete="off"></label>
      ${select("engine", "Engine maker", [["", "Any"], ...makers.map((m) => [m, m])])}
      ${select("front", "Front suspension", [["", "Any"], ["push", "Push-rod"], ["pull", "Pull-rod"], ["unknown", "Not published"]])}
      ${select("livery", "Special liveries", [["", "Any"], ["yes", "Has some"], ["no", "Has none"]])}
      ${select("data", "Technical sheet", [["", "Any"], ["full", "Most rows published"], ["gaps", "Many gaps"]])}
      <div class="cf-foot"><span class="muted" id="car-count" aria-live="polite"></span><button class="btn" id="car-clear" hidden>Clear filters</button></div></div>
    <div class="team-grid" id="car-cards" style="margin-top:16px"></div>
    <div class="panel" style="margin-top:20px"><h2>Looking for an older car?</h2><p style="margin:0 0 10px">The collection has about 750 cars back to 1950, with every champion.</p><a class="btn" href="#/garage/history">Cars since 1950</a></div>`;
  const $ = (q) => app.querySelector(q);
  // "Full" here means the team or a report filled most of the sheet, not just the rules.
  const rich = (c) => { const n = completeness(c); return n.known / n.total >= 0.75; };
  const run = (list) => filterCars(list, { ...filters, data: "" }, drivers).filter((c) => !filters.data || (filters.data === "full") === rich(c));
  const draw = () => {
    const shown = run(cars); const more = isFiltered(filters) ? run(others).length : 0;
    $("#car-count").innerHTML = `${shown.length} of ${cars.length} cars${more ? ` · <a href="#/garage/cars/all">${more} more in ${others[0].season}</a>` : ""}`;
    $("#car-clear").hidden = !isFiltered(filters);
    $("#car-cards").innerHTML = shown.map((c) => {
      const n = completeness(c); const hits = matchingLiveries(c, filters.query, drivers(c));
      return carCard(c, { extra: `<div class="pc-stats"><span>${place(c) < 99 ? `<b>P${place(c)}</b> in ${c.season}` : ""}</span><span><b>${c.specials.length}</b> special ${c.specials.length === 1 ? "livery" : "liveries"}</span></div>${hits.length ? `<div class="car-hit">${hits.map((x) => `${esc(x.title)} (${esc(x.gp)})`).join(", ")}</div>` : ""}<div class="g-fill">${bar(n.known, n.total)}<span>${n.known} of ${n.total} facts known</span></div>` });
    }).join("") || '<div class="empty" style="grid-column:1/-1">No car matches. Try fewer words or clear the filters.</div>';
    dropBrokenPhotos($("#car-cards"));
  };
  $("#car-filters").addEventListener("input", (e) => { const k = e.target.dataset.f; if (k) { filters[k] = e.target.value; draw(); } });
  $("#car-clear").addEventListener("click", () => { filters = { ...NO_FILTERS }; app.querySelectorAll("[data-f]").forEach((x) => { x.value = ""; }); draw(); $("[data-f=query]").focus(); });
  draw();
}

// ------------------------------------------------------------------ one car

const TABS = [["overview", "Overview"], ["specs", "Technical sheet"], ["engine", "Power unit"], ["blueprint", "Blueprint"], ["liveries", "Liveries"], ["evolution", "Evolution"], ["results", "Results"], ["gallery", "Gallery"], ["sources", "Sources"]];

export async function renderCarPage(app, { car, tab, extra, calendarOf, isCurrent }) {
  if (!TABS.some(([k]) => k === tab)) throw new Error("404");
  const [data, gallery, all] = await Promise.all([seasonData(car.season), loadPhotos(), loadUpdates(car.season).catch(() => [])]);
  if (!isCurrent()) return;
  const calendar = calendarOf(car.season); const names = namesOf(calendar); const mine = updatesOf(all, car); const s0 = standardScheme(car);
  const standing = data?.team_standings.find((t) => t.team_name === car.team); const drivers = driversIn(data, car);
  const peers = carsOf(car.season); const at = peers.indexOf(car); const next = peers[(at + 1) % peers.length]; const prev = peers[(at - 1 + peers.length) % peers.length];
  const twin = carSeasons.filter((y) => y !== car.season).map((y) => findCar(y, car.id) || (car.id === "audi" ? findCar(y, "sauber") : car.id === "sauber" ? findCar(y, "audi") : null)).filter(Boolean);
  const photo = photoFor(car);
  app.innerHTML = `${garageNav("cars", [[String(car.season), `#/garage/cars/${car.season}`], [fullName(car)]])}
    <section class="hero g-car-hero${photo ? " has-photo" : ""}" style="--c1:${s0.base};--c2:${s0.second};--stripe:linear-gradient(90deg,${s0.base},${s0.second},${s0.accent})">
      ${photo ? photoImg(photo, 1280, "g-hero-photo") : ""}<div class="hero-content"><div class="eyebrow">${car.season} · ${esc(carName(car))}</div><h1>${esc(car.chassis)}</h1>
      <p>${esc(car.engine.name)}${drivers.length ? ` · ${drivers.map((d) => `<a href="#/drivers/${car.season}/${d.code}">${esc(d.name)}</a>`).join(", ")}` : ""}</p>
      <div class="controls">${twin.map((t) => `<a class="btn" href="${carHref(t, tab)}">${t.season}: ${esc(t.chassis)}</a>`).join("")}<a class="btn" href="#/garage/compare/${car.season}-${car.id}${twin[0] ? `/${twin[0].season}-${twin[0].id}` : ""}">Compare</a></div></div></section>
    ${photo ? `<p class="credit g-hero-credit">${credit(photo)}</p>` : ""}
    <nav class="g-tabs" aria-label="${esc(car.chassis)}">${TABS.map(([k, l]) => `<a href="${carHref(car, k === "overview" ? "" : k)}" class="${k === tab ? "active" : ""}"${k === tab ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
    <div id="tab"></div>
    <div class="controls g-next"><a class="btn" href="${carHref(prev, tab)}">← ${esc(fullName(prev))}</a><a class="btn" href="${carHref(next, tab)}">${esc(fullName(next))} →</a></div>`;
  const strip = app.querySelector(".g-tabs"); const on = strip.querySelector(".active"); strip.scrollLeft = on.offsetLeft - 60;
  dropBrokenPhotos(app.querySelector(".g-car-hero"));
  const box = app.querySelector("#tab");
  ({ overview, specs, engine, blueprint, liveries, evolution, results, gallery: photos, sources })[tab](box, { car, data, gallery, mine, all, calendar, names, standing, drivers, extra, isCurrent });
}

async function helmets(box, car, drivers, isCurrent) {
  if (!drivers.length) return; const mod = await import("../../garage/helmetview.js").catch(() => null); if (!mod || !isCurrent()) return;
  box.querySelectorAll("[data-helmet]").forEach((el) => { const d = drivers[Number(el.dataset.helmet)]; mod.whenNear(el, () => mod.mountHelmet(el, { scheme: standardScheme(car), number: d.number, name: d.name })); });
}

function overview(box, { car, mine, names, standing, gallery, drivers, isCurrent }) {
  const n = completeness(car); const special = liveriesOf(car).slice(1); const parts = Object.entries(countBy(mine, "part")).sort((a, b) => b[1] - a[1]).slice(0, 5); const first = mine.filter((u) => u.round > 1); const top = Object.entries(countBy(first, "round")).sort((a, b) => b[1] - a[1])[0];
  const key = specSheet(car).flatMap((g) => g.rows); const row = (k) => key.find((r) => r.key === k);
  const stat = (l, v) => `<div class="stat"><div class="label">${l}</div><div class="value">${v}</div></div>`;
  box.innerHTML = `${showroomHtml({ title: `${car.season} ${fullName(car)}`, tag: "Drag to turn it, pinch to zoom", model: modelFor(car) })}
    ${drivers.length ? `<div class="g-helmets">${drivers.map((d, i) => `<a class="g-helmet" href="#/drivers/${car.season}/${d.code}" style="--c:${standardScheme(car).base}"><span class="g-helmet-stage" data-helmet="${i}"></span><span><b>${esc(d.name)}</b><small>${d.number ? `Number ${esc(String(d.number))}` : esc(d.code || "")}</small></span></a>`).join("")}</div><p class="credit" style="max-width:none">${HELMET_NOTE}</p>` : ""}
    ${standing ? `<div class="grid cols-4 stats-2">${stat("Championship", `P${standing.standing_position}`)}${stat("Points", num(standing.total_points))}${stat("Wins", standing.wins)}${stat("Podiums", standing.podiums)}</div>` : ""}
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>At a glance</h2><dl class="g-dl">${["model", "maker", "front", "rear", "gearbox", "calipers", "wheelbase", "weight", "fuel"].map(row).map((r) => `<div><dt>${r.label === "Front" || r.label === "Rear" ? `${r.label} suspension` : r.label === "Calipers" ? "Brake calipers" : r.label === "Model" ? "Power unit" : esc(r.label)}</dt><dd>${r.value ? `${esc(r.value)} ${trust(r.status)}` : trust("unknown")}</dd></div>`).join("")}</dl>
        <div class="g-fill">${bar(n.known, n.total)}<span>${n.known} of ${n.total} facts known, ${n.own} of them about this car alone</span></div><a class="btn" href="${carHref(car, "specs")}">Full technical sheet</a></div>
      <div class="panel"><h2>The story</h2><p>${esc(car.look)}${car.when ? ` <span class="muted">${esc(car.when)}.</span>` : ""}</p><ul class="facts">${car.notes.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>
        ${top ? `<h3 class="g-sub">Biggest package</h3><p>${top[1]} changes at the <a href="${carHref(car, "evolution")}">${esc(names[top[0]])}</a>, out of ${mine.length} declared over the season.</p>` : ""}</div></div>
    <div class="g-three">
      <a class="g-tile" href="${carHref(car, "blueprint")}"><b>Blueprint</b><span>${esc(ownLines(car)[0])}</span><em>Take it apart</em></a>
      <a class="g-tile" href="${carHref(car, "liveries")}"><b>${special.length ? `${special.length} more ${special.length === 1 ? "livery" : "liveries"}` : "One livery all season"}</b><span>${special.slice(-3).map((l) => esc(l.title)).join(", ") || "We found no special edition"}</span><em>See the paint</em></a>
      <a class="g-tile" href="${carHref(car, "evolution")}"><b>${mine.length} upgrades</b><span>${parts.length ? `Mostly the ${parts.slice(0, 2).map(([p]) => component(p)?.name.toLowerCase()).join(" and ")}` : "None declared"}</span><em>See what changed</em></a></div>
    ${galleryOf(gallery, car).length ? `<h2 class="g-h">Photos</h2><div class="g-rail">${galleryOf(gallery, car).filter((_, i, a) => i % Math.max(1, Math.floor(a.length / 6)) === 0).slice(0, 6).map((p) => `<a class="g-shot" href="${carHref(car, "gallery")}">${photoImg(p, 500, "", `${car.chassis} at the ${names[p.round]}`)}<b>${esc(shortGp(names[p.round]))}</b><span>${esc(p.artist)}, ${esc(p.license)}</span></a>`).join("")}</div>` : ""}`;
  dropBrokenPhotos(box);
  // The car comes first: setting up three 3D views at once makes a phone stutter.
  mountShowroom(box, { car, scheme: standardScheme(car), isCurrent }).then((v) => v?.ready).then(() => { if (isCurrent()) helmets(box, car, drivers, isCurrent); });
}

function specs(box, { car }) {
  const n = completeness(car); let only = false;
  box.innerHTML = `<div class="g-bar-row">${voiceToggle()}<label class="g-check"><input type="checkbox" id="only"> Only what is published about this car</label><span class="muted">${n.known} of ${n.total} known</span></div><div class="g-sheet-grid" id="spec"></div>
    <div class="panel" style="margin-top:16px"><h2>What the labels mean</h2>${trustLegend(["official", "reported", "rules", "unknown"])}</div>`;
  const draw = () => {
    box.querySelector("#spec").innerHTML = specSheet(car).map((g) => { const rows = g.rows.filter((r) => !only || r.status === "official" || r.status === "reported"); if (!rows.length) return "";
      return `<section class="panel"><h2>${g.name}</h2><dl class="g-dl">${rows.map((r) => `<div><dt>${esc(r.label)}${voice() === "fan" ? `<small>${esc(r.fan)}</small>` : ""}</dt><dd>${r.value ? esc(r.value) : ""} ${trust(r.status)}${voice() === "engineer" && r.url ? `<small>${out(r.url, r.source)}${r.date ? `, ${r.date}` : ""}</small>` : ""}</dd></div>`).join("")}</dl><a class="g-part-link" href="${carHref(car, "blueprint")}/${g.part}">See it on the car</a></section>`; }).join("");
  };
  onVoice(box, draw); box.querySelector("#only").addEventListener("change", (e) => { only = e.target.checked; draw(); }); draw();
}

function engine(box, { car }) {
  const same = carsOf(car.season).filter((c) => c !== car && c.engine.maker === car.engine.maker); const sheet = specSheet(car);
  box.innerHTML = `<div class="panel"><h2>${esc(car.engine.name)}</h2><p style="margin:0 0 12px">Built by ${esc(car.engine.maker)}. ${same.length ? `Also used by ${same.map((c) => `<a href="${carHref(c, "engine")}">${esc(carName(c))}</a>`).join(", ")}.` : `No other ${car.season} team uses it.`} Tap a box to see what it does.</p><div id="eng"></div></div>
    <div class="grid cols-2" style="margin-top:16px"><div class="panel"><h2>Where the power comes from</h2>${powerSplit(car.season)}<p class="note">An estimate from the ${car.season} rules, the same for every car. Teams don't publish their real output.</p>
      <h3 class="g-sub">The numbers</h3><dl class="g-dl">${["unit", "ice"].flatMap((id) => sheet.find((g) => g.id === id).rows).map((r) => `<div><dt>${esc(r.label)}</dt><dd>${r.value ? esc(r.value) : ""} ${trust(r.status)}</dd></div>`).join("")}</dl></div>
      <div class="panel"><h2>Hybrid, gearbox and fuel</h2><dl class="g-dl">${["hybrid", "transmission", "fuel"].flatMap((id) => sheet.find((g) => g.id === id).rows).map((r) => `<div><dt>${esc(r.label)}</dt><dd>${r.value ? esc(r.value) : ""} ${trust(r.status)}</dd></div>`).join("")}</dl><a class="btn" href="#/garage/engines">Every power unit</a></div></div>`;
  mountEngine(box.querySelector("#eng"), car);
}

function blueprint(box, { car, mine, calendar, extra, isCurrent }) {
  const looks = liveriesOf(car).filter((l) => l.type === "standard" || l.special?.scheme);
  box.innerHTML = `<div class="g-bar-row"><label class="cf-inline">Painted as <select id="paint">${looks.map((l, i) => `<option value="${i}">${esc(l.title)}</option>`).join("")}</select></label><a class="btn" href="#/blueprint/${eraOf(car.season).id}">Rules for this era</a></div><div id="bp"></div>`;
  const view = mountBlueprint(box.querySelector("#bp"), car, { updates: mine, calendar, isCurrent, part: extra });
  box.querySelector("#paint").addEventListener("change", (e) => { const l = looks[Number(e.target.value)]; view.setScheme(schemeFor(car, l.special), { original: l.type === "standard" }); });
}

function liveries(box, { car, gallery, names, calendar, extra, isCurrent }) {
  const list = liveriesOf(car); let picked = list.find((l) => l.title === extra) || list[0]; let viewer = null; const ran = (l) => roundsWorn(l, calendar.length);
  box.innerHTML = `<div id="room">${showroomHtml({ title: picked.title, tag: fullName(car), model: modelFor(car), note: '<span id="paint-note"></span>' })}</div>
    <div class="g-rail g-looks" id="list">${list.map((l, i) => { const p = liveryPhoto(l, gallery, names); return `<button class="livery-card" data-i="${i}">${p ? photoImg(p, 500, "livery-thumb") : '<span class="livery-thumb none">No free photo yet</span>'}${swatch(l.special && !l.special.scheme ? null : schemeFor(car, l.special))}<b>${esc(l.title)}</b><span class="muted">${esc(l.gp || l.when || "Most of the season")}</span></button>`; }).join("")}</div><div class="g-livery-top" id="look"></div>`;
  const draw = () => {
    const l = picked; const p = liveryPhoto(l, gallery, names); const i = list.indexOf(l); const s = schemeFor(car, l.special); const rounds = ran(l);
    box.querySelectorAll("[data-i]").forEach((b) => { const on = Number(b.dataset.i) === i; b.classList.toggle("active", on); b.setAttribute("aria-pressed", String(on)); });
    box.querySelector(".g-show-head b").textContent = l.title;
    box.querySelector("#look").innerHTML = `<figure class="livery-photo">${p ? `<a href="${p.page}" target="_blank" rel="noopener">${photoImg(p, 1280)}</a><figcaption>${esc(p.caption || "")}${p.weekend ? ". From that race weekend, so the livery may still differ" : ""}<span class="credit">${credit(p)}</span></figcaption>` : `<figcaption>We found no freely licensed photo of this livery. ${SOURCES[l.src] ? out(SOURCES[l.src][1], "See it at our source") : ""}</figcaption>`}</figure><div class="panel">
      <h2 style="margin-top:0">${esc(l.title)}</h2><p>${esc(l.text)}</p>
      <dl class="g-dl">${[["Type", TYPES[l.type][0]], ["Why", l.why], ["Looks back to", l.ref], ["Made with", l.partner], ["Special marks", l.marks], ["Ran at", rounds.length ? (rounds.length > 6 ? `${rounds.length} races, from ${shortGp(names[rounds[0]])} to ${shortGp(names[rounds.at(-1)])}` : rounds.map((r) => shortGp(names[r])).join(", ")) : l.gp || l.when]].filter(([, v]) => v).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <div class="controls">${l.type !== "standard" ? `<a class="btn" href="#/garage/liveries/compare/${encodeURIComponent(list[0].id)}/${encodeURIComponent(l.id)}">Compare with the season livery</a>` : ""}${SOURCES[l.src] ? `<span class="muted">Source: ${sourceLinks([l.src])}</span>` : ""}</div></div>`;
    box.querySelector("#paint-note").textContent = l.special && !l.special.scheme ? "Our sources don't describe the colours, so the 3D car keeps the season livery." : l.type === "standard" && modelFor(car)?.own && modelFor(car).textured ? "This is the model's own paint." : l.type === "standard" && modelFor(car) ? "Painted by F1iQ from the main colours, with sponsor names in plain lettering instead of logos." : "Painted by F1iQ from the main colours, without logos or artwork.";
    dropBrokenPhotos(box.querySelector("#look")); viewer?.setScheme(s, { original: l.type === "standard" });
  };
  box.querySelector("#list").addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (!b) return; picked = list[Number(b.dataset.i)]; draw(); box.scrollIntoView({ behavior: "smooth", block: "start" }); });
  dropBrokenPhotos(box.querySelector("#list")); draw();
  mountShowroom(box.querySelector("#room"), { car, scheme: schemeFor(car, picked.special), original: picked.type === "standard", isCurrent }).then((v) => { viewer = v; });
}

function evolution(box, { car, mine, all, calendar, names, extra }) {
  let part = component(extra) ? extra : ""; const count = countBy(mine, "part"); const reasons = Object.entries(countBy(mine, "reasons")).sort((a, b) => b[1] - a[1]); const perRound = countBy(mine, "round"); const most = Math.max(1, ...Object.values(perRound));
  if (!mine.length) { box.innerHTML = '<div class="empty">We couldn\'t load this season\'s upgrades. Try again when you\'re online.</div>'; return; }
  box.innerHTML = `<div class="panel"><h2>${mine.length} upgrades in ${calendar.length} races</h2><div class="g-spark" role="img" aria-label="Upgrades at each race">${calendar.map((r) => `<a href="#g-r${r.round}" data-go="${r.round}" title="${esc(r.name)}: ${perRound[r.round] || 0}"><i style="height:${((perRound[r.round] || 0) / most) * 100}%"></i><small>${r.round}</small></a>`).join("")}</div>
      <p class="g-reasons">${reasons.map(([k, n]) => `<span class="why ${k}" title="${esc(REASONS[k][1])}">${REASONS[k][0]} ${n}</span>`).join("")}</p>
      <p class="note">From the forms teams must give the FIA before each race. Quotes are the team's own words, shortened. A new part doesn't prove the car got faster.</p></div>
    <div class="chips g-filter" role="group" aria-label="Part">${[["", `All parts ${mine.length}`], ...COMPONENTS.filter((c) => count[c.id]).map((c) => [c.id, `${c.name} ${count[c.id]}`])].map(([k, l]) => `<button class="chip" data-part="${k}">${l}</button>`).join("")}</div><div id="ends"></div><div id="line"></div>`;
  const draw = () => {
    box.querySelectorAll("[data-part]").forEach((b) => { b.classList.toggle("on", b.dataset.part === part); b.setAttribute("aria-pressed", String(b.dataset.part === part)); });
    const list = mine.filter((u) => !part || u.part === part); const [a, b] = [list[0], list.at(-1)];
    box.querySelector("#ends").innerHTML = part && list.length > 1 ? `<div class="panel g-ends"><h2>${component(part).name}: start and end of the season</h2><div class="g-vs"><div><small>${esc(names[a.round])}</small><p>${esc(a.change)}</p></div><div><small>${esc(names[b.round])}</small><p>${esc(b.change)}</p></div></div></div>` : "";
    box.querySelector("#line").innerHTML = phases(list, calendar.length).map((p) => `<section class="g-phase"><header><h2>${p.name}</h2><span>${p.text}</span></header>${[...new Set(p.items.map((u) => u.round))].map((r) => `<div class="g-round" id="g-r${r}"><ul>${p.items.filter((u) => u.round === r).map((u) => record(u, { list: all, names })).join("")}</ul></div>`).join("")}</section>`).join("");
  };
  box.addEventListener("click", (e) => { const b = e.target.closest("[data-part]"); if (b) { part = b.dataset.part; draw(); } const g = e.target.closest("[data-go]"); if (g) { e.preventDefault(); box.querySelector(`#g-r${g.dataset.go}`)?.scrollIntoView({ behavior: "smooth", block: "start" }); } });
  draw();
}

function results(box, { car, data, names, drivers, standing }) {
  if (!data || !standing) { box.innerHTML = '<div class="empty">We couldn\'t load the results. Try again when you\'re online.</div>'; return; }
  const rows = drivers.map((d) => ({ ...d, rounds: (data.driver_rounds[d.code] || []).filter((r) => r.team === car.team) })).filter((d) => d.rounds.length); const rounds = [...new Set(rows.flatMap((d) => d.rounds.map((r) => r.round)))].sort((a, b) => a - b);
  const cell = (r) => { if (!r) return '<td class="num muted">–</td>'; const f = r.finish; const text = r.result === "finished" && f ? f : /^\d+$/.test(r.classified) ? r.classified : r.classified || "–"; return `<td class="num"><span class="g-pos ${f === 1 ? "p1" : f <= 3 && f ? "p3" : r.points ? "pts" : ""}">${esc(String(text))}</span></td>`; };
  box.innerHTML = `<div class="grid cols-4 stats-2">${[["Championship", `P${standing.standing_position}`], ["Points", num(standing.total_points)], ["Wins", standing.wins], ["Podiums", standing.podiums], ["Didn't finish", standing.dnfs], ["Best grid slot", Math.min(...rows.flatMap((d) => d.rounds.map((r) => r.grid || 99))) || "–"]].map(([l, v]) => `<div class="stat"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("")}</div>
    <div class="panel" style="margin-top:16px"><h2>Race by race</h2><div class="table-wrap"><table><thead><tr><th>Race</th>${rows.map((d) => `<th class="num">${esc(d.code)} grid</th><th class="num">${esc(d.code)} finish</th>`).join("")}</tr></thead><tbody>${rounds.map((n) => `<tr><td><a href="#/race/${car.season}/${n}">${esc(shortGp(names[n]))}</a></td>${rows.map((d) => { const r = d.rounds.find((x) => x.round === n); return `<td class="num muted">${r?.grid || "–"}</td>${cell(r)}`; }).join("")}</tr>`).join("")}</tbody></table></div></div>`;
}

function photos(box, { car, gallery, names }) {
  const list = [...(photoFor(car) ? [{ ...photoFor(car), round: 0 }] : []), ...galleryOf(gallery, car).filter((p) => p.file !== photoFor(car)?.file)];
  box.innerHTML = list.length ? `<p class="muted">${list.length} freely licensed photos from Wikimedia Commons. Tap one to open it with its credit.</p><div class="g-gallery">${list.map((p) => `<figure><a href="${p.page}" target="_blank" rel="noopener">${photoImg(p, 500, "", `${car.chassis}, ${names[p.round] || "everyday look"}`)}</a><figcaption>${esc(p.round ? names[p.round] : p.caption)}<span class="credit">${credit(p).replace(", via Wikimedia Commons", "")}</span></figcaption></figure>`).join("")}</div>` : '<div class="empty">No freely licensed photo of this car yet.</div>';
  box.querySelectorAll("img").forEach((img) => img.addEventListener("error", () => img.closest("figure").remove(), { once: true }));
}

function sources(box, { car, mine, names }) {
  const used = new Map(); for (const r of specSheet(car).flatMap((g) => g.rows)) if (r.url) { const u = used.get(r.url) || { name: r.source, date: r.date, status: r.status, rows: [] }; u.rows.push(r.label); used.set(r.url, u); }
  const docs = [...new Map(mine.map((u) => [u.round, u])).values()];
  box.innerHTML = `<div class="panel"><h2>Technical sheet</h2><ul class="g-src">${[...used].map(([url, u]) => `<li>${out(url, u.name)} ${trust(u.status)}${u.date ? ` <span class="muted">${u.date}</span>` : ""}<span>${esc(u.rows.join(", "))}</span></li>`).join("")}</ul></div>
    <div class="panel"><h2>Car and liveries</h2><p>${sourceLinks([...new Set([...car.sources, ...liveriesOf(car).map((l) => l.src)])])}</p></div>
    <div class="panel"><h2>Upgrades: FIA documents</h2><p>${docs.map((u) => out(u.url.replace(/#.*/, ""), shortGp(names[u.round]))).join(" · ") || "None"}</p></div>
    <div class="panel"><h2>What the labels mean</h2>${trustLegend()}</div>`;
}
