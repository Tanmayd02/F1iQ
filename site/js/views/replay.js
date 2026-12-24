import { load, esc } from "../data.js";
import { cleanup, onResize } from "../lifecycle.js";
import { canRecord, startRecording } from "../video.js";
import { lineCrossings, passed, positionAt, raceFinish, stackTags } from "../analysis/motion.js";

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
  const ratio = Math.min(window.devicePixelRatio || 1, 2); // sharper than this costs smoothness and can't be seen
  const width = canvas.parentElement.clientWidth;
  canvas.style.height = `${height}px`;
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  const context = canvas.getContext("2d");
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  return { context, width, height };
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
  // The result knows the distance. The timing feed adds the lap back to the pits at some races.
  const totalLaps = Math.max(0, ...(race.results.race || []).map((r) => r.laps || 0)) || race.strategy?.laps || Math.max(...Object.values(replay.lap_ends).map((l) => l.length));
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
    const p0 = positionAt(replay.cars[leaderCode], replay.step, firstEnd);
    const p1 = positionAt(replay.cars[leaderCode], replay.step, firstEnd + 4);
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
          <span class="zoom-pair"><button class="btn" id="zoom-out" aria-label="Zoom out">−</button><button class="btn" id="zoom-in" aria-label="Zoom in">+</button></span>
          <span id="lap" style="font-weight:700"></span>
          <span id="flag" class="flag-banner GREEN">GREEN</span>
          <span id="clock" class="muted"></span>
          <button class="btn" id="record" ${canRecord(document.createElement("canvas")) ? "" : "disabled title=\"Your browser can't record video\""}>● Record video</button>
          <span id="rec-status" class="muted"></span>
        </div>
        <canvas id="canvas"></canvas>
        <input type="range" class="scrubber" id="scrub" min="${replay.start}" max="${replay.end}" step="1" value="${t}">
        <p class="note">Every car's real position from the F1 timing feed, sampled once a second. Tap cars on the map or names in the order to follow them and see the gaps. Pinch, hold Ctrl and scroll, or use + and − to zoom into any corner. Drag to move, double-click to reset. Record video saves what plays on the map (press it again to stop).</p>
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
    // At full view a finger can still scroll the page past the map.
    canvas.style.touchAction = zoom.k > 1 ? "none" : "pan-y";
    draw();
  };
  canvas.addEventListener("wheel", (e) => {
    // Plain scrolling moves the page until you are zoomed in.
    if (!e.ctrlKey && !e.metaKey && zoom.k === 1) return;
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
  canvas.addEventListener("dblclick", () => { zoom.k = 1; zoom.dx = 0; zoom.dy = 0; canvas.style.touchAction = "pan-y"; draw(); });
  canvas.style.touchAction = "pan-y";
  target.querySelector("#zoom-in").addEventListener("click", () => zoomAt(1.6, view.width / 2, view.height / 2));
  target.querySelector("#zoom-out").addEventListener("click", () => zoomAt(1 / 1.6, view.width / 2, view.height / 2));
  // Click a car on the map to follow it.
  const pickCar = (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top;
    let best = null; let bestD = 18 * 18;
    for (const code of codes) {
      const pos = positionAt(replay.cars[code], replay.step, t);
      if (!pos) continue;
      const [px, py] = project(pos[0], pos[1]);
      const d = (px - x) ** 2 + (py - y) ** 2;
      if (d < bestD) { bestD = d; best = code; }
    }
    if (!best) return;
    if (selected.has(best)) selected.delete(best); else selected.add(best);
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

  const crossings = Object.fromEntries(codes.map((code) => [code, lineCrossings(replay.lap_ends[code])]));
  const finish = raceFinish(race.results.race, crossings, replay.end);
  const lapsCompleted = (code, time) => {
    const count = passed(crossings[code], time);
    return [count, count ? crossings[code][count - 1] : null];
  };

  const lastLapTime = (code, laps) => {
    const ends = crossings[code];
    if (laps >= 2) return ends[laps - 1] - ends[laps - 2];
    return 90;
  };

  const standings = () => {
    const redFlag = trackStatusAt(replay.events, t) === "RED";
    const rows = codes.map((code) => {
      const car = replay.cars[code];
      const pos = positionAt(car, replay.step, t);
      const [laps, lastEnd] = lapsCompleted(code, t);
      const lastSample = car.t0 + (car.x.length - 1) * replay.step;
      const finished = finish.finished(code, t);
      // A car that has stopped completing laps (retired, or never started) is out.
      const stoppedLapping = !redFlag && t > raceStart + 120 && (lastEnd == null ? laps === 0 : t - lastEnd > 3 * lastLapTime(code, laps) + 60);
      const out = !finished && (!pos || t > lastSample - 1 || stoppedLapping || finish.official(t));
      let fraction = 0;
      if (pos) {
        const index = nearestIndex(trackX, trackY, pos[0], pos[1]);
        fraction = (((index - startIndex) * direction + trackX.length) % trackX.length) / trackX.length;
        if (lastEnd != null && t - lastEnd < 6 && fraction > 0.75) fraction = 0;
        if (lastEnd == null && t < raceStart + 10) fraction = 0;
      }
      // Lapped cars finish behind everyone on the lead lap, in the order they cross the line.
      const progress = finished ? laps + 0.9999 - (lastEnd || 0) / 1e6 : laps + fraction;
      return { code, pos, laps, progress, out, finished };
    });
    if (t < raceStart) rows.sort((a, b) => (grid[a.code] || 99) - (grid[b.code] || 99));
    else if (finish.official(t)) rows.sort((a, b) => finish.place(a.code) - finish.place(b.code));
    else rows.sort((a, b) => (a.out - b.out) || (b.progress - a.progress));
    const leader = rows[0];
    const leaderLap = leader ? lastLapTime(leader.code, leader.laps) : 90;
    rows.forEach((r) => {
      const diff = leader.progress - r.progress;
      r.gapText = t < raceStart ? "" : r === leader ? (r.finished ? "Winner" : "Leader") : r.out ? "OUT" : r.finished ? "Fin" : diff >= 1 ? `+${Math.floor(diff)}L` : `+${(diff * leaderLap).toFixed(1)}`;
      r.gapSeconds = diff * leaderLap;
    });
    return rows;
  };

  const towerWidth = () => (view && view.width > 640 ? 170 : 0);

  // The map itself only changes when it is resized or zoomed, so it is drawn once and reused.
  let mapLayer = null; let mapKey = "";
  function drawMap() {
    const key = [view.width, view.height, zoom.k, zoom.dx, zoom.dy].join();
    if (key === mapKey) return;
    mapKey = key;
    mapLayer ||= document.createElement("canvas");
    mapLayer.width = canvas.width; mapLayer.height = canvas.height;
    const ctx = mapLayer.getContext("2d");
    const { width, height } = view;
    ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    const background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#111b38");
    background.addColorStop(1, "#0a1022");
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
    ctx.strokeStyle = "#26345c";
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.strokeStyle = "#4a5d92";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Finish line
    const [fx, fy] = project(trackX[startIndex], trackY[startIndex]);
    ctx.fillStyle = "#fff";
    ctx.fillRect(fx - 3, fy - 3, 6, 6);

    ctx.font = "600 11px 'Titillium Web', system-ui";
    ctx.fillStyle = "#8c9ac2";
    for (const corner of replay.corners) {
      const [cx, cy] = project(corner.x, corner.y);
      ctx.fillText(corner.n, cx + 8, cy - 8);
    }

  }

  // Cars move every frame. The order, gaps and flags are worked out five times a second, which is as fast as they can be read.
  let rows = []; let status = "GREEN"; let lapText = "";
  function draw(refresh = true) {
    if (!view) return;
    const { context: ctx, width, height } = view;
    const nowMs = performance.now();
    if (refresh || nowMs - lastBoard >= 200) { lastBoard = nowMs; updateBoard(); }
    drawMap();
    ctx.drawImage(mapLayer, 0, 0, width, height);
    const tags = [];
    // Draw back-markers first so the leaders end up on top.
    for (let i = rows.length - 1; i >= 0; i -= 1) {
      const row = rows[i];
      const pos = row.out ? null : positionAt(replay.cars[row.code], replay.step, t);
      if (!pos) continue;
      const [px, py] = project(pos[0], pos[1]);
      const isSelected = selected.has(row.code);
      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 8 : 6, 0, Math.PI * 2);
      ctx.fillStyle = color(row.code);
      ctx.fill();
      ctx.lineWidth = isSelected ? 2.5 : 1;
      ctx.strokeStyle = isSelected ? "#fff" : "#0d0f14";
      ctx.stroke();
      if (isSelected || selected.size === 0 || zoom.k >= 2) {
        tags.push({ code: row.code, x: px, y: py });
      }
    }
    ctx.font = "700 12px 'Titillium Web', system-ui";
    ctx.fillStyle = "#fff";
    for (const tag of stackTags(tags.reverse())) ctx.fillText(tag.code, tag.x + 12, tag.y + 4 + tag.drop);
    drawOverlay(ctx, width, rows, lapText, status);
    scrub.value = t;
  }

  const lapEl = target.querySelector("#lap");
  const flag = target.querySelector("#flag");
  const clock = target.querySelector("#clock");
  const scrub = target.querySelector("#scrub");
  const board = target.querySelector("#board");
  const duel = target.querySelector("#duel");
  function updateBoard() {
    rows = standings();

    const leader = rows[0];
    const lap = Math.min(totalLaps, (leader?.laps || 0) + 1);
    lapText = t < raceStart ? "Formation" : `Lap ${lap} / ${totalLaps}`;
    lapEl.textContent = lapText;
    status = trackStatusAt(replay.events, t);
    flag.textContent = { GREEN: "GREEN", SC: "SAFETY CAR", VSC: "VIRTUAL SC", RED: "RED FLAG" }[status];
    flag.className = `flag-banner ${status}`;
    const elapsed = Math.max(0, t - raceStart);
    clock.textContent = `${Math.floor(elapsed / 3600)}:${String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(elapsed % 60)).padStart(2, "0")}`;
    board.innerHTML = rows.map((r, i) => `
      <div class="row ${r.out ? "out" : ""} ${selected.has(r.code) ? "sel" : ""}" data-code="${r.code}">
        <b>${i + 1}</b><span class="team-bar" style="background:${color(r.code)};margin:0"></span><b>${esc(r.code)}</b>
        <span class="gap">${esc(r.gapText)}</span><span></span></div>`).join("");

    const picked = rows.filter((r) => selected.has(r.code) && !r.out);
    if (picked.length >= 2) {
      const [first, ...others] = picked;
      duel.innerHTML = `<b style="color:${color(first.code)}">${first.code}</b> ahead of ${others.map((b) => `<b style="color:${color(b.code)}">${b.code}</b> by ${(b.gapSeconds - first.gapSeconds).toFixed(1)} s`).join(", ")}`;
    } else {
      duel.textContent = picked.length ? "Pick more drivers to compare" : "Click drivers to follow them";
    }
  }

  function drawOverlay(ctx, width, rows, lapText, status) {
    ctx.fillStyle = "#3d7bff"; ctx.fillRect(14, 12, 5, 30);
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
      ctx.fillText(r === rows[0] ? r.gapText.toUpperCase() : r.gapText, tw - 16, y + 14);
      ctx.textAlign = "left"; ctx.globalAlpha = 1;
    });
  }

  target.querySelector("#board").addEventListener("pointerdown", (event) => {
    const row = event.target.closest(".row");
    if (!row) return;
    const code = row.dataset.code;
    if (selected.has(code)) selected.delete(code);
    else selected.add(code);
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
  scrub.addEventListener("input", (e) => { t = Number(e.target.value); draw(); });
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
    const dt = Math.min(0.1, (now - previous) / 1000); // coming back to the tab doesn't jump ahead
    previous = now;
    if (playing) {
      t += dt * speed;
      if (t >= replay.end) { t = replay.end; setPlaying(false); finishRecording(); }
      draw(false);
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  cleanup.push(() => { cancelAnimationFrame(frame); if (stopRecording) stopRecording(); });
  onResize(resize);
  resize();
}
