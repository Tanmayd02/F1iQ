import { load, esc, num, teamBar, teamName } from "../data.js";
import { lineChart } from "../charts.js";
import { onResize } from "../lifecycle.js";

export async function renderDrivers(app, { season, driver, isCurrent }) {
  const data = await load(`${season}/season.json`);
  if (!isCurrent()) return;
  const standings = data.driver_standings;
  const code = driver && data.driver_rounds[driver] ? driver : standings[0]?.driver_code;
  const info = data.drivers[code] || {};
  const rounds = data.driver_rounds[code] || [];
  const standing = standings.find((d) => d.driver_code === code) || {};
  const names = Object.fromEntries(data.calendar.map((r) => [r.round, r.name]));

  // Teammate: the driver who shared the team for the most rounds.
  const teamByRound = Object.fromEntries(rounds.map((r) => [r.round, r.team]));
  const counts = {};
  for (const [other, list] of Object.entries(data.driver_rounds)) {
    if (other === code) continue;
    counts[other] = list.filter((r) => teamByRound[r.round] === r.team).length;
  }
  const teammate = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
  const mateRounds = Object.fromEntries((data.driver_rounds[teammate] || []).map((r) => [r.round, r]));

  const finishes = rounds.filter((r) => r.result === "finished").map((r) => r.finish);
  const qualis = rounds.map((r) => r.quali).filter(Boolean);
  let qualiH2H = [0, 0]; let raceH2H = [0, 0];
  for (const r of rounds) {
    const m = mateRounds[r.round];
    if (!m || m.team !== r.team) continue;
    if (r.quali && m.quali) qualiH2H[r.quali < m.quali ? 0 : 1] += 1;
    if (r.finish && m.finish) raceH2H[r.finish < m.finish ? 0 : 1] += 1;
  }

  app.innerHTML = `
    <div class="hero" style="--c1:${info.color || "#3d7bff"};--c2:#1a2545;--stripe:${info.color || "#3d7bff"}"><div class="hero-content hero-row">
      <div><div class="eyebrow">${season} · ${esc(teamName(info.team || standing.team_name))}${info.number ? ` · #${esc(info.number)}` : ""}</div><h1>${esc(info.name || standing.full_name || code)}</h1>
        <div class="muted">${teammate ? `<a href="#/h2h/${season}/${code},${teammate}">Head-to-head with ${esc(teammate)} →</a>` : ""}</div></div>
      <select id="driver" aria-label="Driver">${standings.map((d) => `<option value="${d.driver_code}" ${d.driver_code === code ? "selected" : ""}>${d.standing_position}. ${esc(d.full_name)}</option>`).join("")}</select>
    </div></div>
    <div class="grid stat-row" style="margin-top:16px">
      <div class="stat"><div class="label">Championship</div><div class="value">P${standing.standing_position ?? "–"}</div><div class="detail">${num(standing.total_points)} pts (${num(standing.sprint_points)} from sprints)</div></div>
      <div class="stat"><div class="label">Wins / podiums</div><div class="value">${standing.wins ?? 0} / ${standing.podiums ?? 0}</div><div class="detail">Best finish P${finishes.length ? Math.min(...finishes) : "–"}</div></div>
      <div class="stat"><div class="label">Average qualifying</div><div class="value">${qualis.length ? (qualis.reduce((a, b) => a + b, 0) / qualis.length).toFixed(1) : "–"}</div><div class="detail">Average finish ${num(standing.avg_finish_position, 1)}</div></div>
      <div class="stat"><div class="label">vs ${esc(teammate || "teammate")}</div><div class="value">${qualiH2H[0]}–${qualiH2H[1]} quali</div><div class="detail">${raceH2H[0]}–${raceH2H[1]} in races · ${standing.dnfs ?? 0} DNFs</div></div>
    </div>
    <div class="panel" style="margin-top:16px"><h2>Qualifying and race positions</h2><div id="positions"></div></div>
    <div class="panel"><h2>Points against ${esc(teammate || "teammate")}</h2><div id="points"></div></div>
    <div class="panel"><h2>Weekend by weekend</h2><div class="table-wrap"><table><thead><tr><th>Round</th><th>Grand Prix</th><th class="num">Quali</th><th class="num">Grid</th><th class="num">Finish</th><th>Status</th><th class="num">Sprint</th><th class="num">Points</th></tr></thead><tbody>
      ${rounds.map((r) => `<tr><td>${r.round}</td><td><a href="#/race/${season}/${r.round}">${esc(names[r.round] || "")}</a></td>
        <td class="num">${r.quali ? `P${num(r.quali)}` : "–"}</td><td class="num">${r.grid > 0 ? `P${num(r.grid)}` : "Pit"}</td>
        <td class="num"><b>${/^\d+$/.test(r.classified) ? `P${r.classified}` : esc(r.classified)}</b></td><td>${esc(r.status)}</td>
        <td class="num">${r.sprint_finish ? `P${num(r.sprint_finish)}` : ""}</td><td class="num">${num((r.points || 0) + (r.sprint_points || 0))}</td></tr>`).join("")}
    </tbody></table></div></div>`;

  app.querySelector("#driver").addEventListener("change", (e) => { location.hash = `#/drivers/${season}/${e.target.value}`; });

  const draw = () => {
    const xs = rounds.map((r) => r.round);
    lineChart(app.querySelector("#positions"), [
      { name: "Qualifying", color: "#c9d3ee", dashed: true, xs, ys: rounds.map((r) => r.quali ?? null) },
      { name: "Finish", color: info.color || "#e10600", dots: 3.5, width: 2.5, xs, ys: rounds.map((r) => (r.result === "finished" ? r.finish : null)) },
    ], { height: 280, legend: true, invertY: true, yMin: 1, yMax: 22, yFormat: (v) => `P${v}`, yTicks: [1, 5, 10, 15, 20], xTicks: xs, xLabel: "Round", tooltipFormat: (v) => `P${v}`, tooltipTitle: (x) => `R${x} · ${names[x] || ""}` });

    const cumulative = (list) => { let total = 0; return list.map((r) => (total += (r.points || 0) + (r.sprint_points || 0))); };
    const series = [{ name: code, color: info.color || "#e10600", xs, ys: cumulative(rounds) }];
    if (teammate) {
      const mate = data.driver_rounds[teammate];
      series.push({ name: teammate, color: "#ffffff", dashed: true, xs: mate.map((r) => r.round), ys: cumulative(mate) });
    }
    lineChart(app.querySelector("#points"), series, { height: 260, legend: true, xTicks: xs, xLabel: "Round", yLabel: "Points", tooltipTitle: (x) => `R${x} · ${names[x] || ""}` });
  };
  draw();
  onResize(draw);
}
