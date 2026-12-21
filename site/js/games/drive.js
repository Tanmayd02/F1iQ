// Race game: drive freely on a real track and race the field, who drive their
// real qualifying laps. Throttle, brakes and steering are yours.
import * as THREE from "../../vendor/three.min.js";
import { load, esc, lapTime, pad2 } from "../data.js";
import { cleanup, onResize } from "../lifecycle.js";
import { livery } from "../liveries.js";
import { skyAndLight, decorate } from "../scene3d/scenery.js";
import { createRenderer, contactShadow, buildHorizon, canvasTexture, noise, trackPoints, buildTrack, buildTerrain, buildTrees, interp, labelSprite } from "../scene3d/world.js";
import { accel } from "./ghostcore.js";
import { prepareTrack, newCar, stepCar, progress } from "./drivecore.js";
import { submit, best } from "./scores.js";
import { addFullscreen, isFullscreen } from "../fullscreen.js";
import { carFactory, garagePanel } from "../carmodels.js";

const PACE = { easy: 0.9, normal: 0.95, hard: 1.0 };
const GEARS = [0, 85, 120, 155, 190, 228, 265, 300, 400]; // km/h at the top of each gear

function racesWithLaps(index) {
  const out = [];
  for (const s of index.seasons) for (const r of s.calendar) if (r.has_results && r.has_tracking) out.push({ season: s.season, round: r.round, name: r.name });
  return out;
}

function gearFor(kmh) {
  let g = 1;
  while (g < 8 && kmh > GEARS[g]) g += 1;
  const lo = GEARS[g - 1]; const hi = GEARS[g];
  const rpm = 9000 + 3500 * Math.max(0, Math.min(1, (kmh - lo) / (hi - lo)));
  return { gear: g, rpm };
}

