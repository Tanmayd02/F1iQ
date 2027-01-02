// The home page: where the championship stands, the latest race, and the way into everything else.
import { load, esc, teamName, niceDate, num } from "../data.js";
import { lineChart } from "../charts.js";
import { cleanup, onResize } from "../lifecycle.js";
import { trackSvg } from "../tracks.js";
import { photoCredit, wikiPhotos } from "../wiki.js";
import { circuitScene, fieldAtFlag } from "../circuit.js";

const PLACES = { Australian: "Australia", Chinese: "China", Japanese: "Japan", Canadian: "Canada", Austrian: "Austria", British: "Britain", Belgian: "Belgium", Hungarian: "Hungary", Dutch: "Netherlands", Italian: "Italy", Spanish: "Spain" };
/** "Australian Grand Prix" -> "Australia"; races named after a place keep their name. */
const place = (name) => { const short = (name || "").replace(" Grand Prix", ""); return PLACES[short] || short; };
const surname = (name) => (name || "").split(" ").slice(-1)[0];
/** The timing tower's way of showing a driver: position, team colour, three-letter code. */
const tower = (position, color, code) => `<span class="tower" style="--c:${esc(color || "#888")}"><b>${position}</b><i></i><span>${esc(code)}</span></span>`;
const arrow = '<svg class="go" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg>';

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

  const order = Object.fromEntries(data.team_standings.map((t) => [t.team_name, t.standing_position]));
  const battles = [...data.head_to_head].sort((a, b) => (order[a.team] ?? 99) - (order[b.team] ?? 99));
  const color = (code) => drivers[code]?.color || "#888";

  app.innerHTML = `<div class="home">
    <section class="home-hero">
      <div class="home-copy">
        ${leader ? `<div class="home-who"><span class="home-face" id="champ-photo" style="--c:${color(leader.driver_code)}"></span><div>${tower(1, color(leader.driver_code), leader.driver_code)}<small>${esc(leader.full_name)}, ${esc(teamName(leader.team_name))}</small></div></div>
        <h1>${esc(surname(leader.full_name))} ${next ? `leads the ${season} championship` : `is the ${season} World Champion`}</h1>
        <p class="home-line">${margin ? `${num(margin)} points clear of ${esc(second?.full_name || "")}` : `Level on points with ${esc(second?.full_name || "")}`} after ${next ? `${done.length} of ${data.calendar.length}` : done.length} rounds</p>
        <div class="controls"><a class="btn primary" href="#/analysis/${season}">Season analysis</a><a class="btn" href="#/drivers/${season}/${leader.driver_code}">${esc(surname(leader.full_name))}'s season</a></div>
        <dl class="home-stats">
          <div><dt>Points</dt><dd>${num(leader.total_points)}</dd></div><div><dt>Wins</dt><dd>${leader.wins ?? 0}</dd></div>
          <div><dt>Podiums</dt><dd>${leader.podiums ?? 0}</dd></div><div><dt>Different winners</dt><dd>${winners}</dd></div>
        </dl>` : `<h1>The ${season} season has not started yet</h1>${next ? `<p class="home-line">First race: ${esc(next.name)}, ${esc(niceDate(next.date))}</p>` : ""}
        <div class="controls"><a class="btn primary" href="#/season/${season - 1}">${season - 1} season</a></div>`}
      </div>
      ${last || next?.track ? `<figure class="home-circuit"><div class="circuit" id="circuit"></div><figcaption id="circuit-note"></figcaption></figure>` : ""}
    </section>

    <div class="home-two">
      ${last ? `<section class="last-race">
        <p class="kicker">${next ? "Latest race" : "Season finale"}, ${esc(niceDate(last.date))}</p>
        <h2>${esc(last.name)}</h2>
        <ol class="top3">${podium.map(({ code, r }) => `<li><a href="#/drivers/${season}/${code}">${tower(r.finish, color(code), code)}<span class="full">${esc(drivers[code]?.name || code)}</span><small>${esc(teamName(r.team))}</small><em data-gap="${esc(code)}"></em></a></li>`).join("")}</ol>
        <div class="controls"><a class="btn" href="#/race/${season}/${last.round}">How it was won</a>${last.has_tracking ? `<a class="btn" href="#/race/${season}/${last.round}/replay">Replay</a><a class="btn" href="#/race/${season}/${last.round}/3d">3D view</a>` : ""}</div>
      </section>` : ""}
      <nav class="ways" aria-label="More to explore">
        ${next ? `<div class="way next"><b>Next: ${esc(next.name)}</b><span>${esc(niceDate(next.date))}, ${esc(next.location || next.country)}${next.sprint ? ", sprint weekend" : ""}</span></div>` : ""}
        <a class="way" href="#/compare/${season}/${last?.round || 1}"><b>Compare laps</b><span>Race two or more qualifying laps on the real track</span>${arrow}</a>
        <a class="way" href="#/h2h/${season}"><b>Head-to-head</b><span>Any two drivers over the whole season</span>${arrow}</a>
        <a class="way" href="#/whatif/${season}"><b>What if?</b><span>Change a result and see who wins the title</span>${arrow}</a>
        <a class="way" href="#/garage"><b>Garage</b><span>Every car, livery, blueprint and upgrade</span>${arrow}</a>
        <a class="way" href="#/games/drive"><b>Race the field</b><span>Drive against the grid yourself</span>${arrow}</a>
      </nav>
    </div>

    <section class="block">
      <div class="panel-head"><h2>Championship fight</h2>
        <div class="controls"><div class="toggle" id="prog-toggle"><button data-k="drivers" class="active">Drivers</button><button data-k="teams">Teams</button></div>
        <div class="toggle" id="prog-mode"><button data-m="points" class="active">Points</button><button data-m="gap">Gap to leader</button></div></div></div>
      <div id="progression"></div>
      <p class="note">Points after each round, Grands Prix and Sprints. Move along the chart to see the order at any point.</p>
    </section>

    <div class="home-tables">
      <section class="block"><h2>Drivers</h2><div class="table-wrap"><table class="standings"><thead><tr><th colspan="2">${tower("Pos", "transparent", "Driver")}</th><th class="num">Wins</th><th class="num wide">Podiums</th><th class="num wide">Sprint pts</th><th class="num wide">DNF</th><th class="num">Points</th></tr></thead>
        <tbody>${data.driver_standings.map((d) => `<tr style="--w:${(d.total_points / maxPoints) * 100}%">
          <td class="who" colspan="2"><a href="#/drivers/${season}/${d.driver_code}">${tower(d.standing_position, color(d.driver_code), d.driver_code)}<span class="full">${esc(d.full_name)}</span><small>${esc(teamName(d.team_name))}</small></a></td>
          <td class="num">${d.wins || ""}</td><td class="num wide">${d.podiums || ""}</td><td class="num wide">${d.sprint_points ? num(d.sprint_points) : ""}</td><td class="num wide">${d.dnfs || ""}</td><td class="num pts"><b>${num(d.total_points)}</b><i></i></td></tr>`).join("")}</tbody></table></div></section>
      <div>
        <section class="block"><h2>Constructors</h2><div class="table-wrap"><table class="standings"><thead><tr><th colspan="2">${tower("Pos", "transparent", "Team")}</th><th class="num">Wins</th><th class="num">Podiums</th><th class="num">Points</th></tr></thead>
          <tbody>${data.team_standings.map((t) => `<tr style="--w:${(t.total_points / maxTeam) * 100}%"><td class="who" colspan="2">${tower(t.standing_position, data.team_colors[t.team_name], teamName(t.team_name))}</td>
            <td class="num">${t.wins || ""}</td><td class="num">${t.podiums || ""}</td><td class="num pts"><b>${num(t.total_points)}</b><i></i></td></tr>`).join("")}</tbody></table></div>
          ${teamSecond ? `<p class="note">${esc(teamName(team.team_name))} ${next ? "lead" : "won"} by ${num(team.total_points - teamSecond.total_points)} points</p>` : ""}</section>
        <section class="block"><h2>Teammate battles</h2>${battles.length ? `<div class="mates-key"><span></span><b>Qualifying</b><b>Races</b></div>${battles.map((h) => `
          <a class="mates" href="#/h2h/${season}/${h.a},${h.b}" style="--c:${data.team_colors[h.team] || "#888"}"><span class="mates-who"><i></i>${esc(h.a)}<small>v</small>${esc(h.b)}</span>${split(h.quali_a, h.quali_b)}${split(h.race_a, h.race_b)}</a>`).join("")}
          <p class="note">Only rounds both drivers started for that team. The filled part is the first driver's share.</p>` : '<div class="muted">No data yet</div>'}</section>
      </div>
    </div>

    <section class="block"><div class="panel-head"><h2>Races</h2>${done.length ? '<p class="note">Each circuit is drawn in the winning team\'s colour</p>' : ""}</div><div class="rounds" id="calendar">${data.calendar.map((r) => {
      const inner = `${r.track ? trackSvg(r.track, { width: 160, height: 88, stroke: r.winner ? color(r.winner) : "#5a5a55", strokeWidth: 3 }) : "<span></span>"}
        <b>${esc(place(r.name))}</b><span class="when">${esc(niceDate(r.date, false))}${r.sprint ? ", sprint" : ""}</span>${r.winner ? tower(1, color(r.winner), r.winner) : `<span class="when">Round ${r.round}</span>`}`;
      return r.has_results ? `<a class="round" href="#/race/${season}/${r.round}" aria-label="Round ${r.round}, ${esc(r.name)}, won by ${esc(drivers[r.winner]?.name || r.winner || "")}">${inner}</a>` : `<div class="round future">${inner}</div>`;
    }).join("")}</div></section>
  </div>`;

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
      return { name: e.label, color: e.color || "#888", dashed, width: e === entries[0] ? 3.5 : 1.5, opacity: e === entries[0] ? 1 : e === entries[1] ? 0.85 : 0.5, xs: progression.rounds, ys: mode === "gap" ? points.map((p, i) => p - top[i]) : points, label: e.label };
    });
    lineChart(container, series, { height: app.clientWidth < 640 ? 320 : 400, title: "Championship points by round", xLabel: "Round", yLabel: mode === "gap" ? "Points behind the leader" : "Points", xTicks: progression.rounds, tooltipTitle: (x) => `R${x} · ${roundNames[x] || ""}` });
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

  // The circuit and the leader's photo load after the page, so neither holds it up.
  const pad = String(last?.round ?? 0).padStart(2, "0");
  const [race, track, people] = await Promise.all([
    last ? load(`${season}/${pad}/race.json`).catch(() => null) : null,
    last?.has_tracking ? load(`${season}/${pad}/track3d.json`).catch(() => null) : null,
    load("people/drivers.json").catch(() => null),
  ]);
  if (!isCurrent()) return;
  if (last || next?.track) showCircuit(app, { race, track, last: last || next, season, leader, drivers });

  const person = people?.drivers.find((d) => d.code === leader?.driver_code && d.last_season >= season - 1);
  const photo = person?.wiki ? (await wikiPhotos([person.wiki], 640).catch(() => ({})))[person.wiki] : null;
  const slot = app.querySelector("#champ-photo");
  if (photo && isCurrent() && slot) {
    const image = new Image();
    image.alt = leader.full_name;
    image.onload = () => { slot.append(image); slot.classList.add("ready"); app.querySelector("#circuit-note")?.insertAdjacentHTML("beforeend", `<span class="credit">${photoCredit(photo)}</span>`); };
    image.src = photo.url;
  }
}

/** The latest circuit in relief with the lead-lap field on it, or its flat outline when there is no timing data. */
function showCircuit(app, { race, track, last, season, leader, drivers }) {
  const box = app.querySelector("#circuit");
  const note = app.querySelector("#circuit-note");
  if (!track) {
    box.innerHTML = trackSvg(last.track, { width: 600, height: 380, stroke: "#5a5a55", strokeWidth: 8 });
    note.innerHTML = `<span>${esc(last.location || last.name)}</span>`;
    return;
  }
  const field = fieldAtFlag(race);
  for (const c of field) {
    const gap = app.querySelector(`[data-gap="${c.code}"]`);
    if (gap && c.gap) gap.textContent = `+${c.gap.toFixed(3)}`;
  }
  // A gap in seconds becomes a share of the lap through the winner's last lap (or the best lap, if that one was slow).
  const best = Math.min(...(race?.sessions?.race?.summary || []).map((s) => s.best_lap_s).filter(Boolean));
  const final = race?.sessions?.race?.laps?.[field[0]?.code]?.time?.findLast((t) => t != null);
  const lapSeconds = final && final < best * 1.15 ? final : Number.isFinite(best) ? best : 90;
  const cars = field.map((c) => ({ ...c, color: drivers[c.code]?.color || "#888888", tag: c.finish <= 3 || c.code === leader?.driver_code, href: `#/drivers/${season}/${c.code}` }));
  const winner = drivers[field[0]?.code]?.name;
  const label = `${last.location} circuit in relief${winner ? `, with the ${field.length} cars on the lead lap placed by their gap as ${winner} crossed the line` : ""}`;
  const scene = circuitScene(box, track, cars, { lapSeconds, label, paint: drivers[field[0]?.code]?.color });
  note.innerHTML = `<span>${esc(last.location)}${winner ? ` as ${esc(surname(winner))} took the flag. The ${field.length} cars on the lead lap are placed by their finishing gap` : ""}. Heights are exaggerated.</span>`;
  onResize(scene.redraw);
  cleanup.push(scene.stop);
  document.fonts?.ready.then(() => { if (box.isConnected && box.classList.contains("ready")) scene.redraw(); });
}

function split(a, b) {
  return `<span class="split"><b class="${a >= b ? "ahead" : ""}">${a}</b><span><i style="width:${(a / (a + b || 1)) * 100}%"></i></span><b class="${b >= a ? "ahead" : ""}">${b}</b></span>`;
}
