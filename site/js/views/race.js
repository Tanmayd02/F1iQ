import { load, esc, teamBar, teamName, niceDate, num, lapTime, signed, tyreBadge, TYRE_COLORS, median } from "../data.js";
import { lineChart, barChart, boxChart } from "../charts.js";
import { leaderGaps, leadStints, neutralised, paceSpread, raceStory, raceTrace, steady, tyreCurves } from "../analysis/stats.js";
import { onResize } from "../lifecycle.js";
import { renderReplay } from "./replay.js";
import { trackHero } from "../tracks.js";
import { renderStrategy } from "./strategy.js";
import { render3d } from "./view3d.js";

const TABS = [
  ["results", "Results"],
  ["3d", "3D view"],
  ["laps", "Lap times"],
  ["positions", "Positions"],
  ["gaps", "Gaps & trace"],
  ["tyres", "Tyres & pits"],
  ["sectors", "Sectors & speed"],
  ["weather", "Weather"],
  ["replay", "Race replay"],
  ["compare", "Compare drivers ↗"],
  ["strategy", "Strategy sim"],
];

const STATUS_COLORS = { SC: "#ffd23f", VSC: "#ffb03f", RED: "#e10600" };

export async function renderRace(app, { season, round, tab, lap, index, isCurrent }) {
  const pad = String(round).padStart(2, "0");
  const race = await load(`${season}/${pad}/race.json`);
  if (!isCurrent()) return;
  const calendar = index.seasons.find((s) => s.season === season)?.calendar || [];
  const done = calendar.filter((r) => r.has_results);
  const position = done.findIndex((r) => r.round === round);
  const prev = done[position - 1];
  const next = done[position + 1];

  const hasLaps = Boolean(race.sessions.race || race.sessions.sprint);
  const available = {
    laps: hasLaps, positions: hasLaps, gaps: hasLaps, tyres: hasLaps, sectors: Object.keys(race.sessions).length > 0,
    weather: Boolean(race.sessions.race?.weather), "3d": race.has_3d, replay: race.has_replay, compare: race.has_quali_telemetry,
    strategy: Boolean(race.strategy?.compounds && Object.keys(race.strategy.compounds).length),
  };

  app.innerHTML = `
    ${trackHero(race, `<div class="hero-row">
      <div>
        <div class="eyebrow">Round ${round} · ${esc(niceDate(race.date))} · ${esc(race.location)}, ${esc(race.country)} ${race.sprint_weekend ? '<span class="badge sprint">Sprint weekend</span>' : ""}</div>
        <h1>${esc(race.name)}</h1>
      </div>
      <div class="controls">
        ${prev ? `<a class="btn" href="#/race/${season}/${prev.round}/${tab}">← ${esc(prev.name.replace(" Grand Prix", ""))}</a>` : ""}
        <select id="race-jump">${done.map((r) => `<option value="${r.round}" ${r.round === round ? "selected" : ""}>R${r.round} ${esc(r.name)}</option>`).join("")}</select>
        ${next ? `<a class="btn" href="#/race/${season}/${next.round}/${tab}">${esc(next.name.replace(" Grand Prix", ""))} →</a>` : ""}
      </div>
    </div>`)}
    <nav class="tabs">${TABS.map(([key, label]) => `<a href="${key === "compare" ? `#/compare/${season}/${round}` : `#/race/${season}/${round}/${key}`}" class="${key === tab ? "active" : ""} ${key !== "results" && !available[key] ? "disabled" : ""}">${label}</a>`).join("")}</nav>
    <div id="tab"></div>`;
  // On phones the tabs scroll sideways: start with the open one in view.
  const tabs = app.querySelector(".tabs"); const open = tabs.querySelector(".active");
  if (open && tabs.scrollWidth > tabs.clientWidth) tabs.scrollLeft = open.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - open.offsetWidth) / 2;
  app.querySelector("#race-jump").addEventListener("change", (event) => {
    location.hash = `#/race/${season}/${event.target.value}/${tab}`;
  });

  const target = app.querySelector("#tab");
  if (tab === "quali") { location.replace(`#/compare/${season}/${round}`); return; }
  const ctx = { season, round, race, target, isCurrent, lap };
  if (tab !== "results" && !available[tab]) {
    target.innerHTML = '<div class="empty">This data is not available for this race.</div>';
    return;
  }
  const views = {
    results: renderResults,
    laps: renderLapTimes,
    positions: renderPositions,
    gaps: renderGaps,
    tyres: renderTyres,
    sectors: renderSectors,
    weather: renderWeather,
    "3d": render3d,
    replay: renderReplay,
    strategy: renderStrategy,
  };
  await (views[tab] || renderResults)(ctx);
}

