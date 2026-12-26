// The home page: where the championship stands, the latest race, and the way into everything else.
import { load, esc, teamBar, teamName, niceDate, num } from "../data.js";
import { lineChart } from "../charts.js";
import { onResize } from "../lifecycle.js";
import { trackSvg } from "../tracks.js";
import { photoCredit, wikiPhotos } from "../wiki.js";

const short = (name) => (name || "").replace(" Grand Prix", "");

export async function renderSeason(app, { season, isCurrent }) {
  const data = await load(`${season}/season.json`);
  if (!isCurrent()) return;
  const done = data.calendar.filter((r) => r.has_results);
  const [leader, second] = data.driver_standings;
  const [team, teamSecond] = data.team_standings;
  const next = data.calendar.find((r) => !r.has_results);
  const last = done[done.length - 1];
  const drivers = data.drivers;
  const margin = (leader?.total_points ?? 0) - (second?.total_points ?? 0);
  const podium = last ? Object.entries(data.driver_rounds).map(([code, rounds]) => ({ code, r: rounds.find((x) => x.round === last.round) }))
    .filter((x) => x.r?.finish <= 3).sort((a, b) => a.r.finish - b.r.finish) : [];
  const winners = new Set(done.map((r) => r.winner).filter(Boolean)).size;
  const maxPoints = data.driver_standings[0]?.total_points || 1;
  const maxTeam = data.team_standings[0]?.total_points || 1;

  app.innerHTML = `
    <section class="home-hero" style="--c:${drivers[leader?.driver_code]?.color || "#3d7bff"}">
      <div class="home-copy">
        <div class="eyebrow">${season} Formula 1 season · ${next ? `${done.length} of ${data.calendar.length} rounds done` : "final standings"}</div>
        <h1>${esc(leader?.full_name || `${season} season`)}</h1>
        <p class="home-line">${leader ? `${next ? "leads the championship" : "World Champion"}, ${margin ? `${num(margin)} points clear of ${esc(second?.full_name || "")}` : `level on points with ${esc(second?.full_name || "")}`}` : "The season has not started yet."}</p>
        ${leader ? `<dl class="home-stats">
          <div><dt>Points</dt><dd>${num(leader?.total_points)}</dd></div><div><dt>Wins</dt><dd>${leader?.wins ?? 0}</dd></div>
          <div><dt>Podiums</dt><dd>${leader?.podiums ?? 0}</dd></div><div><dt>Different winners</dt><dd>${winners}</dd></div>
        </dl>
        <div class="controls"><a class="btn primary" href="#/analysis/${season}">Season analysis →</a><a class="btn" href="#/drivers/${season}/${leader?.driver_code || ""}">${esc(leader.driver_code)}'s season</a></div>` : `<div class="controls"><a class="btn primary" href="#/season/${season - 1}">${season - 1} season →</a></div>`}
      </div>
      <div class="home-photo" id="champ-photo"><span>${esc(drivers[leader?.driver_code]?.number || "")}</span></div>
    </section>

    <div class="grid home-two">
      ${last ? `<section class="panel last-race">
        <div class="lr-track">${trackSvg(last.track, { width: 300, height: 190, stroke: "#5b9bff", strokeWidth: 4 })}</div>
        <div class="eyebrow">${next ? "Latest race" : "Season finale"} · ${esc(niceDate(last.date))}</div>
        <h2 class="plain">${esc(last.name)}</h2>
        <ol class="top3">${podium.map(({ code, r }) => `<li style="--c:${drivers[code]?.color || "#888"}"><b>${r.finish}</b><a href="#/drivers/${season}/${code}">${esc(drivers[code]?.name || code)}</a><span>${esc(teamName(r.team))}</span></li>`).join("")}</ol>
        <div class="controls"><a class="btn primary" href="#/race/${season}/${last.round}">How it was won →</a>${last.has_tracking ? `<a class="btn" href="#/race/${season}/${last.round}/replay">Replay</a><a class="btn" href="#/race/${season}/${last.round}/3d">3D view</a>` : ""}</div>
      </section>` : ""}
      <nav class="ways" aria-label="More to explore">
        ${next ? `<div class="way next"><b>Next: ${esc(next.name)}</b><span>${esc(niceDate(next.date))} · ${esc(next.location || next.country)}${next.sprint ? " · Sprint weekend" : ""}</span></div>` : ""}
        <a class="way" href="#/compare/${season}/${last?.round || 1}"><b>Compare laps</b><span>Race two or more qualifying laps on the real track</span></a>
        <a class="way" href="#/h2h/${season}"><b>Head-to-head</b><span>Any two drivers over the whole season</span></a>
        <a class="way" href="#/whatif/${season}"><b>What if?</b><span>Change a result and see who wins the title</span></a>
        <a class="way" href="#/garage"><b>Garage</b><span>Every car, livery, blueprint and upgrade</span></a>
        <a class="way" href="#/games/drive"><b>Race the field</b><span>Drive against the grid yourself</span></a>
      </nav>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>Championship fight</h2>
        <div class="controls"><div class="toggle" id="prog-toggle"><button data-k="drivers" class="active">Drivers</button><button data-k="teams">Teams</button></div>
        <div class="toggle" id="prog-mode"><button data-m="points" class="active">Points</button><button data-m="gap">Gap to leader</button></div></div></div>
      <div id="progression"></div>
      <p class="note">Points after each round, Grands Prix and Sprints. Move along the chart to see the order at any point.</p>
    </div>

    <div class="grid cols-2">
      <div class="panel"><h2>Drivers</h2><div class="table-wrap"><table class="standings"><thead><tr><th>Pos</th><th>Driver</th><th class="num">Wins</th><th class="num wide">Podiums</th><th class="num wide">Sprint pts</th><th class="num wide">DNF</th><th class="num">Points</th></tr></thead>
        <tbody>${data.driver_standings.map((d) => `<tr style="--c:${drivers[d.driver_code]?.color || "#888"};--w:${(d.total_points / maxPoints) * 100}%"><td class="pos">${d.standing_position}</td>
          <td class="who"><a href="#/drivers/${season}/${d.driver_code}">${teamBar(drivers[d.driver_code]?.color)}<span><b>${esc(d.full_name)}</b><small>${esc(teamName(d.team_name))}</small></span></a></td>
          <td class="num">${d.wins || ""}</td><td class="num wide">${d.podiums || ""}</td><td class="num wide">${d.sprint_points ? num(d.sprint_points) : ""}</td><td class="num wide">${d.dnfs || ""}</td><td class="num pts"><b>${num(d.total_points)}</b><i></i></td></tr>`).join("")}</tbody></table></div></div>
      <div>
        <div class="panel"><h2>Constructors</h2><div class="table-wrap"><table class="standings"><thead><tr><th>Pos</th><th>Team</th><th class="num">Wins</th><th class="num">Podiums</th><th class="num">Points</th></tr></thead>
          <tbody>${data.team_standings.map((t) => `<tr style="--c:${data.team_colors[t.team_name] || "#888"};--w:${(t.total_points / maxTeam) * 100}%"><td class="pos">${t.standing_position}</td><td class="who">${teamBar(data.team_colors[t.team_name])}<b>${esc(teamName(t.team_name))}</b></td>
            <td class="num">${t.wins || ""}</td><td class="num">${t.podiums || ""}</td><td class="num pts"><b>${num(t.total_points)}</b><i></i></td></tr>`).join("")}</tbody></table></div>
          ${teamSecond ? `<p class="note">${esc(teamName(team.team_name))} ${next ? "lead" : "won"} by ${num(team.total_points - teamSecond.total_points)} points.</p>` : ""}</div>
        <div class="panel"><h2>Teammate battles</h2>${data.head_to_head.length ? `<div class="mates-key"><span></span><b>Qualifying</b><b>Races</b></div>${data.head_to_head.map((h) => `
          <a class="mates" href="#/h2h/${season}/${h.a},${h.b}" style="--c:${data.team_colors[h.team] || "#888"}"><span class="mates-who">${teamBar(data.team_colors[h.team])}${esc(h.a)} v ${esc(h.b)}</span>${split(h.quali_a, h.quali_b)}${split(h.race_a, h.race_b)}</a>`).join("")}
          <p class="note">Only rounds both drivers started for that team. The filled part is the first driver's share.</p>` : '<div class="muted">No data yet</div>'}</div>
      </div>
    </div>

    <div class="panel"><h2>Races</h2><div class="calendar" id="calendar">${data.calendar.map((r) => {
      const inner = `${r.track ? trackSvg(r.track, { width: 120, height: 70, stroke: r.has_results ? "#5b9bff" : "#7382a8", className: "card-track" }) : ""}
        <div class="round">Round ${r.round} ${r.sprint ? '<span class="badge sprint">Sprint</span>' : ""}</div><div class="name">${esc(short(r.name))}</div>
        <div class="meta"><span>${esc(niceDate(r.date, false))}</span><span>${r.winner ? `${teamBar(drivers[r.winner]?.color)}${esc((drivers[r.winner]?.name || r.winner).split(" ").slice(-1)[0])}` : ""}</span></div>`;
      return r.has_results ? `<a class="race-card" href="#/race/${season}/${r.round}">${inner}</a>` : `<div class="race-card future">${inner}</div>`;
    }).join("")}</div></div>`;

  const { progression } = data;
  const roundNames = Object.fromEntries(data.calendar.map((r) => [r.round, r.name]));
  let who = "drivers"; let mode = "points";
  const draw = () => {
    const container = app.querySelector("#progression");
    if (!container) return;
    const entries = who === "drivers"
      ? data.driver_standings.slice(0, 10).map((d) => ({ key: d.driver_code, label: d.driver_code, color: drivers[d.driver_code]?.color }))
      : data.team_standings.map((t) => ({ key: t.team_name, label: teamName(t.team_name), color: data.team_colors[t.team_name] }));
    const all = Object.values(progression[who]).map((p) => p.points);
    const top = progression.rounds.map((_, i) => Math.max(...all.map((p) => p[i] ?? 0)));
    const used = new Set();
    const series = entries.map((e) => {
      const points = progression[who][e.key]?.points || [];
      const dashed = used.has(e.color);
      used.add(e.color);
      return { name: e.label, color: e.color || "#888", dashed, xs: progression.rounds, ys: mode === "gap" ? points.map((p, i) => p - top[i]) : points, label: e.label };
    });
    lineChart(container, series, { height: 380, title: "Championship points by round", xLabel: "Round", yLabel: mode === "gap" ? "Points behind the leader" : "Points", xTicks: progression.rounds, tooltipTitle: (x) => `R${x} · ${roundNames[x] || ""}` });
  };
  const bind = (id, set) => app.querySelectorAll(`#${id} button`).forEach((button) => button.addEventListener("click", () => {
    set(button.dataset);
    app.querySelectorAll(`#${id} button`).forEach((b) => b.classList.toggle("active", b === button));
    draw();
  }));
  bind("prog-toggle", (d) => { who = d.k; });
  bind("prog-mode", (d) => { mode = d.m; });
  if (progression.rounds.length) draw(); else app.querySelector("#progression").innerHTML = '<div class="empty">Starts after the first race.</div>';
  onResize(draw);

  // The leader's photo loads after the page, so a slow Wikipedia never holds the page up.
  const people = await load("people/drivers.json").catch(() => null);
  const person = people?.drivers.find((d) => d.code === leader?.driver_code && d.last_season >= season - 1);
  const photo = person?.wiki ? (await wikiPhotos([person.wiki], 640).catch(() => ({})))[person.wiki] : null;
  const slot = app.querySelector("#champ-photo");
  if (photo && isCurrent() && slot) {
    const image = new Image();
    image.alt = "";
    image.onload = () => { slot.append(image); slot.insertAdjacentHTML("beforeend", `<div class="credit">${photoCredit(photo)}</div>`); requestAnimationFrame(() => slot.classList.add("ready")); };
    image.src = photo.url;
  }
}

function split(a, b) {
  return `<span class="split"><b>${a}</b><span><i style="width:${(a / (a + b || 1)) * 100}%"></i></span><b>${b}</b></span>`;
}
