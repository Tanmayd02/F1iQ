// The Livery Archive: every paint job, two side by side, and who wore what at each Grand Prix.
import { SOURCES, carSeasons, carsOf } from "../../cars/cardata.js";
import { plain } from "../../cars/catalog.js";
import { TYPES, allLiveries, findLivery, liveriesOf, liveryAt, roundsWorn } from "../../cars/liverymeta.js";
import { loadPhotos } from "../../garage/store.js";
import { modelCredit, modelFor } from "../../garage/models.js";
import { namesOf } from "../../garage/record.js";
import { carHref, carName, credit, dropBrokenPhotos, esc, fullName, garageNav, liveryPhoto, out, photoImg, schemeFor, shortGp, swatch } from "../../garage/ui.js";

const TABS = [["", "Archive"], ["compare", "Compare two"], ["calendar", "By Grand Prix"]];
const head = (tab, title, text) => `${garageNav("liveries", [["Liveries", tab ? "#/garage/liveries" : ""], ...(tab ? [[title]] : [])])}<div class="g-title"><div><h1>${title}</h1><p>${text}</p></div><div class="toggle">${TABS.map(([k, l]) => `<a href="#/garage/liveries${k ? `/${k}` : ""}" class="${k === tab ? "active" : ""}">${l}</a>`).join("")}</div></div>`;
const colours = (l) => (l.special && !l.special.scheme ? null : schemeFor(l.car, l.special));
const page = (l) => `${carHref(l.car, "liveries")}${l.type === "standard" ? "" : `/${encodeURIComponent(l.title)}`}`;
const HUES = [["#111", "black"], ["#fff", "white"], ["#888", "grey"], ["#c00", "red"], ["#ff7a00", "orange"], ["#ffe000", "yellow"], ["#7ed957", "light green"], ["#0b7a3e", "green"], ["#008f88", "teal"], ["#6cb8e6", "light blue"], ["#1f5fd6", "blue"], ["#0a1e5c", "navy"], ["#6b3fa0", "purple"], ["#ff6fb0", "pink"], ["#b0623a", "copper"], ["#c9a227", "gold"], ["#c0c5cc", "silver"]];
const rgb = (h) => { const x = h.length === 4 ? h.replace(/^#(.)(.)(.)$/, "#$1$1$2$2$3$3") : h; return [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16)); };
/** A plain name for a colour, by the nearest of a short list. */
export const colourName = (hex) => { const [r, g, b] = rgb(hex); return HUES.map(([h, n]) => { const [x, y, z] = rgb(h); return [Math.hypot((r - x) * 1.1, (g - y) * 1.3, b - z), n]; }).sort((a, b) => a[0] - b[0])[0][1]; };
const colourList = (s) => [...new Set([s.base, s.second, s.accent].map(colourName))].join(", ");

let filters = { q: "", season: "", type: "", team: "" };

export async function renderLiveries(app, { args, calendarOf, isCurrent }) {
  const [tab = "", ...rest] = args; if (tab && !TABS.some(([k]) => k === tab)) throw new Error("404");
  const gallery = await loadPhotos(); if (!isCurrent()) return;
  const names = Object.fromEntries(carSeasons.map((y) => [y, namesOf(calendarOf(y))])); const photo = (l) => liveryPhoto(l, gallery, names[l.car.season]);
  const ranAt = (l) => { const n = roundsWorn(l, calendarOf(l.car.season).length); return n.length > 4 ? `${n.length} races` : n.map((r) => shortGp(names[l.car.season][r])).join(", ") || l.gp || l.when; };
  if (tab === "compare") return compare(app, { rest, photo, names, ranAt, calendarOf, isCurrent });
  if (tab === "calendar") return calendar(app, { rest, photo, calendarOf });
  archive(app, { photo, ranAt });
}

function archive(app, { photo, ranAt }) {
  const all = allLiveries().sort((a, b) => b.car.season - a.car.season || (b.rounds[0] || 0) - (a.rounds[0] || 0)); const teams = [...new Map(all.map((l) => [carName(l.car), carName(l.car)])).keys()].sort(); const kinds = Object.keys(TYPES);
  app.innerHTML = `${head("", "Livery Archive", `${all.length} liveries from ${carSeasons.at(-1)} and ${carSeasons[0]}: the everyday ones, the one-offs and the stories behind them.`)}
    <div class="panel car-filters g-lf" role="search"><label class="cf cf-search"><span>Search</span><input class="search" type="search" data-f="q" value="${esc(filters.q)}" placeholder="Team, race, partner or story" autocomplete="off"></label>
      <label class="cf"><span>Season</span><select data-f="season"><option value="">Any</option>${carSeasons.map((y) => `<option${String(y) === filters.season ? " selected" : ""}>${y}</option>`).join("")}</select></label>
      <label class="cf"><span>Team</span><select data-f="team"><option value="">Any</option>${teams.map((t) => `<option${t === filters.team ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label></div>
    <div class="chips g-filter" role="group" aria-label="Type"><button class="chip" data-type="">All</button>${kinds.map((k) => `<button class="chip" data-type="${k}" title="${esc(TYPES[k][1])}">${TYPES[k][0]}</button>`).join("")}</div>
    <p class="muted" id="n" aria-live="polite"></p><div class="g-archive" id="list"></div>
    <p class="note">Colours are simplified by F1iQ. Photos are freely licensed ones from Wikimedia Commons. Where none exists, the card shows colours only.</p>`;
  const $ = (q) => app.querySelector(q);
  const draw = () => {
    const words = plain(filters.q).split(/\s+/).filter(Boolean);
    const shown = all.filter((l) => (!filters.season || String(l.car.season) === filters.season) && (!filters.team || carName(l.car) === filters.team) && (!filters.type || l.type === filters.type) && words.every((w) => plain(`${l.car.season} ${fullName(l.car)} ${l.title} ${l.gp} ${l.text} ${l.partner || ""} ${l.ref || ""} ${TYPES[l.type][0]}`).includes(w)));
    app.querySelectorAll("[data-type]").forEach((b) => { b.classList.toggle("on", b.dataset.type === filters.type); b.setAttribute("aria-pressed", String(b.dataset.type === filters.type)); });
    $("#n").textContent = `${shown.length} of ${all.length} liveries`;
    $("#list").innerHTML = shown.map((l) => { const p = photo(l); const s = colours(l); return `<a class="g-liv" href="${page(l)}"><span class="g-liv-pic" style="${s ? `background:linear-gradient(120deg,${s.base} 55%,${s.second} 55% 82%,${s.accent} 82%)` : ""}">${p ? photoImg(p, 500) : ""}</span>
      <span class="g-liv-in"><small>${l.car.season} · ${esc(fullName(l.car))}</small><b>${esc(l.title)}</b><span>${esc(l.why || l.text)}</span><em>${TYPES[l.type][0]} · ${esc(ranAt(l))}</em></span></a>`; }).join("") || '<div class="empty" style="grid-column:1/-1">No livery matches. Try fewer words or another type.</div>';
    dropBrokenPhotos($("#list"));
  };
  app.querySelector(".g-lf").addEventListener("input", (e) => { if (e.target.dataset.f) { filters[e.target.dataset.f] = e.target.value; draw(); } });
  $(".g-filter").addEventListener("click", (e) => { const b = e.target.closest("[data-type]"); if (b) { filters.type = b.dataset.type; draw(); } });
  draw();
}

function compare(app, { rest, photo, names, ranAt, calendarOf, isCurrent }) {
  const list = allLiveries(); const ferrari = list.filter((l) => l.car.season === 2026 && l.car.id === "ferrari");
  const a = findLivery(rest[0]) || ferrari[0]; const b = findLivery(rest[1]) || (rest[0] ? liveriesOf(a.car).find((l) => l !== a && l.id !== a.id) || ferrari[1] : ferrari[1]);
  const go = (x, y) => { location.hash = `#/garage/liveries/compare/${encodeURIComponent(x.id)}/${encodeURIComponent(y.id)}`; };
  const picker = (side, l) => `<label class="cf"><span>${side ? "Second livery" : "First livery"}</span><select data-side="${side}">${carSeasons.flatMap(carsOf).map((c) => `<optgroup label="${c.season} ${esc(fullName(c))}">${liveriesOf(c).map((x) => `<option value="${esc(x.id)}"${x.id === l.id ? " selected" : ""}>${esc(x.title)}</option>`).join("")}</optgroup>`).join("")}</select></label>`;
  const view = (l, i) => { const p = photo(l); return `<div class="panel g-side"><h2>${esc(l.title)}</h2><small class="muted">${l.car.season} ${esc(fullName(l.car))}</small><div class="car-stage" data-3d="${i}" title="Drag to spin"></div>${modelFor(l.car) ? `<p class="credit">${modelCredit(modelFor(l.car))}</p>` : ""}${p ? `<figure class="livery-photo">${photoImg(p, 960)}<figcaption><span class="credit">${credit(p)}</span></figcaption></figure>` : '<p class="note">No free photo of this one yet.</p>'}</div>`; };
  const none = '<span class="muted">Not described by our sources</span>'; const cs = [a, b].map(colours); const sameCar = a.car === b.car;
  const ends = (l) => { const n = roundsWorn(l, calendarOf(l.car.season).length); const at = names[l.car.season]; return n.length ? [at[n[0]], at[n.at(-1)]] : [l.gp || l.when || "Before the season", "Never raced"]; };
  const row = (label, f) => { const v = [a, b].map(f); return v.some(Boolean) ? `<tr><th scope="row">${label}</th>${v.map((x) => `<td>${x ? x : none}</td>`).join("")}</tr>` : ""; };
  app.innerHTML = `${head("compare", "Compare liveries", "Pick any two and see what changed, and why.")}
    <div class="panel g-pickers">${picker(0, a)}<button class="btn" id="swap" aria-label="Swap the two liveries">⇄</button>${picker(1, b)}</div><div class="g-sides">${view(a, 0)}${view(b, 1)}</div>
    <div class="panel" style="margin-top:16px"><h2>What is different</h2><div class="table-wrap"><table class="g-cmp"><thead><tr><th></th><th>${esc(a.title)}</th><th>${esc(b.title)}</th></tr></thead><tbody>
      ${row("Type", (l) => TYPES[l.type][0])}${row("Main colours", (l) => { const s = cs[l === a ? 0 : 1]; return s && `${swatch(s)}${esc(colourList(s))}`; })}${row("Design", (l) => esc(l.text))}${row("Special marks", (l) => l.marks && esc(l.marks))}${row("Partner", (l) => l.partner && esc(l.partner))}${row("Looks back to", (l) => l.ref && esc(l.ref))}${row("Reason", (l) => (l.type === "standard" ? "The team's look for the season" : l.why && esc(l.why)))}
      ${row("First race", (l) => esc(ends(l)[0]))}${row("Last race", (l) => esc(ends(l)[1]))}${row("Ran at", (l) => esc(ranAt(l)))}${row("Source", (l) => SOURCES[l.src] && out(SOURCES[l.src][1], SOURCES[l.src][0]))}</tbody></table></div>
      <p class="note">${sameCar ? "Same car underneath: a livery changes how it looks, not how it's built. " : ""}<a href="${carHref(a.car, "evolution")}">Engineering changes are listed separately</a>.</p></div>`;
  app.querySelectorAll("[data-side]").forEach((s) => s.addEventListener("change", () => { const l = findLivery(s.value); if (s.dataset.side === "0") go(l, b); else go(a, l); }));
  app.querySelector("#swap").addEventListener("click", () => go(b, a)); dropBrokenPhotos(app);
  import("../../carviewer.js").then(({ mountCar }) => { if (!isCurrent()) return; app.querySelectorAll("[data-3d]").forEach((box) => { const l = [a, b][box.dataset["3d"]]; mountCar(box, schemeFor(l.car, l.special), { car: l.car, original: l.type === "standard" }); }); }).catch(() => {});
}

function calendar(app, { rest, photo, calendarOf }) {
  const season = carSeasons.includes(Number(rest[0])) ? Number(rest[0]) : carSeasons[0]; const races = calendarOf(season); const cars = carsOf(season);
  const special = (r) => cars.filter((c) => liveryAt(c, r).type !== "standard").length; const busiest = [...races].sort((a, b) => special(b.round) - special(a.round))[0]?.round; const round = races.some((r) => r.round === Number(rest[1])) ? Number(rest[1]) : busiest;
  const race = races.find((r) => r.round === round); const worn = cars.map((c) => liveryAt(c, round)).sort((a, b) => (a.type === "standard") - (b.type === "standard"));
  app.innerHTML = `${head("calendar", "Liveries by Grand Prix", "Pick a race to see what every team wore.")}
    <div class="toggle" style="margin-bottom:12px">${carSeasons.map((y) => `<a href="#/garage/liveries/calendar/${y}" class="${y === season ? "active" : ""}">${y}</a>`).join("")}</div>
    <div class="g-cal">${races.map((r) => { const n = special(r.round); return `<a href="#/garage/liveries/calendar/${season}/${r.round}" class="${r.round === round ? "active" : ""}"${r.round === round ? ' aria-current="true"' : ""}><small>${r.round}</small><b>${esc(shortGp(r.name))}</b><span>${n ? `${n} special` : "None"}</span></a>`; }).join("")}</div>
    <h2 class="g-h">${esc(race?.name || "")} ${season}</h2>
    <div class="g-archive">${worn.map((l) => { const p = photo(l.type === "standard" ? { ...l, rounds: [] } : l); const s = colours(l); return `<a class="g-liv${l.type === "standard" ? " plain" : ""}" href="${page(l)}"><span class="g-liv-pic" style="${s ? `background:linear-gradient(120deg,${s.base} 55%,${s.second} 55% 82%,${s.accent} 82%)` : ""}">${p ? photoImg(p, 500) : ""}</span><span class="g-liv-in"><small>${esc(fullName(l.car))}</small><b>${esc(l.title)}</b><span>${esc(l.type === "standard" ? l.text : l.why || l.text)}</span><em>${TYPES[l.type][0]}</em></span></a>`; }).join("")}</div>
    <p class="note">A team shows its season livery when we found no special one for that race.</p><p><a class="btn" href="#/race/${season}/${round}">See the race</a></p>`;
  const strip = app.querySelector(".g-cal"); const on = strip.querySelector(".active"); if (on) strip.scrollLeft = on.offsetLeft - 80;
  dropBrokenPhotos(app);
}
