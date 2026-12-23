// Engineering Evolution: every upgrade the whole grid declared, by team and by race.
import { carSeasons, carsOf, findCar } from "../../cars/cardata.js";
import { COMPONENTS, REASONS, component } from "../../garage/components.js";
import { countBy, loadUpdates } from "../../garage/store.js";
import { namesOf, record } from "../../garage/record.js";
import { bar, carHref, carName, esc, fullName, garageNav } from "../../garage/ui.js";

export async function renderEvolution(app, { season, team, calendarOf, isCurrent }) {
  const list = await loadUpdates(season); if (!isCurrent()) return;
  const cars = carsOf(season); const races = calendarOf(season); const names = namesOf(races); let part = ""; let reason = ""; let who = cars.some((c) => c.id === team) ? team : ""; let round = 0; let more = false;
  app.innerHTML = `${garageNav("evolution", [["Evolution"]])}
    <div class="g-title"><div><h1>Engineering Evolution</h1><p>${list.length} upgrades that the teams declared to the FIA in ${season}. Tap a square to see one team at one race.</p></div>
      <div class="toggle">${carSeasons.map((y) => `<a href="#/garage/evolution/${y}" class="${y === season ? "active" : ""}">${y}</a>`).join("")}</div></div>
    <div class="panel car-filters g-ef"><label class="cf"><span>Part</span><select data-f="part"><option value="">Every part</option>${COMPONENTS.filter((c) => list.some((u) => u.part === c.id)).map((c) => `<option value="${c.id}">${c.name}</option>`).join("")}</select></label>
      <label class="cf"><span>Reason</span><select data-f="reason"><option value="">Any reason</option>${Object.entries(REASONS).filter(([k]) => list.some((u) => u.reasons.includes(k))).map(([k, [l]]) => `<option value="${k}">${l}</option>`).join("")}</select></label></div>
    <div class="panel"><div class="table-wrap g-heat-wrap"><table class="g-heat"><thead><tr><th>Team</th>${races.map((r) => `<th title="${esc(r.name)}"><button data-r="${r.round}" aria-label="${esc(r.name)}">${r.round}</button></th>`).join("")}<th>All</th></tr></thead><tbody id="heat"></tbody></table></div>
      <p class="note">Darker means no changes. Many small parts don't have to beat one big one, so this counts work, not lap time.</p></div>
    <div class="grid cols-2" style="margin-top:16px"><div class="panel"><h2>What gets changed most</h2><div id="parts"></div></div><div class="panel"><h2>Why teams change things</h2><div id="why"></div></div></div>
    <h2 class="g-h" id="found"></h2><ul class="g-records" id="records"></ul><p id="more"></p>
    <p class="note">Source: the FIA's Car Presentation Submissions, published before every race. Quotes are the teams' own words, shortened.</p>`;
  const $ = (q) => app.querySelector(q);
  const draw = () => {
    const base = list.filter((u) => (!part || u.part === part) && (!reason || u.reasons.includes(reason))); const most = Math.max(1, ...cars.flatMap((c) => races.map((r) => base.filter((u) => u.team === c.id && u.round === r.round).length)));
    const rows = cars.map((c) => ({ c, mine: base.filter((u) => u.team === c.id) })).sort((a, b) => b.mine.length - a.mine.length);
    $("#heat").innerHTML = rows.map(({ c, mine }) => { const n = countBy(mine, "round"); return `<tr class="${who === c.id ? "on" : ""}"><th scope="row"><button data-t="${c.id}">${esc(carName(c))}</button></th>${races.map((r) => { const k = n[r.round] || 0; const on = who === c.id && round === r.round; return `<td>${k ? `<button class="${on ? "on" : ""}" style="--h:${(0.22 + 0.78 * Math.sqrt(k / most)).toFixed(2)}" data-t="${c.id}" data-r="${r.round}" aria-label="${esc(carName(c))}, ${esc(r.name)}: ${k}">${k}</button>` : '<span class="nil"></span>'}</td>`; }).join("")}<td><b>${mine.length}</b></td></tr>`; }).join("");
    const picked = base.filter((u) => (!who || u.team === who) && (!round || u.round === round)); const rank = (n, max, label, colour) => `<div class="g-rank"><span>${label}</span>${bar(n, max, colour)}<b>${n}</b></div>`;
    const byPart = Object.entries(countBy(picked, "part")).sort((a, b) => b[1] - a[1]); $("#parts").innerHTML = byPart.slice(0, 9).map(([k, n]) => rank(n, byPart[0][1], component(k)?.name || "Other", component(k)?.colour)).join("");
    const byWhy = Object.entries(countBy(picked, "reasons")).sort((a, b) => b[1] - a[1]); $("#why").innerHTML = byWhy.map(([k, n]) => rank(n, byWhy[0][1], `${REASONS[k][0]}<small>${REASONS[k][1].split(":")[0]}</small>`)).join("");
    const c = who && findCar(season, who); $("#found").innerHTML = `${picked.length} ${picked.length === 1 ? "upgrade" : "upgrades"}${c ? ` by ${esc(fullName(c))}` : ""}${round ? ` at the ${esc(names[round])}` : ""}${who || round ? ' <button class="btn" data-reset>Show all</button>' : ""}`;
    const newest = [...picked].sort((a, b) => b.round - a.round); const shown = more ? newest : newest.slice(0, 12);
    $("#records").innerHTML = shown.map((u) => record(u, { list, names, team: carName(findCar(season, u.team)) })).join("") || '<li class="empty">Nothing matches those filters.</li>';
    $("#more").innerHTML = newest.length > shown.length ? `<button class="btn" data-more>Show all ${newest.length}</button>` : c ? `<a class="btn" href="${carHref(c, "evolution")}">${esc(c.chassis)} timeline</a>` : "";
  };
  $(".g-ef").addEventListener("change", (e) => { if (e.target.dataset.f === "part") part = e.target.value; else reason = e.target.value; draw(); });
  app.querySelectorAll("#heat, .g-heat thead, #found, #more").forEach((zone) => zone.addEventListener("click", (e) => {
    const b = e.target.closest("button"); if (!b) return;
    if (b.hasAttribute("data-more")) more = true; else if (b.hasAttribute("data-reset")) { who = ""; round = 0; }
    else if (b.dataset.t || b.dataset.r) { const t = b.dataset.t || ""; const r = Number(b.dataset.r || 0); const same = t === who && r === round; who = same ? "" : t; round = same ? 0 : r; more = false; if (!same && b.closest(".g-heat") && t && r) setTimeout(() => $("#found").scrollIntoView({ behavior: "smooth", block: "start" })); } else return;
    draw();
  }));
  draw();
}
