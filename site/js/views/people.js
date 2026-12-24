// Driver and team pages: the current grid, all-time tables, and full profiles.
import { load, esc, num, teamName as shortTeam } from "../data.js";
import { lineChart } from "../charts.js";
import { onResize } from "../lifecycle.js";
import { wikiProfile, wikiThumbs, photoCredit } from "../wiki.js";
import { chartColor, livery } from "../liveries.js";
import { carsOfTeam } from "../cars/cardata.js";
import { mountCar } from "../carviewer.js";
import { modelCredit, modelFor } from "../garage/models.js";

const FLAGS = {
  British: "🇬🇧", English: "🇬🇧", Scottish: "🇬🇧", Welsh: "🇬🇧", Dutch: "🇳🇱", German: "🇩🇪", "East German": "🇩🇪", Spanish: "🇪🇸",
  French: "🇫🇷", Monegasque: "🇲🇨", Australian: "🇦🇺", Mexican: "🇲🇽", Finnish: "🇫🇮", Canadian: "🇨🇦", Thai: "🇹🇭",
  Japanese: "🇯🇵", Chinese: "🇨🇳", Danish: "🇩🇰", American: "🇺🇸", "American-Italian": "🇺🇸", Italian: "🇮🇹", Brazilian: "🇧🇷",
  "New Zealander": "🇳🇿", Argentine: "🇦🇷", Argentinian: "🇦🇷", Austrian: "🇦🇹", Belgian: "🇧🇪", Swiss: "🇨🇭", Swedish: "🇸🇪",
  Polish: "🇵🇱", Russian: "🇷🇺", Venezuelan: "🇻🇪", Colombian: "🇨🇴", Indian: "🇮🇳", Irish: "🇮🇪", Portuguese: "🇵🇹",
  "South African": "🇿🇦", Hungarian: "🇭🇺", Czech: "🇨🇿", Indonesian: "🇮🇩", Malaysian: "🇲🇾", Chilean: "🇨🇱", Uruguayan: "🇺🇾",
  Rhodesian: "🇿🇼", Liechtensteiner: "🇱🇮", Estonian: "🇪🇪", "Hong Kong": "🇭🇰",
};
export const flag = (nationality) => FLAGS[nationality] || "🏁";

/** Whole-year ticks, thinned out for long careers. */
/** Championship position ticks: P1, P3, P5, P10, P15 ... up to the worst finish. */
function positionTicks(positions) {
  const worst = Math.max(...positions, 1);
  return [1, 3, 5, 10, 15, 20, 25, 30].filter((p) => p <= Math.max(worst, 3));
}

function yearTicks(years) {
  if (!years.length) return undefined;
  const span = years[years.length - 1] - years[0];
  const step = span <= 12 ? 1 : span <= 30 ? 5 : 10;
  const out = [];
  for (let y = Math.ceil(years[0] / step) * step; y <= years[years.length - 1]; y += step) out.push(y);
  return out.length ? out : years;
}

const initials = (name) => name.split(" ").map((w) => w[0]).slice(0, 2).join("");

function avatar(url, name, color, size = "") {
  return url
    ? `<img class="avatar ${size}" src="${url}" alt="${esc(name)}" loading="lazy" style="--c:${color}">`
    : `<div class="avatar ${size} empty" style="--c:${color}">${esc(initials(name))}</div>`;
}

function age(born, until = new Date()) {
  if (!born) return null;
  const b = new Date(born);
  return Math.floor((until - b) / (365.25 * 24 * 3600 * 1000));
}

