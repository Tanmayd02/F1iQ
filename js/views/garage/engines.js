// Power units: who builds each one, who runs it, how those cars did, and the makers of the past.
import { load, num } from "../../data.js";
import { carSeasons, carsOf } from "../../cars/cardata.js";
import { engineMakers } from "../../garage/classics.js";
import { mountEngine, powerSplit } from "../../garage/engineview.js";
import { specSheet } from "../../garage/specs.js";
import { bar, carHref, carName, esc, garageNav, standardScheme, trust } from "../../garage/ui.js";

const KEYS = ["power", "unitWeight", "bore", "revs", "injection", "turbo", "mguk", "mgukRevs", "battery", "harvest"];

export async function renderEngines(app, { isCurrent }) {
  const data = Object.fromEntries(await Promise.all(carSeasons.map(async (y) => [y, await load(`${y}/season.json`).catch(() => null)]))); if (!isCurrent()) return;
  const units = (y) => { const all = new Map(); for (const c of carsOf(y)) { const u = all.get(c.engine.maker) || { maker: c.engine.maker, name: c.engine.name, cars: [], points: 0, wins: 0 }; const s = data[y]?.team_standings.find((t) => t.team_name === c.team); u.cars.push(c); u.points += s?.total_points || 0; u.wins += s?.wins || 0; all.set(c.engine.maker, u); } return [...all.values()].sort((a, b) => b.points - a.points); };
  /** The sheet of the works car, which has the maker's own numbers. */
  const facts = (u) => specSheet(u.cars.find((c) => c.works) || u.cars[0]).flatMap((g) => g.rows).filter((r) => KEYS.includes(r.key) && r.value && r.status !== "rules");
  const card = (u, top) => { const f = facts(u); return `<div class="panel g-unit"><h2>${esc(u.name)}</h2><p class="muted">Built by ${esc(u.maker)}</p><div class="chips">${u.cars.map((c) => { const s = standardScheme(c); return `<a class="chip" href="${carHref(c, "engine")}"><span class="dot" style="background:${s.base}"></span>${esc(carName(c))}</a>`; }).join("")}</div>
    <div class="g-fill">${bar(u.points, top)}<span>${num(u.points)} points, ${u.wins} ${u.wins === 1 ? "win" : "wins"} with ${u.cars.length} ${u.cars.length === 1 ? "team" : "teams"}</span></div>
    ${f.length ? `<dl class="g-dl">${f.map((r) => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)} ${trust(r.status)}</dd></div>`).join("")}</dl>` : '<p class="note">The maker hasn\'t published figures of its own, so only the rules apply.</p>'}</div>`; };
  const past = engineMakers().filter((m) => m.titles.length); let season = carSeasons[0];
  app.innerHTML = `${garageNav("engines", [["Power units"]])}<div class="g-title"><div><h1>Power units</h1><p>A Formula 1 engine is a V6, a turbo, a motor and a battery working as one. A few makers supply the whole grid.</p></div><div class="toggle" id="year">${carSeasons.map((y) => `<button data-y="${y}">${y}</button>`).join("")}</div></div>
    <div class="panel"><h2>How it works</h2><div id="eng"></div><div style="margin-top:14px" id="split"></div><p class="note">The split is an estimate from the rules, not a measurement of any car.</p></div>
    <h2 class="g-h" id="h"></h2><div class="grid cols-3" id="units"></div><p class="note">Points and wins belong to the whole car and its driver, not only the engine.</p>
    <h2 class="g-h">Makers who powered a champion</h2><div class="panel g-makers">${past.map((m) => `<div class="g-rank"><span>${esc(m.name)}<small>${m.from}–${m.to}</small></span>${bar(m.titles.length, past[0].titles.length)}<b>${m.titles.length}</b><p>${m.titles.map((y) => `<a href="#/history/${y}">${y}</a>`).join(" ")}</p></div>`).join("")}<p class="note">Drivers' titles by engine maker, 1950 to ${past.reduce((n, m) => Math.max(n, ...m.titles), 0)}. In 1954 Juan Manuel Fangio also won races in a Maserati. The 2022 Red Bull engine ran under Red Bull's name and was built by Honda.</p></div>`;
  const draw = () => {
    app.querySelectorAll("[data-y]").forEach((b) => { b.classList.toggle("active", Number(b.dataset.y) === season); b.setAttribute("aria-pressed", String(Number(b.dataset.y) === season)); });
    const list = units(season); app.querySelector("#h").textContent = `Who runs what in ${season}`; app.querySelector("#units").innerHTML = list.map((u) => card(u, list[0].points)).join(""); app.querySelector("#split").innerHTML = powerSplit(season);
    const old = app.querySelector("#eng"); const box = old.cloneNode(false); old.replaceWith(box); mountEngine(box, carsOf(season)[0]);
  };
  app.querySelector("#year").addEventListener("click", (e) => { const b = e.target.closest("[data-y]"); if (b) { season = Number(b.dataset.y); draw(); } }); draw();
}
