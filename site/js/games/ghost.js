// Ghost racer: drive a real track in 3D against a real qualifying lap.
import * as THREE from "../../vendor/three.min.js";
import { load, esc, lapTime, signed, pad2 } from "../data.js";
import { cleanup, onResize } from "../lifecycle.js";
import { livery } from "../liveries.js";
import { buildCar } from "../scene3d/car.js";
import { skyAndLight, decorate } from "../scene3d/scenery.js";
import { canvasTexture, noise, trackPoints, buildTrack, buildTerrain, buildTrees, makeLocator, interp } from "../scene3d/world.js";
import { buildCourse, newState, step, nextCorner } from "./ghostcore.js";
import { submit, best } from "./scores.js";

function racesWithLaps(index) {
  const out = [];
  for (const s of index.seasons) for (const r of s.calendar) if (r.has_results && r.has_tracking) out.push({ season: s.season, round: r.round, name: r.name });
  return out;
}

export async function renderGhost({ target, args, index, isCurrent }) {
  const races = racesWithLaps(index);
  let [season, round, ghostCode] = args;
  season = Number(season); round = Number(round);
  if (!races.some((r) => r.season === season && r.round === round)) {
    // Default to a fast, flowing classic
    const spa = races.find((r) => /Belgian/.test(r.name)) || races[0];
    ({ season, round } = spa);
  }
  target.innerHTML = '<div class="loading">Loading the track…</div>';
  const p = pad2(round);
  const [race, track, quali] = await Promise.all([
    load(`${season}/${p}/race.json`),
    load(`${season}/${p}/track3d.json`).catch(() => null),
    load(`${season}/${p}/quali.json`).catch(() => null),
  ]);
  if (!isCurrent()) return;
  const order = (race.qualifying || []).map((q) => q.driver_code).filter((c) => quali?.laps?.[c]);
  if (!track || !order.length) {
    target.innerHTML = '<div class="empty">This race has no lap data for the game. Pick another one.</div>';
    return;
  }
  if (!order.includes(ghostCode)) ghostCode = order[0];
  const ghostLap = quali.laps[ghostCode];
  const course = buildCourse(ghostLap);
  const ghostT = ghostLap.t.map((t) => t - ghostLap.t[0]);
  const mobile = window.matchMedia("(max-width: 640px)").matches || matchMedia("(pointer: coarse)").matches;
  const bestKey = `ghost-${season}-${round}-${ghostCode}`;

  target.innerHTML = `
    <div class="panel ghost-game">
      <div class="controls">
        <label>Track <select id="race">${races.map((r) => `<option value="${r.season}/${r.round}" ${r.season === season && r.round === round ? "selected" : ""}>${r.season} ${esc(r.name)}</option>`).join("")}</select></label>
        <label>Ghost <select id="ghost">${order.map((c, i) => `<option value="${c}" ${c === ghostCode ? "selected" : ""}>P${i + 1} ${c} · ${lapTime(quali.laps[c].lap_time)}</option>`).join("")}</select></label>
        <div class="toggle" id="level"><button data-l="rookie" class="active">Rookie (auto brake)</button><button data-l="pro">Pro (you brake)</button></div>
      </div>
      <div class="stage3d ghost-stage" id="stage">
        <canvas id="gl"></canvas>
        <div class="g-hud">
          <div class="g-time"><span>LAP</span><b id="laptime">0:00.000</b></div>
          <div class="g-delta" id="delta">+0.000</div>
        </div>
        <div class="g-corner" id="corner"></div>
        <div class="g-speed"><b id="speed">0</b><span>KM/H</span><div class="g-bar"><i id="speedbar"></i></div></div>
        <div class="g-msg" id="msg"></div>
        <div class="g-pedals">
          <button class="pedal brake" id="brake">BRAKE</button>
          <button class="pedal throttle" id="throttle">THROTTLE</button>
        </div>
        <div class="g-overlay" id="overlay"></div>
      </div>
      <p class="note">You drive the real racing line of ${esc(race.name)}; the ghost is ${esc(race.drivers[ghostCode]?.name || ghostCode)}'s real qualifying lap. Hold <b>↑</b> or <b>W</b> (or the Throttle pedal) to accelerate and <b>↓</b>, <b>S</b> or <b>Space</b> (or the Brake pedal) to brake. The corner box turns red when you must brake. Arrive at a corner too fast and you run wide. Your car has 3% more grip than the real one, so a perfect lap beats the ghost.</p>
    </div>`;
  target.querySelector("#race").addEventListener("change", (e) => { location.hash = `#/games/ghost/${e.target.value}`; });
  target.querySelector("#ghost").addEventListener("change", (e) => { location.hash = `#/games/ghost/${season}/${round}/${e.target.value}`; });

  // ------------------------------------------------------------ scene
  const canvas = target.querySelector("#gl");
  const stage = target.querySelector("#stage");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
  renderer.shadowMap.enabled = !mobile;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.85;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 12000);
  const { sun, sunDirection } = skyAndLight(scene, renderer, { mobile });
  const points = trackPoints(track, 1);
  const trackGroup = buildTrack(points, track.corners);
  scene.add(trackGroup);
  const grassMap = canvasTexture(256, (ctx, size) => {
    noise(ctx, size, "#ffffff", 90, 12000);
    for (let i = 0; i < size; i += 32) { ctx.fillStyle = "rgba(0,0,0,.05)"; ctx.fillRect(0, i, size, 16); }
  });
  const terrain = buildTerrain(points, grassMap);
  scene.add(terrain.mesh);
  scene.add(buildTrees(points, terrain.heightAt, mobile ? 350 : 1100));
  decorate(trackGroup, points, track.corners, { mobile });
  const locate = makeLocator(points);
  let radius = 0;
  const center = new THREE.Vector3();
  points.forEach((q) => center.add(q)); center.divideScalar(points.length);
  points.forEach((q) => { radius = Math.max(radius, q.distanceTo(center)); });
  scene.fog.near = radius * 1.2; scene.fog.far = radius * 6;

  const scheme = (code) => livery(race.drivers[code]?.team || "", race.drivers[code]?.color || "#888");
  const player = buildCar(scheme(ghostCode), "#e10600", { number: race.drivers[ghostCode]?.number, lod: mobile ? "low" : "high" });
  // The player drives a car in the ghost's team colours; the ghost is see-through.
  const ghost = buildCar(scheme(ghostCode), "#e8e8e8", { lod: "low" });
  ghost.traverse((m) => {
    if (!m.isMesh) return;
    m.material = m.material.clone();
    m.material.transparent = true; m.material.opacity = 0.35; m.material.depthWrite = false;
    m.castShadow = false;
  });
  scene.add(player, ghost);

  // Position along the real line by distance
  const at = (d) => {
    const dd = ((d % course.length) + course.length) % course.length;
    const x = interp(ghostLap.d, ghostLap.x, dd) / 10;
    const z = -interp(ghostLap.d, ghostLap.y, dd) / 10;
    const i = locate(x, z);
    return new THREE.Vector3(x, points[i].y + 0.08, z);
  };
  const place = (car, d) => {
    const pos = at(d);
    const ahead = at(d + 4);
    car.position.copy(pos);
    car.rotation.y = Math.atan2(ahead.x - pos.x, ahead.z - pos.z);
    car.rotation.x = -Math.atan2(ahead.y - pos.y, Math.hypot(ahead.x - pos.x, ahead.z - pos.z));
    return pos;
  };

  // ------------------------------------------------------------ game state
  const input = { throttle: false, brake: false, assist: true };
  let level = "rookie";
  let state = newState(course);
  let phase = "ready"; // ready, countdown, run, done
  let countdown = 0;
  let lastMsg = 0;
  const els = {
    laptime: target.querySelector("#laptime"), delta: target.querySelector("#delta"), corner: target.querySelector("#corner"),
    speed: target.querySelector("#speed"), speedbar: target.querySelector("#speedbar"), msg: target.querySelector("#msg"), overlay: target.querySelector("#overlay"),
  };
  const say = (text) => { els.msg.textContent = text; els.msg.classList.add("show"); lastMsg = performance.now(); };

  const overlayReady = () => {
    const b = best(bestKey);
    els.overlay.innerHTML = `
      <div class="g-card">
        <h2>${esc(race.name)}</h2>
        <p>Beat ${esc(race.drivers[ghostCode]?.name || ghostCode)}'s ${lapTime(ghostLap.lap_time)}.</p>
        ${b ? `<p class="muted">Your best here: ${esc(b.label)}</p>` : ""}
        <button class="btn primary big" id="startbtn">Start lap</button>
        <p class="muted small">${mobile ? "Use the pedals at the bottom of the screen." : "↑ / W to accelerate, ↓ / S / Space to brake."}</p>
      </div>`;
    els.overlay.classList.add("show");
    els.overlay.querySelector("#startbtn").addEventListener("click", startRun);
  };
  const startRun = () => {
    state = newState(course);
    phase = "countdown";
    countdown = 3;
    els.overlay.classList.remove("show");
  };
  const finishRun = () => {
    phase = "done";
    const time = state.t;
    const gap = time - course.lapTime;
    const pro = level === "pro";
    const label = `${lapTime(time)} (${signed(gap, 3)})${pro ? "" : " rookie"}`;
    const isBest = submit(bestKey, pro ? time : time + 1000, label, true);
    if (pro) submit("ghost-any", -gap, `${signed(gap, 3)} at ${race.name.replace(" Grand Prix", "")}`);
    els.overlay.innerHTML = `
      <div class="g-card">
        <h2>${gap < 0 ? "You beat the ghost!" : "Lap complete"}</h2>
        <div class="big-score">${lapTime(time)}</div>
        <p><b class="${gap < 0 ? "good" : "bad"}">${signed(gap, 3)} s</b> vs ${esc(ghostCode)}${state.offCount ? ` · ran wide ${state.offCount} time${state.offCount > 1 ? "s" : ""}` : ""}</p>
        <p class="muted">${pro ? "" : "Rookie mode braked for you. Try Pro mode for a real lap. "}${isBest ? "New best on this track!" : ""}</p>
        <button class="btn primary big" id="startbtn">Go again</button>
      </div>`;
    els.overlay.classList.add("show");
    els.overlay.querySelector("#startbtn").addEventListener("click", startRun);
  };

  target.querySelectorAll("#level button").forEach((b) => b.addEventListener("click", () => {
    level = b.dataset.l;
    input.assist = level === "rookie";
    target.querySelectorAll("#level button").forEach((x) => x.classList.toggle("active", x === b));
    phase = "ready"; overlayReady();
  }));

  // Controls: keyboard and on-screen pedals
  const keys = { ArrowUp: "throttle", KeyW: "throttle", ArrowDown: "brake", KeyS: "brake", Space: "brake" };
  const onKey = (down) => (e) => {
    const k = keys[e.code];
    if (!k) return;
    if (document.activeElement?.tagName === "SELECT") return;
    e.preventDefault();
    input[k] = down;
  };
  const kd = onKey(true); const ku = onKey(false);
  window.addEventListener("keydown", kd);
  window.addEventListener("keyup", ku);
  for (const name of ["throttle", "brake"]) {
    const el = target.querySelector(`#${name}`);
    const on = (e) => { e.preventDefault(); input[name] = true; el.classList.add("down"); };
    const off = () => { input[name] = false; el.classList.remove("down"); };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointerleave", off);
    el.addEventListener("pointercancel", off);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // ------------------------------------------------------------ loop
  const resize = () => {
    const width = stage.clientWidth;
    const height = Math.round(Math.max(360, Math.min(window.innerHeight * 0.75, width * 0.62)));
    stage.style.height = `${height}px`;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const camPos = new THREE.Vector3();
  const cornerName = (z) => {
    const apex = at(z.apex);
    let bestC = null; let bestD = Infinity;
    for (const c of track.corners) { const dd = (c.x - apex.x) ** 2 + (-c.y - apex.z) ** 2; if (dd < bestD) { bestD = dd; bestC = c; } }
    return bestC && bestD < 90 * 90 ? `Turn ${bestC.n}` : "Corner";
  };
  course.zones.forEach((z) => { z.name = cornerName(z); });

  let previous = performance.now();
  let frame;
  const tick = (now) => {
    const dt = Math.min(0.05, (now - previous) / 1000);
    previous = now;
    if (phase === "countdown") {
      countdown -= dt;
      els.msg.textContent = countdown > 0 ? String(Math.ceil(countdown)) : "GO!";
      els.msg.classList.add("show", "count");
      if (countdown <= 0) { phase = "run"; lastMsg = now; els.msg.classList.remove("count"); }
    } else if (phase === "run") {
      const sub = 4;
      for (let i = 0; i < sub; i += 1) {
        if (step(state, input, course, dt / sub) === "off") say(`Ran wide at ${course.zoneAt(state.d)?.name || "the corner"}!`);
        if (state.d >= course.length) {
          // Interpolate the exact crossing time
          state.t -= (state.d - course.length) / state.v;
          state.d = course.length;
          finishRun();
          break;
        }
      }
    }
    if (now - lastMsg > 1400 && phase !== "countdown") els.msg.classList.remove("show");

    // Cars
    const pos = place(player, state.d);
    if (player.userData.wheels) player.userData.wheels.forEach((w) => { w.rotation.x += (state.v * dt) / 0.36; });
    const ghostD = phase === "run" || phase === "done" ? interp(ghostT, ghostLap.d, state.t) : 0;
    place(ghost, ghostD);
    ghost.visible = phase !== "ready" && Math.abs(ghostD - state.d) > 6;

    // Chase camera
    const heading = player.rotation.y;
    const back = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    const want = pos.clone().addScaledVector(back, -9.5).add(new THREE.Vector3(0, 3.1, 0));
    camPos.lerp(want, phase === "ready" ? 1 : 1 - Math.exp(-dt * 12));
    camera.position.copy(camPos);
    camera.lookAt(pos.clone().addScaledVector(back, 10).add(new THREE.Vector3(0, 1, 0)));
    camera.fov = 58 + Math.min(14, state.v / 7); camera.updateProjectionMatrix();
    sun.position.copy(pos).addScaledVector(sunDirection, 300);
    sun.target.position.copy(pos);
    if (scene.userData.sky) scene.userData.sky.position.copy(camera.position);

    // HUD
    const kmh = state.v * 3.6;
    els.speed.textContent = Math.round(kmh);
    els.speedbar.style.width = `${Math.min(100, kmh / 3.5)}%`;
    els.laptime.textContent = lapTime(state.t);
    if (phase === "run" || phase === "done") {
      const delta = state.t - course.timeAt(Math.min(state.d, course.length));
      els.delta.textContent = signed(delta, 3);
      els.delta.className = `g-delta ${delta <= 0 ? "good" : "bad"}`;
    }
    const next = phase === "run" ? nextCorner(state, course) : null;
    if (next) {
      els.corner.className = `g-corner show ${next.mustBrake ? "brake" : next.need > next.dist - 80 ? "soon" : ""}`;
      els.corner.innerHTML = `<b>${esc(next.zone.name)}</b><span>${next.dist > 0 ? `${Math.round(next.dist)} m` : "now"} · ${Math.round(next.apexSpeed * 3.6)} km/h</span>${next.mustBrake ? "<em>BRAKE</em>" : ""}`;
    } else els.corner.className = "g-corner";
    renderer.render(scene, camera);
    frame = requestAnimationFrame(tick);
  };

  resize();
  place(player, 0);
  overlayReady();
  frame = requestAnimationFrame(tick);
  onResize(resize);
  cleanup.push(() => {
    cancelAnimationFrame(frame);
    window.removeEventListener("keydown", kd);
    window.removeEventListener("keyup", ku);
    renderer.dispose();
  });
}
