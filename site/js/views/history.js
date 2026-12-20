// Results history back to 1950 (results and standings only: lap data starts in 2025 here).
import { load, esc, num } from "../data.js";

export async function renderHistory(app, { season, index, isCurrent }) {
  const data = await load("history/index.json");
  if (!isCurrent()) return;
  if (season) return renderHistorySeason(app, { season, index, isCurrent, all: data.seasons });
  const decades = [...new Set(data.seasons.map((s) => Math.floor(s.season / 10) * 10))];
  app.innerHTML = `
    <div class="hero" style="--c1:#e10600;--c2:#3a0a0a;--stripe:linear-gradient(90deg,#e10600,#e10600)">
      <div class="hero-content"><div class="eyebrow">1950 to today</div><h1>History</h1>
      <p class="sub" style="margin:0">Every championship season: champions, race winners, podiums and final standings. Lap times, telemetry, replays and 3D views exist only for recent seasons, because F1 did not publish that data before.</p></div>
    </div>
    <div class="controls" style="margin-top:16px"><div class="toggle" id="decades"><button class="active" data-d="all">All</button>${decades.map((d) => `<button data-d="${d}">${d}s</button>`).join("")}</div></div>
    <div class="season-grid" id="seasons"></div>`;
  const draw = (decade) => {
    app.querySelector("#seasons").innerHTML = data.seasons.filter((s) => decade === "all" || Math.floor(s.season / 10) * 10 === Number(decade)).map((s) => `
      <a class="season-card" href="#/history/${s.season}">
        <div class="year">${s.season}</div>
        <div class="champ">${s.champion ? `🏆 ${esc(s.champion)}` : `Leader: ${esc(s.leader || "–")}`}</div>
        <div class="muted">${s.team_champion ? `Constructors: ${esc(s.team_champion)}` : s.season < 1958 ? "No constructors' title yet" : ""}</div>
        <div class="muted small">${s.races} races</div>
      </a>`).join("");
  };
  draw("all");
  app.querySelectorAll("#decades button").forEach((b) => b.addEventListener("click", () => {
    app.querySelectorAll("#decades button").forEach((x) => x.classList.toggle("active", x === b));
    draw(b.dataset.d);
  }));
}

async function renderHistorySeason(app, { season, index, isCurrent, all }) {
  const data = await load(`history/${season}.json`);
  if (!isCurrent()) return;
  const tracked = (index?.seasons || []).some((s) => s.season === season);
  const years = all.map((s) => s.season);
  const i = years.indexOf(season);
  app.innerHTML = `
    <div class="hero" style="--c1:#e10600;--c2:#3a0a0a;--stripe:linear-gradient(90deg,#e10600,#e10600)">
      <div class="hero-content hero-row">
        <div><div class="eyebrow">History</div><h1>${season} season</h1>
        <p class="sub" style="margin:0">${data.races.length} races${data.drivers[0] ? ` · ${all[i]?.champion ? "Champion" : "Leader"}: <a href="#/driver/${data.drivers[0].id}">${esc(data.drivers[0].name)}</a>` : ""}</p></div>
        <div class="controls">
          ${years[i + 1] ? `<a class="btn" href="#/history/${years[i + 1]}">← ${years[i + 1]}</a>` : ""}
          ${years[i - 1] ? `<a class="btn" href="#/history/${years[i - 1]}">${years[i - 1]} →</a>` : ""}
          ${tracked ? `<a class="btn primary" href="#/season/${season}">Full lap data and 3D →</a>` : ""}
        </div>
      </div>
    </div>
    <div class="panel" style="margin-top:16px"><h2>Races</h2><div class="table-wrap"><table>
      <thead><tr><th>Rd</th><th>Grand Prix</th><th>Date</th><th>Winner</th><th>Second</th><th>Third</th><th>Pole</th></tr></thead>
      <tbody>${data.races.map((r) => `<tr><td>${r.round}</td><td>${esc(r.name)}<div class="muted small">${esc(r.circuit)}</div></td><td>${esc(r.date)}</td>
        ${[0, 1, 2].map((k) => `<td>${r.podium[k] ? `<a href="#/driver/${r.podium[k].id}">${esc(r.podium[k].name)}</a><div class="muted small"><a href="#/team/${r.podium[k].team_id}">${esc(r.podium[k].team)}</a></div>` : ""}</td>`).join("")}
        <td>${esc(r.pole || "")}</td></tr>`).join("")}</tbody></table></div></div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Drivers' standings</h2><div class="table-wrap"><table><thead><tr><th>Pos</th><th>Driver</th><th>Team</th><th class="num">Wins</th><th class="num">Pts</th></tr></thead>
        <tbody>${data.drivers.map((d) => `<tr><td class="pos">${d.position || "–"}</td><td><a href="#/driver/${d.id}">${esc(d.name)}</a></td><td>${d.team_id ? `<a href="#/team/${d.team_id}">${esc(d.team || "")}</a>` : ""}</td><td class="num">${d.wins}</td><td class="num">${num(d.points)}</td></tr>`).join("")}</tbody></table></div></div>
      <div class="panel"><h2>Constructors' standings</h2>${data.teams.length ? `<div class="table-wrap"><table><thead><tr><th>Pos</th><th>Team</th><th class="num">Wins</th><th class="num">Pts</th></tr></thead>
        <tbody>${data.teams.map((t) => `<tr><td class="pos">${t.position || "–"}</td><td><a href="#/team/${t.id}">${esc(t.name)}</a></td><td class="num">${t.wins}</td><td class="num">${num(t.points)}</td></tr>`).join("")}</tbody></table></div>` : '<p class="muted">The Constructors\' Championship started in 1958.</p>'}</div>
    </div>`;
}
