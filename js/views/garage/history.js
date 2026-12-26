// The collection: every car since 1950 with a page of its own, and a profile for each.
import { load } from "../../data.js";
import { plain } from "../../cars/catalog.js";
import { CHAMPION_CARS, CHAMPION_VERSIONS } from "../../blueprint/champions.js";
import { eraOf, yearsOf } from "../../blueprint/eras.js";
import { DEFS, sideArt } from "../../blueprint/draw.js";
import { carSeasons, carsOf } from "../../cars/cardata.js";
import { photoFor, photoUrl } from "../../cars/photos.js";
import { wikiPhotos, wikiProfile, photoCredit } from "../../wiki.js";
import { classicModel, classicTitles } from "../../garage/models.js";
import { mountShowroom, showroomHtml } from "../../garage/showroom.js";
import { CLASSICS, classic, classicHref, cleanTitle, eraFor, family, makerFor, spanOf, titlesOf } from "../../garage/classics.js";
import { FRAMES } from "../../garage/carshape.js";
import { carHref, esc, garageNav, out, trust } from "../../garage/ui.js";

const DECADES = [1950, 1960, 1970, 1980, 1990, 2000, 2010, 2020];
/** The page we have for a champion: our own for 2025 on, else the collection's. */
const ours = (title, year) => (year >= carSeasons.at(-1) ? carsOf(year).find((c) => title.endsWith(c.chassis)) : null);
let search = "";

export async function renderCollection(app, { decade, isCurrent }) {
  const from = DECADES.includes(Number(decade)) ? Number(decade) : 0; const index = await load("history/index.json").catch(() => null); if (!isCurrent()) return;
  const winner = Object.fromEntries((index?.seasons || []).map((s) => [Number(s.season), s.champion?.name || s.champion || ""])); const inside = (y) => !from || (y >= from && y < from + 10);
  const champs = Object.entries(CHAMPION_CARS).map(([y, title]) => ({ year: Number(y), title })).filter((c) => inside(c.year)).reverse(); const list = CLASSICS.filter((c) => c.years.some(inside)); let shown = 24;
  app.innerHTML = `${garageNav("history", [["Since 1950", from ? "#/garage/history" : ""], ...(from ? [[`${from}s`]] : [])])}
    <div class="g-title"><div><h1>${from ? `Cars of the ${from}s` : "Cars since 1950"}</h1><p>Every championship-winning car, and ${list.length} cars in all.</p></div></div>
    <div class="chips g-filter"><a class="chip${from ? "" : " on"}" href="#/garage/history">All</a>${DECADES.map((d) => `<a class="chip${d === from ? " on" : ""}" href="#/garage/history/${d}">${d}s</a>`).join("")}</div>
    <h2 class="g-h">Champions</h2><div class="${from ? "champ-grid" : "g-rail"}" id="champs">${champs.map((c, i) => { const car = ours(c.title, c.year); const p = car && photoFor(car); return `<div class="champ"><a href="${car ? carHref(car) : classicHref(c)}"><span class="champ-pic" data-pic="${i}">${p ? `<img src="${photoUrl(p, 500)}" alt="" loading="lazy">` : `<svg viewBox="${FRAMES.side.join(" ")}" aria-hidden="true">${sideArt(eraOf(c.year).id)}</svg>`}</span><span class="champ-body"><small>${c.year}${winner[c.year] ? `, ${esc(winner[c.year])}` : ""}${CHAMPION_VERSIONS[c.year] ? ` (${CHAMPION_VERSIONS[c.year]})` : ""}</small><b>${esc(cleanTitle(c.title))}</b></span></a><span class="champ-credit" data-credit="${i}">${p ? `Photo: ${out(p.page, p.artist)}, ${esc(p.license)}` : ""}</span></div>`; }).join("")}</div>
    ${from === 2010 || !from ? `<h2 class="g-h">See them in 3D</h2><div class="chips g-filter">${[...classicTitles].sort().map((t) => `<a class="chip" href="${classicHref({ title: t })}">${esc(t)}</a>`).join("")}</div>` : ""}
    <h2 class="g-h">Find a car</h2><div class="panel"><div class="car-find"><input type="search" class="search" id="q" value="${esc(search)}" placeholder="Team, car, engine, designer or year" aria-label="Search the collection" autocomplete="off"><select id="sort" aria-label="Order"><option value="new">Newest</option><option value="old">Oldest</option><option value="wins">Most wins</option></select></div>
      <p class="muted" id="n" aria-live="polite"></p><div class="car-rows" id="rows"></div></div>
    <p class="note">These are the cars with their own Wikipedia page, so a few rare ones are missing. Wins are as Wikipedia counts them, over the car's whole life.</p>`;
  const $ = (q) => app.querySelector(q);
  const draw = () => {
    const words = plain(search).split(/\s+/).filter(Boolean); const by = { new: (a, b) => b.years[0] - a.years[0], old: (a, b) => a.years[0] - b.years[0], wins: (a, b) => (b.wins || 0) - (a.wins || 0) }[$("#sort").value];
    const hits = list.filter((c) => words.every((w) => plain(`${c.title} ${c.team || ""} ${c.engine || ""} ${c.designer || ""} ${c.years.join(" ")}`).includes(w))).sort((a, b) => by(a, b) || a.title.localeCompare(b.title));
    $("#n").textContent = `${hits.length} cars`;
    $("#rows").innerHTML = hits.slice(0, shown).map((c) => `<a href="${pageOf(c)}"><b>${esc(cleanTitle(c.title))}</b><small>${esc([spanOf(c.years), c.engine].filter(Boolean).join(" · "))}</small>${c.wins ? `<em>${c.wins} ${c.wins === 1 ? "win" : "wins"}</em>` : ""}</a>`).join("") + (hits.length > shown ? '<button class="btn car-more" data-more>Show more</button>' : "") || '<div class="empty">No car matches.</div>';
  };
  $("#q").addEventListener("input", (e) => { search = e.target.value; shown = 24; draw(); }); $("#sort").addEventListener("change", draw); $("#rows").addEventListener("click", (e) => { if (e.target.hasAttribute("data-more")) { shown += 96; draw(); } }); draw();
  const want = [...new Set(champs.filter((c) => !ours(c.title, c.year)).map((c) => c.title))];
  wikiPhotos(want, 500).then((photos) => { if (!isCurrent()) return; champs.forEach((c, i) => { const p = photos[c.title]; if (!p) return; const img = new Image(); img.alt = ""; img.onerror = () => { img.remove(); $(`[data-credit="${i}"]`).textContent = ""; }; img.src = p.url; img.onload = () => $(`[data-pic="${i}"] svg`)?.remove(); $(`[data-pic="${i}"]`).append(img); $(`[data-credit="${i}"]`).innerHTML = photoCredit(p).replace(", via Wikimedia Commons", ""); }); }).catch(() => {});
}
/** 2025's cars are in the list too, but have full pages of their own. */
const pageOf = (c) => { const y = c.years[0]; const car = y >= carSeasons.at(-1) && carsOf(y).find((x) => c.title.endsWith(x.chassis)); return car ? carHref(car) : classicHref(c); };

