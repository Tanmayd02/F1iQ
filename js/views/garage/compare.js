// The Comparison Lab: any two cars, today's or historic, in four chapters. It never says which specification is faster.
import { load, num } from "../../data.js";
import { lineChart } from "../../charts.js";
import { onResize } from "../../lifecycle.js";
import { RULES, carSeasons, carsOf, findCar } from "../../cars/cardata.js";
import { liveriesOf } from "../../cars/liverymeta.js";
import { photoFor } from "../../cars/photos.js";
import { chartColor } from "../../liveries.js";
import { wikiPhotos, photoCredit } from "../../wiki.js";
import { eraOf, yearsOf } from "../../blueprint/eras.js";
import { DEFS, extent, shapeOf, sideArt } from "../../blueprint/draw.js";
import { CLASSICS, classic, classicHref, cleanTitle, eraFor, makerFor, spanOf, titlesOf } from "../../garage/classics.js";
import { drawingGhost, loadDrawing, anyArt } from "../../garage/drawing.js";
import { modelCredit } from "../../garage/models.js";
import { FRAMES, carShape } from "../../garage/carshape.js";
import { COMPONENTS, CONCEPTS, component } from "../../garage/components.js";
import { SHEET, specSheet } from "../../garage/specs.js";
import { countBy, loadUpdates, updatesOf } from "../../garage/store.js";
import { carHref, credit, esc, fullName, garageNav, photoImg, dropBrokenPhotos, standardScheme, trust } from "../../garage/ui.js";

const CHAPTERS = [["", "Specifications"], ["design", "Design"], ["performance", "Performance"], ["engineering", "Engineering"]];
const IDEAS = [["2026-mclaren", "2026-ferrari", "McLaren and Ferrari, 2026"], ["2026-mercedes", "2026-red-bull", "Two power units, 2026"], ["2025-mclaren", "2026-mclaren", "One team, two rulebooks"], ["c:Ferrari 641", "c:Ferrari F2004", "Ferrari, 1990 and 2004"], ["c:McLaren MP4/4", "2026-mercedes", "1988 champion and 2026 champion"], ["2025-sauber", "2026-audi", "Sauber becomes Audi"]];

/** Either kind of car, in one form: { id, name, href, year, car | old }. */
function thing(id) {
  if (id?.startsWith("c:")) { const old = classic(id.slice(2)); return old && { id, old, name: cleanTitle(old.title), year: old.years[0], href: classicHref(old), era: eraFor(old) }; }
  const m = /^(\d{4})-(.+)$/.exec(id || ""); const car = m && findCar(Number(m[1]), m[2]); return car && { id, car, name: `${car.season} ${fullName(car)}`, year: car.season, href: carHref(car), era: eraOf(car.season) };
}

/** Two teams word the same figure differently ("24" and "4 per cylinder, 24 in total"), so compare the numbers when both have some. */
export function differ(a, b) {
  const nums = (v) => String(v).replace(/(\d),(\d{3})/g, "$1$2").match(/\d+(\.\d+)?/g) || []; const [x, y] = [nums(a), nums(b)];
  if (x.length && y.length) { const [few, many] = x.length <= y.length ? [x, y] : [y, x]; return !few.every((n) => many.includes(n)); }
  return a !== b;
}

