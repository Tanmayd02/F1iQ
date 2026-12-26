// Season analysis: the whole season's pace, form, development, racecraft and pit work on one page.
import { load, esc, num, signed, teamBar, teamName } from "../data.js";
import { lineChart, barChart, scatterChart } from "../charts.js";
import { onResize } from "../lifecycle.js";
import { pacePercent, placesGained, qualiGap, quantile, rolling } from "../analysis/stats.js";

const short = (name) => (name || "").replace(" Grand Prix", "");
const surname = (d, code) => (d?.name || code).split(" ").slice(-1)[0];
const typical = (rows, key) => quantile(rows.map((r) => r[key]), 0.5);

function toggle(id, options, current) {
  return `<div class="toggle" id="${id}" role="group">${options.map(([key, label]) => `<button data-k="${key}" class="${key === current ? "active" : ""}" aria-pressed="${key === current}">${label}</button>`).join("")}</div>`;
}
function onToggle(root, id, change) {
  root.querySelectorAll(`#${id} button`).forEach((button) => button.addEventListener("click", () => {
    root.querySelectorAll(`#${id} button`).forEach((b) => { b.classList.toggle("active", b === button); b.setAttribute("aria-pressed", b === button); });
    change(button.dataset.k);
  }));
}

/** Median qualifying gap inside each regular pairing. */
export function teammateGaps(data) {
  return data.head_to_head.map((h) => {
    const a = Object.fromEntries((data.driver_rounds[h.a] || []).filter((r) => r.team === h.team).map((r) => [r.round, r]));
    const gaps = (data.driver_rounds[h.b] || []).filter((r) => r.team === h.team && a[r.round]).map((r) => qualiGap(a[r.round], r)?.gap).filter((g) => g != null);
    const middle = quantile(gaps, 0.5);
    if (middle == null || gaps.length < 5) return null;
    return { team: h.team, ahead: middle >= 0 ? h.a : h.b, behind: middle >= 0 ? h.b : h.a, gap: Math.abs(middle), rounds: gaps.length, share: gaps.filter((g) => (middle >= 0 ? g > 0 : g < 0)).length };
  }).filter(Boolean).sort((x, y) => y.gap - x.gap);
}

function cell(r) {
  if (!r) return '<td class="rg rg-none"></td>';
  const place = /^\d+$/.test(r.classified) ? Number(r.classified) : null;
  const kind = place == null ? "out" : place === 1 ? "win" : place <= 3 ? "podium" : place <= 10 ? "points" : "low";
  return { place, kind, text: place ?? (r.classified || "R") };
}