// ------------------------------------------------------------------ shared bits

/** Clicking a lap on a race chart opens the replay at that lap. */
function lapJump(race, session, season, round) {
  if (session !== "race" || !race.has_replay) return {};
  return { onClick: (lap) => { location.hash = `#/race/${season}/${round}/replay/${Math.max(1, lap)}`; } };
}

function driverColor(race, code) {
  return race.drivers[code]?.color || "#888";
}

function finishOrder(race, session = "race") {
  const results = race.results[session] || [];
  const order = results.map((r) => r.driver_code);
  const extra = Object.keys(race.sessions[session]?.laps || {}).filter((c) => !order.includes(c));
  return [...order, ...extra];
}

function sessionPicker(race, current, sessions = ["race", "sprint"]) {
  const options = sessions.filter((s) => race.sessions[s]);
  if (options.length < 2) return "";
  return `<div class="toggle" id="session-toggle">${options.map((s) =>
    `<button data-s="${s}" class="${s === current ? "active" : ""}">${s[0].toUpperCase() + s.slice(1)}</button>`).join("")}</div>`;
}

function bindSessionPicker(target, onChange) {
  target.querySelectorAll("#session-toggle button").forEach((button) => button.addEventListener("click", () => {
    target.querySelectorAll("#session-toggle button").forEach((b) => b.classList.toggle("active", b === button));
    onChange(button.dataset.s);
  }));
}

/** Clickable driver chips. Returns a getter for the selected set. */
function driverChips(container, race, codes, selected, onChange) {
  const state = new Set(selected);
  const draw = () => {
    container.innerHTML = `<div class="chips">${codes.map((code) => `
      <span class="chip ${state.has(code) ? "" : "off"}" data-code="${code}"><span class="dot" style="background:${driverColor(race, code)}"></span>${code}</span>`).join("")}
      <span class="chip" data-all="1">All</span><span class="chip" data-none="1">None</span></div>`;
    container.querySelectorAll(".chip").forEach((chip) => chip.addEventListener("click", () => {
      if (chip.dataset.all) codes.forEach((c) => state.add(c));
      else if (chip.dataset.none) state.clear();
      else if (state.has(chip.dataset.code)) state.delete(chip.dataset.code);
      else state.add(chip.dataset.code);
      draw();
      onChange(state);
    }));
  };
  draw();
  return state;
}

function statusBands(session) {
  const bands = [];
  for (const [lap, status] of Object.entries(session.status || {})) {
    const l = Number(lap);
    bands.push({ x0: l - 0.5, x1: l + 0.5, color: STATUS_COLORS[status] || "#888" });
  }
  return bands;
}

function lineStyles(race, codes) {
  const seen = new Set();
  const styles = {};
  for (const code of codes) {
    const color = driverColor(race, code);
    styles[code] = { color, dashed: seen.has(color) };
    seen.add(color);
  }
  return styles;
}

// ------------------------------------------------------------------ results

