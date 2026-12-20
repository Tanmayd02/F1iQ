import { load, esc } from "../data.js";
import { cleanup, onResize } from "../lifecycle.js";
import { canRecord, startRecording } from "../video.js";

const SPEEDS = [0.25, 0.5, 1, 2, 5, 10, 20, 50];

/** Rotate and fit track coordinates into a canvas. */
export function makeProjection(xs, ys, rotationDeg, width, height, padding = 30) {
  const angle = (rotationDeg * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rotate = (x, y) => [x * cos - y * sin, x * sin + y * cos];
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity;
  for (let i = 0; i < xs.length; i += 1) {
    const [rx, ry] = rotate(xs[i], ys[i]);
    minX = Math.min(minX, rx); maxX = Math.max(maxX, rx); minY = Math.min(minY, ry); maxY = Math.max(maxY, ry);
  }
  const scale = Math.min((width - 2 * padding) / (maxX - minX || 1), (height - 2 * padding) / (maxY - minY || 1));
  const offsetX = (width - (maxX - minX) * scale) / 2;
  const offsetY = (height - (maxY - minY) * scale) / 2;
  return (x, y) => {
    const [rx, ry] = rotate(x, y);
    // Screen y grows downwards, track y grows upwards.
    return [offsetX + (rx - minX) * scale, height - (offsetY + (ry - minY) * scale)];
  };
}

export function setupCanvas(canvas, height) {
  const ratio = window.devicePixelRatio || 1;
  const width = canvas.parentElement.clientWidth;
  canvas.style.height = `${height}px`;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width, height };
}

function carPosition(car, t, step) {
  const index = (t - car.t0) / step;
  if (index < 0 || index > car.x.length - 1) return null;
  const i = Math.floor(index);
  const f = index - i;
  const j = Math.min(i + 1, car.x.length - 1);
  return [car.x[i] + (car.x[j] - car.x[i]) * f, car.y[i] + (car.y[j] - car.y[i]) * f];
}

function nearestIndex(trackX, trackY, x, y) {
  let best = 0; let bestDistance = Infinity;
  for (let i = 0; i < trackX.length; i += 1) {
    const dx = trackX[i] - x; const dy = trackY[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestDistance) { bestDistance = d; best = i; }
  }
  return best;
}

function trackStatusAt(events, t) {
  let status = "GREEN";
  for (const e of events) {
    if (e.t > t) break;
    const text = (e.message || "").toUpperCase();
    if (text.includes("VSC DEPLOYED") || text.includes("VIRTUAL SAFETY CAR DEPLOYED")) status = "VSC";
    else if (text.includes("SAFETY CAR DEPLOYED")) status = "SC";
    else if (e.flag === "RED") status = "RED";
    else if (text.includes("VSC ENDING") || text.includes("IN THIS LAP") || (e.flag === "GREEN" && e.category === "Flag") || text === "TRACK CLEAR") {
      if (status !== "RED" || e.flag === "GREEN") status = "GREEN";
    }
  }
  return status;
}