function sortableTable(container, rows, columns, { initial, limit = 60, search } = {}) {
  let sortKey = initial; let desc = true; let query = "";
  const draw = () => {
    const q = query.toLowerCase();
    const filtered = rows.filter((r) => !q || search(r).toLowerCase().includes(q));
    filtered.sort((a, b) => {
      const va = a[sortKey]; const vb = b[sortKey];
      const cmp = typeof va === "string" ? va.localeCompare(vb) : (va ?? -1) - (vb ?? -1);
      return desc ? -cmp : cmp;
    });
    const shown = filtered.slice(0, limit);
    container.querySelector("tbody").innerHTML = shown.map((r, i) => `<tr>${columns.map((c) => `<td class="${c.num ? "num" : ""}">${c.render ? c.render(r, i) : esc(r[c.key] ?? "")}</td>`).join("")}</tr>`).join("");
    container.querySelector(".count").textContent = filtered.length > limit ? `Showing ${limit} of ${filtered.length}` : `${filtered.length} shown`;
    container.querySelectorAll("th").forEach((th) => th.classList.toggle("sorted", th.dataset.key === sortKey));
  };
  container.innerHTML = `
    <div class="controls"><input type="search" class="search" placeholder="Search by name or nationality"><span class="muted count"></span></div>
    <div class="table-wrap"><table><thead><tr>${columns.map((c) => `<th class="${c.num ? "num" : ""} ${c.key ? "sortable" : ""}" data-key="${c.key || ""}">${c.label}</th>`).join("")}</tr></thead><tbody></tbody></table></div>`;
  container.querySelector(".search").addEventListener("input", (e) => { query = e.target.value; draw(); });
  container.querySelectorAll("th.sortable").forEach((th) => th.addEventListener("click", () => {
    if (sortKey === th.dataset.key) desc = !desc; else { sortKey = th.dataset.key; desc = true; }
    draw();
  }));
  draw();
}

// ------------------------------------------------------------------ drivers

export async function renderDriversIndex(app, { season, isCurrent }) {
  const [people, data] = await Promise.all([load("people/drivers.json"), load(`${season}/season.json`).catch(() => null)]);
  if (!isCurrent()) return;
  const all = people.drivers;
  const grid = (data?.driver_standings || []).map((s) => {
    const info = data.drivers[s.driver_code] || {};
    const person = all.find((d) => d.code === s.driver_code && d.first_season <= season && d.last_season >= season - 1)
      || all.find((d) => d.name === info.name);
    return { s, info, person };
  });

  app.innerHTML = `
    <div class="hero" style="--c1:#3d7bff;--c2:#2a1660;--stripe:var(--rainbow)">
      <div class="hero-content"><div class="eyebrow">Formula 1 · drivers</div><h1>Drivers</h1>
      <p class="sub" style="margin:0">The ${season} grid, and every driver to start a championship race since 1950. Pick anyone for their full career, records and fun facts.</p></div>
    </div>
    <h2 style="margin-top:20px">${season} grid</h2>
    <div class="people-grid" id="grid">${grid.map(({ s, info, person }) => `
      <a class="person-card" href="${person ? `#/driver/${person.id}` : `#/drivers/${season}/${s.driver_code}`}" style="--c:${info.color || "#888"}">
        <div class="pc-photo" data-wiki="${esc(person?.wiki || "")}">${avatar(null, info.name || s.full_name, info.color)}</div>
        <div class="pc-number">${esc(info.number || "")}</div>
        <div class="pc-body">
          <div class="pc-pos">P${s.standing_position} · ${num(s.total_points)} pts</div>
          <div class="pc-name">${flag(person?.nationality)} ${esc(info.name || s.full_name)}</div>
          <div class="pc-team">${esc(shortTeam(info.team || s.team_name))}</div>
          ${person ? `<div class="pc-stats"><span><b>${person.wins}</b> win${person.wins === 1 ? "" : "s"}</span><span><b>${person.podiums}</b> podium${person.podiums === 1 ? "" : "s"}</span><span><b>${person.titles}</b> title${person.titles === 1 ? "" : "s"}</span></div>` : ""}
        </div>
      </a>`).join("")}</div>
    <div class="panel" style="margin-top:20px"><h2>All-time drivers</h2><div id="all"></div>
      <p class="note">Poles count starts from P1 on the grid. Results before 2003 use each era's own points system, and the 1950 to 1960 Indianapolis 500 counted towards the championship.</p></div>`;

  sortableTable(app.querySelector("#all"), all, [
    { label: "Driver", key: "name", render: (r) => `<a href="#/driver/${r.id}">${flag(r.nationality)} ${esc(r.name)}</a>` },
    { label: "Seasons", key: "first_season", render: (r) => (r.first_season === r.last_season ? r.first_season : `${r.first_season}–${r.last_season}`) },
    { label: "Last team", key: "team_name" },
    { label: "Starts", key: "starts", num: true },
    { label: "Wins", key: "wins", num: true },
    { label: "Podiums", key: "podiums", num: true },
    { label: "Poles", key: "poles", num: true },
    { label: "Titles", key: "titles", num: true },
  ], { initial: "wins", search: (r) => `${r.name} ${r.nationality} ${r.team_name}` });

  const thumbs = await wikiThumbs(grid.map((g) => g.person?.wiki).filter(Boolean), 320);
  if (!isCurrent()) return;
  app.querySelectorAll(".pc-photo").forEach((el) => {
    const url = thumbs[el.dataset.wiki];
    if (url) el.innerHTML = `<img src="${url}" alt="" loading="lazy">`;
  });
}