function renderResults({ race, target, season, round }) {
  const results = race.results.race || [];
  const winner = results[0];
  const pole = race.qualifying[0];
  const summary = race.sessions.race?.summary || [];
  const fastest = summary.filter((s) => s.best_lap_s).sort((a, b) => a.best_lap_s - b.best_lap_s)[0];
  const gainers = results.filter((r) => r.grid_position > 0 && r.result_group === "finished")
    .map((r) => ({ ...r, gained: r.grid_position - r.finish_position })).sort((a, b) => b.gained - a.gained);
  const weather = race.sessions.race?.weather;
  const topSpeed = summary.filter((s) => s.top_speed_trap).sort((a, b) => b.top_speed_trap - a.top_speed_trap)[0];

  const person = (code) => (race.drivers[code]?.name || code || "–").split(" ").slice(-1)[0];
  const story = raceStory(race);
  const leads = race.sessions.race ? leadStints(race.sessions.race.laps) : [];
  const total = leads.length ? leads[leads.length - 1].to : 0;
  target.innerHTML = `
    <div class="grid stat-row">
      <div class="stat"><div class="label">Winner</div><div class="value">${esc(winner?.full_name || "–")}</div><div class="detail">${esc(teamName(winner?.team_name))}</div></div>
      <div class="stat"><div class="label">Pole</div><div class="value">${esc(pole?.full_name || "–")}</div><div class="detail">${lapTime(pole?.best_s)}</div></div>
      <div class="stat"><div class="label">Fastest lap</div><div class="value">${esc(person(fastest?.driver_code))}</div><div class="detail">${lapTime(fastest?.best_lap_s)}</div></div>
      <div class="stat"><div class="label">Biggest climb</div><div class="value">${gainers[0] && gainers[0].gained > 0 ? `${esc(person(gainers[0].driver_code))} +${gainers[0].gained}` : "–"}</div><div class="detail">${gainers[0] ? `P${gainers[0].grid_position} → P${gainers[0].finish_position}` : ""}</div></div>
      ${topSpeed ? `<div class="stat"><div class="label">Top speed trap</div><div class="value">${num(topSpeed.top_speed_trap)} km/h</div><div class="detail">${esc(person(topSpeed.driver_code))}</div></div>` : ""}
      ${weather ? `<div class="stat"><div class="label">Track temperature</div><div class="value">${num(weather.track_temp_min)}–${num(weather.track_temp_max)} °C</div><div class="detail">Air ${num(weather.air_temp_min)}–${num(weather.air_temp_max)} °C${weather.rain ? " · rain" : ""}</div></div>` : ""}
    </div>
    ${story.length ? `<div class="panel story"><h2>How it was won</h2>
      ${leads.length ? `<div class="lead-strip" role="img" aria-label="Who led each lap">${leads.map((l) => `<a href="${race.has_replay ? `#/race/${season}/${round}/replay/${l.from}` : `#/race/${season}/${round}/positions`}" style="--c:${driverColor(race, l.code)};flex:${l.to - l.from + 1}" title="${esc(race.drivers[l.code]?.name || l.code)} led ${l.from === l.to ? `lap ${l.from}` : `laps ${l.from} to ${l.to}`}"><span>${(l.to - l.from + 1) / total > 0.075 ? esc(l.code) : ""}</span></a>`).join("")}
        ${neutralised(race.sessions.race.status).map((q) => `<i class="${q.kind}" style="left:${((q.from - 1) / total) * 100}%;width:${((q.to - q.from + 1) / total) * 100}%" title="${{ SC: "Safety car", VSC: "Virtual safety car", RED: "Red flag" }[q.kind] || q.kind}"></i>`).join("")}</div>
        <div class="lead-axis"><span>Lap 1</span><span>Leader of every lap${Object.keys(race.sessions.race.status || {}).length ? "; the yellow marks are safety car laps" : ""}</span><span>Lap ${total}</span></div>` : ""}
      <div class="story-grid">${story.map((m) => `<div class="moment ${m.kind}"><b>${esc(m.title)}</b><p>${esc(m.text)}</p>${m.lap && race.has_replay ? `<a href="#/race/${season}/${round}/replay/${m.lap}">Watch lap ${m.lap} →</a>` : ""}</div>`).join("")}</div></div>` : ""}
    <div class="grid cols-2" style="margin-top:16px">
      <div class="panel"><h2>Race result</h2><div class="table-wrap">${resultTable(race, results)}</div></div>
      <div>
        ${race.qualifying.length ? `<div class="panel"><h2>Qualifying</h2><div class="table-wrap">${qualiTable(race)}</div></div>` : ""}
        ${race.results.sprint?.length ? `<div class="panel"><h2>Sprint</h2><div class="table-wrap">${resultTable(race, race.results.sprint)}</div></div>` : ""}
      </div>
    </div>`;
}

function resultTable(race, results) {
  return `<table><thead><tr><th>Pos</th><th>Driver</th><th class="num">Grid</th><th class="num">+/−</th><th class="num">Laps</th><th>Status</th><th class="num">Pts</th></tr></thead><tbody>
  ${results.map((r) => {
    const delta = r.grid_position > 0 && r.result_group === "finished" ? r.grid_position - r.finish_position : null;
    return `<tr><td class="pos">${esc(/^\d+$/.test(r.classified_position) ? r.classified_position : r.classified_position || "")}</td>
    <td>${teamBar(driverColor(race, r.driver_code))}<a href="#/drivers/${race.season}/${r.driver_code}"><b>${esc(r.driver_code)}</b></a> <span class="muted">${esc(teamName(r.team_name))}</span></td>
    <td class="num">${r.grid_position > 0 ? num(r.grid_position) : "Pit"}</td>
    <td class="num ${delta > 0 ? "good" : delta < 0 ? "bad" : ""}">${delta == null ? "" : delta > 0 ? `+${delta}` : delta}</td>
    <td class="num">${num(r.laps)}</td><td>${esc(r.status)}</td><td class="num">${r.points ? num(r.points) : ""}</td></tr>`;
  }).join("")}</tbody></table>`;
}

