import { load, esc, lapTime, signed, num } from "../data.js";
import { lineChart } from "../charts.js";
import { cleanup, onResize } from "../lifecycle.js";
import { makeProjection, setupCanvas } from "./replay.js";
import { canRecord, startRecording } from "../video.js";
import { trackHero } from "../tracks.js";
import { alignLaps, gapTrace, interpolate, miniSectors, rulerLap, usableLaps } from "../analysis/laps.js";
import { stackTags } from "../analysis/motion.js";

const MINI_SECTORS = 30;
const SPEEDS = [0.25, 0.5, 1, 2];

function lighten(hex, amount) {
  const value = hex.replace("#", "");
  const full = value.length === 3 ? value.split("").map((c) => c + c).join("") : value;
  const n = parseInt(full, 16);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(n >> 16)},${mix((n >> 8) & 255)},${mix(n & 255)})`;
}

/** Distinct colours for the selected drivers (teammates share a team colour). */
function colorsFor(codes, drivers) {
  const used = {};
  const out = {};
  for (const code of codes) {
    const base = drivers[code]?.color || "#888888";
    const count = used[base] || 0;
    used[base] = count + 1;
    out[code] = count === 0 ? base : lighten(base, 0.55);
  }
  return out;
}

export async function renderCompare(app, { season, round, drivers: wanted, index, isCurrent }) {
  const calendar = index.seasons.find((s) => s.season === season)?.calendar || [];
  const rounds = calendar.filter((r) => r.has_results && r.has_tracking);
  if (!round) round = rounds[rounds.length - 1]?.round;
  const pad = String(round).padStart(2, "0");
  const [race, feed] = await Promise.all([load(`${season}/${pad}/race.json`), load(`${season}/${pad}/quali.json`).catch(() => null)]);
  if (!isCurrent()) return;
  // Put every lap on one distance scale, pinned to the official sector times, before comparing anything.
  const raw = usableLaps(feed?.laps);
  const quali = feed && { ...feed, laps: Object.keys(raw).length > 1 ? alignLaps(raw, race.sessions.qualifying?.laps, rulerLap(raw)) : raw };

  const order = race.qualifying.map((q) => q.driver_code);
  const available = quali ? [...order.filter((c) => quali.laps[c]), ...Object.keys(quali.laps).filter((c) => !order.includes(c))] : [];
  let selected = (wanted || []).filter((c) => available.includes(c));
  if (selected.length < 2) selected = available.slice(0, 3);

  const header = `
    <div class="hero-row">
      <div>
        <div class="eyebrow">Compare drivers · ${season} · Round ${round}</div>
        <h1>${esc(race.name)}</h1>
        <div class="muted">Fastest qualifying laps, raced against each other on the track · <a href="#/h2h/${season}">Whole-season head-to-head →</a></div>
      </div>
      <select id="round">${rounds.map((r) => `<option value="${r.round}" ${r.round === round ? "selected" : ""}>R${r.round} ${esc(r.name)}</option>`).join("")}</select>
    </div>`;

  if (!quali || available.length < 2) {
    app.innerHTML = `${trackHero(race, header)}<div class="empty">No qualifying telemetry for this race.</div>`;
    bindRound(app, season);
    return;
  }

  app.innerHTML = `${trackHero(race, header)}
    <div class="panel">
      <div class="controls"><b>Drivers</b> <span class="muted">pick two or more</span></div>
      <div id="chips" class="chips"></div>
    </div>
    <div class="panel">
      <div class="controls">
        <button class="btn primary" id="play">▶ Play</button>
        <button class="btn" id="restart">↺ Restart</button>
        <label>Speed <select id="speed">${SPEEDS.map((s) => `<option value="${s}" ${s === 1 ? "selected" : ""}>${s}×</option>`).join("")}</select></label>
        <button class="btn" id="record" ${canRecord(document.createElement("canvas")) ? "" : "disabled title=\"Your browser can't record video\""}>● Record video</button>
        <span id="rec-status" class="muted"></span>
      </div>
      <canvas id="canvas"></canvas>
      <input type="range" class="scrubber" id="scrub" min="0" step="0.01" value="0">
      <p class="note">Each car follows its real path and speed from the F1 timing feed (about 4 samples a second). The track is coloured by which selected driver was fastest through each of ${MINI_SECTORS} mini-sectors. The tower shows the gap to the fastest selected lap at the same point on track. Record video saves one full lap as a video file.</p>
    </div>
    <div class="panel"><h2>Lap summary</h2><div class="table-wrap" id="summary"></div></div>
    <div class="panel"><h2>Where the time went</h2><div id="delta"></div><p class="note" id="delta-note"></p></div>
    <div class="panel"><h2>Speed</h2><div id="speed-chart"></div></div>
    <div class="grid cols-2">
      <div class="panel"><h2>Throttle</h2><div id="throttle"></div></div>
      <div class="panel"><h2>Brake</h2><div id="brake"></div></div>
      <div class="panel"><h2>Gear</h2><div id="gear"></div></div>
    </div>`;
  bindRound(app, season);

  const canvas = app.querySelector("#canvas");
  const scrub = app.querySelector("#scrub");
  let view; let project; let colors = {}; let reference; let segmentWinners = [];
  let tau = 0; let playing = false; let speed = 1; let stopRecording = null;
  let hoverDistance = null;

  const laps = () => selected.map((code) => ({ code, lap: quali.laps[code] }));
  const maxTime = () => Math.max(...laps().map((l) => l.lap.lap_time));

  const updateHash = () => {
    const hash = `#/compare/${season}/${round}/${selected.join(",")}`;
    if (location.hash !== hash) history.replaceState(null, "", hash);
  };

  const drawChips = () => {
    app.querySelector("#chips").innerHTML = available.map((code) => {
      const q = race.qualifying.find((r) => r.driver_code === code);
      return `<span class="chip ${selected.includes(code) ? "" : "off"}" data-code="${code}"><span class="dot" style="background:${race.drivers[code]?.color || "#888"}"></span>${q ? `P${num(q.position)} ` : ""}${code}</span>`;
    }).join("") + '<span class="chip" data-preset="top3">Top 3</span><span class="chip" data-preset="team">Teammates of P1</span>';
    app.querySelectorAll("#chips .chip").forEach((chip) => chip.addEventListener("click", () => {
      if (chip.dataset.preset === "top3") selected = available.slice(0, 3);
      else if (chip.dataset.preset === "team") {
        const team = race.drivers[available[0]]?.team;
        selected = available.filter((c) => race.drivers[c]?.team === team);
        if (selected.length < 2) selected = available.slice(0, 2);
      } else if (selected.includes(chip.dataset.code)) {
        if (selected.length > 2) selected = selected.filter((c) => c !== chip.dataset.code);
      } else selected = [...selected, chip.dataset.code];
      setup();
    }));
  };

  const setup = () => {
    selected.sort((a, b) => quali.laps[a].lap_time - quali.laps[b].lap_time);
    colors = colorsFor(selected, race.drivers);
    reference = quali.laps[selected[0]];
    segmentWinners = miniSectors(Object.fromEntries(laps().map((l) => [l.code, l.lap])), MINI_SECTORS);
    tau = Math.min(tau, maxTime());
    scrub.max = maxTime() + 1.5;
    updateHash();
    drawChips();
    resize();
  };

  const towerWidth = () => (view.width > 760 ? 270 : 0);

  // The coloured track only changes with the drivers or the size, so it is drawn once and reused every frame.
  const mapLayer = document.createElement("canvas");
  const drawMap = () => {
    mapLayer.width = canvas.width; mapLayer.height = canvas.height;
    const ctx = mapLayer.getContext("2d");
    const { width, height } = view;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    // Background
    const gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, "#111b38");
    gradient.addColorStop(1, "#0a1022");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);

    // Track, coloured by mini-sector winner
    const lap = reference;
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = "#26345c"; ctx.lineWidth = 16;
    ctx.beginPath();
    lap.x.forEach((x, i) => { const [px, py] = project(x, lap.y[i]); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.stroke();
    ctx.lineWidth = 6;
    for (const segment of segmentWinners) {
      ctx.strokeStyle = colors[segment.code];
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < lap.d.length; i += 1) {
        if (lap.d[i] < segment.d0 - 10 || lap.d[i] > segment.d1 + 10) continue;
        const [px, py] = project(lap.x[i], lap.y[i]);
        if (started) ctx.lineTo(px, py); else { ctx.moveTo(px, py); started = true; }
      }
      ctx.stroke();
    }
    // Start line
    const [sx, sy] = project(lap.x[0], lap.y[0]);
    ctx.fillStyle = "#fff"; ctx.fillRect(sx - 4, sy - 4, 8, 8);
    ctx.font = "600 11px 'Titillium Web', system-ui";
    ctx.fillStyle = "rgba(255,255,255,.45)";
    for (const corner of quali.corners) { const [cx, cy] = project(corner.x, corner.y); ctx.fillText(corner.n, cx + 9, cy - 9); }

  };

  const draw = () => {
    if (!view) return;
    const { context: ctx, width, height } = view;
    ctx.drawImage(mapLayer, 0, 0, width, height);

    // Cars
    const state = laps().map(({ code, lap: l }) => {
      const t = Math.min(tau, l.lap_time);
      const finished = tau >= l.lap_time;
      const d = hoverDistance != null && !playing ? hoverDistance : interpolate(l.t, l.d, t);
      const x = hoverDistance != null && !playing ? interpolate(l.d, l.x, d) : interpolate(l.t, l.x, t);
      const y = hoverDistance != null && !playing ? interpolate(l.d, l.y, d) : interpolate(l.t, l.y, t);
      const refTime = interpolate(reference.d, reference.t, d);
      const gap = tau < 0.3 && !(hoverDistance != null && !playing) ? 0 : finished ? l.lap_time - reference.lap_time : (hoverDistance != null && !playing ? interpolate(l.d, l.t, d) - refTime : t - refTime);
      return {
        code, x, y, d, gap, finished,
        speed: interpolate(l.d, l.speed, d), gear: interpolate(l.d, l.gear, d),
        throttle: interpolate(l.d, l.throttle, d), brake: interpolate(l.d, l.brake, d), lapTime: l.lap_time,
      };
    });
    const tags = state.map((car) => { const [x, y] = project(car.x, car.y); return { car, x, y }; });
    stackTags(tags);
    for (const { car, drop } of [...tags].reverse()) {
      const [px, py] = project(car.x, car.y);
      ctx.beginPath(); ctx.arc(px, py, 9, 0, Math.PI * 2);
      ctx.fillStyle = colors[car.code]; ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = "#0b0b10"; ctx.stroke();
      ctx.font = "700 12px 'Titillium Web', system-ui";
      ctx.fillStyle = "#fff"; ctx.fillText(car.code, px + 13, py + 4 + drop);
    }

    // Title + clock
    ctx.fillStyle = "#3d7bff"; ctx.fillRect(16, 16, 5, 38);
    ctx.fillStyle = "#fff"; ctx.font = "700 17px 'Titillium Web', system-ui";
    ctx.fillText(`${race.name.toUpperCase()} ${season}`, 28, 32);
    ctx.font = "600 13px 'Titillium Web', system-ui"; ctx.fillStyle = "rgba(255,255,255,.65)";
    ctx.fillText(`QUALIFYING · FASTEST LAPS · ${lapTime(Math.min(tau, maxTime()))}`, 28, 51);

    // Timing tower
    const tw = towerWidth();
    if (tw) {
      const x0 = width - tw - 14;
      const rows = [...state].sort((a, b) => a.gap - b.gap);
      const rowH = 34;
      ctx.fillStyle = "rgba(10,10,16,.82)";
      ctx.fillRect(x0, 16, tw, 30 + rows.length * rowH);
      ctx.fillStyle = "#3d7bff"; ctx.fillRect(x0, 16, tw, 4);
      ctx.fillStyle = "#fff"; ctx.font = "700 12px 'Titillium Web', system-ui";
      ctx.fillText("GAP AT THIS POINT", x0 + 12, 38);
      rows.forEach((car, i) => {
        const y = 50 + i * rowH;
        ctx.fillStyle = i % 2 ? "rgba(255,255,255,.03)" : "rgba(255,255,255,.06)";
        ctx.fillRect(x0, y, tw, rowH - 2);
        ctx.fillStyle = "#fff"; ctx.font = "700 14px 'Titillium Web', system-ui";
        ctx.fillText(String(i + 1), x0 + 10, y + 21);
        ctx.fillStyle = colors[car.code]; ctx.fillRect(x0 + 28, y + 6, 4, rowH - 14);
        ctx.fillStyle = "#fff"; ctx.fillText(car.code, x0 + 38, y + 21);
        ctx.font = "600 12px 'Titillium Web', system-ui";
        ctx.fillStyle = "rgba(255,255,255,.6)";
        ctx.fillText(`${Math.round(car.speed)} km/h  G${Math.round(car.gear)}`, x0 + 84, y + 15);
        // throttle / brake bars
        ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.fillRect(x0 + 84, y + 21, 70, 4);
        ctx.fillStyle = "#2fd17a"; ctx.fillRect(x0 + 84, y + 21, 0.7 * car.throttle, 4);
        if (car.brake > 0) { ctx.fillStyle = "#ff3b3b"; ctx.fillRect(x0 + 84, y + 27, 70, 3); }
        ctx.textAlign = "right"; ctx.font = "700 13px 'Titillium Web', system-ui";
        ctx.fillStyle = car.finished ? "#b14dff" : "#fff";
        ctx.fillText(car.finished ? (i === 0 ? lapTime(car.lapTime) : signed(car.gap)) : (i === 0 ? "—" : signed(car.gap, 2)), x0 + tw - 10, y + 21);
        ctx.textAlign = "left";
      });
    }
    scrub.value = tau;
  };

  const resize = () => {
    view = setupCanvas(canvas, Math.max(380, Math.min(640, canvas.parentElement.clientWidth * 0.56)));
    const tw = towerWidth();
    const p = makeProjection(reference.x, reference.y, quali.rotation || 0, view.width - tw - 20, view.height - 60, 26);
    project = (x, y) => { const [px, py] = p(x, y); return [px, py + 50]; };
    drawMap();
    draw();
    drawCharts();
  };

  const drawCharts = () => {
    const markers = quali.corners.map((c) => {
      let best = 0; let bestD = Infinity;
      for (let i = 0; i < reference.x.length; i += 1) {
        const dd = (reference.x[i] - c.x) ** 2 + (reference.y[i] - c.y) ** 2;
        if (dd < bestD) { bestD = dd; best = i; }
      }
      return { x: reference.d[best], label: c.n };
    });
    const hover = (x) => { hoverDistance = x; if (!playing) draw(); };
    const common = { xLabel: "Distance (m)", xMarkers: markers, onHover: hover, tooltipTitle: (x) => `${x} m`, legend: true };
    const series = (key) => laps().map(({ code, lap }) => ({ name: code, color: colors[code], xs: lap.d, ys: lap[key] }));
    lineChart(app.querySelector("#delta"), laps().map(({ code, lap }) => ({
      name: code, color: colors[code], xs: reference.d,
      ys: gapTrace(lap, reference),
    })), { ...common, height: 260, invertY: true, zeroLine: true, leftMin: 64, yFormat: (v) => (v ? signed(v, 2) : "0"), tooltipFormat: (v) => `${signed(v)} s` });
    lineChart(app.querySelector("#speed-chart"), series("speed"), { ...common, height: 300, leftMin: 64, yLabel: "km/h", tooltipFormat: (v) => `${Math.round(v)} km/h` });
    lineChart(app.querySelector("#throttle"), series("throttle"), { ...common, height: 200, yMin: 0, yMax: 100, yTicks: [0, 50, 100], yFormat: (v) => `${Math.round(v)}%` });
    lineChart(app.querySelector("#brake"), series("brake"), { ...common, height: 200, step: true, yTicks: [0, 100], yFormat: (v) => (v > 0 ? "On" : "Off") });
    lineChart(app.querySelector("#gear"), series("gear"), { ...common, height: 200, step: true, yTicks: [2, 4, 6, 8], tooltipFormat: (v) => String(Math.round(v)) });

    const holes = laps().some(({ lap }) => gapTrace(lap, reference).includes(null));
    app.querySelector("#delta-note").textContent = `Seconds behind ${selected[0]}'s lap at the same place on track: a line falling away is time being lost. Laps are lined up on the official sector times, so the gap is exact at each sector line and good to about a tenth between them.${holes ? " The blank stretch is where the timing feed lost a car for a while." : ""}`;

    const sectors = Object.fromEntries(laps().map(({ code, lap }) => {
      const s = race.sessions.qualifying?.laps[code]; const i = s?.lap.indexOf(lap.lap) ?? -1;
      return [code, i < 0 ? [] : [s.s1[i], s.s2[i], s.s3[i]]];
    }));
    const quickest = [0, 1, 2].map((k) => Math.min(...Object.values(sectors).map((v) => v[k] ?? Infinity)));
    const wins = {};
    segmentWinners.forEach((s) => { wins[s.code] = (wins[s.code] || 0) + 1; });
    app.querySelector("#summary").innerHTML = `<table><thead><tr><th>Driver</th><th class="num">Lap</th><th class="num">Gap</th><th class="num">S1</th><th class="num">S2</th><th class="num">S3</th><th class="num">Top speed</th><th class="num">Mini-sectors won</th><th class="num">Full throttle</th></tr></thead><tbody>
      ${laps().map(({ code, lap }) => `<tr><td><span class="team-bar" style="background:${colors[code]}"></span><b>${code}</b></td>
        <td class="num">${lapTime(lap.lap_time)}</td><td class="num">${code === selected[0] ? "" : signed(lap.lap_time - reference.lap_time)}</td>
        ${[0, 1, 2].map((k) => `<td class="num ${sectors[code][k] === quickest[k] ? "best" : ""}">${num(sectors[code][k], 3)}</td>`).join("")}
        <td class="num">${num(Math.max(...lap.speed))} km/h</td><td class="num">${wins[code] || 0}</td>
        <td class="num">${num((lap.throttle.filter((v) => v >= 98).length / lap.throttle.length) * 100, 0)}%</td></tr>`).join("")}</tbody></table>`;
  };

  // Animation loop
  const playButton = app.querySelector("#play");
  const setPlaying = (value) => { playing = value; playButton.textContent = playing ? "❚❚ Pause" : "▶ Play"; if (playing) hoverDistance = null; };
  playButton.addEventListener("click", () => { if (tau >= maxTime() + 1) tau = 0; setPlaying(!playing); });
  app.querySelector("#restart").addEventListener("click", () => { tau = 0; draw(); });
  app.querySelector("#speed").addEventListener("change", (e) => { speed = Number(e.target.value); });
  scrub.addEventListener("input", () => { tau = Number(scrub.value); hoverDistance = null; draw(); });
  const recordButton = app.querySelector("#record");
  recordButton.addEventListener("click", async () => {
    if (stopRecording) return;
    tau = 0; hoverDistance = null;
    stopRecording = startRecording(canvas, `f1iq-${season}-r${round}-${selected.join("-")}`);
    recordButton.disabled = true;
    app.querySelector("#rec-status").textContent = "Recording one lap…";
    setPlaying(true);
  });

  let frame; let previous = performance.now();
  const tick = async (now) => {
    const dt = Math.min(0.1, (now - previous) / 1000);
    previous = now;
    if (playing) {
      tau += dt * speed;
      if (tau >= maxTime() + 1.5) {
        tau = maxTime() + 1.5;
        setPlaying(false);
        if (stopRecording) {
          const stop = stopRecording; stopRecording = null;
          await stop();
          recordButton.disabled = false;
          app.querySelector("#rec-status").textContent = "Video saved to your downloads.";
        }
      }
      draw();
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  cleanup.push(() => { cancelAnimationFrame(frame); if (stopRecording) stopRecording(); });
  onResize(resize);
  setup();
}

function bindRound(app, season) {
  app.querySelector("#round")?.addEventListener("change", (e) => {
    location.hash = `#/compare/${season}/${e.target.value}`;
  });
}