export async function renderLab(app, { args, isCurrent, calendarOf }) {
  let [x, y, chapter = ""] = args; if (x && !thing(x) || y && !thing(y) || !CHAPTERS.some(([k]) => k === chapter)) throw new Error("404");
  const a = thing(x) || thing("2026-mclaren"); const b = thing(y) || thing(a.id === "2026-ferrari" ? "2026-mclaren" : "2026-ferrari"); const link = (p, q, c = chapter) => `#/garage/compare/${encodeURIComponent(p)}/${encodeURIComponent(q)}${c ? `/${c}` : ""}`;
  app.innerHTML = `${garageNav("compare", [["Comparison Lab"]])}
    <div class="g-title"><div><h1>Comparison Lab</h1><p>Put any two cars next to each other, from 1950 to today.</p></div></div>
    <div class="panel g-pickers">${[a, b].map((t, i) => `<label class="cf"><span>${i ? "Second car" : "First car"}</span><input class="search" list="g-all" data-side="${i}" value="${esc(t.name)}" placeholder="Type a car, such as F2004" autocomplete="off"></label>`).join('<button class="btn" id="swap" aria-label="Swap the two cars">⇄</button>')}
      <datalist id="g-all">${carSeasons.flatMap(carsOf).map((c) => `<option value="${c.season} ${esc(fullName(c))}">`).join("")}${CLASSICS.filter((c) => !c.years.every((n) => n >= 2025)).map((c) => `<option value="${esc(cleanTitle(c.title))}">`).join("")}</datalist><span class="g-miss" id="miss" role="status"></span></div>
    <div class="chips g-filter">${IDEAS.map(([p, q, l]) => `<a class="chip${p === a.id && q === b.id ? " on" : ""}" href="${link(p, q)}">${l}</a>`).join("")}</div>
    <div class="g-sides g-duel">${[a, b].map((t, i) => `<a href="${t.href}" class="g-duel-car" data-pic="${i}"><span class="g-duel-pic"></span><b>${esc(t.name)}</b><small>${esc(t.car ? t.car.engine.name : t.old.engine || "Engine not listed")}</small></a>`).join("")}</div>
    <nav class="g-tabs" aria-label="Chapter">${CHAPTERS.map(([k, l]) => `<a href="${link(a.id, b.id, k)}" class="${k === chapter ? "active" : ""}">${l}</a>`).join("")}</nav><div id="lab"></div>`;
  const pictures = async () => {
    const want = [a, b].filter((t) => t.old).map((t) => t.old.title); const wiki = want.length ? await wikiPhotos(want, 960).catch(() => ({})) : {}; if (!isCurrent()) return;
    [a, b].forEach((t, i) => { const box = app.querySelector(`[data-pic="${i}"]`); const p = t.car ? photoFor(t.car) : wiki[t.old.title]; if (!p) return; box.querySelector(".g-duel-pic").innerHTML = t.car ? photoImg(p, 960) : `<img src="${esc(p.url)}" alt="${esc(t.name)}">`; box.insertAdjacentHTML("afterend", `<p class="credit g-duel-credit">${t.car ? credit(p) : photoCredit(p)}</p>`); }); dropBrokenPhotos(app);
  };
  pictures();
  const byName = new Map([...carSeasons.flatMap(carsOf).map((c) => [`${c.season} ${fullName(c)}`.toLowerCase(), `${c.season}-${c.id}`]), ...CLASSICS.map((c) => [cleanTitle(c.title).toLowerCase(), `c:${c.title}`])].reverse());
  app.querySelectorAll("[data-side]").forEach((input) => {
    input.addEventListener("focus", () => input.select());
    input.addEventListener("change", () => { const t = input.value.trim().toLowerCase(); const id = byName.get(t) || (t && [...byName].reverse().find(([n]) => n.includes(t))?.[1]); if (!id) { app.querySelector("#miss").textContent = `We don't have a car called "${input.value}".`; return; } location.hash = input.dataset.side === "0" ? link(id, b.id) : link(a.id, id); });
  });
  app.querySelector("#swap").addEventListener("click", () => { location.hash = link(b.id, a.id); });
  await ({ "": specs, design, performance: results, engineering })[chapter](app.querySelector("#lab"), a, b, { isCurrent, calendarOf });
}

const table = (a, b, rows, note = "") => `<div class="panel"><div class="table-wrap"><table class="g-cmp"><thead><tr><th></th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr></thead><tbody>${rows}</tbody></table></div>${note ? `<p class="note">${note}</p>` : ""}</div>`;