function qualiTable(race) {
  const best = { q1: Math.min(...race.qualifying.map((q) => q.q1_s ?? Infinity)), q2: Math.min(...race.qualifying.map((q) => q.q2_s ?? Infinity)), q3: Math.min(...race.qualifying.map((q) => q.q3_s ?? Infinity)) };
  return `<table><thead><tr><th>Pos</th><th>Driver</th><th class="num">Q1</th><th class="num">Q2</th><th class="num">Q3</th><th class="num">Gap</th></tr></thead><tbody>
  ${race.qualifying.map((q) => `<tr><td class="pos">${num(q.position)}</td><td>${teamBar(driverColor(race, q.driver_code))}<b>${esc(q.driver_code)}</b></td>
    ${["q1", "q2", "q3"].map((k) => `<td class="num ${q[`${k}_s`] === best[k] ? "best" : ""}">${q[`${k}_s`] ? lapTime(q[`${k}_s`]) : ""}</td>`).join("")}
    <td class="num muted">${q.gap_to_pole_s ? signed(q.gap_to_pole_s) : ""}</td></tr>`).join("")}</tbody></table>`;
}

// ------------------------------------------------------------------ lap times

function renderLapTimes({ race, target, season, round }) {
  let session = race.sessions.race ? "race" : "sprint";
  let selected = null;
  let cleanOnly = true;
  target.innerHTML = `
    <div class="panel">
      <div class="controls">${sessionPicker(race, session)}
        <label><input type="checkbox" id="clean" checked> Hide pit, safety car and outlier laps</label></div>
      <div id="chips"></div>
      <div id="chart" style="margin-top:12px"></div>
      <p class="note">Shaded laps ran under Safety Car (yellow), Virtual Safety Car (orange) or red flag.</p>
    </div>
    <div class="panel"><h2>Race pace and consistency</h2><div id="pace"></div>
      <p class="note">The white tick is each driver's typical lap, the solid box holds the middle half of their laps, and the thin bar nearly all of them. A short box means steady laps. Clean laps only: no pit laps, safety cars, lap 1 or laps more than 7% off their usual.</p></div>`;

  const draw = () => {
    const data = race.sessions[session];
    const codes = finishOrder(race, session);
    const styles = lineStyles(race, codes);
    const series = [...selected].map((code) => {
      const d = data.laps[code];
      if (!d) return null;
      const ys = d.time.map((t, i) => (cleanOnly && !d.clean[i] ? null : t));
      return { name: code, ...styles[code], xs: d.lap, ys, extra: d.tyre.map((t, i) => `${t || ""}${d.age[i] ? ` ${d.age[i]}L` : ""}`) };
    }).filter(Boolean);
    lineChart(target.querySelector("#chart"), series, {
      height: 380, xLabel: "Lap", yLabel: "Lap time", yFormat: lapTime, tooltipTitle: (x) => `Lap ${x}`,
      bands: statusBands(data), ...lapJump(race, session, season, round),
    });
    const spread = paceSpread(data.laps);
    boxChart(target.querySelector("#pace"), spread.map((p) => ({ ...p, color: driverColor(race, p.code), text: p === spread[0] ? lapTime(p.median) : `+${(p.median - spread[0].median).toFixed(3)}`,
      tip: `<div class="title">${esc(race.drivers[p.code]?.name || p.code)}</div><div class="row"><span>Typical lap</span><span>${lapTime(p.median)}</span></div><div class="row"><span>Middle half</span><span>${lapTime(p.q1)} to ${lapTime(p.q3)}</span></div><div class="row"><span>Clean laps</span><span>${p.times.length}</span></div>` })), { format: (v) => lapTime(v).replace(/00$/, "") });
  };
  const setup = () => {
    const codes = finishOrder(race, session);
    selected = driverChips(target.querySelector("#chips"), race, codes, codes.slice(0, 5), draw);
    draw();
  };
  target.querySelector("#clean").addEventListener("change", (e) => { cleanOnly = e.target.checked; draw(); });
  bindSessionPicker(target, (s) => { session = s; setup(); });
  setup();
  onResize(draw);
}

// ------------------------------------------------------------------ positions

function renderPositions({ race, target, season, round }) {
  let session = race.sessions.race ? "race" : "sprint";
  target.innerHTML = `<div class="panel"><div class="controls">${sessionPicker(race, session)}</div><div id="chart"></div>
    <p class="note">Position at the end of every lap; the first point is the grid. Click a lap to open the replay there. Penalties added after the flag are not shown here, so the final classification can differ.</p></div>`;
  const draw = () => {
    const data = race.sessions[session];
    const codes = finishOrder(race, session);
    const styles = lineStyles(race, codes);
    const grid = Object.fromEntries((race.results[session] || []).map((r) => [r.driver_code, r.grid_position]));
    const series = codes.map((code) => {
      const d = data.laps[code];
      if (!d) return null;
      const xs = [0, ...d.lap];
      const ys = [grid[code] || null, ...d.pos];
      return { name: code, ...styles[code], xs, ys, label: code };
    }).filter(Boolean);
    lineChart(target.querySelector("#chart"), series, {
      height: 520, invertY: true, yMin: 1, yMax: codes.length, xLabel: "Lap", yLabel: "Position", step: false,
      yTicks: [1, 5, 10, 15, 20].filter((v) => v <= codes.length), yFormat: (v) => `P${v}`,
      tooltipTitle: (x) => (x === 0 ? "Grid" : `Lap ${x}`), tooltipFormat: (v) => `P${v}`, bands: statusBands(data), ...lapJump(race, session, season, round),
    });
  };
  bindSessionPicker(target, (s) => { session = s; draw(); });
  draw();
  onResize(draw);
}

