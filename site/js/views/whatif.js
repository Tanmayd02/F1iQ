// Championship what-ifs: change any race's top ten and watch the standings move.
import { load, esc, num } from "../data.js";
import { lineChart } from "../charts.js";
import { onResize } from "../lifecycle.js";

const POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1];

export async function renderWhatIf(app, { season, isCurrent }) {
  const data = await load(`${season}/season.json`);
  if (!isCurrent()) return;
  const rounds = data.calendar.filter((r) => r.has_results).map((r) => r.round);
  const names = Object.fromEntries(data.calendar.map((r) => [r.round, r.name.replace(" Grand Prix", "")]));
  const codes = Object.keys(data.driver_rounds);
  const color = (c) => data.drivers[c]?.color || "#888";
  const fullName = (c) => data.drivers[c]?.name || c;

  // Real top ten per round, and the points each driver scored outside that top ten (sprints, fastest laps).
  const realOrder = {};
  const otherPoints = {};
  for (const r of rounds) {
    realOrder[r] = codes.filter((c) => data.driver_rounds[c].some((x) => x.round === r && x.finish && x.result === "finished"))
      .sort((a, b) => data.driver_rounds[a].find((x) => x.round === r).finish - data.driver_rounds[b].find((x) => x.round === r).finish)
      .slice(0, 10);
    for (const c of codes) {
      const row = data.driver_rounds[c].find((x) => x.round === r);
      if (!row) continue;
      const pos = realOrder[r].indexOf(c);
      const racePart = pos >= 0 ? POINTS[pos] : 0;
      otherPoints[`${r}:${c}`] = (row.points || 0) - racePart + (row.sprint_points || 0);
    }
  }
  const edits = {};
  let current = rounds[rounds.length - 1];

  app.innerHTML = `
    <div class="hero" style="--c1:#e10600;--c2:#3a0a0a;--stripe:linear-gradient(90deg,#e10600,#e10600)">
      <div class="hero-content"><div class="eyebrow">${season} · what if?</div><h1>Championship what-ifs</h1>
      <p class="sub" style="margin:0">Change who finished where in any race and see how the title fight would have ended. Sprint points stay as they really were.</p></div>
    </div>
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel">
        <h2>Edit a race</h2>
        <div class="controls"><select id="round">${rounds.map((r) => `<option value="${r}" ${r === current ? "selected" : ""}>R${r} ${esc(names[r])}</option>`).join("")}</select>
          <button class="btn" id="reset-round">Reset this race</button><button class="btn" id="reset-all">Reset all</button></div>
        <div id="editor"></div>
        <div class="controls" style="margin-top:10px">
          <label>Quick scenario <select id="scenario"><option value="">Choose…</option>
            ${codes.map((c) => `<option value="dnf:${c}">${esc(fullName(c))} retires from every race they won</option>`).join("")}
          </select></label>
        </div>
        <p class="note" id="edited"></p>
      </div>
      <div class="panel"><h2>Standings</h2><div class="table-wrap" id="table"></div></div>
    </div>
    <div class="panel" style="margin-top:16px"><h2>Title fight with your changes</h2><div id="chart"></div></div>`;

  const order = (r) => edits[r] || realOrder[r];
  const totals = () => {
    const sum = Object.fromEntries(codes.map((c) => [c, 0]));
    const series = Object.fromEntries(codes.map((c) => [c, []]));
    for (const r of rounds) {
      for (const c of codes) sum[c] += otherPoints[`${r}:${c}`] || 0;
      order(r).forEach((c, i) => { if (c) sum[c] += POINTS[i]; });
      for (const c of codes) series[c].push(sum[c]);
    }
    return { sum, series };
  };
  const real = data.driver_standings;
  const realPos = Object.fromEntries(real.map((d) => [d.driver_code, d.standing_position]));

  const drawEditor = () => {
    const list = order(current);
    app.querySelector("#editor").innerHTML = list.map((c, i) => `
      <div class="wi-row"><b>P${i + 1}</b><span class="wi-pts">${POINTS[i]} pts</span>
        <select data-i="${i}">${codes.map((x) => `<option value="${x}" ${x === c ? "selected" : ""}>${esc(fullName(x))}</option>`).join("")}</select>
        ${realOrder[current][i] !== c ? `<span class="muted small">was ${esc(realOrder[current][i] || "–")}</span>` : ""}</div>`).join("");
    app.querySelectorAll("#editor select").forEach((sel) => sel.addEventListener("change", () => {
      const next = [...order(current)];
      const i = Number(sel.dataset.i);
      const j = next.indexOf(sel.value);
      if (j >= 0) next[j] = next[i]; // swap so nobody appears twice
      next[i] = sel.value;
      edits[current] = next;
      draw();
    }));
  };

  const drawTable = () => {
    const { sum, series } = totals();
    const rows = codes.map((c) => ({ c, pts: sum[c] })).sort((a, b) => b.pts - a.pts);
    app.querySelector("#table").innerHTML = `<table><thead><tr><th>Pos</th><th>Driver</th><th class="num">Points</th><th class="num">Real</th><th class="num">Change</th></tr></thead><tbody>
      ${rows.map((r, i) => {
        const move = (realPos[r.c] || 99) - (i + 1);
        const realPts = real.find((d) => d.driver_code === r.c)?.total_points ?? 0;
        return `<tr class="${i === 0 ? "champ-row" : ""}"><td class="pos">${i + 1}${i === 0 ? " 🏆" : ""}</td><td><span class="team-bar" style="background:${color(r.c)}"></span>${esc(fullName(r.c))}</td>
          <td class="num"><b>${num(r.pts)}</b></td><td class="num muted">${num(realPts)}</td>
          <td class="num ${move > 0 ? "good" : move < 0 ? "bad" : ""}">${move > 0 ? `▲${move}` : move < 0 ? `▼${-move}` : "–"}</td></tr>`;
      }).slice(0, 22).join("")}</tbody></table>`;
    const top = rows.slice(0, 5).map((r) => r.c);
    lineChart(app.querySelector("#chart"), top.map((c) => ({ name: c, color: color(c), xs: rounds, ys: series[c], label: c })), {
      height: 300, legend: true, xLabel: "Round", tooltipTitle: (x) => `After R${x} ${names[x] || ""}`, xFormat: (v) => String(Math.round(v)),
    });
    const changed = Object.keys(edits).filter((r) => edits[r].some((c, i) => c !== realOrder[r][i]));
    app.querySelector("#edited").textContent = changed.length ? `You changed ${changed.length} race${changed.length > 1 ? "s" : ""}: ${changed.map((r) => names[r]).join(", ")}.` : "No changes yet: this is the real championship.";
  };

  const draw = () => { drawEditor(); drawTable(); };
  app.querySelector("#round").addEventListener("change", (e) => { current = Number(e.target.value); drawEditor(); });
  app.querySelector("#reset-round").addEventListener("click", () => { delete edits[current]; draw(); });
  app.querySelector("#reset-all").addEventListener("click", () => { Object.keys(edits).forEach((k) => delete edits[k]); draw(); });
  app.querySelector("#scenario").addEventListener("change", (e) => {
    const [kind, code] = e.target.value.split(":");
    if (kind === "dnf") {
      for (const r of rounds) {
        const list = [...order(r)];
        if (list[0] !== code) continue;
        const all = codes.filter((c) => data.driver_rounds[c].some((x) => x.round === r && x.finish && x.result === "finished"))
          .sort((a, b) => data.driver_rounds[a].find((x) => x.round === r).finish - data.driver_rounds[b].find((x) => x.round === r).finish);
        edits[r] = all.filter((c) => c !== code).slice(0, 10);
      }
    }
    e.target.value = "";
    draw();
  });
  draw();
  onResize(drawTable);
}