export async function renderAnalysis(app, { season, isCurrent }) {
  const data = await load(`${season}/season.json`);
  if (!isCurrent()) return;
  const done = data.calendar.filter((r) => r.has_results);
  if (done.length < 1) { app.innerHTML = `<div class="empty">The ${season} season has not started yet. Analysis appears after the first race.</div>`; return; }
  const roundName = Object.fromEntries(data.calendar.map((r) => [r.round, short(r.name)]));
  const teams = pacePercent(data, "team");
  const drivers = pacePercent(data, "driver");
  const colorOf = (key, by) => (by === "team" ? data.team_colors[key] : data.drivers[key]?.color) || "#888888";
  const enough = Math.min(5, done.length);
  const often = Math.max(enough, Math.round(done.length * 0.4));

  // ------------------------------------------------------------ headline findings
  const findings = [];
  const teamPace = Object.entries(teams).map(([name, rows]) => ({ name, quali: typical(rows, "quali"), race: typical(rows, "race") })).filter((t) => t.quali != null && t.race != null);
  const bestQ = [...teamPace].sort((a, b) => a.quali - b.quali); const bestR = [...teamPace].sort((a, b) => a.race - b.race);
  if (bestQ.length > 1) {
    findings.push(bestQ[0].name === bestR[0].name
      ? ["Fastest car", teamName(bestQ[0].name), `Quickest on both Saturday and Sunday. ${teamName(bestQ[1].name)} were next in qualifying, ${bestQ[1].quali.toFixed(2)}% off.`]
      : ["Fastest car", `${teamName(bestQ[0].name)} or ${teamName(bestR[0].name)}`, `${teamName(bestQ[0].name)} over one lap, ${teamName(bestR[0].name)} over a race distance.`]);
  }
  if (done.length >= 8) {
    const third = Math.max(3, Math.floor(done.length / 3));
    const change = Object.entries(teams).map(([name, rows]) => ({ name, from: typical(rows.slice(0, third), "quali"), to: typical(rows.slice(-third), "quali") }))
      .filter((t) => t.from != null && t.to != null).map((t) => ({ ...t, gain: t.from - t.to })).sort((a, b) => b.gain - a.gain)[0];
    if (change?.gain > 0.1) findings.push(["Most improved", teamName(change.name), `From ${change.from.toFixed(2)}% off the fastest in the first ${third} rounds to ${change.to.toFixed(2)}% in the last ${third}.`]);
  }
  const gained = placesGained(data, often);
  if (gained[0]?.average > 0) findings.push(["Best at coming through", data.drivers[gained[0].code]?.name || gained[0].code, `Gained ${gained[0].average.toFixed(1)} places a race on average, over ${gained[0].races} finish${gained[0].races === 1 ? "" : "es"}.`]);
  const crews = data.pit_crews || [];
  if (crews[0]) findings.push(["Fastest pit crew", teamName(crews[0].team), `${crews[0].median.toFixed(1)} s for a typical stop. Best: ${crews[0].best.toFixed(1)} s at the ${data.calendar.find((r) => r.round === crews[0].best_round)?.name || ""}.`]);

  const gaps = teammateGaps(data);
  app.innerHTML = `
    <div class="hero" style="--c1:#3d7bff;--c2:#2a1660;--stripe:var(--rainbow)">
      <div class="hero-content"><div class="eyebrow">${season} · ${done.length} of ${data.calendar.length} rounds</div><h1>Season analysis</h1>
      <p class="sub" style="margin:0">Who had the fastest car, who improved, who raced best and who lost out, worked out from every lap of the season.</p></div>
    </div>
    <div class="findings">${findings.map(([label, value, text]) => `<div class="finding"><div class="label">${label}</div><div class="value">${esc(value)}</div><p>${esc(text)}</p></div>`).join("")}</div>

    <div class="grid cols-2">
      <div class="panel">
        <div class="panel-head"><h2>Pace map</h2>${toggle("map-by", [["team", "Teams"], ["driver", "Drivers"]], "team")}</div>
        <div id="map"></div>
        <p class="note">Typical gap to the fastest, in %. Top left is quickest. Above the line: stronger in races than in qualifying. Below it: the other way round.</p>
      </div>
      <div class="panel">
        <div class="panel-head"><h2>Who found speed</h2>${toggle("dev-by", [["quali", "Qualifying"], ["race", "Race"]], "quali")}</div>
        <div id="dev"></div>
        <p class="note">Each team's gap to the fastest car, as the middle value of the last three rounds. A line going up is a team closing in. Tap a name to pick out one team.</p>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><h2>Every result</h2><div class="rg-key"><span><i class="rg-win"></i>Win</span><span><i class="rg-podium"></i>Podium</span><span><i class="rg-points"></i>Points</span><span><i class="rg-low"></i>No points</span><span><i class="rg-out"></i>Not classified</span></div></div>
      <div class="table-wrap"><table class="results-grid"><thead><tr><th>Driver</th>${done.map((r) => `<th title="${esc(r.name)}"><a href="#/race/${season}/${r.round}" aria-label="${esc(r.name)}">${r.round}</a></th>`).join("")}<th class="num">Pts</th></tr></thead><tbody>
      ${data.driver_standings.map((d) => {
        const by = Object.fromEntries((data.driver_rounds[d.driver_code] || []).map((r) => [r.round, r]));
        return `<tr><th scope="row"><a href="#/drivers/${season}/${d.driver_code}">${teamBar(data.drivers[d.driver_code]?.color)}${esc(d.driver_code)}</a></th>${done.map((r) => {
          const c = cell(by[r.round]);
          return typeof c === "string" ? c : `<td class="rg rg-${c.kind}" title="${esc(d.full_name)}, ${esc(roundName[r.round])}: ${c.place ? `P${c.place}` : esc(by[r.round].status || "Not classified")}${by[r.round].grid > 0 ? `, started P${num(by[r.round].grid)}` : ""}">${esc(c.text)}</td>`;
        }).join("")}<td class="num"><b>${num(d.total_points)}</b></td></tr>`;
      }).join("")}</tbody></table></div>
      <p class="note">Tap a round number to open that race. R: retired, W: withdrew or did not start, D: disqualified.</p>
    </div>

    <div class="grid cols-2">
      <div class="panel"><h2>Places won or lost in races</h2><div id="gained"></div>
        <p class="note">Average places between the grid and the flag, over races finished (at least ${often}). Drivers who start at the back have more room to gain.</p></div>
      <div>
        <div class="panel"><h2>Pit crews</h2><div id="crews"></div>
          <p class="note">Typical time stationary in Grands Prix. Stops with a front wing change or a penalty served count too, so the middle value is used.</p></div>
        <div class="panel"><h2>Teammate gap in qualifying</h2><div id="mates"></div>
          <p class="note">Middle gap over the season, using the last part of qualifying both drivers reached.</p></div>
      </div>
    </div>`;

  let mapBy = "team"; let devBy = "quali";
  const drawMap = () => {
    const source = mapBy === "team" ? teams : drivers;
    const points = Object.entries(source).map(([key, rows]) => ({ key, rows, x: typical(rows, "quali"), y: typical(rows, "race") }))
      .filter((p) => p.x != null && p.y != null && p.rows.length >= enough)
      .map((p) => {
        const name = mapBy === "team" ? teamName(p.key) : p.key;
        return { ...p, name, color: colorOf(p.key, mapBy), href: mapBy === "team" ? null : `#/drivers/${season}/${p.key}`,
          tip: `<div class="title">${esc(mapBy === "team" ? name : data.drivers[p.key]?.name || p.key)}</div><div class="row"><span>Qualifying</span><span>+${p.x.toFixed(2)}%</span></div><div class="row"><span>Race</span><span>+${p.y.toFixed(2)}%</span></div><div class="row"><span>Rounds</span><span>${p.rows.length}</span></div>` };
      });
    scatterChart(app.querySelector("#map"), points, { height: 400, xLabel: "Off the pace in qualifying (%)", yLabel: "Off the pace in races (%)", format: (v) => `${v}%`, title: "Qualifying pace against race pace" });
  };
  const drawDev = () => {
    const order = data.team_standings.map((t) => t.team_name).filter((t) => teams[t]);
    const series = order.map((t) => ({ name: teamName(t), color: colorOf(t, "team"), xs: teams[t].map((r) => r.round), ys: rolling(teams[t].map((r) => r[devBy])) }));
    lineChart(app.querySelector("#dev"), series, { height: 380, invertY: true, yMin: 0, legend: true, xLabel: "Round", yLabel: "% off the fastest", yFormat: (v) => `${+v.toFixed(1)}%`,
      tooltipFormat: (v) => `+${v.toFixed(2)}%`, tooltipTitle: (x) => `R${x} · ${roundName[x] || ""}`, xFormat: (v) => String(Math.round(v)) });
  };
  const drawBars = () => {
    barChart(app.querySelector("#gained"), gained.map((g) => ({ label: g.code, value: g.average, color: colorOf(g.code, "driver"), text: signed(g.average, 1),
      tip: `<div class="title">${esc(data.drivers[g.code]?.name || g.code)}</div><div class="row"><span>Average</span><span>${signed(g.average, 2)}</span></div><div class="row"><span>Best race</span><span>${signed(g.best, 0)}</span></div><div class="row"><span>Finishes</span><span>${g.races}</span></div>` })));
    barChart(app.querySelector("#crews"), crews.map((c) => ({ label: teamName(c.team), value: c.median, color: colorOf(c.team, "team"), text: `${c.median.toFixed(1)} s`,
      tip: `<div class="title">${esc(teamName(c.team))}</div><div class="row"><span>Typical</span><span>${c.median.toFixed(2)} s</span></div><div class="row"><span>Best</span><span>${c.best.toFixed(1)} s, ${esc(c.best_driver)}, ${esc(roundName[c.best_round] || "")}</span></div><div class="row"><span>Over 5 s</span><span>${c.slow} of ${c.stops}</span></div>` })), { min: 0 });
    barChart(app.querySelector("#mates"), gaps.map((g) => ({ label: `${g.ahead} over ${g.behind}`, value: g.gap, color: colorOf(g.team, "team"), text: `${g.gap.toFixed(3)} s`,
      tip: `<div class="title">${esc(teamName(g.team))}</div><div class="row"><span>${esc(surname(data.drivers[g.ahead], g.ahead))} faster</span><span>${g.share} of ${g.rounds}</span></div><div class="row"><span>Typical gap</span><span>${g.gap.toFixed(3)} s</span></div>` })), { min: 0 });
  };
  const draw = () => { drawMap(); drawDev(); drawBars(); };
  onToggle(app, "map-by", (k) => { mapBy = k; drawMap(); });
  onToggle(app, "dev-by", (k) => { devBy = k; drawDev(); });
  draw();
  onResize(draw);
}