// ------------------------------------------------------------------ gaps

function renderGaps({ race, target, season, round }) {
  let session = race.sessions.race ? "race" : "sprint";
  let selected;
  target.innerHTML = `<div class="panel"><div class="controls">${sessionPicker(race, session)}
      <div class="toggle" id="gap-mode"><button data-m="trace" class="active">Race trace</button><button data-m="gap">Gap to leader</button><button data-m="int">Gap to car ahead</button></div>
      <label id="against-label">Against <select id="against"></select></label></div>
    <div id="chips"></div><div id="chart" style="margin-top:12px"></div>
    <p class="note" id="gap-note"></p></div>`;
  let mode = "trace"; let against = null;
  const NOTES = {
    trace: "Everyone's gap to one driver, lap by lap. Above the line is ahead of them on the road, below is behind. A steep drop is a pit stop; a slope is a car gaining or losing time.",
    gap: "Gap to the leader at the end of each lap. Lapped cars are left out.",
    int: "Gap to the car in front at the end of each lap. Under a second is close enough to attack.",
  };
  const draw = () => {
    const data = race.sessions[session];
    const styles = lineStyles(race, finishOrder(race, session));
    const trace = mode === "trace" ? raceTrace(data.laps, against) : null;
    const series = [...selected].map((code) => {
      const d = data.laps[code];
      if (!d) return null;
      const ys = trace ? trace[code].ys : mode === "gap" ? leaderGaps(d) : steady(d, "int");
      return { name: code, ...styles[code], xs: d.lap, ys, label: code };
    }).filter(Boolean);
    target.querySelector("#gap-note").textContent = `${NOTES[mode]} Up to three missed readings in a row are filled in with a straight line.`;
    target.querySelector("#against-label").hidden = mode !== "trace";
    lineChart(target.querySelector("#chart"), series, {
      height: 460, invertY: mode !== "trace", xLabel: "Lap", yLabel: mode === "trace" ? `Seconds ahead of or behind ${against}` : mode === "gap" ? "Seconds behind leader" : "Seconds to car ahead",
      yFormat: (v) => (mode === "trace" ? (v > 0 ? `+${+v.toFixed(1)}` : String(+v.toFixed(1)).replace("-", "−")) : String(+v.toFixed(1))),
      tooltipFormat: (v) => (mode === "trace" ? `${signed(v)} s` : `+${v.toFixed(3)} s`), tooltipTitle: (x) => `Lap ${x}`, zeroLine: mode === "trace",
      bands: statusBands(data), ...(mode === "trace" ? {} : { yMin: 0 }), ...lapJump(race, session, season, round),
    });
  };
  const setup = () => {
    const codes = finishOrder(race, session);
    against = codes[0];
    target.querySelector("#against").innerHTML = codes.filter((c) => race.sessions[session].laps[c]).map((c) => `<option>${c}</option>`).join("");
    selected = driverChips(target.querySelector("#chips"), race, codes, codes.slice(0, 6), draw);
    draw();
  };
  target.querySelector("#against").addEventListener("change", (e) => { against = e.target.value; draw(); });
  target.querySelectorAll("#gap-mode button").forEach((b) => b.addEventListener("click", () => {
    mode = b.dataset.m;
    target.querySelectorAll("#gap-mode button").forEach((x) => x.classList.toggle("active", x === b));
    draw();
  }));
  bindSessionPicker(target, (s) => { session = s; setup(); });
  setup();
  onResize(draw);
}

// ------------------------------------------------------------------ tyres

