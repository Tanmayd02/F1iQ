import { load, esc, lapTime, signed, num } from "../data.js";
import { lineChart } from "../charts.js";
import { cleanup, onResize } from "../lifecycle.js";
import { makeProjection, setupCanvas } from "./replay.js";

const MINI_SECTORS = 25;

function interpolate(xs, ys, x) {
  let lo = 0; let hi = xs.length - 1;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[hi]) return ys[hi];
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const f = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + (ys[hi] - ys[lo]) * f;
}

function cornerDistances(lap, corners) {
  return corners.map((c) => {
    let best = 0; let bestD = Infinity;
    for (let i = 0; i < lap.x.length; i += 1) {
      const dx = lap.x[i] - c.x; const dy = lap.y[i] - c.y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
    return { x: lap.d[best], label: c.n };
  });
}

function lapStats(lap) {
  const n = lap.speed.length;
  const fullThrottle = lap.throttle.filter((v) => v >= 98).length / n;
  const braking = lap.brake.filter((v) => v > 0).length / n;
  return {
    top: Math.max(...lap.speed),
    min: Math.min(...lap.speed),
    avg: lap.speed.reduce((a, b) => a + b, 0) / n,
    fullThrottle,
    braking,
  };
}

export async function renderQualiCompare({ season, round, race, target, isCurrent }) {
  target.innerHTML = '<div class="loading">Loading telemetry…</div>';
  const quali = await load(`${season}/${String(round).padStart(2, "0")}/quali.json`);
  if (!isCurrent()) return;
  const order = race.qualifying.map((q) => q.driver_code).filter((c) => quali.laps[c]);
  const extra = Object.keys(quali.laps).filter((c) => !order.includes(c));
  const codes = [...order, ...extra];
  let a = codes[0];
  let b = codes[1];
  const color = (code) => race.drivers[code]?.color || "#888";
  const colorB = () => (color(b) === color(a) ? "#ffffff" : color(b));

  target.innerHTML = `
    <div class="panel">
      <div class="controls">
        <select id="a">${codes.map((c) => `<option ${c === a ? "selected" : ""}>${c}</option>`).join("")}</select>
        <span class="muted">vs</span>
        <select id="b">${codes.map((c) => `<option ${c === b ? "selected" : ""}>${c}</option>`).join("")}</select>
        <button class="btn primary" id="run">▶ Run the laps</button>
        <span id="summary"></span>
      </div>
      <div class="grid cols-2">
        <div><canvas id="map"></canvas><p class="note">The track is coloured by who was faster through each of ${MINI_SECTORS} mini-sectors. Press run to race the two laps against each other.</p></div>
        <div id="stats"></div>
      </div>
    </div>
    <div class="panel"><h3>Gap (positive = second driver behind)</h3><div id="delta"></div></div>
    <div class="panel"><h3>Speed (km/h)</h3><div id="speed"></div></div>
    <div class="grid cols-2">
      <div class="panel"><h3>Throttle (%)</h3><div id="throttle"></div></div>
      <div class="panel"><h3>Brake</h3><div id="brake"></div></div>
      <div class="panel"><h3>Gear</h3><div id="gear"></div></div>
      <div class="panel"><h3>RPM</h3><div id="rpm"></div></div>
    </div>
    <p class="note">Each driver's fastest qualifying lap from the OpenF1 car data feed (about 4 samples a second), lined up by distance. Distance is worked out from speed, so it can drift by a few metres.</p>`;

  const canvas = target.querySelector("#map");
  let view; let project; let hoverDistance = null; let runTime = null;
  let animation;

  const drawMap = () => {
    const lapA = quali.laps[a];
    const lapB = quali.laps[b];
    if (!view) return;
    const { context: ctx, width, height } = view;
    ctx.clearRect(0, 0, width, height);
    const total = Math.min(lapA.d[lapA.d.length - 1], lapB.d[lapB.d.length - 1]);
    const segment = total / MINI_SECTORS;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    for (let s = 0; s < MINI_SECTORS; s += 1) {
      const d0 = s * segment; const d1 = (s + 1) * segment;
      const timeA = interpolate(lapA.d, lapA.t, d1) - interpolate(lapA.d, lapA.t, d0);
      const timeB = interpolate(lapB.d, lapB.t, d1) - interpolate(lapB.d, lapB.t, d0);
      ctx.strokeStyle = timeA <= timeB ? color(a) : colorB();
      ctx.beginPath();
      for (let i = 0; i < lapA.d.length; i += 1) {
        if (lapA.d[i] < d0 || lapA.d[i] > d1 + 10) continue;
        const [px, py] = project(lapA.x[i], lapA.y[i]);
        if (lapA.d[i] <= d0 + 10.01) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.font = "10px system-ui";
    ctx.fillStyle = "#8d95a8";
    for (const corner of quali.corners) {
      const [cx, cy] = project(corner.x, corner.y);
      ctx.fillText(corner.n, cx + 8, cy - 8);
    }
    const [sx, sy] = project(lapA.x[0], lapA.y[0]);
    ctx.fillStyle = "#fff";
    ctx.fillRect(sx - 3, sy - 3, 6, 6);

    const dot = (lap, code, fill, time, distance) => {
      let x; let y;
      if (time != null) {
        const tt = Math.min(time, lap.t[lap.t.length - 1]);
        x = interpolate(lap.t, lap.x, tt); y = interpolate(lap.t, lap.y, tt);
      } else {
        x = interpolate(lap.d, lap.x, distance); y = interpolate(lap.d, lap.y, distance);
      }
      const [px, py] = project(x, y);
      ctx.beginPath();
      ctx.arc(px, py, 7, 0, Math.PI * 2);
      ctx.fillStyle = fill; ctx.fill();
      ctx.strokeStyle = "#0d0f14"; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.font = "bold 11px system-ui";
      ctx.fillText(code, px + 10, py + 4);
    };
    if (runTime != null) {
      dot(lapB, b, colorB(), runTime);
      dot(lapA, a, color(a), runTime);
    } else if (hoverDistance != null) {
      dot(lapB, b, colorB(), null, hoverDistance);
      dot(lapA, a, color(a), null, hoverDistance);
    }
  };

  const drawCharts = () => {
    const lapA = quali.laps[a];
    const lapB = quali.laps[b];
    const markers = cornerDistances(lapA, quali.corners);
    const hover = (x) => { hoverDistance = x; if (runTime == null) drawMap(); };
    const common = { xLabel: "Distance (m)", xMarkers: markers, onHover: hover, tooltipTitle: (x) => `${x} m` };
    const pair = (key, opts = {}) => [
      { name: a, color: color(a), xs: lapA.d, ys: lapA[key] },
      { name: b, color: colorB(), xs: lapB.d, ys: lapB[key], dashed: color(a) === color(b) },
    ].map((s) => ({ ...s, ...opts }));

    const deltaYs = lapA.d.map((d) => interpolate(lapB.d, lapB.t, d) - interpolate(lapA.d, lapA.t, d));
    lineChart(target.querySelector("#delta"), [{ name: `${b} vs ${a}`, color: colorB(), xs: lapA.d, ys: deltaYs }],
      { ...common, height: 200, yFormat: (v) => v.toFixed(2), tooltipFormat: (v) => `${signed(v)} s` });
    lineChart(target.querySelector("#speed"), pair("speed"), { ...common, height: 280, legend: true, tooltipFormat: (v) => `${v} km/h` });
    lineChart(target.querySelector("#throttle"), pair("throttle"), { ...common, height: 180, yMin: 0, yMax: 100 });
    lineChart(target.querySelector("#brake"), pair("brake"), { ...common, height: 180, step: true });
    lineChart(target.querySelector("#gear"), pair("gear"), { ...common, height: 180, step: true, yTicks: [2, 4, 6, 8] });
    if (lapA.rpm.length && lapB.rpm.length) lineChart(target.querySelector("#rpm"), pair("rpm"), { ...common, height: 180 });
    else target.querySelector("#rpm").innerHTML = '<div class="empty">No RPM data</div>';

    const qa = race.qualifying.find((q) => q.driver_code === a);
    const qb = race.qualifying.find((q) => q.driver_code === b);
    const sa = lapStats(lapA); const sb = lapStats(lapB);
    const gap = lapB.lap_time - lapA.lap_time;
    target.querySelector("#summary").innerHTML = `<b style="color:${color(a)}">${a}</b> ${lapTime(lapA.lap_time)} · <b style="color:${colorB()}">${b}</b> ${lapTime(lapB.lap_time)} · gap <b>${signed(gap)}</b>`;
    const row = (label, va, vb, fmt, higher = true) => {
      const aBetter = higher ? va > vb : va < vb;
      return `<tr><td>${label}</td><td class="num ${aBetter ? "best" : ""}">${fmt(va)}</td><td class="num ${!aBetter && va !== vb ? "best" : ""}">${fmt(vb)}</td></tr>`;
    };
    target.querySelector("#stats").innerHTML = `<table><thead><tr><th></th><th class="num" style="color:${color(a)}">${a}</th><th class="num" style="color:${colorB()}">${b}</th></tr></thead><tbody>
      <tr><td>Qualified</td><td class="num">P${num(qa?.position)}</td><td class="num">P${num(qb?.position)}</td></tr>
      ${row("Lap time", lapA.lap_time, lapB.lap_time, lapTime, false)}
      ${row("Top speed", sa.top, sb.top, (v) => `${num(v)} km/h`)}
      ${row("Slowest corner", sa.min, sb.min, (v) => `${num(v)} km/h`)}
      ${row("Average speed", sa.avg, sb.avg, (v) => `${num(v, 1)} km/h`)}
      ${row("Full throttle", sa.fullThrottle, sb.fullThrottle, (v) => `${num(v * 100, 1)}%`)}
      ${row("On the brakes", sa.braking, sb.braking, (v) => `${num(v * 100, 1)}%`, false)}
      </tbody></table>`;
  };

  const resize = () => {
    view = setupCanvas(canvas, Math.min(420, Math.max(300, canvas.parentElement.clientWidth * 0.8)));
    const lapA = quali.laps[a];
    project = makeProjection(lapA.x, lapA.y, quali.rotation || 0, view.width, view.height, 24);
    drawMap();
    drawCharts();
  };

  const run = () => {
    cancelAnimationFrame(animation);
    const start = performance.now();
    const end = Math.max(quali.laps[a].lap_time, quali.laps[b].lap_time) + 1;
    const step = (now) => {
      runTime = (now - start) / 1000;
      drawMap();
      if (runTime < end) animation = requestAnimationFrame(step);
      else runTime = null;
    };
    animation = requestAnimationFrame(step);
  };

  target.querySelector("#a").addEventListener("change", (e) => { a = e.target.value; resize(); });
  target.querySelector("#b").addEventListener("change", (e) => { b = e.target.value; resize(); });
  target.querySelector("#run").addEventListener("click", run);
  cleanup.push(() => cancelAnimationFrame(animation));
  onResize(resize);
  resize();
}