export async function renderDriver(app, { id, isCurrent, index }) {
  const d = await load(`people/driver/${id}.json`);
  if (!isCurrent()) return;
  const lastSeason = d.seasons[d.seasons.length - 1];
  const teamName = lastSeason.teams[lastSeason.teams.length - 1];
  const scheme = livery(teamName);
  const tracked = (index?.seasons || []).map((s) => s.season);
  const born = d.born ? new Date(d.born).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "";
  const s = d.stats;

  app.innerHTML = `
    <section class="hero profile-hero" style="--c1:${scheme.base};--c2:${scheme.second};--stripe:linear-gradient(90deg,${scheme.base},${scheme.second},${scheme.accent})">
      <div class="hero-content profile-head with-helmet">
        <div class="profile-photo" id="photo">${avatar(null, d.name, scheme.base, "xl")}</div>
        <div>
          <div class="eyebrow">${flag(d.nationality)} ${esc(d.nationality || "")} ${d.number ? `· #${esc(d.number)}` : ""} ${d.code ? `· ${esc(d.code)}` : ""}</div>
          <h1>${esc(d.name)}</h1>
          <div class="muted">${born ? `Born ${born}${s.last_season >= new Date().getFullYear() - 1 ? ` (age ${age(d.born)})` : ""} · ` : ""}${s.first_season === s.last_season ? s.first_season : `${s.first_season}–${s.last_season}`} · ${esc(teamName)}</div>
          ${carsOfTeam(teamName).some((c) => c.season === d.stats.last_season) ? `<div class="controls" style="margin:10px 0 0">${carsOfTeam(teamName).filter((c) => c.season === d.stats.last_season).map((c) => `<a class="btn" href="#/garage/car/${c.season}/${c.id}">${c.season} car: ${esc(c.chassis)} →</a>`).join("")}</div>` : ""}
          ${d.titles.length ? `<div class="crowns">${d.titles.map((y) => `<span class="crown">🏆 ${y}</span>`).join("")}</div>` : ""}
        </div>
        ${s.last_season >= 2025 ? `<figure class="profile-helmet"><div class="g-helmet-stage" id="helmet"></div><figcaption>F1iQ's own design, not the real one</figcaption></figure>` : ""}
      </div>
    </section>
    <div class="grid cols-4 stats-2" style="margin-top:16px">
      ${[["Starts", s.starts], ["Wins", s.wins], ["Podiums", s.podiums], ["Poles", s.poles], ["Fastest laps", s.fastest_laps], ["Points", num(s.points)], ["Titles", s.titles], ["Win rate", s.starts ? `${((s.wins / s.starts) * 100).toFixed(1)}%` : "–"]]
        .map(([l, v]) => `<div class="stat"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("")}
    </div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Fun facts</h2><ul class="facts">${d.facts.map((f) => `<li>${esc(f)}</li>`).join("") || "<li>Not enough races for records yet.</li>"}</ul></div>
      <div class="panel"><h2>Biography</h2><div id="bio" class="bio muted">Loading from Wikipedia…</div></div>
    </div>
    ${d.seasons.length > 1 ? `<div class="panel" style="margin-top:16px"><h2>Championship position by season</h2><div id="career"></div></div>` : ""}
    <div class="panel" style="margin-top:16px"><h2>Season by season</h2><div class="table-wrap"><table>
      <thead><tr><th>Season</th><th>Team</th><th class="num">Starts</th><th class="num">Wins</th><th class="num">Podiums</th><th class="num">Poles</th><th class="num">Points</th><th class="num">Position</th><th></th></tr></thead>
      <tbody>${[...d.seasons].reverse().map((r) => `<tr><td><a href="#/history/${r.season}">${r.season}</a></td>
        <td>${r.team_ids.map((t, i) => `<a href="#/team/${t}">${esc(r.teams[i])}</a>`).join(", ")}</td>
        <td class="num">${r.starts}</td><td class="num">${r.wins}</td><td class="num">${r.podiums}</td><td class="num">${r.poles}</td>
        <td class="num">${num(r.champ_points)}</td><td class="num">${r.champ_position ? `P${r.champ_position}` : "–"}</td>
        <td>${tracked.includes(r.season) && d.code ? `<a href="#/drivers/${r.season}/${d.code}">Lap data →</a>` : ""}</td></tr>`).join("")}</tbody></table></div></div>
    ${d.wins.length ? `<div class="panel" style="margin-top:16px"><h2>Race wins (${d.wins.length})</h2><div class="wins">${d.wins.map((w) => `<span class="win" title="${esc(w.team)}, from P${w.grid}">${w.season} ${esc(w.race.replace(" Grand Prix", ""))}</span>`).join("")}</div></div>` : ""}`;

  if (d.seasons.length > 1) {
    const seasonsOf = d.seasons.filter((r) => r.champ_position).map((r) => r.season);
    const draw = () => lineChart(app.querySelector("#career"), [{
      name: d.name, color: chartColor(scheme), dots: true, width: 2.5,
      xs: d.seasons.filter((r) => r.champ_position).map((r) => r.season),
      ys: d.seasons.filter((r) => r.champ_position).map((r) => r.champ_position),
    }], { height: 220, invertY: true, yMin: 1, yTicks: positionTicks(d.seasons.map((r) => r.champ_position || 0)), yFormat: (v) => `P${v}`, xLabel: "Season", tooltipFormat: (v) => `P${v}`, xFormat: (v) => String(Math.round(v)), xTicks: yearTicks(seasonsOf) });
    draw();
    onResize(draw);
  }

  const helmet = app.querySelector("#helmet");
  if (helmet) import("../garage/helmetview.js").then(({ mountHelmet }) => { if (isCurrent()) mountHelmet(helmet, { scheme, number: d.number, name: d.name }); }).catch(() => {});
  const wiki = await wikiProfile(d.wiki);
  if (!isCurrent()) return;
  const bio = app.querySelector("#bio");
  if (wiki?.extract) {
    bio.classList.remove("muted");
    bio.innerHTML = `${wiki.extract.split("\n\n").map((p) => `<p>${esc(p)}</p>`).join("")}<p><a href="${wiki.url}" target="_blank" rel="noopener">Read more on Wikipedia →</a></p>`;
  } else bio.textContent = "Couldn't load the biography from Wikipedia right now.";
  if (wiki?.photo) {
    app.querySelector("#photo").innerHTML = `<img class="avatar xl" src="${wiki.photo.url}" alt="${esc(d.name)}" style="--c:${scheme.base}"><div class="credit">${photoCredit(wiki.photo)}</div>`;
  }
}

// ------------------------------------------------------------------ teams

export async function renderTeamsIndex(app, { season, isCurrent }) {
  const [people, data] = await Promise.all([load("people/teams.json"), load(`${season}/season.json`).catch(() => null)]);
  if (!isCurrent()) return;
  const all = people.teams;
  const current = (data?.team_standings || []).map((t) => {
    const team = all.find((x) => x.name === t.team_name) || all.find((x) => x.last_season >= season - 1 && livery(x.name) === livery(t.team_name) && livery(x.name).base !== "#888888");
    const drivers = Object.values(data.drivers).filter((d) => d.team === t.team_name);
    return { t, team, drivers, scheme: livery(t.team_name, data.team_colors?.[t.team_name]) };
  });
  app.innerHTML = `
    <div class="hero" style="--c1:#3d7bff;--c2:#2a1660;--stripe:var(--rainbow)">
      <div class="hero-content"><div class="eyebrow">Formula 1 · teams</div><h1>Teams</h1>
      <p class="sub" style="margin:0">The ${season} constructors and every team since 1950. Open a team for its history, records, drivers and a 3D car in its colours.</p></div>
    </div>
    <h2 style="margin-top:20px">${season} teams</h2>
    <div class="team-grid">${current.map(({ t, team, drivers, scheme }) => `
      <a class="team-card" href="${team ? `#/team/${team.id}` : "#/teams"}" style="--b:${scheme.base};--s:${scheme.second};--a:${scheme.accent}">
        <div class="tc-livery"><span></span><span></span><span></span></div>
        <div class="tc-body">
          <div class="pc-pos">P${t.standing_position} · ${num(t.total_points)} pts</div>
          <div class="pc-name">${esc(shortTeam(t.team_name))}</div>
          <div class="pc-team">${drivers.map((d) => esc(d.name)).join(" · ")}</div>
          ${team ? `<div class="pc-stats"><span><b>${team.titles}</b> title${team.titles === 1 ? "" : "s"}</span><span><b>${team.wins}</b> win${team.wins === 1 ? "" : "s"}</span><span>since <b>${team.first_season}</b></span></div>` : ""}
        </div>
      </a>`).join("")}</div>
    <div class="panel" style="margin-top:20px"><h2>All-time teams</h2><div id="all"></div></div>`;
  sortableTable(app.querySelector("#all"), all, [
    { label: "Team", key: "name", render: (r) => `<a href="#/team/${r.id}">${esc(r.name)}</a>` },
    { label: "Nationality", key: "nationality" },
    { label: "Seasons", key: "first_season", render: (r) => (r.first_season === r.last_season ? r.first_season : `${r.first_season}–${r.last_season}`) },
    { label: "Races", key: "entries", num: true },
    { label: "Wins", key: "wins", num: true },
    { label: "Poles", key: "poles", num: true },
    { label: "1-2s", key: "one_twos", num: true },
    { label: "Titles", key: "titles", num: true },
  ], { initial: "wins", search: (r) => `${r.name} ${r.nationality}` });
}

export async function renderTeam(app, { id, isCurrent }) {
  const t = await load(`people/team/${id}.json`);
  if (!isCurrent()) return;
  const scheme = livery(t.name);
  const s = t.stats;
  const last = t.seasons[t.seasons.length - 1];
  const cars = carsOfTeam(t.name); const newest = [...cars].sort((a, b) => b.season - a.season)[0] || null;
  app.innerHTML = `
    <section class="hero profile-hero" style="--c1:${scheme.base};--c2:${scheme.second};--stripe:linear-gradient(90deg,${scheme.base},${scheme.second},${scheme.accent})">
      <div class="hero-content team-head">
        <div>
          <div class="eyebrow">${esc(t.nationality || "")} · ${s.first_season === s.last_season ? s.first_season : `${s.first_season}–${s.last_season}`}</div>
          <h1>${esc(t.name)}</h1>
          <div class="muted">${last.season} drivers: ${last.driver_ids.map((d, i) => `<a href="#/driver/${d}">${esc(last.drivers[i])}</a>`).join(", ")}</div>
          ${t.titles.length ? `<div class="crowns">${t.titles.map((y) => `<span class="crown">🏆 ${y}</span>`).join("")}</div>` : ""}
          ${cars.length ? `<div class="controls" style="margin:14px 0 0">${cars.map((c) => `<a class="btn" href="#/garage/car/${c.season}/${c.id}">${c.season} car: ${esc(c.chassis)} →</a>`).join("")}</div>` : ""}
        </div>
        <div class="car-stage" id="car" title="Drag to spin"></div>
      </div>
    </section>
    <p class="note">${newest && modelFor(newest) ? modelCredit(modelFor(newest)) : "3D car styled on the team's colours; not the official livery."}</p>
    <div class="grid cols-4 stats-2" style="margin-top:12px">
      ${[["Races", s.entries], ["Wins", s.wins], ["Podiums", s.podiums], ["Poles", s.poles], ["One-twos", s.one_twos], ["Constructors' titles", s.titles], ["Drivers' titles", s.driver_titles], ["Drivers", s.drivers]]
        .map(([l, v]) => `<div class="stat"><div class="label">${l}</div><div class="value">${v}</div></div>`).join("")}
    </div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Fun facts</h2><ul class="facts">${t.facts.map((f) => `<li>${esc(f)}</li>`).join("")}</ul></div>
      <div class="panel"><h2>About the team</h2><div id="bio" class="bio muted">Loading from Wikipedia…</div></div>
    </div>
    ${t.seasons.length > 1 ? `<div class="panel" style="margin-top:16px"><h2>Constructors' position by season</h2><div id="career"></div></div>` : ""}
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Most successful drivers</h2><div class="table-wrap"><table><thead><tr><th>Driver</th><th class="num">Wins</th><th class="num">Starts</th></tr></thead>
        <tbody>${t.top_drivers.map((d) => `<tr><td><a href="#/driver/${d.id}">${esc(d.name)}</a></td><td class="num">${d.wins}</td><td class="num">${d.starts}</td></tr>`).join("")}</tbody></table></div></div>
      <div class="panel"><h2>Season by season</h2><div class="table-wrap" style="max-height:420px;overflow-y:auto"><table><thead><tr><th>Season</th><th>Drivers</th><th class="num">Wins</th><th class="num">Points</th><th class="num">Pos</th></tr></thead>
        <tbody>${[...t.seasons].reverse().map((r) => `<tr><td><a href="#/history/${r.season}">${r.season}</a></td><td>${r.driver_ids.map((d, i) => `<a href="#/driver/${d}">${esc(r.drivers[i].split(" ").pop())}</a>`).join(", ")}</td>
          <td class="num">${r.wins}</td><td class="num">${num(r.champ_points)}</td><td class="num">${r.champ_position ? `P${r.champ_position}` : "–"}</td></tr>`).join("")}</tbody></table></div></div>
    </div>`;
  mountCar(app.querySelector("#car"), scheme, { car: newest });
  if (app.querySelector("#career") && t.seasons.some((r) => r.champ_position)) {
    const seasonsOf = t.seasons.filter((r) => r.champ_position).map((r) => r.season);
    const draw = () => lineChart(app.querySelector("#career"), [{
      name: t.name, color: chartColor(scheme), dots: t.seasons.length <= 40, width: 2.5,
      xs: t.seasons.filter((r) => r.champ_position).map((r) => r.season),
      ys: t.seasons.filter((r) => r.champ_position).map((r) => r.champ_position),
    }], { height: 220, invertY: true, yMin: 1, yTicks: positionTicks(t.seasons.map((r) => r.champ_position || 0)), yFormat: (v) => `P${v}`, xLabel: "Season", tooltipFormat: (v) => `P${v}`, xFormat: (v) => String(Math.round(v)), xTicks: yearTicks(seasonsOf) });
    draw();
    onResize(draw);
  }
  const wiki = await wikiProfile(t.wiki);
  if (!isCurrent()) return;
  const bio = app.querySelector("#bio");
  if (wiki?.extract) {
    bio.classList.remove("muted");
    bio.innerHTML = `${wiki.extract.split("\n\n").map((p) => `<p>${esc(p)}</p>`).join("")}${wiki.photo ? `<img class="team-photo" src="${wiki.photo.url}" alt=""><div class="credit">${photoCredit(wiki.photo)}</div>` : ""}<p><a href="${wiki.url}" target="_blank" rel="noopener">Read more on Wikipedia →</a></p>`;
  } else bio.textContent = "Couldn't load the description from Wikipedia right now.";
}