/** An older car's rows, from its Wikipedia page and the rules of its time. */
function oldRow(old, key) {
  const s = eraFor(old).stats || {}; const says = (v) => (v || v === 0 ? { value: String(v), status: "reported" } : null); const rule = (v) => (v ? { value: v, status: "rules" } : null);
  return { model: says(old.engine), maker: says(makerFor(old)), wheelbase: says(old.wheelbase && `${old.wheelbase.toLocaleString("en-GB")} mm`), capacity: rule(s.engine), weight: rule(s.weight) }[key] || { value: null, status: "unknown" };
}
async function specs(box, a, b) {
  const get = (t) => { if (t.car) { const m = Object.fromEntries(specSheet(t.car).flatMap((g) => g.rows).map((r) => [r.key, r])); return (k) => m[k] || { value: null, status: "unknown" }; } return (k) => oldRow(t.old, k); };
  const [x, y] = [get(a), get(b)]; const cell = (r) => `<td>${r.value ? esc(r.value) : ""} ${trust(r.status)}</td>`; let same = 0;
  const rows = SHEET.map((g) => { const list = g.rows.map(([k, l]) => [l, x(k), y(k)]).filter(([, p, q]) => p.value || q.value); if (!list.length) return ""; return `<tr class="g-group"><th colspan="3">${g.name}</th></tr>${list.map(([l, p, q]) => { const diff = p.value && q.value && differ(p.value, q.value); if (p.value && p.value === q.value) same += 1; return `<tr class="${diff ? "diff" : ""}"><th scope="row">${l}</th>${cell(p)}${cell(q)}</tr>`; }).join("")}`; }).join("");
  box.innerHTML = table(a, b, rows, `Rows with a coloured edge differ. ${same ? `${same} rows are the same. ` : ""}A bigger number here doesn't make a car faster. For that, see <a href="#/garage/compare/${encodeURIComponent(a.id)}/${encodeURIComponent(b.id)}/performance">Performance</a>.${a.old || b.old ? " Older cars only have what their Wikipedia page lists, so many rows are empty." : ""}`);
}

const SIDE = FRAMES.side;
const drawing = (t, ghost = null, d = null, under = null) => { const s = t.car ? carShape(t.car, standardScheme(t.car)) : t.era.id; return `<svg viewBox="${SIDE.join(" ")}" role="img" aria-label="Side view, ${esc(t.name)}">${DEFS}${t.car ? anyArt(d, s, "side") : `<line x1="-6000" x2="9000" y1="0" y2="0" class="ground"/>${sideArt(s)}`}${ghost && under ? drawingGhost(under, "side") : ghost ? sideArt(ghost.car ? carShape(ghost.car, standardScheme(ghost.car)) : ghost.era.id, { ghost: true }) : ""}</svg>`; };
async function design(box, a, b, { isCurrent }) {
  const [da, db] = await Promise.all([a, b].map((t) => (t.car ? loadDrawing(t.car) : null))); if (!isCurrent()) return; const lines = new Map([[a, da], [b, db]]); const credits = [...new Map([da, db].filter(Boolean).map((d) => [d.file, d])).values()];
  const L = (t) => { const e = extent(t.era.id); return Math.round((e.back - e.front) / 10) / 100; }; const w = (t) => t.old?.wheelbase || shapeOf(t.era.id).wheelbase; const sameEra = a.era === b.era;
  box.innerHTML = `<div class="sheet g-sheet g-over"><div class="sheet-bar"><b>${sameEra ? "Both cars, same scale" : "Same scale: the dashed outline is the other car"}</b><label class="g-check"><input type="checkbox" id="ghost"${sameEra ? "" : " checked"}> Lay one over the other</label></div><div id="pics"></div>
      <p class="sheet-note">${trust("drawn")} ${a.car && b.car ? da || db ? "Yellow rods follow what each team described." : "Each season's cars share an outline. Rods, wing mounts and sidepods follow what each team described." : "Older cars are drawn as a typical car of their rule era, not the exact car."} ${credits.map((d) => modelCredit(d, "Lines traced from a fan-made 3D model")).join(" ")}</p></div>
    ${a.car && b.car ? `<div class="g-sides" style="margin-top:16px">${[a, b].map((t) => `<div class="sheet g-sheet"><div class="sheet-bar"><b>${esc(t.car.chassis)} from the front</b></div><svg viewBox="${FRAMES.front.join(" ")}" role="img" aria-label="Front view">${DEFS}${anyArt(lines.get(t), carShape(t.car, standardScheme(t.car)), "front")}</svg></div>`).join("")}</div>` : ""}
    <div style="margin-top:16px">${table(a, b, [["Drawn length", (t) => `about ${L(t).toFixed(1)} m`], ["Wheelbase", (t) => `${w(t).toLocaleString("en-GB")} mm${t.old?.wheelbase ? "" : t.car ? " (most the rules allow)" : " (typical for the era)"}`], ["Front suspension", (t) => (t.car ? { push: "Push-rod", pull: "Pull-rod" }[t.car.front] || "Not published" : "Not listed")], ["Liveries on file", (t) => (t.car ? `<a href="${carHref(t.car, "liveries")}">${liveriesOf(t.car).length}</a>` : "Season livery only")], ["Rule era", (t) => `<a href="#/blueprint/${t.era.id}">${yearsOf(t.era)}: ${esc(t.era.name)}</a>`]].map(([l, f]) => `<tr><th scope="row">${l}</th><td>${f(a)}</td><td>${f(b)}</td></tr>`).join(""))}</div>`;
  const draw = () => { const on = box.querySelector("#ghost").checked; box.querySelector("#pics").innerHTML = on ? drawing(a, b, da, db) : drawing(a, null, da) + drawing(b, null, db); }; box.querySelector("#ghost").addEventListener("change", draw); draw();
}