export async function renderClassic(app, { title, isCurrent }) {
  const c = classic(title); if (!c) throw new Error("404"); const era = eraFor(c); const titles = titlesOf(c.title); const name = cleanTitle(c.title); const line = family(c); const maker = makerFor(c);
  const rows = [["Raced", spanOf(c.years)], ["Entered by", c.team && cleanTitle(c.team)], ["Engine", c.engine], ["Engine maker", maker], ["Designed by", c.designer], ["Wheelbase", c.wheelbase && `${c.wheelbase.toLocaleString("en-GB")} mm`], ["Wins", c.wins], ["Pole positions", c.poles], ["Drivers' titles", titles.join(", ") || null]];
  const model = classicModel(c.title);
  app.innerHTML = `${garageNav("history", [["Since 1950", "#/garage/history"], [name]])}
    <section class="hero g-car-hero" id="hero" style="--c1:#123a8c;--c2:#2a1660;--stripe:var(--rainbow)"><div class="hero-content"><div class="eyebrow">${spanOf(c.years)}${titles.length ? ` · Champion ${titles.join(", ")}` : ""}</div><h1>${esc(name)}</h1><p>${esc(c.engine || "")}</p>
      <div class="controls"><a class="btn" href="#/garage/compare/${encodeURIComponent(`c:${c.title}`)}/2026-mercedes">Compare with a 2026 car</a><a class="btn" href="#/history/${c.years[0]}">The ${c.years[0]} season</a></div></div></section><p class="credit g-hero-credit" id="credit"></p>
    ${model ? showroomHtml({ title: name, tag: "Drag to turn it, pinch to zoom", model }) : ""}
    <div class="grid cols-2" style="margin-top:16px"><div class="panel"><h2>Facts</h2><dl class="g-dl">${rows.map(([l, v]) => `<div><dt>${l}</dt><dd>${v || v === 0 ? `${esc(String(v))} ${trust("reported")}` : trust("unknown", "Not listed")}</dd></div>`).join("")}</dl></div><div class="panel"><h2>The story</h2><div id="bio" class="muted">Loading from Wikipedia…</div></div></div>
    <div class="sheet g-sheet" style="margin-top:16px"><div class="sheet-bar"><b>${yearsOf(era)}: ${esc(era.name)}</b><a class="btn" href="#/blueprint/${era.id}">Open this blueprint</a></div><svg viewBox="${FRAMES.side.join(" ")}" role="img" aria-label="A typical car of the era">${DEFS}<line x1="-6000" x2="9000" y1="0" y2="0" class="ground"/>${sideArt(era.id)}</svg><p class="sheet-note">${trust("drawn")} A typical car of this rule era, not the ${esc(name)} itself. ${esc(era.line)}</p></div>
    ${line.length > 1 ? `<h2 class="g-h">Before and after it</h2><div class="g-line">${line.map((x) => `<a href="${pageOf(x)}" class="${x === c ? "on" : ""}"${x === c ? ' aria-current="page"' : ""}><small>${spanOf(x.years)}</small><b>${esc(cleanTitle(x.title))}</b><span>${x.wins ? `${x.wins} ${x.wins === 1 ? "win" : "wins"}` : "No wins"}</span></a>`).join("")}</div>` : ""}
    <p class="note">Facts are from the car's Wikipedia page. ${out(`https://en.wikipedia.org/wiki/${encodeURIComponent(c.title.replace(/ /g, "_"))}`, "Read it there")}.</p>`;
  if (model) mountShowroom(app, { model, isCurrent });
  const wiki = await wikiProfile(c.title).catch(() => null); if (!isCurrent()) return; const bio = app.querySelector("#bio");
  if (wiki?.extract) { bio.classList.remove("muted"); bio.innerHTML = wiki.extract.split("\n\n").slice(0, 3).map((p) => `<p>${esc(p)}</p>`).join(""); } else bio.textContent = "Couldn't load the story from Wikipedia right now.";
  if (wiki?.photo) { const img = new Image(); img.className = "g-hero-photo"; img.alt = name; img.onload = () => { const h = app.querySelector("#hero"); h.classList.add("has-photo"); h.prepend(img); app.querySelector("#credit").innerHTML = photoCredit(wiki.photo); }; img.src = wiki.photo.url; }
}