export async function renderReplay({ season, round, race, target, isCurrent, lap: startLap }) {
  target.innerHTML = '<div class="loading">Loading car positions…</div>';
  const replay = await load(`${season}/${String(round).padStart(2, "0")}/replay.json`);
  if (!isCurrent()) return;
  const totalLaps = race.strategy?.laps || Math.max(...Object.values(replay.lap_ends).map((l) => l.length));
  const codes = Object.keys(replay.cars);
  const grid = Object.fromEntries((race.results.race || []).map((r) => [r.driver_code, r.grid_position || 99]));
  const color = (code) => race.drivers[code]?.color || "#888";

  // Track outline: MultiViewer map, or the path of the race winner's car.
  let trackX = replay.track.x;
  let trackY = replay.track.y;
  if (!trackX?.length) {
    const winner = replay.cars[(race.results.race || [])[0]?.driver_code] || replay.cars[codes[0]];
    const n = Math.min(winner.x.length, 400);
    trackX = winner.x.slice(-n);
    trackY = winner.y.slice(-n);
  }

  // Where is the finish line on the outline, and which way do cars go round it?
  const leaderCode = (race.results.race || [])[0]?.driver_code || codes[0];
  const leaderEnds = replay.lap_ends[leaderCode] || [];
  let startIndex = 0;
  let direction = 1;
  const firstEnd = leaderEnds.find((t) => t != null);
  if (firstEnd != null) {
    const p0 = carPosition(replay.cars[leaderCode], firstEnd, replay.step);
    const p1 = carPosition(replay.cars[leaderCode], firstEnd + 4, replay.step);
    if (p0 && p1) {
      startIndex = nearestIndex(trackX, trackY, p0[0], p0[1]);
      const nextIndex = nearestIndex(trackX, trackY, p1[0], p1[1]);
      const forward = (nextIndex - startIndex + trackX.length) % trackX.length;
      direction = forward < trackX.length / 2 ? 1 : -1;
    }
  }

  const raceStart = replay.race_start ?? replay.start;
  let t = raceStart - 20;
  if (startLap > 1) {
    const ends = (replay.lap_ends[leaderCode] || []).filter((e) => e != null);
    if (ends[startLap - 2] != null) t = ends[startLap - 2] + 1;
  }
  let playing = false;
  let speed = 5;
  let lastBoard = 0;
  const selected = new Set((race.results.race || []).slice(0, 2).map((r) => r.driver_code));

  target.innerHTML = `
    <div class="replay">
      <div class="panel">
        <div class="controls">
          <button class="btn primary" id="play">▶ Play</button>
          <label>Speed <select id="speed">${SPEEDS.map((s) => `<option value="${s}" ${s === speed ? "selected" : ""}>${s}×</option>`).join("")}</select></label>
          <button class="btn" id="to-start">Lights out</button>
          <span id="lap" style="font-weight:700"></span>
          <span id="flag" class="flag-banner GREEN">GREEN</span>
          <span id="clock" class="muted"></span>
          <button class="btn" id="record" ${canRecord(document.createElement("canvas")) ? "" : "disabled title=\"Your browser can't record video\""}>● Record video</button>
          <span id="rec-status" class="muted"></span>
        </div>
        <canvas id="canvas"></canvas>
        <input type="range" class="scrubber" id="scrub" min="${replay.start}" max="${replay.end}" step="1" value="${t}">
        <p class="note">Every car's real position from the F1 timing feed, sampled once a second. Tap cars on the map or names in the order to follow them and see the gaps. Scroll or pinch to zoom into any corner, drag to move, double-click to reset. Record video saves what plays on the map (press it again to stop).</p>
      </div>
      <div class="panel"><h2>Order</h2><div id="duel" class="muted" style="margin-bottom:8px"></div><div class="leaderboard" id="board"></div></div>
    </div>`;

  const canvas = target.querySelector("#canvas");
  // Zoom and pan: wheel or pinch to zoom, drag to pan, double-click to reset.
  let base;
  const zoom = { k: 1, cx: 0, cy: 0, dx: 0, dy: 0 };
  const zoomAt = (factor, x, y) => {
    const k = Math.max(1, Math.min(12, zoom.k * factor));
    // Keep the point under the pointer still.
    const wx = (x - zoom.cx - zoom.dx) / zoom.k + zoom.cx;
    const wy = (y - zoom.cy - zoom.dy) / zoom.k + zoom.cy;
    zoom.k = k;
    zoom.dx = x - zoom.cx - (wx - zoom.cx) * k;
    zoom.dy = y - zoom.cy - (wy - zoom.cy) * k;
    if (k === 1) { zoom.dx = 0; zoom.dy = 0; }
    lastBoard = 0;
    draw();
  };
  canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect();
    zoomAt(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  const pointers = new Map();
  let pinch = null; let dragFrom = null; let moved = false;
  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    moved = false;
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = Math.hypot(a[0] - b[0], a[1] - b[1]);
    } else dragFrom = [e.clientX, e.clientY, zoom.dx, zoom.dy];
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    const r = canvas.getBoundingClientRect();
    if (pointers.size === 2 && pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      zoomAt(d / pinch, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      pinch = d; moved = true;
    } else if (dragFrom && zoom.k > 1) {
      const dx = e.clientX - dragFrom[0]; const dy = e.clientY - dragFrom[1];
      if (Math.hypot(dx, dy) > 4) moved = true;
      zoom.dx = dragFrom[2] + dx; zoom.dy = dragFrom[3] + dy;
      draw();
    }
  });
  const release = (e) => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (e.type === "pointerup" && !moved && pointers.size === 0) pickCar(e);
    if (pointers.size === 0) dragFrom = null;
  };
  canvas.addEventListener("pointerup", release);
  canvas.addEventListener("pointercancel", release);
  canvas.addEventListener("dblclick", () => { zoom.k = 1; zoom.dx = 0; zoom.dy = 0; draw(); });
  canvas.style.touchAction = "none";
  // Click a car on the map to follow it.
  const pickCar = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top;
    let best = null; let bestD = 18 * 18;
    for (const code of codes) {
      const pos = carPosition(replay.cars[code], t, replay.step);
      if (!pos) continue;
      const [px, py] = project(pos[0], pos[1]);
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < bestD) { bestD = d; best = code; }
    }
    if (!best) return;
    if (selected.has(best)) selected.delete(best); else selected.add(best);
    lastBoard = 0;
    draw();
  };
  let view;
  let project;
  const resize = () => {
    view = setupCanvas(canvas, Math.min(620, Math.max(360, canvas.parentElement.clientWidth * 0.62)));
    const tower = towerWidth();
    const p = makeProjection(trackX, trackY, replay.rotation || 0, view.width - tower, view.height - 40);
    base = (x, y) => { const [px, py] = p(x, y); return [px + tower, py + 40]; };
    project = (x, y) => { const [px, py] = base(x, y); return [(px - zoom.cx) * zoom.k + zoom.cx + zoom.dx, (py - zoom.cy) * zoom.k + zoom.cy + zoom.dy]; };
    draw();
  };

  const lapsCompleted = (code, time) => {
    const ends = replay.lap_ends[code] || [];
    let count = 0;
    let last = null;
    for (const end of ends) {
      if (end != null && end <= time) { count += 1; last = end; }
    }
    return [count, last];
  };

  const lastLapTime = (code, laps) => {
    const ends = (replay.lap_ends[code] || []).filter((e) => e != null);
    if (laps >= 2) return ends[laps - 1] - ends[laps - 2];
    return 90;
  };

  const standings = () => {
    const redFlag = trackStatusAt(replay.events, t) === "RED";
    const rows = codes.map((code) => {
      const car = replay.cars[code];
      const pos = carPosition(car, t, replay.step);
      const [laps, lastEnd] = lapsCompleted(code, t);
      const lastSample = car.t0 + (car.x.length - 1) * replay.step;
      const finished = laps >= totalLaps;
      // A car that has stopped completing laps (retired, or never started) is out.
      const stoppedLapping = !redFlag && t > raceStart + 120 && (lastEnd == null ? laps === 0 : t - lastEnd > 3 * lastLapTime(code, laps) + 60);
      const out = !pos || (t > lastSample - 1 && !finished) || (!finished && stoppedLapping);
      let fraction = 0;
      if (pos) {
        const index = nearestIndex(trackX, trackY, pos[0], pos[1]);
        fraction = (((index - startIndex) * direction + trackX.length) % trackX.length) / trackX.length;
        if (lastEnd != null && t - lastEnd < 6 && fraction > 0.75) fraction = 0;
        if (lastEnd == null && t < raceStart + 10) fraction = 0;
      }
      const progress = finished ? totalLaps + 1 - (lastEnd || 0) / 1e6 : laps + fraction;
      return { code, pos, laps, progress, out, finished };
    });
    if (t < raceStart) rows.sort((a, b) => (grid[a.code] || 99) - (grid[b.code] || 99));
    else rows.sort((a, b) => (a.out - b.out) || (b.progress - a.progress));
    const leader = rows[0];
    const leaderLap = leader ? lastLapTime(leader.code, leader.laps) : 90;
    rows.forEach((r) => {
      const diff = leader.progress - r.progress;
      r.gapText = t < raceStart ? "" : r === leader ? "Leader" : r.out ? "OUT" : r.finished ? "Fin" : diff >= 1 ? `+${Math.floor(diff)}L` : `+${(diff * leaderLap).toFixed(1)}`;
      r.gapSeconds = diff * leaderLap;
    });
    return rows;
  };

  const towerWidth = () => (view && view.width > 640 ? 170 : 0);

  function draw() {
    if (!view) return;
    const { context: ctx, width, height } = view;
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#15151e");
    background.addColorStop(1, "#0b0b10");
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, width, height);
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.beginPath();
    trackX.forEach((x, i) => {
      const [px, py] = project(x, trackY[i]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = "#2b2b36";
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.strokeStyle = "#44445a";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Finish line
    const [fx, fy] = project(trackX[startIndex], trackY[startIndex]);
    ctx.fillStyle = "#fff";
    ctx.fillRect(fx - 3, fy - 3, 6, 6);

    ctx.font = "10px system-ui";
    ctx.fillStyle = "#59617a";
    for (const corner of replay.corners) {
      const [cx, cy] = project(corner.x, corner.y);
      ctx.fillText(corner.n, cx + 8, cy - 8);
    }

    const rows = standings();
    // Draw back-markers first so the leaders end up on top.
    for (const row of [...rows].reverse()) {
      if (!row.pos || row.out) continue;
      const [px, py] = project(row.pos[0], row.pos[1]);
      const isSelected = selected.has(row.code);
      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 8 : 6, 0, Math.PI * 2);
      ctx.fillStyle = color(row.code);
      ctx.fill();
      ctx.lineWidth = isSelected ? 2.5 : 1;
      ctx.strokeStyle = isSelected ? "#fff" : "#0d0f14";
      ctx.stroke();
      if (isSelected || selected.size === 0 || zoom.k >= 2) {
        ctx.font = "bold 11px system-ui";
        ctx.fillStyle = "#fff";
        ctx.fillText(row.code, px + 10, py + 4);
      }
    }

    const leader = rows[0];
    const lap = Math.min(totalLaps, (leader?.laps || 0) + 1);
    const lapText = t < raceStart ? "Formation" : `Lap ${lap} / ${totalLaps}`;
    target.querySelector("#lap").textContent = lapText;
    const status = trackStatusAt(replay.events, t);
    drawOverlay(ctx, width, rows, lapText, status);
    const flag = target.querySelector("#flag");
    flag.textContent = { GREEN: "GREEN", SC: "SAFETY CAR", VSC: "VIRTUAL SC", RED: "RED FLAG" }[status];
    flag.className = `flag-banner ${status}`;
    const elapsed = Math.max(0, t - raceStart);
    target.querySelector("#clock").textContent = `${Math.floor(elapsed / 3600)}:${String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(elapsed % 60)).padStart(2, "0")}`;
    target.querySelector("#scrub").value = t;

    const nowMs = performance.now();
    if (playing && nowMs - lastBoard < 400) return;
    lastBoard = nowMs;
    const board = target.querySelector("#board");
    board.innerHTML = rows.map((r, i) => `
      <div class="row ${r.out ? "out" : ""} ${selected.has(r.code) ? "sel" : ""}" data-code="${r.code}">
        <b>${i + 1}</b><span class="team-bar" style="background:${color(r.code)};margin:0"></span><b>${esc(r.code)}</b>
        <span class="gap">${esc(r.gapText)}</span><span></span></div>`).join("");

    const picked = rows.filter((r) => selected.has(r.code) && !r.out);
    const duel = target.querySelector("#duel");
    if (picked.length >= 2) {
      const [first, ...others] = picked;
      duel.innerHTML = `<b style="color:${color(first.code)}">${first.code}</b> ahead of ${others.map((b) => `<b style="color:${color(b.code)}">${b.code}</b> by ${(b.gapSeconds - first.gapSeconds).toFixed(1)} s`).join(", ")}`;
    } else {
      duel.textContent = picked.length ? "Pick more drivers to compare" : "Click drivers to follow them";
    }
  }

  function drawOverlay(ctx, width, rows, lapText, status) {
    ctx.fillStyle = "#e10600"; ctx.fillRect(14, 12, 5, 30);
    ctx.fillStyle = "#fff"; ctx.font = "700 15px 'Titillium Web', system-ui";
    ctx.fillText(`${race.name.toUpperCase()} ${season}`, 26, 25);
    ctx.font = "600 12px 'Titillium Web', system-ui"; ctx.fillStyle = "rgba(255,255,255,.65)";
    ctx.fillText(lapText.toUpperCase(), 26, 41);
    if (status !== "GREEN") {
      const label = { SC: "SAFETY CAR", VSC: "VIRTUAL SAFETY CAR", RED: "RED FLAG" }[status];
      ctx.font = "700 13px 'Titillium Web', system-ui";
      const w = ctx.measureText(label).width + 20;
      ctx.fillStyle = status === "RED" ? "#e10600" : "#ffd23f";
      ctx.fillRect(width - w - 14, 12, w, 24);
      ctx.fillStyle = status === "RED" ? "#fff" : "#111";
      ctx.fillText(label, width - w - 4, 29);
    }
    const tw = towerWidth();
    if (!tw) return;
    const shown = rows.slice(0, Math.min(rows.length, Math.floor((view.height - 70) / 20)));
    ctx.fillStyle = "rgba(10,10,16,.85)";
    ctx.fillRect(14, 54, tw - 24, 8 + shown.length * 20);
    shown.forEach((r, i) => {
      const y = 58 + i * 20;
      if (selected.has(r.code)) { ctx.fillStyle = "rgba(255,255,255,.1)"; ctx.fillRect(14, y, tw - 24, 20); }
      ctx.globalAlpha = r.out ? 0.4 : 1;
      ctx.font = "700 12px 'Titillium Web', system-ui"; ctx.fillStyle = "#fff";
      ctx.fillText(String(i + 1), 20, y + 14);
      ctx.fillStyle = color(r.code); ctx.fillRect(40, y + 4, 3, 12);
      ctx.fillStyle = "#fff"; ctx.fillText(r.code, 48, y + 14);
      ctx.textAlign = "right"; ctx.font = "600 11px 'Titillium Web', system-ui"; ctx.fillStyle = "rgba(255,255,255,.7)";
      ctx.fillText(r.gapText === "Leader" ? "LEADER" : r.gapText, tw - 16, y + 14);
      ctx.textAlign = "left"; ctx.globalAlpha = 1;
    });
  }

  target.querySelector("#board").addEventListener("pointerdown", (event) => {
    const row = event.target.closest(".row");
    if (!row) return;
    const code = row.dataset.code;
    if (selected.has(code)) selected.delete(code);
    else selected.add(code);
    lastBoard = 0;
    draw();
  });

  const playButton = target.querySelector("#play");
  const setPlaying = (value) => {
    playing = value;
    playButton.textContent = playing ? "❚❚ Pause" : "▶ Play";
  };
  playButton.addEventListener("click", () => setPlaying(!playing));
  target.querySelector("#speed").addEventListener("change", (e) => { speed = Number(e.target.value); });
  target.querySelector("#to-start").addEventListener("click", () => { t = raceStart - 5; draw(); });
  target.querySelector("#scrub").addEventListener("input", (e) => { t = Number(e.target.value); draw(); });
  let stopRecording = null;
  const recordButton = target.querySelector("#record");
  const finishRecording = async () => {
    if (!stopRecording) return;
    const stop = stopRecording; stopRecording = null;
    recordButton.textContent = "● Record video";
    await stop();
    target.querySelector("#rec-status").textContent = "Video saved to your downloads.";
  };
  recordButton.addEventListener("click", () => {
    if (stopRecording) { setPlaying(false); finishRecording(); return; }
    stopRecording = startRecording(canvas, `f1iq-${season}-r${round}-replay`);
    recordButton.textContent = "■ Stop recording";
    target.querySelector("#rec-status").textContent = "Recording…";
    setPlaying(true);
  });

  let frame;
  let previous = performance.now();
  const tick = (now) => {
    const dt = (now - previous) / 1000;
    previous = now;
    if (playing) {
      t += dt * speed;
      if (t >= replay.end) { t = replay.end; setPlaying(false); finishRecording(); }
      draw();
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  cleanup.push(() => { cancelAnimationFrame(frame); if (stopRecording) stopRecording(); });
  onResize(resize);
  resize();
}
