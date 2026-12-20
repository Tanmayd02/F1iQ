import { load, esc, teamBar, num } from "../data.js";
import { lineChart } from "../charts.js";
import { onResize } from "../lifecycle.js";
import { trackSvg } from "../tracks.js";

export async function renderSeason(app, { season, isCurrent }) {
  const data = await load(`${season}/season.json`);
  if (!isCurrent()) return;
  const done = data.calendar.filter((r) => r.has_results);
  const leader = data.driver_standings[0];
  const team = data.team_standings[0];
  const next = data.calendar.find((r) => !r.has_results);
  const drivers = data.drivers;

  app.innerHTML = `
    <div class="hero season-hero" style="--c1:#e10600;--c2:#3a0a0a;--stripe:linear-gradient(90deg,#e10600,#e10600)">
      <div class="hero-content hero-row">
        <div>
          <div class="eyebrow">Formula 1 · ${season}</div>
          <h1>${season} season</h1>
          <p class="sub" style="margin:0">${done.length} of ${data.calendar.length} rounds complete${next ? ` · next: ${esc(next.name)} (${esc(next.date)})` : " · season complete"}</p>
        </div>
        <div class="controls">
          <a class="btn primary" href="#/compare/${season}/${done[done.length - 1]?.round || 1}">Compare drivers on track →</a>
          <a class="btn" href="#/race/${season}/${done[done.length - 1]?.round || 1}/3d">3D race view</a>
          <a class="btn" href="#/h2h/${season}">Head-to-head</a>
          <a class="btn" href="#/whatif/${season}">What if?</a>
        </div>
      </div>
    </div>
    <div style="height:16px"></div>
    <div class="grid cols-4">
      <div class="stat"><div class="label">${next ? "Leader" : "Champion"}</div><div class="value">${esc(leader?.full_name || "–")}</div><div class="detail">${num(leader?.total_points)} pts · ${leader?.wins ?? 0} wins</div></div>
      <div class="stat"><div class="label">${next ? "Leading team" : "Constructors' champion"}</div><div class="value">${esc(team?.team_name || "–")}</div><div class="detail">${num(team?.total_points)} pts</div></div>
      <div class="stat"><div class="label">Gap P1 to P2</div><div class="value">${num((leader?.total_points ?? 0) - (data.driver_standings[1]?.total_points ?? 0))} pts</div><div class="detail">${esc(data.driver_standings[1]?.full_name || "")}</div></div>
      <div class="stat"><div class="label">Different winners</div><div class="value">${new Set(done.map((r) => r.winner).filter(Boolean)).size}</div><div class="detail">${done.filter((r) => r.sprint).length} sprint weekends</div></div>
    </div>

    <div class="panel" style="margin-top:16px">
      <div class="controls" style="justify-content:space-between">
        <h2 style="margin:0">Championship fight</h2>
        <div class="toggle" id="prog-toggle"><button data-k="drivers" class="active">Drivers</button><button data-k="teams">Teams</button></div>
      </div>
      <div id="progression"></div>
      <p class="note">Cumulative points after each round, Grand Prix plus Sprint. Hover to see the order after any round.</p>
    </div>

    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Drivers' standings</h2><div class="table-wrap" id="drivers-table"></div></div>
      <div class="panel"><h2>Constructors' standings</h2><div class="table-wrap" id="teams-table"></div>
        <h2 style="margin-top:20px">Teammate head-to-head</h2><div class="table-wrap" id="h2h"></div></div>
    </div>

    <div class="panel" style="margin-top:16px"><h2>Calendar</h2><div class="calendar" id="calendar"></div></div>
  `;

  app.querySelector("#drivers-table").innerHTML = `
    <table><thead><tr><th>Pos</th><th>Driver</th><th class="num">Pts</th><th class="num">GP</th><th class="num">Sprint</th><th class="num">Wins</th><th class="num">Podiums</th><th class="num">DNF</th><th class="num">Avg finish</th></tr></thead>
    <tbody>${data.driver_standings.map((d) => `
      <tr><td class="pos">${d.standing_position}</td>
      <td>${teamBar(drivers[d.driver_code]?.color)}<a href="#/drivers/${season}/${d.driver_code}">${esc(d.full_name)}</a> <span class="muted">${esc(d.team_name)}</span></td>
      <td class="num"><b>${num(d.total_points)}</b></td><td class="num">${num(d.race_points)}</td><td class="num">${num(d.sprint_points)}</td>
      <td class="num">${d.wins}</td><td class="num">${d.podiums}</td><td class="num">${d.dnfs}</td><td class="num">${num(d.avg_finish_position, 1)}</td></tr>`).join("")}
    </tbody></table>`;

  app.querySelector("#teams-table").innerHTML = `
    <table><thead><tr><th>Pos</th><th>Team</th><th class="num">Pts</th><th class="num">GP</th><th class="num">Sprint</th><th class="num">Wins</th><th class="num">Podiums</th></tr></thead>
    <tbody>${data.team_standings.map((t) => `
      <tr><td class="pos">${t.standing_position}</td><td>${teamBar(data.team_colors[t.team_name])}${esc(t.team_name)}</td>
      <td class="num"><b>${num(t.total_points)}</b></td><td class="num">${num(t.race_points)}</td><td class="num">${num(t.sprint_points)}</td>
      <td class="num">${t.wins}</td><td class="num">${t.podiums}</td></tr>`).join("")}
    </tbody></table>`;

  app.querySelector("#h2h").innerHTML = data.head_to_head.length ? `
    <table><thead><tr><th>Team</th><th>Drivers</th><th class="num">Quali</th><th class="num">Race</th></tr></thead><tbody>
    ${data.head_to_head.map((h) => `<tr><td>${teamBar(data.team_colors[h.team])}${esc(h.team)}</td><td><a href="#/h2h/${season}/${h.a},${h.b}">${esc(h.a)} v ${esc(h.b)}</a></td>
      <td class="num">${h.quali_a} – ${h.quali_b}</td><td class="num">${h.race_a} – ${h.race_b}</td></tr>`).join("")}
    </tbody></table><p class="note">Only rounds where both regular drivers started.</p>` : '<div class="muted">No data</div>';

  app.querySelector("#calendar").innerHTML = data.calendar.map((r) => `
    <a class="race-card ${r.has_results ? "" : "future"}" href="${r.has_results ? `#/race/${season}/${r.round}` : "javascript:void(0)"}">
      ${r.track ? trackSvg(r.track, { width: 120, height: 70, stroke: r.has_results ? "#e10600" : "#666", className: "card-track" }) : ""}
      <div class="round">Round ${r.round} ${r.sprint ? '<span class="badge sprint">Sprint</span>' : ""}</div>
      <div class="name">${esc(r.name)}</div>
      <div class="meta"><span>${esc(r.date || "")}</span><span>${r.winner ? `🏆 ${esc(r.winner)}` : ""}</span></div>
    </a>`).join("");

  const progression = data.progression;
  const roundNames = Object.fromEntries(data.calendar.map((r) => [r.round, r.name]));
  let mode = "drivers";
  const draw = () => {
    const container = app.querySelector("#progression");
    if (!container) return;
    const entries = mode === "drivers"
      ? data.driver_standings.slice(0, 10).map((d) => ({ key: d.driver_code, color: drivers[d.driver_code]?.color, team: d.team_name }))
      : data.team_standings.map((t) => ({ key: t.team_name, color: data.team_colors[t.team_name] }));
    const seenColors = new Set();
    const series = entries.map((e) => {
      const values = progression[mode][e.key]?.points || [];
      const dashed = seenColors.has(e.color);
      seenColors.add(e.color);
      return { name: e.key, color: e.color || "#888", dashed, xs: progression.rounds, ys: values, label: e.key };
    });
    lineChart(container, series, {
      height: 360,
      xLabel: "Round",
      yLabel: "Points",
      xTicks: progression.rounds,
      tooltipTitle: (x) => `R${x} · ${roundNames[x] || ""}`,
    });
  };
  draw();
  app.querySelectorAll("#prog-toggle button").forEach((button) => button.addEventListener("click", () => {
    mode = button.dataset.k;
    app.querySelectorAll("#prog-toggle button").forEach((b) => b.classList.toggle("active", b === button));
    draw();
  }));
  onResize(draw);
}