function softTexture(inner, outer, size = 64) {
  const c = document.createElement("canvas"); c.width = c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, inner); g.addColorStop(1, outer);
  ctx.fillStyle = g; ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function cloudTexture() {
  const c = document.createElement("canvas"); c.width = 256; c.height = 128;
  const ctx = c.getContext("2d");
  for (let i = 0; i < 26; i += 1) {
    const x = 40 + Math.random() * 176; const y = 50 + Math.random() * 40 - Math.abs(x - 128) * 0.15; const r = 18 + Math.random() * 30;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,.55)"); g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export async function renderDrive({ target, args, index, isCurrent }) {
  const races = racesWithLaps(index);
  let [season, round] = args;
  season = Number(season); round = Number(round);
  if (!races.some((r) => r.season === season && r.round === round)) {
    const spa = races.find((r) => /Belgian/.test(r.name)) || races[0];
    ({ season, round } = spa);
  }
  target.innerHTML = '<div class="loading">Loading the track…</div>';
  const p = pad2(round);
  const [race, track3d, quali, makeCar] = await Promise.all([
    load(`${season}/${p}/race.json`),
    load(`${season}/${p}/track3d.json`).catch(() => null),
    load(`${season}/${p}/quali.json`).catch(() => null),
    carFactory(),
  ]);
  if (!isCurrent()) return;
  const laps = quali?.laps || {};
  const order = Object.keys(laps).sort((a, b) => laps[a].lap_time - laps[b].lap_time);
  if (!track3d || !order.length) {
    target.innerHTML = '<div class="empty">This race has no lap data for the game. Pick another one.</div>';
    return;
  }
  const mobile = window.matchMedia("(max-width: 640px)").matches || matchMedia("(pointer: coarse)").matches;
  const name = (c) => race.drivers?.[c]?.name || c;
  const settings = { laps: 3, level: "normal", grid: "back", cars: mobile ? 10 : 20, assist: true, team: order[0] };
  try { Object.assign(settings, JSON.parse(localStorage.getItem("f1iq-drive") || "{}")); } catch { /* ignore */ }
  if (!laps[settings.team]) settings.team = order[0];
  const saveSettings = () => localStorage.setItem("f1iq-drive", JSON.stringify(settings));

  target.innerHTML = `
    <div class="panel drive-game">
      <div class="controls">
        <label>Track <select id="race">${races.map((r) => `<option value="${r.season}/${r.round}" ${r.season === season && r.round === round ? "selected" : ""}>${r.season} ${esc(r.name)}</option>`).join("")}</select></label>
        <label>Your team <select id="team">${order.map((c) => `<option value="${c}" ${c === settings.team ? "selected" : ""}>${esc(race.drivers?.[c]?.team || c)} (${c})</option>`).join("")}</select></label>
        <label>Laps <select id="laps">${[1, 3, 5, 10].map((n) => `<option ${n === settings.laps ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label>Rivals <select id="level">${Object.keys(PACE).map((k) => `<option value="${k}" ${k === settings.level ? "selected" : ""}>${k[0].toUpperCase() + k.slice(1)}</option>`).join("")}</select></label>
        <label>Start <select id="grid"><option value="back" ${settings.grid === "back" ? "selected" : ""}>From the back</option><option value="middle" ${settings.grid === "middle" ? "selected" : ""}>Mid-field</option><option value="pole" ${settings.grid === "pole" ? "selected" : ""}>Pole position</option></select></label>
        <label>Cars <select id="cars">${[6, 10, 20].map((n) => `<option ${n === settings.cars ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <div class="toggle" id="assist"><button data-a="1" class="${settings.assist ? "active" : ""}">Driving aids on</button><button data-a="0" class="${settings.assist ? "" : "active"}">Aids off</button></div>
      </div>
      <div class="stage3d drive-stage" id="stage">
        <canvas id="gl"></canvas>
        <div class="d-tower" id="tower"></div>
        <div class="d-top"><div><span>LAP</span><b id="lapno">1/${settings.laps}</b></div><div><span>TIME</span><b id="laptime">0:00.000</b></div><div class="d-bestlap"><span>BEST</span><b id="bestlap">–</b></div></div>
        <canvas class="d-map" id="map" width="240" height="240"></canvas>
        <div class="d-gauge"><canvas id="gauge" width="300" height="300"></canvas></div>
        <div class="d-lights" id="lights">${"<i></i>".repeat(5)}</div>
        <div class="g-msg" id="msg"></div>
        <div class="g-steer">
          <button class="pedal steer" id="left" aria-label="Steer left">◀</button>
          <button class="pedal steer" id="right" aria-label="Steer right">▶</button>
        </div>
        <div class="g-pedals">
          <button class="pedal brake" id="brake">BRAKE</button>
          <button class="pedal throttle" id="throttle">GAS</button>
        </div>
        <div class="g-overlay" id="overlay"></div>
        <div class="stage-tools ghost-tools"><button class="tool" id="t-cam" title="Next camera">🎥</button><button class="tool" id="t-fs" title="Full screen">⛶</button></div>
      </div>
      <div id="garage"></div>
      <p class="note">Race ${esc(race.name)} against the field. Your rivals drive their real qualifying laps, at the pace you pick. Hold <b>↑</b> or <b>W</b> (or Gas) to accelerate, <b>↓</b>, <b>S</b> or <b>Space</b> (or Brake) to brake, and steer with <b>←</b> <b>→</b> or the arrow buttons. With driving aids on, the car brakes for corners and keeps itself straight when you let go of the steering. Grass slows you down and the barriers hurt.</p>
    </div>`;
  const pick = (id, key, num = false) => target.querySelector(`#${id}`).addEventListener("change", (e) => {
    settings[key] = num ? Number(e.target.value) : e.target.value; saveSettings(); restart();
  });
  target.querySelector("#race").addEventListener("change", (e) => { location.hash = `#/games/drive/${e.target.value}`; });
  pick("team", "team"); pick("laps", "laps", true); pick("level", "level"); pick("grid", "grid"); pick("cars", "cars", true);
  target.querySelectorAll("#assist button").forEach((b) => b.addEventListener("click", () => {
    settings.assist = b.dataset.a === "1"; saveSettings();
    target.querySelectorAll("#assist button").forEach((x) => x.classList.toggle("active", x === b));
  }));
  garagePanel(target.querySelector("#garage"), () => { location.reload(); });

  // ------------------------------------------------------------ world
  const canvas = target.querySelector("#gl");
  const stage = target.querySelector("#stage");
  const renderer = createRenderer(canvas, mobile);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 12000);
  const { sun, sunDirection } = skyAndLight(scene, renderer, { mobile });
  const points = trackPoints(track3d, 1);
  const trackGroup = buildTrack(points, track3d.corners);
  scene.add(trackGroup);
  const grassMap = canvasTexture(256, (ctx, size) => {
    noise(ctx, size, "#ffffff", 90, 12000);
    for (let i = 0; i < size; i += 32) { ctx.fillStyle = "rgba(0,0,0,.05)"; ctx.fillRect(0, i, size, 16); }
  });
  const terrain = buildTerrain(points, grassMap);
  scene.add(terrain.mesh);
  scene.add(buildTrees(points, terrain.heightAt, mobile ? 350 : 1100));
  decorate(trackGroup, points, track3d.corners, { mobile });
  const center = new THREE.Vector3();
  points.forEach((q) => center.add(q)); center.divideScalar(points.length);
  let radius = 0;
  points.forEach((q) => { radius = Math.max(radius, q.distanceTo(center)); });
  scene.fog.near = radius * 1.2; scene.fog.far = Math.max(radius * 6, radius + 3600);
  const groundY = Math.min(...points.map((q) => q.y));
  scene.add(buildHorizon(center, radius, groundY));

  // Clouds
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0.9 });
  for (let i = 0; i < (mobile ? 18 : 40); i += 1) {
    const s = new THREE.Sprite(cloudMat);
    const a = Math.random() * Math.PI * 2; const r = radius * (0.6 + Math.random() * 2.2);
    s.position.set(center.x + Math.cos(a) * r, groundY + 380 + Math.random() * 420, center.z + Math.sin(a) * r);
    const w = 400 + Math.random() * 700;
    s.scale.set(w, w * 0.45, 1);
    scene.add(s);
  }
  // Sun glare
  const flare = new THREE.Lensflare();
  flare.addElement(new THREE.LensflareElement(softTexture("rgba(255,250,235,1)", "rgba(255,240,200,0)", 128), 420, 0, new THREE.Color(1, 0.97, 0.9)));
  const ring = softTexture("rgba(255,255,255,.35)", "rgba(255,255,255,0)");
  [[60, 0.4], [90, 0.6], [140, 0.75], [70, 0.95]].forEach(([size, dist]) => flare.addElement(new THREE.LensflareElement(ring, size, dist, new THREE.Color(0.7, 0.85, 1))));
  flare.position.copy(center).addScaledVector(sunDirection, 5000);
  scene.add(flare);

  // Tyre smoke and dust
  const smokeTex = softTexture("rgba(255,255,255,.9)", "rgba(255,255,255,0)");
  const smoke = [];
  for (let i = 0; i < (mobile ? 40 : 90); i += 1) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
    s.visible = false; s.userData = { life: 0, vy: 0 };
    scene.add(s); smoke.push(s);
  }
  let smokeNext = 0;
  const puff = (pos, color, size) => {
    const s = smoke[smokeNext]; smokeNext = (smokeNext + 1) % smoke.length;
    s.position.copy(pos); s.material.color.set(color);
    s.userData = { life: 1, vy: 0.6 + Math.random() * 0.8, size };
    s.scale.setScalar(size); s.visible = true;
  };
  const updateSmoke = (dt) => {
    for (const s of smoke) {
      if (!s.visible) continue;
      s.userData.life -= dt * 0.9;
      if (s.userData.life <= 0) { s.visible = false; continue; }
      s.position.y += s.userData.vy * dt;
      const k = 1 - s.userData.life;
      s.scale.setScalar(s.userData.size * (1 + k * 3));
      s.material.opacity = 0.5 * s.userData.life;
    }
  };

  // ------------------------------------------------------------ track for driving
  const ref = laps[order[0]];
  const road = prepareTrack(track3d, ref);
  const scheme = (code) => livery(race.drivers?.[code]?.team || "", race.drivers?.[code]?.color || "#888");

  // ------------------------------------------------------------ race state
  let player; let rivals = []; let carObjects = [];
  let phase = "ready"; // ready, lights, run, done
  let lightsT = 0; let goAt = 0; let raceT = 0;
  let lapStartT = 0; let bestLap = null; const lapTimes = [];
  let lastMsg = 0; let finishOrder = [];
  const input = { throttle: false, brake: false, steer: 0 };
  const steerKeys = { left: false, right: false };
  let steerValue = 0;
  const CAMS = ["chase", "cockpit", "tv", "high"];
  let camMode = "chase";

  const els = {
    lapno: target.querySelector("#lapno"), laptime: target.querySelector("#laptime"), bestlap: target.querySelector("#bestlap"),
    tower: target.querySelector("#tower"), msg: target.querySelector("#msg"), overlay: target.querySelector("#overlay"),
    lights: target.querySelector("#lights"), gauge: target.querySelector("#gauge"), map: target.querySelector("#map"),
  };
  const say = (text) => { els.msg.textContent = text; els.msg.classList.add("show"); lastMsg = performance.now(); };

  // Rival position on their own real line, `lane` metres to the left of it.
  const rivalPos = (lap, d, lane) => {
    const L = lap.d[lap.d.length - 1];
    const dd = ((d % L) + L) % L;
    let x = interp(lap.d, lap.x, dd) / 10; let y = interp(lap.d, lap.y, dd) / 10;
    const x2 = interp(lap.d, lap.x, dd + 4) / 10; const y2 = interp(lap.d, lap.y, dd + 4) / 10;
    const len = Math.hypot(x2 - x, y2 - y) || 1;
    if (lane) { x += (-(y2 - y) / len) * lane; y += ((x2 - x) / len) * lane; }
    return { x, z: -y, heading: Math.atan2(x2 - x, -(y2 - y)) };
  };

  const disposeCars = () => {
    for (const o of carObjects) scene.remove(o);
    carObjects = [];
  };
  const setup = () => {
    disposeCars();
    const field = order.filter((c) => c !== settings.team).slice(0, Math.max(1, settings.cars - 1));
    const slots = field.length + 1;
    const playerSlot = settings.grid === "pole" ? 0 : settings.grid === "middle" ? Math.floor(slots / 2) : slots - 1;
    const slotAlong = (k) => -(6 + k * 8);
    const slotLane = (k) => (k % 2 === 0 ? 2.4 : -2.4);
    // Player
    const pCar = newCar(road, slotAlong(playerSlot), slotLane(playerSlot), 0);
    const pModel = makeCar(scheme(settings.team), "#e10600", { number: race.drivers?.[settings.team]?.number }, true);
    pModel.add(contactShadow());
    scene.add(pModel); carObjects.push(pModel);
    player = { code: "YOU", car: pCar, model: pModel, finished: null };
    // Rivals in grid order (fastest first), skipping the player's slot
    const pace = PACE[settings.level];
    rivals = field.map((code, i) => {
      const k = i >= playerSlot ? i + 1 : i;
      const lap = laps[code];
      const L = lap.d[lap.d.length - 1];
      const model = makeCar(scheme(code), "#e8e8e8", { number: race.drivers?.[code]?.number, lod: mobile ? "low" : "high" }, false);
      model.add(contactShadow());
      const tag = labelSprite(code, race.drivers?.[code]?.color || "#fff");
      // A small name board over the car, sized in metres so it shrinks with distance
      tag.material.sizeAttenuation = true; tag.material.depthTest = true;
      tag.scale.set(1.4, 0.52, 1); tag.position.y = 1.75;
      model.add(tag);
      scene.add(model); carObjects.push(model);
      // Start position: the same distance behind the line as the grid slot
      const startD = slotAlong(k) * (L / road.length);
      return { code, lap, L, d: startD, hint: -1, off: 0, tag, v: 0, lane: slotLane(k), laneTarget: 0, pace: pace * (0.985 + Math.random() * 0.02), react: 0.15 + Math.random() * 0.35, model, finished: null };
    });
    phase = "ready"; raceT = 0; finishOrder = []; lapTimes.length = 0; bestLap = null;
    els.bestlap.textContent = "–";
    els.lights.className = "d-lights";
    els.lights.querySelectorAll("i").forEach((i) => i.classList.remove("on"));
    drawMapBase();
    placeAll(0);
    overlayReady();
  };
  const restart = () => setup();

  const rivalProgress = (r) => (r.d / r.L) * road.length;
  const playerProgress = () => progress(player.car, road);

  const overlayReady = () => {
    const b = best(`drive-${season}-${round}`);
    els.overlay.innerHTML = `
      <div class="g-card">
        <h2>${esc(race.name)}</h2>
        <p>${settings.laps} lap${settings.laps > 1 ? "s" : ""} · ${settings.cars} cars · ${settings.level} rivals</p>
        ${b ? `<p class="muted">Your best here: ${esc(b.label)}</p>` : ""}
        <button class="btn primary big" id="startbtn">Start the race</button>
        <p class="muted small">${mobile ? "Turn your phone sideways and tap ⛶ for full screen." : "↑ gas, ↓ brake, ← → steer. 🎥 changes the camera."}</p>
      </div>`;
    els.overlay.classList.add("show");
    els.overlay.querySelector("#startbtn").addEventListener("click", () => {
      els.overlay.classList.remove("show");
      phase = "lights"; lightsT = 0; goAt = 5 + 0.3 + Math.random() * 1.2;
      els.lights.classList.add("show");
    });
  };

  const finishRace = () => {
    phase = "done";
    const all = [player, ...rivals];
    const finished = finishOrder.slice();
    const rest = all.filter((c) => !c.finished).sort((a, b) => progressOf(b) - progressOf(a));
    const rows = finished.concat(rest);
    const pos = rows.indexOf(player) + 1;
    const winner = finished[0];
    const label = `P${pos} of ${rows.length}${bestLap ? `, best lap ${lapTime(bestLap)}` : ""}`;
    submit(`drive-${season}-${round}`, pos * 1000 + (bestLap || 999), label, true);
    submit("drive-any", -pos, `P${pos} at ${race.name.replace(" Grand Prix", "")}`, false);
    els.overlay.innerHTML = `
      <div class="g-card d-results">
        <h2>${pos === 1 ? "You won!" : pos <= 3 ? "Podium!" : "Race over"}</h2>
        <div class="big-score">P${pos}</div>
        <table class="mini">${rows.slice(0, 10).map((c, i) => `<tr class="${c === player ? "me" : ""}"><td>P${i + 1}</td><td>${c === player ? "You" : esc(name(c.code))}</td><td>${c.finished ? (c === winner ? lapTime(c.finished) : `+${(c.finished - winner.finished).toFixed(1)}s`) : "running"}</td></tr>`).join("")}</table>
        <p class="muted">${bestLap ? `Your best lap: ${lapTime(bestLap)}` : ""}</p>
        <button class="btn primary big" id="again">Race again</button>
      </div>`;
    els.overlay.classList.add("show");
    els.overlay.querySelector("#again").addEventListener("click", restart);
  };
  const progressOf = (c) => (c === player ? playerProgress() : rivalProgress(c));

  // ------------------------------------------------------------ controls
  const keys = { ArrowUp: "throttle", KeyW: "throttle", ArrowDown: "brake", KeyS: "brake", Space: "brake", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
  const onKey = (down) => (e) => {
    const k = keys[e.code];
    if (!k || document.activeElement?.tagName === "SELECT") return;
    e.preventDefault();
    if (k === "left" || k === "right") steerKeys[k] = down; else input[k] = down;
  };
  const kd = onKey(true); const ku = onKey(false);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  for (const id of ["throttle", "brake", "left", "right"]) {
    const el = target.querySelector(`#${id}`);
    const setIt = (v) => { if (id === "left" || id === "right") steerKeys[id] = v; else input[id] = v; };
    const on = (e) => { e.preventDefault(); setIt(true); el.classList.add("down"); };
    const off = () => { setIt(false); el.classList.remove("down"); };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointerleave", off);
    el.addEventListener("pointercancel", off);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // ------------------------------------------------------------ HUD drawing
  const map = els.map.getContext("2d");
  let mapBase = null; let mapT = null;
  const drawMapBase = () => {
    const xs = road.points.map((q) => q.x); const zs = road.points.map((q) => q.z);
    const minX = Math.min(...xs); const maxX = Math.max(...xs); const minZ = Math.min(...zs); const maxZ = Math.max(...zs);
    const s = 200 / Math.max(maxX - minX, maxZ - minZ);
    mapT = (x, z) => [20 + (x - minX) * s + (200 - (maxX - minX) * s) / 2, 20 + (z - minZ) * s + (200 - (maxZ - minZ) * s) / 2];
    mapBase = document.createElement("canvas"); mapBase.width = mapBase.height = 240;
    const c = mapBase.getContext("2d");
    c.lineJoin = "round"; c.lineCap = "round";
    const path = () => { c.beginPath(); road.points.forEach((q, i) => { const [x, y] = mapT(q.x, q.z); if (i) c.lineTo(x, y); else c.moveTo(x, y); }); c.closePath(); };
    path(); c.strokeStyle = "rgba(0,0,0,.55)"; c.lineWidth = 12; c.stroke();
    path(); c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 5; c.stroke();
    const [sx, sy] = mapT(road.points[0].x, road.points[0].z);
    c.fillStyle = "#fff"; c.fillRect(sx - 5, sy - 5, 10, 10);
  };
  const drawMap = () => {
    map.clearRect(0, 0, 240, 240);
    map.drawImage(mapBase, 0, 0);
    for (const r of rivals) {
      const [x, y] = mapT(r.model.position.x, r.model.position.z);
      map.fillStyle = race.drivers?.[r.code]?.color || "#aaa";
      map.beginPath(); map.arc(x, y, 5, 0, Math.PI * 2); map.fill();
    }
    const [x, y] = mapT(player.car.x, player.car.z);
    map.fillStyle = "#ffd400"; map.strokeStyle = "#000"; map.lineWidth = 2;
    map.beginPath(); map.arc(x, y, 8, 0, Math.PI * 2); map.fill(); map.stroke();
  };
  const gauge = els.gauge.getContext("2d");
  const drawGauge = () => {
    const kmh = player.car.v * 3.6;
    const { gear, rpm } = gearFor(kmh);
    const g = gauge; const W = 300; const cx = 150; const cy = 150;
    g.clearRect(0, 0, W, W);
    g.fillStyle = "rgba(8,14,32,.72)"; g.beginPath(); g.arc(cx, cy, 140, 0, Math.PI * 2); g.fill();
    const a0 = Math.PI * 0.75; const a1 = Math.PI * 2.25;
    g.lineCap = "round"; g.lineWidth = 16;
    g.strokeStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.arc(cx, cy, 118, a0, a1); g.stroke();
    const f = Math.min(1, (rpm - 9000) / 3500);
    const grad = g.createLinearGradient(30, 0, 270, 0);
    grad.addColorStop(0, "#2fd17a"); grad.addColorStop(0.6, "#3d7bff"); grad.addColorStop(0.85, "#8b5cf6"); grad.addColorStop(1, "#ff3b3b");
    g.strokeStyle = grad; g.beginPath(); g.arc(cx, cy, 118, a0, a0 + (a1 - a0) * f); g.stroke();
    // throttle and brake arcs
    g.lineWidth = 8;
    g.strokeStyle = "rgba(47,209,122,.9)"; g.beginPath(); g.arc(cx, cy, 96, Math.PI * 0.8, Math.PI * 0.8 + (input.throttle && !player.car.braking ? 0.55 : 0.02)); g.stroke();
    g.strokeStyle = "rgba(255,59,59,.9)"; g.beginPath(); g.arc(cx, cy, 96, Math.PI * 0.2, Math.PI * 0.2 - (player.car.braking ? 0.55 : 0.02), true); g.stroke();
    g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "900 78px system-ui, sans-serif"; g.fillText(String(Math.round(kmh)), cx, cy - 4);
    g.font = "700 20px system-ui, sans-serif"; g.fillStyle = "rgba(255,255,255,.7)"; g.fillText("KM/H", cx, cy + 46);
    g.font = "900 40px system-ui, sans-serif"; g.fillStyle = f > 0.92 ? "#ff3b3b" : "#ffd400"; g.fillText(player.car.v < 0.5 && phase !== "run" ? "N" : String(gear), cx, cy + 96);
  };
  const drawTower = (rows) => {
    const me = rows.indexOf(player);
    const show = mobile ? rows.map((c, i) => i).filter((i) => i < 1 || Math.abs(i - me) <= 1) : rows.map((c, i) => i).filter((i) => i < 3 || Math.abs(i - me) <= 2);
    let html = ""; let lastI = -1;
    for (const i of show) {
      if (i - lastI > 1) html += '<div class="d-gap">⋯</div>';
      const c = rows[i];
      const col = c === player ? "#ffd400" : race.drivers?.[c.code]?.color || "#888";
      html += `<div class="${c === player ? "me" : ""}"><b>${i + 1}</b><i style="background:${col}"></i>${c === player ? "YOU" : esc(c.code)}</div>`;
      lastI = i;
    }
    els.tower.innerHTML = html;
  };

  // ------------------------------------------------------------ simulation
  const tmpV = new THREE.Vector3();
  const placeAll = (dt) => {
    const pc = player.car;
    player.model.position.set(pc.x, pc.y + 0.08, pc.z);
    player.model.rotation.y = pc.heading + pc.slip * 0.25 * Math.sign(pc.yawRate);
    if (player.model.userData.wheels) player.model.userData.wheels.forEach((w) => { w.rotation.x += (pc.v * dt) / 0.36; });
    for (const r of rivals) {
      const p = rivalPos(r.lap, r.d, r.lane);
      const w = road.locate(p.x, p.z, r.hint);
      r.hint = w.index; r.off = w.offset;
      r.model.position.set(p.x, w.y + 0.08, p.z);
      r.model.rotation.y = p.heading;
      const dist = Math.hypot(p.x - pc.x, p.z - pc.z);
      r.tag.visible = dist > 9 && dist < 140;
      if (r.model.userData.wheels) r.model.userData.wheels.forEach((w) => { w.rotation.x += (r.v * dt) / 0.36; });
    }
  };

  const stepRivals = (dt) => {
    const sorted = rivals.slice().sort((a, b) => rivalProgress(b) - rivalProgress(a));
    const pProg = playerProgress();
    const pLane = road.locate(player.car.x, player.car.z, player.car.hint).offset;
    for (const r of rivals) {
      if (raceT < r.react) continue;
      const dd = ((r.d % r.L) + r.L) % r.L;
      let target = (interp(r.lap.d, r.lap.speed, dd) / 3.6) * r.pace;
      // Don't drive through the car ahead: follow it, and pull out to pass.
      const myProg = rivalProgress(r);
      const ahead = [...sorted.filter((o) => o !== r).map((o) => ({ prog: rivalProgress(o), v: o.v, lane: o.off })), { prog: pProg, v: player.car.v, lane: pLane }]
        .filter((o) => o.prog > myProg && o.prog - myProg < 14 && Math.abs(o.lane - r.off) < 2.2)
        .sort((a, b) => a.prog - b.prog)[0];
      if (ahead) {
        target = Math.min(target, ahead.v + (ahead.prog - myProg - 7) * 0.8);
        if (r.laneTarget === 0) r.laneTarget = ahead.lane > r.off ? -3 : 3;
      } else if (Math.random() < dt * 0.5) r.laneTarget = 0;
      r.lane += Math.max(-dt * 2.5, Math.min(dt * 2.5, r.laneTarget - r.lane));
      const a = r.v < target ? accel(r.v, { throttle: true }) : -32;
      r.v = Math.max(0, r.v + a * dt);
      if (a < 0) r.v = Math.max(r.v, target);
      else r.v = Math.min(r.v, Math.max(target, 0));
      r.d += r.v * dt;
      if (!r.finished && r.d >= settings.laps * r.L) { r.finished = raceT; finishOrder.push(r); }
    }
  };

  const collide = () => {
    const pc = player.car;
    const fx = Math.sin(pc.heading); const fz = Math.cos(pc.heading);
    const lx = fz; const lz = -fx;
    for (const r of rivals) {
      const rx = r.model.position.x - pc.x; const rz = r.model.position.z - pc.z;
      const lon = rx * fx + rz * fz; const lat = rx * lx + rz * lz;
      if (Math.abs(lon) < 5 && Math.abs(lat) < 1.9) {
        const push = (1.9 - Math.abs(lat)) * (lat > 0 ? -1 : 1);
        pc.x += lx * push * 0.7; pc.z += lz * push * 0.7;
        if (lon > 0) pc.v = Math.min(pc.v, r.v * 0.92); else r.v = Math.min(r.v, pc.v * 0.92);
        if (performance.now() - lastMsg > 1200) say("Contact!");
      }
    }
  };

  // ------------------------------------------------------------ camera and loop
  const resize = () => {
    const full = isFullscreen(stage);
    const width = full ? window.innerWidth : stage.clientWidth;
    const height = full ? window.innerHeight
      : mobile ? Math.round(Math.max(420, Math.min(window.innerHeight * 0.72, width * 1.4)))
        : Math.round(Math.max(380, Math.min(window.innerHeight * 0.78, width * 0.6)));
    stage.style.height = full ? "" : `${height}px`;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const camPos = new THREE.Vector3();
  let shake = 0; let tvSpot = null;
  let previous = performance.now();
  let frame;
  let hudTick = 0;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    const pc = player.car;
    steerValue += Math.max(-dt * 3.2, Math.min(dt * 3.2, ((steerKeys.right ? 1 : 0) - (steerKeys.left ? 1 : 0)) - steerValue));
    if (!steerKeys.left && !steerKeys.right && Math.abs(steerValue) < dt * 6) steerValue = 0;

    if (phase === "lights") {
      lightsT += dt;
      const on = Math.min(5, Math.floor(lightsT));
      els.lights.querySelectorAll("i").forEach((el, i) => el.classList.toggle("on", i < on && lightsT < goAt));
      if (lightsT >= goAt) {
        phase = "run"; raceT = 0; lapStartT = 0;
        say("GO GO GO!");
        setTimeout(() => els.lights.classList.remove("show"), 900);
      }
    } else if (phase === "run" || phase === "done") {
      raceT += dt;
      const sub = 3;
      for (let i = 0; i < sub; i += 1) {
        const control = phase === "done"
          ? { throttle: pc.v < 25, brake: pc.v > 30, steer: 0, assist: true }
          : { throttle: input.throttle, brake: input.brake, steer: steerValue, assist: settings.assist };
        const ev = stepCar(pc, control, road, dt / sub);
        if (ev.includes("wall")) { say("Into the barrier!"); shake = 0.6; }
        if (ev.includes("lap") && phase === "run") {
          if (pc.lap >= 1) {
            const lt = raceT - lapStartT;
            lapTimes.push(lt);
            if (!bestLap || lt < bestLap) { bestLap = lt; els.bestlap.textContent = lapTime(lt); if (pc.lap > 1) say("Fastest lap!"); }
          }
          if (pc.lap >= 1) lapStartT = raceT;
          if (pc.lap >= settings.laps && !player.finished) { player.finished = raceT; finishOrder.push(player); say(finishOrder.length === 1 ? "You win!" : `Finished P${finishOrder.length}`); setTimeout(finishRace, 1800); }
          else if (pc.lap === settings.laps - 1 && settings.laps > 1) say("Final lap!");
        }
      }
      stepRivals(dt);
      collide();
      if (pc.surface !== "track" && pc.v > 5) shake = Math.max(shake, pc.surface === "grass" ? 0.35 : 0.15);
      if (phase === "run" && pc.surface === "grass" && now - lastMsg > 2500) say("Off the track!");
    }
    placeAll(dt);

    // Smoke: sliding, locking up, launches and grass
    const pm = player.model;
    const fwd = tmpV.set(Math.sin(pc.heading), 0, Math.cos(pc.heading));
    const wheelspin = phase === "run" && input.throttle && pc.v < 22 && raceT < 4;
    const lockup = pc.braking && pc.v > 30 && !settings.assist && input.brake && pc.slip > 0.05;
    if ((pc.slip > 0.18 || wheelspin || lockup || (pc.surface === "grass" && pc.v > 8)) && Math.random() < 0.8) {
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
      const rear = pm.position.clone().addScaledVector(fwd, -1.9).add(new THREE.Vector3(0, 0.4, 0));
      const color = pc.surface === "grass" ? "#9b8a62" : "#e6e6e6";
      puff(rear.clone().addScaledVector(side, 0.8), color, 1.2);
      puff(rear.clone().addScaledVector(side, -0.8), color, 1.2);
    }
    updateSmoke(dt);

    // Camera
    const pos = pm.position;
    const left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let want; let look; let fov = 56 + Math.min(18, pc.v / 5.5); let rigid = phase === "ready" || phase === "lights";
    if (camMode === "cockpit") {
      want = pos.clone().addScaledVector(fwd, -0.4).add(new THREE.Vector3(0, 1.05, 0));
      look = pos.clone().addScaledVector(fwd, 30).add(new THREE.Vector3(0, 0.7, 0));
      fov = 72; rigid = true;
    } else if (camMode === "tv") {
      if (!tvSpot || tvSpot.distanceTo(pos) > 140) {
        const ahead = road.posAt(pc.along + 90, (Math.random() < 0.5 ? 1 : -1) * 22);
        tvSpot = new THREE.Vector3(ahead.x, ahead.y + 7, ahead.z);
      }
      want = tvSpot; look = pos.clone().add(new THREE.Vector3(0, 0.6, 0));
      fov = Math.max(14, Math.min(50, 900 / Math.max(10, tvSpot.distanceTo(pos)))); rigid = true;
    } else if (camMode === "high") {
      want = pos.clone().addScaledVector(fwd, -18).add(new THREE.Vector3(0, 9, 0));
      look = pos.clone().addScaledVector(fwd, 16);
      fov = 55;
    } else {
      want = pos.clone().addScaledVector(fwd, -7.2).add(new THREE.Vector3(0, 2.0, 0)).addScaledVector(left, -steerValue * 0.5);
      look = pos.clone().addScaledVector(fwd, 12).add(new THREE.Vector3(0, 0.9, 0));
    }
    camPos.lerp(want, rigid ? 1 : 1 - Math.exp(-dt * 10));
    camera.position.copy(camPos);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.25;
      camera.position.y += (Math.random() - 0.5) * shake * 0.25;
      shake = Math.max(0, shake - dt * 2);
    }
    camera.lookAt(look);
    camera.fov = fov; camera.updateProjectionMatrix();
    sun.position.copy(pos).addScaledVector(sunDirection, 300);
    sun.target.position.copy(pos);
    if (scene.userData.sky) scene.userData.sky.position.copy(camera.position);

    // HUD
    hudTick -= dt;
    drawGauge();
    if (hudTick <= 0) {
      hudTick = 0.2;
      const rows = finishOrder.concat([player, ...rivals].filter((c) => !c.finished).sort((a, b) => progressOf(b) - progressOf(a)));
      drawTower(rows);
      drawMap();
    }
    const lapNow = Math.min(settings.laps, Math.max(1, pc.lap + 1));
    els.lapno.textContent = `${lapNow}/${settings.laps}`;
    els.laptime.textContent = lapTime(phase === "run" ? raceT - lapStartT : 0);
    if (now - lastMsg > 1500) els.msg.classList.remove("show");
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };

  addFullscreen(stage, target.querySelector("#t-fs"), resize);
  target.querySelector("#t-cam").addEventListener("click", (e) => {
    e.stopPropagation();
    camMode = CAMS[(CAMS.indexOf(camMode) + 1) % CAMS.length];
    tvSpot = null;
    say(`${camMode} camera`);
  });
  resize();
  setup();
  camPos.copy(player.model.position).add(new THREE.Vector3(0, 3, 0));
  frame = requestAnimationFrame(tick);
  onResize(resize);
  cleanup.push(() => {
    cancelAnimationFrame(frame);
    window.removeEventListener("keydown", kd);
    window.removeEventListener("keyup", ku);
    renderer.dispose();
  });
}