async function results(box, a, b, { isCurrent }) {
  const info = await Promise.all([a, b].map(async (t) => {
    if (t.old) return { rows: { "Seasons raced": spanOf(t.old.years), Wins: t.old.wins ?? null, "Pole positions": t.old.poles ?? null, "Drivers' titles": titlesOf(t.old.title).join(", ") || "None" } };
    const d = await load(`${t.car.season}/season.json`).catch(() => null); const s = d?.team_standings.find((r) => r.team_name === t.car.team); if (!s) return { rows: {} };
    const runs = Object.values(d.driver_rounds).flat().filter((r) => r.team === t.car.team); const mean = (k) => { const v = runs.map((r) => r[k]).filter((n) => n != null && n > 0); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; }; const field = {}; for (const r of Object.values(d.driver_rounds).flat()) for (const k of ["quali_s", "pace_s"]) if (r[k]) { const id = `${k}${r.round}`; field[id] = Math.min(field[id] ?? 1e9, r[k]); }
    // Each team's better car against the best of the field, race by race, so different tracks can be averaged.
    const gap = (k) => { const best = {}; for (const r of runs) if (r[k]) best[r.round] = Math.min(best[r.round] ?? 1e9, r[k]); const v = Object.entries(best).map(([n, s2]) => (s2 / field[`${k}${n}`] - 1) * 100).filter((n) => n < 7).sort((p, q) => p - q); return v.length > 4 ? v[Math.floor(v.length / 2)] : null; };
    const pts = {}; for (const r of runs) pts[r.round] = (pts[r.round] || 0) + (r.points || 0) + (r.sprint_points || 0); let sum = 0; const xs = d.progression.rounds; const done = runs.filter((r) => r.result !== "finished").length; const p = (n) => (n == null ? null : n < 0.005 ? "Fastest" : `+${n.toFixed(2)}%`);
    return { line: { name: t.name, color: chartColor(standardScheme(t.car)), xs, ys: xs.map((n) => (sum += pts[n] || 0)), width: 2.5 }, rows: { "Seasons raced": t.car.season, Championship: `P${s.standing_position}`, Points: num(s.total_points), Wins: s.wins, Podiums: s.podiums, "Average grid slot": mean("grid")?.toFixed(1), "Average finish": mean("finish")?.toFixed(1), "Qualifying gap to the best car": p(gap("quali_s")), "Race pace gap to the best car": p(gap("pace_s")), "Races not finished": `${s.dnfs ?? done} of ${runs.length}` } };
  }));
  if (!isCurrent()) return;
  const keys = [...new Set(info.flatMap((i) => Object.keys(i.rows)))]; const cell = (v) => `<td>${v == null ? '<span class="muted">No data</span>' : esc(String(v))}</td>`; const lines = info.map((i) => i.line).filter(Boolean);
  box.innerHTML = `${lines.length === 2 ? `<div class="panel" style="margin-bottom:16px"><h2>Points through the season</h2><p class="g-key">${lines.map((l, i) => `<span><i style="background:${i && lines[0].color === l.color ? "#fff" : l.color}"></i>${esc(l.name)}</span>`).join("")}</p><div id="chart"></div></div>` : ""}${table(a, b, keys.map((k) => `<tr><th scope="row">${k}</th>${info.map((i) => cell(i.rows[k])).join("")}</tr>`).join(""), `${lines.length ? "Gaps are the middle value over the season, measured from each race's timing, using the team's quicker car. " : ""}${a.year !== b.year ? "These cars never raced each other, so the numbers show how each did against its own rivals. " : ""}${a.old || b.old ? "Wins and poles for older cars are as Wikipedia counts them." : ""}`)}`;
  if (lines.length === 2) { if (lines[0].color === lines[1].color) lines[1].color = "#ffffff"; const draw = () => lineChart(box.querySelector("#chart"), lines, { height: 260, yMin: 0, xLabel: "Round", tooltipFormat: (v) => `${num(v)} points` }); draw(); onResize(draw); }
}