function renderTyres({ race, target }) {
  let allPits = false;
  let session = race.sessions.race ? "race" : "sprint";
  target.innerHTML = `
    <div class="panel"><div class="controls">${sessionPicker(race, session)}<h2 style="margin:0">Tyre strategies</h2></div><div class="tyre-key">${["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"].map((c) => `<span data-c="${c}">${tyreBadge(c)} ${c[0] + c.slice(1).toLowerCase()}</span>`).join("")}</div><div id="stints"></div></div>
    <div class="grid cols-2">
      <div class="panel"><h2>How each tyre faded</h2><div id="curve"></div><p class="note">Time lost as the tyre ages, against the stint's own first laps, with the fuel effect taken out. The middle car at each age, where at least four cars ran that long.</p><div class="table-wrap" id="deg"></div>
        <p class="note">F1 does not publish tyre temperatures or wear, so this estimates wear from lap times: seconds lost per lap of tyre age on clean laps, after removing the ~0.03 s a lap gained from burning fuel. Track temperature is on the Weather tab.</p></div>
      <div class="panel"><h2>Pit stops</h2><div class="table-wrap" id="pits"></div><button class="btn" id="more-pits" hidden></button></div>
    </div>
    <div class="panel"><h2>Lap time against tyre age</h2><div class="controls"><select id="deg-driver"></select></div><div id="age-chart"></div></div>`;

  const draw = () => {
    const data = race.sessions[session];
    const order = finishOrder(race, session);
    const totalLaps = Math.max(...Object.values(data.laps).map((d) => Math.max(...d.lap)));
    target.querySelectorAll(".tyre-key span[data-c]").forEach((k) => { k.hidden = !data.stints.some((s) => s.compound === k.dataset.c); });
    const byDriver = {};
    data.stints.forEach((s) => { (byDriver[s.driver_code] ||= []).push(s); });
    target.querySelector("#stints").innerHTML = order.filter((c) => byDriver[c]).map((code) => `
      <div class="stint-row"><b>${code}</b><div class="stint-track">
      ${byDriver[code].map((s) => {
        const left = ((s.lap_start - 1) / totalLaps) * 100;
        const width = ((s.lap_end - s.lap_start + 1) / totalLaps) * 100;
        const title = `${s.compound} · laps ${s.lap_start}–${s.lap_end} · ${s.laps} laps${s.tyre_age_start > 1 ? ` · used set (${s.tyre_age_start - 1} laps old)` : ""}${s.deg_s_per_lap != null ? ` · ${signed(s.deg_s_per_lap)} s/lap` : ""}`;
        return `<div class="stint tip-on" tabindex="0" data-tip="${esc(title)}" aria-label="${esc(title)}" style="left:${left}%;width:calc(${width}% - 2px);background:${TYRE_COLORS[s.compound] || "#888"}">${s.laps}</div>`;
      }).join("")}</div></div>`).join("") + `<p class="note">Bar labels are stint lengths in laps. Point at or tap a stint for details.</p>`;

    const curves = tyreCurves(data, race.strategy?.fuel_s_per_lap);
    lineChart(target.querySelector("#curve"), ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"].filter((c) => curves[c]).map((c) => ({ name: c[0] + c.slice(1).toLowerCase(), color: TYRE_COLORS[c], xs: curves[c].xs, ys: curves[c].ys, extra: curves[c].counts.map((n) => `${n} cars`) })),
      { height: 260, legend: true, zeroLine: true, xLabel: "Tyre age (laps)", yLabel: "Seconds lost per lap", yFormat: (v) => `${v > 0 ? "+" : ""}${+v.toFixed(1)}`.replace("-", "−"), tooltipFormat: (v) => `${signed(v, 2)} s`, tooltipTitle: (x) => `${x} laps old` });

    const compounds = {};
    data.stints.forEach((s) => { if (s.deg_s_per_lap != null && s.laps >= 6) (compounds[s.compound] ||= []).push(s); });
    target.querySelector("#deg").innerHTML = `<table><thead><tr><th>Compound</th><th class="num">Stints</th><th class="num">Wear (s/lap)</th><th class="num">Avg clean lap</th><th class="num">Longest stint</th></tr></thead><tbody>
      ${Object.entries(compounds).map(([c, list]) => `<tr><td>${tyreBadge(c)} ${c}</td><td class="num">${list.length}</td>
        <td class="num">${signed(median(list.map((s) => s.deg_s_per_lap)))}</td>
        <td class="num">${lapTime(median(list.map((s) => s.avg_clean_lap_s)))}</td>
        <td class="num">${Math.max(...list.map((s) => s.laps))} laps</td></tr>`).join("") || '<tr><td colspan="5" class="muted">Not enough clean laps</td></tr>'}
      </tbody></table>`;

    const pits = [...data.pits].sort((a, b) => (a.stop_duration ?? 99) - (b.stop_duration ?? 99));
    const fastestStop = pits.find((p) => p.stop_duration)?.stop_duration;
    target.querySelector("#pits").innerHTML = pits.length ? `<table><thead><tr><th>Driver</th><th class="num">Lap</th><th>Tyres</th><th class="num">Stationary</th><th class="num">Pit lane</th></tr></thead><tbody>
      ${pits.slice(0, allPits ? 99 : 10).map((p) => `<tr><td>${teamBar(driverColor(race, p.driver_code))}${esc(p.driver_code)}</td><td class="num">${p.lap_number}</td>
        <td>${tyreBadge(p.compound_before)} → ${tyreBadge(p.compound_after)}</td>
        <td class="num ${p.stop_duration === fastestStop ? "best" : ""}">${p.stop_duration ? `${num(p.stop_duration, 1)} s` : "–"}</td>
        <td class="num">${p.lane_duration ? `${num(p.lane_duration, 1)} s` : "–"}</td></tr>`).join("")}</tbody></table>` : '<div class="muted">No pit stops</div>';

    const more = target.querySelector("#more-pits");
    more.hidden = pits.length <= 10;
    more.textContent = allPits ? "Show the 10 fastest" : `Show all ${pits.length} stops`;

    const select = target.querySelector("#deg-driver");
    const current = select.value || order[0];
    select.innerHTML = order.filter((c) => data.laps[c]).map((c) => `<option ${c === current ? "selected" : ""}>${c}</option>`).join("");
    drawAge();
  };

  const drawAge = () => {
    const data = race.sessions[session];
    const code = target.querySelector("#deg-driver").value;
    const d = data.laps[code];
    if (!d) return;
    const stints = data.stints.filter((s) => s.driver_code === code);
    const series = stints.map((s, i) => {
      const xs = []; const ys = [];
      d.lap.forEach((lap, i) => {
        if (lap >= s.lap_start && lap <= s.lap_end && d.clean[i]) { xs.push(d.age[i]); ys.push(d.time[i]); }
      });
      const again = stints.slice(0, i).filter((o) => o.compound === s.compound).length;
      return { name: `Stint ${s.stint}, ${s.compound.toLowerCase()}`, color: TYRE_COLORS[s.compound] || "#888", dashed: again > 0, xs, ys };
    });
    lineChart(target.querySelector("#age-chart"), series, { height: 300, legend: true, xLabel: "Tyre age (laps)", yLabel: "Lap time", yFormat: lapTime, tooltipTitle: (x) => `Tyre age ${x}` });
  };
  target.querySelector("#deg-driver").addEventListener("change", drawAge);
  target.querySelector("#more-pits").addEventListener("click", () => { allPits = !allPits; draw(); });
  bindSessionPicker(target, (s) => { session = s; draw(); });
  draw();
  onResize(draw);
}

// ------------------------------------------------------------------ sectors

function renderSectors({ race, target }) {
  let session = race.sessions.qualifying ? "qualifying" : "race";
  let sortKey = "best_lap_s";
  target.innerHTML = `
    <div class="panel"><div class="controls">${sessionPicker(race, session, ["qualifying", "sprint", "race"])}</div>
      <div class="table-wrap" id="table"></div>
      <p class="note">Purple marks the fastest in the session. The ideal lap adds up each driver's best three sectors; "Left on table" is how far their best lap was from it. Speed traps: I1 and I2 are intermediate points, ST is the speed trap. Click a column to sort.</p></div>
    <div class="grid cols-2"><div class="panel"><h2>Top speed (speed trap)</h2><div id="speed"></div></div>
      <div class="panel"><h2>Ideal lap gap to fastest</h2><div id="ideal"></div></div></div>`;

  const columns = [
    ["best_lap_s", "Best lap", lapTime], ["best_s1_s", "S1", (v) => num(v, 3)], ["best_s2_s", "S2", (v) => num(v, 3)],
    ["best_s3_s", "S3", (v) => num(v, 3)], ["ideal_lap_s", "Ideal", lapTime], ["lap_left_on_table_s", "Left on table", (v) => num(v, 3)],
    ["top_speed_i1", "I1", num], ["top_speed_i2", "I2", num], ["top_speed_trap", "ST", num],
    ["median_clean_lap_s", "Race pace", lapTime], ["consistency_s", "Consistency (σ)", (v) => num(v, 3)],
  ];
  const higherIsBetter = new Set(["top_speed_i1", "top_speed_i2", "top_speed_trap"]);

  const draw = () => {
    const rows = [...race.sessions[session].summary];
    const best = {};
    for (const [key] of columns) {
      const values = rows.map((r) => r[key]).filter((v) => v != null);
      best[key] = higherIsBetter.has(key) ? Math.max(...values) : Math.min(...values);
    }
    rows.sort((a, b) => {
      const av = a[sortKey]; const bv = b[sortKey];
      if (av == null) return 1; if (bv == null) return -1;
      return higherIsBetter.has(sortKey) ? bv - av : av - bv;
    });
    const showPace = session !== "qualifying";
    target.querySelector("#table").innerHTML = `<table><thead><tr><th>Driver</th>${columns.filter(([k]) => showPace || !["median_clean_lap_s", "consistency_s"].includes(k)).map(([k, label]) =>
      `<th class="num sortable" data-k="${k}">${label}${k === sortKey ? " ▾" : ""}</th>`).join("")}</tr></thead><tbody>
      ${rows.map((r) => `<tr><td>${teamBar(driverColor(race, r.driver_code))}<b>${esc(r.driver_code)}</b></td>
        ${columns.filter(([k]) => showPace || !["median_clean_lap_s", "consistency_s"].includes(k)).map(([k, , fmt]) =>
          `<td class="num ${r[k] != null && r[k] === best[k] && k !== "lap_left_on_table_s" && k !== "consistency_s" ? "best" : ""}">${fmt(r[k])}</td>`).join("")}</tr>`).join("")}
      </tbody></table>`;
    target.querySelectorAll("th.sortable").forEach((th) => th.addEventListener("click", () => { sortKey = th.dataset.k; draw(); }));

    const speeds = rows.filter((r) => r.top_speed_trap).sort((a, b) => b.top_speed_trap - a.top_speed_trap);
    barChart(target.querySelector("#speed"), speeds.map((r) => ({ label: r.driver_code, value: r.top_speed_trap, color: driverColor(race, r.driver_code), text: `${num(r.top_speed_trap)} km/h` })),
      { min: Math.min(...speeds.map((r) => r.top_speed_trap)) - 10 });
    const ideal = rows.filter((r) => r.ideal_lap_s).sort((a, b) => a.ideal_lap_s - b.ideal_lap_s);
    barChart(target.querySelector("#ideal"), ideal.map((r) => ({ label: r.driver_code, value: r.ideal_lap_s - ideal[0].ideal_lap_s, color: driverColor(race, r.driver_code), text: r === ideal[0] ? lapTime(r.ideal_lap_s) : signed(r.ideal_lap_s - ideal[0].ideal_lap_s) })), { min: 0 });
  };
  bindSessionPicker(target, (s) => { session = s; draw(); });
  draw();
  onResize(draw);
}

// ------------------------------------------------------------------ weather

/** The track sensor sometimes jumps several degrees for a few minutes and back. Blank those readings. */
function dropSpikes(values) {
  return values.map((v, i) => {
    const around = median(values.slice(Math.max(0, i - 7), i + 8));
    return v != null && around != null && Math.abs(v - around) > 3 ? null : v;
  });
}

function renderWeather({ race, target }) {
  const cards = ["qualifying", "sprint", "race"].filter((s) => race.sessions[s]?.weather).map((s) => {
    const w = race.sessions[s].weather;
    return `<div class="stat"><div class="label">${s}</div><div class="value">${num(w.track_temp_avg, 1)} °C track</div>
      <div class="detail">Track ${num(w.track_temp_min, 1)}–${num(w.track_temp_max, 1)} °C · Air ${num(w.air_temp_min, 1)}–${num(w.air_temp_max, 1)} °C · Humidity ${num(w.humidity_avg)}% · Wind ${num(w.wind_speed_avg, 1)} m/s${w.rain ? " · <b>rain</b>" : ""}</div></div>`;
  }).join("");
  target.innerHTML = `<div class="grid cols-3">${cards}</div>
    <div class="panel" style="margin-top:16px"><h2>Race temperatures</h2><div id="chart"></div>
    <p class="note">Tyre temperatures are not published by F1. Track temperature is the main outside factor in how hard the tyres work.</p></div>`;
  const draw = () => {
    const w = race.weather_series;
    if (!w?.minute) { target.querySelector("#chart").innerHTML = '<div class="empty">No weather samples</div>'; return; }
    const rain = [];
    w.rain.forEach((r, i) => { if (r) rain.push({ x0: w.minute[i] - 0.5, x1: w.minute[i] + 0.5, color: "#2f8fff" }); });
    lineChart(target.querySelector("#chart"), [
      { name: "Track", color: "#ff8a3d", xs: w.minute, ys: dropSpikes(w.track) },
      { name: "Air", color: "#4fc3f7", xs: w.minute, ys: w.air },
    ], { height: 300, legend: true, xLabel: "Minutes from start of session", yLabel: "°C", tooltipFormat: (v) => `${v.toFixed(1)} °C`, tooltipTitle: (x) => `${x} min`, bands: rain });
  };
  draw();
  onResize(draw);
}

export { driverColor, finishOrder, lineStyles };
