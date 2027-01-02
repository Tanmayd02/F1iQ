// The Blueprint Explorer as a page of its own: choose a car, then take it apart.
import { carSeasons, carsOf } from "../../cars/cardata.js";
import { mountBlueprint } from "../../garage/blueprintview.js";
import { loadUpdates, updatesOf } from "../../garage/store.js";
import { carHref, carName, esc, fullName, garageNav, standardScheme } from "../../garage/ui.js";

let lastCar = null;
export async function renderExplorer(app, { car, part, calendarOf, isCurrent }) {
  const it = car || lastCar || carsOf(carSeasons[0])[0]; lastCar = it;
  const list = await loadUpdates(it.season).catch(() => []); if (!isCurrent()) return;
  const chip = (c) => { const s = standardScheme(c); return `<a class="chip${c === it ? " on" : ""}" href="#/garage/blueprint/${c.season}/${c.id}"${c === it ? ' aria-current="true"' : ""}><span class="dot" style="background:linear-gradient(135deg,${s.base} 50%,${s.second} 50%)"></span>${esc(carName(c))}</a>`; };
  app.innerHTML = `${garageNav("blueprint", [["Blueprints", car ? "#/garage/blueprint" : ""], ...(car ? [[fullName(it)]] : [])])}
    <div class="g-title"><div><h1>Blueprint Explorer</h1><p>Tap a part of the ${esc(fullName(it))} to see what it does, or open the 3D view and pull the car apart.</p></div>
      <div class="toggle">${carSeasons.map((y) => `<a href="#/garage/blueprint/${y}/${carsOf(y).some((c) => c.id === it.id) ? it.id : carsOf(y)[0].id}" class="${y === it.season ? "active" : ""}">${y}</a>`).join("")}</div></div>
    <div class="chips g-filter">${carsOf(it.season).map(chip).join("")}</div><div id="bp"></div>
    <div class="controls" style="margin-top:16px"><a class="btn" href="${carHref(it)}">Everything about the ${esc(it.chassis)}</a><a class="btn" href="#/blueprint">Blueprints of every rule era since 1950</a></div>`;
  mountBlueprint(app.querySelector("#bp"), it, { updates: updatesOf(list, it), calendar: calendarOf(it.season), isCurrent, part });
}
