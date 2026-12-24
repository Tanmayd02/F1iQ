// Season head-to-head between any two drivers: qualifying gap, race pace, tyre wear and results.
import { load, esc, num, signed, median } from "../data.js";
import { lineChart, barChart } from "../charts.js";
import { onResize } from "../lifecycle.js";
import { qualiGap } from "../analysis/stats.js";

export async function renderH2H(app, { season, pair, isCurrent }) {
  const data = await load(`${season}/season.json`);
  if (!isCurrent()) return;
  const standings = data.driver_standings;
  const codes = standings.map((d) => d.driver_code);
  let [a, b] = (pair || []).filter((c) => codes.includes(c));
  if (!a) a = codes[0];
  if (!b || b === a) b = codes.find((c) => c !== a && data.drivers[c]?.team === data.drivers[a]?.team) || codes[1];
  const names = Object.fromEntries(data.calendar.map((r) => [r.round, r.name.replace(" Grand Prix", "")]));
  const color = (c) => data.drivers[c]?.color || "#888";
  const colorB = color(a) === color(b) ? "#ffffff" : color(b);
  const option = (sel) => standings.map((d) => `<option value="${d.driver_code}" ${d.driver_code === sel ? "selected" : ""}>${esc(d.full_name)}</option>`).join("");

  const ra = Object.fromEntries((data.driver_rounds[a] || []).map((r) => [r.round, r]));
  const rb = Object.fromEntries((data.driver_rounds[b] || []).map((r) => [r.round, r]));
  const both = Object.keys(ra).map(Number).filter((r) => rb[r]).sort((x, y) => x - y);
  const quali = both.map((r) => ({ r, ...qualiGap(ra[r], rb[r]) })).filter((q) => q.gap != null);
  const pace = both.filter((r) => ra[r].pace_s && rb[r].pace_s).map((r) => ({ r, gap: rb[r].pace_s - ra[r].pace_s }));
  const qualiPos = both.filter((r) => ra[r].quali && rb[r].quali);
  const racePos = both.filter((r) => ra[r].result === "finished" && rb[r].result === "finished");
  const qa = qualiPos.filter((r) => ra[r].quali < rb[r].quali).length;
  const raceA = racePos.filter((r) => ra[r].finish < rb[r].finish).length;
  const pts = (rows) => Object.values(rows).reduce((s, r) => s + (r.points || 0) + (r.sprint_points || 0), 0);
  const degA = median(both.map((r) => ra[r].deg_s).filter((v) => v != null));
  const degB = median(both.map((r) => rb[r].deg_s).filter((v) => v != null));
  const medQ = median(quali.map((q) => q.gap));
  const medP = median(pace.map((p) => p.gap));
  const sides = () => `<div class="sides"><span><i style="background:${colorB}"></i>${esc(b)} faster</span><span>${esc(a)} faster<i style="background:${color(a)}"></i></span></div>`;
  const who = (gap) => (gap > 0 ? a : b);

  app.innerHTML = `
    <div class="hero" style="--c1:${color(a)};--c2:${colorB};--stripe:linear-gradient(90deg,${color(a)} 0 50%,${colorB} 50% 100%)">
      <div class="hero-content">
        <div class="eyebrow">Season head-to-head · ${season}</div>
        <div class="h2h-pick">
          <select id="a">${option(a)}</select><span class="vs">VS</span><select id="b">${option(b)}</select>
        </div>
        <p class="sub" style="margin:6px 0 0">${both.length} rounds together. <a href="#/compare/${season}">Lap-by-lap comparison on track →</a></p>
      </div>
    </div>
    <div class="h2h-bars panel" style="margin-top:16px">
      ${bar("Qualifying", qa, qualiPos.length - qa, color(a), colorB)}
      ${bar("Race finishes", raceA, racePos.length - raceA, color(a), colorB)}
      ${bar("Points", Math.round(pts(ra)), Math.round(pts(rb)), color(a), colorB)}
      ${bar("Wins", Object.values(ra).filter((r) => r.finish === 1).length, Object.values(rb).filter((r) => r.finish === 1).length, color(a), colorB)}
      ${bar("Podiums", Object.values(ra).filter((r) => r.finish <= 3).length, Object.values(rb).filter((r) => r.finish <= 3).length, color(a), colorB)}
    </div>
    <div class="grid cols-3" style="margin-top:16px">
      <div class="stat"><div class="label">Typical qualifying gap</div><div class="value">${medQ == null ? "–" : `${esc(who(medQ))} by ${Math.abs(medQ).toFixed(3)} s`}</div><div class="detail">Median over ${quali.length} sessions</div></div>
      <div class="stat"><div class="label">Typical race pace gap</div><div class="value">${medP == null ? "–" : `${esc(who(medP))} by ${Math.abs(medP).toFixed(3)} s/lap`}</div><div class="detail">Median clean-lap time, ${pace.length} races</div></div>
      <div class="stat"><div class="label">Tyre wear (lap time lost per lap of a stint)</div><div class="value">${degA == null ? "–" : `${a} ${degA.toFixed(3)} · ${b} ${degB?.toFixed(3) ?? "–"}`}</div><div class="detail">Lower means gentler on tyres (fuel effect removed)</div></div>
    </div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Qualifying gap by round</h2>${sides()}<div id="qgap"></div><p class="note">Seconds a lap, from the last part of qualifying both drivers reached.</p></div>
      <div class="panel"><h2>Race pace gap by round</h2>${sides()}<div id="pgap"></div><p class="note">Seconds a lap between their typical clean laps. Strategy, traffic and weather play a part.</p></div>
    </div>
    <div class="panel"><h2>Finishing positions</h2><div id="finish"></div></div>
    <div class="panel" style="margin-top:16px"><h2>Round by round</h2><div class="table-wrap"><table>
      <thead><tr><th>Round</th><th class="num">Quali ${esc(a)}</th><th class="num">Quali ${esc(b)}</th><th class="num">Quali gap</th><th class="num">Finish ${esc(a)}</th><th class="num">Finish ${esc(b)}</th><th class="num">Pace gap</th></tr></thead>
      <tbody>${both.map((r) => {
        const q = quali.find((x) => x.r === r); const p = pace.find((x) => x.r === r);
        return `<tr><td><a href="#/race/${season}/${r}">${esc(names[r] || r)}</a></td><td class="num">${ra[r].quali ? `P${num(ra[r].quali)}` : "–"}</td><td class="num">${rb[r].quali ? `P${num(rb[r].quali)}` : "–"}</td>
          <td class="num">${q ? signed(-q.gap) : ""}</td><td class="num">${ra[r].result === "finished" ? `P${num(ra[r].finish)}` : esc(ra[r].status || "DNF")}</td>
          <td class="num">${rb[r].result === "finished" ? `P${num(rb[r].finish)}` : esc(rb[r].status || "DNF")}</td><td class="num">${p ? signed(-p.gap) : ""}</td></tr>`;
      }).join("")}</tbody></table></div><p class="note">Gaps are ${esc(a)} minus ${esc(b)}: negative means ${esc(a)} was faster.</p></div>`;

  const go = () => { location.hash = `#/h2h/${season}/${app.querySelector("#a").value},${app.querySelector("#b").value}`; };
  app.querySelector("#a").addEventListener("change", go);
  app.querySelector("#b").addEventListener("change", go);

  const draw = () => {
    const gapBars = (id, list) => barChart(app.querySelector(id), list.map((q) => ({
      label: names[q.r] || q.r, value: q.gap, color: q.gap >= 0 ? color(a) : colorB, text: Math.abs(q.gap).toFixed(3),
      tip: `<div class="title">${esc(names[q.r] || "")}</div>${esc(q.gap >= 0 ? a : b)} faster by ${Math.abs(q.gap).toFixed(3)} s${q.part ? ` in ${q.part}` : " a lap"}`,
    })));
    gapBars("#qgap", quali);
    gapBars("#pgap", pace);
    lineChart(app.querySelector("#finish"), [a, b].map((c, i) => ({
      name: c, color: i ? colorB : color(a),
      xs: both.filter((r) => (i ? rb : ra)[r].result === "finished").map((r) => r),
      ys: both.filter((r) => (i ? rb : ra)[r].result === "finished").map((r) => (i ? rb : ra)[r].finish),
    })), { height: 260, invertY: true, yMin: 1, yTicks: [1, 5, 10, 15, 20], yFormat: (v) => `P${v}`, legend: true, xLabel: "Round", tooltipTitle: (x) => names[x] || `Round ${x}`, tooltipFormat: (v) => `P${v}`, xFormat: (v) => String(Math.round(v)) });
  };
  draw();
  onResize(draw);
}

function bar(label, x, y, ca, cb) {
  const total = x + y || 1;
  return `<div class="h2h-row"><b class="l">${x}</b><div class="h2h-track"><span style="width:${(x / total) * 100}%;background:${ca}"></span><span style="width:${(y / total) * 100}%;background:${cb}"></span></div><b class="r">${y}</b><div class="h2h-label">${label}</div></div>`;
}