async function engineering(box, a, b, { isCurrent }) {
  const lists = await Promise.all([a, b].map((t) => (t.car ? loadUpdates(t.car.season).then((l) => updatesOf(l, t.car)).catch(() => []) : []))); if (!isCurrent()) return; const n = lists.map((l) => countBy(l, "part")); const most = Math.max(1, ...n.flatMap((c) => Object.values(c)));
  const both = a.car && b.car; const era = (t) => `<div class="panel"><h2>${yearsOf(t.era)}: ${esc(t.era.name)}</h2><p>${esc(t.era.line)}</p><ul class="facts">${t.era.rules.slice(0, 5).map((r) => `<li><b>${esc(r.title)}:</b> ${esc(r.value)}</li>`).join("")}</ul><a class="btn" href="#/blueprint/${t.era.id}">Every rule of this era</a></div>`;
  const concept = (t) => (t.car && CONCEPTS[`${t.car.season}/${t.car.id}`]) || [];
  box.innerHTML = `${both ? `<div class="panel" style="margin-bottom:16px"><h2>Declared upgrades by part</h2><div class="g-tug">${COMPONENTS.filter((c) => n[0][c.id] || n[1][c.id]).map((c) => `<div><b>${n[0][c.id] || 0}</b><span class="l"><i style="width:${((n[0][c.id] || 0) / most) * 100}%"></i></span><em>${c.name}</em><span class="r"><i style="width:${((n[1][c.id] || 0) / most) * 100}%"></i></span><b>${n[1][c.id] || 0}</b></div>`).join("")}</div><p class="note">${esc(a.name)} on the left (${lists[0].length} in all), ${esc(b.name)} on the right (${lists[1].length}). More upgrades doesn't mean a better car.</p></div>` : ""}
    ${concept(a).length || concept(b).length ? `<div class="g-sides">${[a, b].map((t) => `<div class="panel"><h2>${esc(t.name)}</h2>${concept(t).length ? `<ul class="g-own">${concept(t).map((c) => `<li><b>${component(c.part).name}.</b> ${esc(c.text)}</li>`).join("")}</ul>` : `<p>${esc(t.car ? t.car.notes.join(" ") : "We have no team description of this car.")}</p>`}</div>`).join("")}</div>` : ""}
    <h2 class="g-h">The rules they were built to</h2>${a.era === b.era ? `${era(a)}<p class="note">Both cars were built to the same rules${a.car ? `, with up to ${RULES[a.car.season].ersKw} kW of electric power` : ""}.</p>` : `<div class="g-sides">${era(a)}${era(b)}</div>`}`;
}
