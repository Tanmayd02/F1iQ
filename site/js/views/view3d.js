// 3D view of a race weekend: the real track with elevation, every car in its team
// colours, race replay or qualifying laps, and an onboard dashboard.
import * as THREE from "../../vendor/three.min.js";
import { load, esc, lapTime } from "../data.js";
import { cleanup, onResize, runCleanup } from "../lifecycle.js";
import { livery } from "../liveries.js";
import { canRecord, startRecording } from "../video.js";
import { buildCar } from "../scene3d/car.js";
import { carFactory } from "../carmodels.js";
import { addFullscreen, isFullscreen } from "../fullscreen.js";
import { createRenderer, contactShadow, buildHorizon, canvasTexture, noise, labelSprite, trackPoints, buildTrack, buildTerrain, buildTrees, makeLocator, interp } from "../scene3d/world.js";
import { LOOKS, applyTheme, circuitTheme, withLook } from "../scene3d/themes.js";
import { cloudTexture, grassTexture } from "../scene3d/textures.js";
import { addClouds, addHaze, bakeFloodlights, balanceDaylight, paintGround, rainClouds, shadeWalls } from "../scene3d/ambience.js";
import { decorate, skyAndLight } from "../scene3d/scenery.js";
import { hasOwnTexture, loadRealCars, mergeByMaterial, modelKey, paintedCars, realCar, trackPaint } from "../scene3d/realcars.js";
import { createRain } from "../scene3d/wetroad.js";
import { raceWeather, weatherWords } from "../analysis/weather.js";
import { createEffects } from "../scene3d/effects.js";
import { findWheels, spin, wheelDiscs } from "../scene3d/wheelblur.js";
import { LEVELS, createGovernor, pickLevel } from "../scene3d/quality.js";
import { joinScenery, joinWheels, release, splitTrees } from "../scene3d/tidy.js";
import { pitPath } from "../analysis/pitpath.js";
import { buildPitLane } from "../scene3d/pitlane.js";
import { alignLaps, gapTrace, interpolate, rulerLap, usableLaps } from "../analysis/laps.js";
import { braking, brakingZones, pull, sectorsBetween, slices } from "../analysis/lapzones.js";
import { PEDAL, brakeSign, lapBand, pedalColour, speedColour, speedCss } from "../scene3d/lapline.js";
import { lineCrossings, passed, positionAt, raceFinish } from "../analysis/motion.js";

export { buildCar };

// What was picked under Quality, kept on this device.
const saved = () => { try { return JSON.parse(localStorage.getItem("f1iq-3d")) || {}; } catch { return {}; } };
const save = (patch) => { try { localStorage.setItem("f1iq-3d", JSON.stringify({ ...saved(), ...patch })); } catch { /* private window */ } };

const EST = (why) => `<abbr title="${why}">est.</abbr>`;
const PAINT = [["none", "Nothing"], ["pedals", "Braking and throttle"], ["speed", "Speed"], ["rival", "Against another driver"]];
const SPEEDS = [0.5, 1, 2, 5, 10, 20];
const CAMERAS = [
  ["chase", "Chase"],
  ["tv", "TV"],
  ["onboard", "Onboard"],
  ["heli", "Helicopter"],
  ["overview", "Whole track"],
  ["free", "Free (drag)"],
];

// ------------------------------------------------------------------ view

// resume: where to carry on after a change that rebuilds the scene (moment, camera, car, look).
export async function render3d({ season, round, race, target, isCurrent, resume = {} }) {
  target.innerHTML = '<div class="loading">Building the 3D track…</div>';
  const pad = String(round).padStart(2, "0");
  const [track, replay, quali, customCar] = await Promise.all([
    load(`${season}/${pad}/track3d.json`),
    race.has_replay ? load(`${season}/${pad}/replay.json`).catch(() => null) : null,
    race.has_quali_telemetry ? load(`${season}/${pad}/quali.json`).catch(() => null) : null,
    carFactory(),
  ]);
  if (!isCurrent()) return;

  const modes = [];
  if (replay) modes.push(["race", "Race"]);
  if (quali) modes.push(["quali", "Qualifying laps"]);
  let mode = resume.mode || modes[0]?.[0];
  const mobile = window.matchMedia("(max-width: 640px)").matches;

  const look = resume.look || "usual";
  // Qualifying laps drawn on the road. The feed sometimes returns an empty lap, so only the usable ones.
  const lapsToPaint = quali ? usableLaps(quali.laps) : {};
  const canPaint = Object.keys(lapsToPaint).length > 0;
  let paint = resume.paint || "none"; let rival = resume.rival || null;
  let sky = resume.sky || "real"; // real, dry or wet
  const theme = withLook(circuitTheme(race), look); // Monaco has none: its scene stays as it is

  target.innerHTML = `
    <div class="panel view3d">
      <div class="controls">
        <div class="toggle" id="mode">${modes.map(([k, l]) => `<button data-mode="${k}" class="${k === mode ? "active" : ""}">${l}</button>`).join("")}</div>
        <button class="btn primary" id="play">▶ Play</button>
        <label>Speed <select id="speed"></select></label>
        <label>Camera <select id="camera">${CAMERAS.map(([k, l]) => `<option value="${k}">${l}</option>`).join("")}</select></label>
        <label>Follow <select id="follow"></select></label>
        ${canPaint ? `<label>Show on track <select id="paint">${PAINT.map(([k, l]) => `<option value="${k}" ${k === paint ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label id="rival-pick" hidden>Against <select id="rival"></select></label>` : ""}
        <label class="muted"><input type="checkbox" id="exaggerate" ${resume.exaggerate ? "checked" : ""}> Exaggerate hills</label>
        ${theme ? `<label>Look <select id="look">${LOOKS.map(([k, l]) => `<option value="${k}" ${k === look ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
        ${theme ? `<label>Weather <select id="weather">${[["real", "As it was"], ["dry", "Dry"], ["wet", "Heavy rain"]].map(([k, l]) => `<option value="${k}" ${k === sky ? "selected" : ""}>${l}</option>`).join("")}</select></label>` : ""}
        <label>Quality <select id="quality">${[["auto", "Auto"], ...Object.entries(LEVELS).map(([k, v]) => [k, v.label])].map(([k, l]) => `<option value="${k}" ${k === (saved().quality || "auto") ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        <label class="muted"><input type="checkbox" id="fps-on" ${saved().fps ? "checked" : ""}> Frame rate</label>
        <button class="btn" id="record" ${canRecord(document.createElement("canvas")) ? "" : "disabled"}>● Record</button>
      </div>
      <div class="stage3d" id="stage">
        <canvas id="gl"></canvas>
        <div class="hud-top" id="hud-top"></div>
        <div class="wet3d" id="wet" hidden></div>
        <div class="tower3d" id="tower"></div>
        <div class="versus3d" id="versus" hidden></div>
        <div class="dash" id="dash"></div>
        <div class="fps3d" id="fps" hidden></div>
        <div class="stage-tools">
          <button class="tool" id="t-play" title="Play or pause">▶</button>
          <button class="tool" id="t-cam" title="Next camera">🎥</button>
          <button class="tool" id="t-fs" title="Full screen">⛶</button>
        </div>
      </div>
      <input type="range" class="scrubber" id="scrub" step="0.1">
      <p class="note">Track shape and elevation come from a real pole lap in the F1 timing feed, and the cars move on their real recorded positions. Tap or click a car to follow it. Car colours are styled on each team's colours; they are not the official liveries.${theme ? " The scenery and light are styled on the place, not a record of the day." : ""}${mobile ? "" : ' Detailed car models by Dave Love, kevin and Abu Saif, <a href="assets/LICENSES.md">CC BY 4.0</a>.'}${mobile ? "" : " Drag to look around in Free camera mode, scroll to zoom."}</p>
    </div>`;

  const canvas = target.querySelector("#gl");
  const stage = target.querySelector("#stage");
  const renderer = createRenderer(canvas, mobile);
  const gl = renderer.getContext(); const gpuInfo = gl.getExtension("WEBGL_debug_renderer_info");
  const level = LEVELS[pickLevel({ mobile, saveData: navigator.connection?.saveData, gpu: gpuInfo ? String(gl.getParameter(gpuInfo.UNMASKED_RENDERER_WEBGL)) : "", choice: saved().quality })];
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, level.sharpness));

  const scene = new THREE.Scene();
  const labels = new THREE.Scene(); // names are drawn last, over the finished picture
  const camera = new THREE.PerspectiveCamera(55, 1, 0.3, 12000);
  const { sun, sunDirection } = skyAndLight(scene, renderer, { mobile });
  sun.shadow.mapSize.setScalar(level.shadow);
  if (level === LEVELS.light) { // fewer shadow pixels over less ground, so they stay as sharp
    Object.assign(sun.shadow.camera, { left: -35, right: 35, top: 35, bottom: -35 });
    sun.shadow.camera.updateProjectionMatrix();
  }

  const exaggerate = resume.exaggerate ? 3 : 1;
  const grassMap = theme ? grassTexture(level === LEVELS.light) : canvasTexture(256, (ctx, size) => {
    noise(ctx, size, "#ffffff", 90, 12000);
    for (let i = 0; i < size; i += 32) { ctx.fillStyle = "rgba(0,0,0,.05)"; ctx.fillRect(0, i, size, 16); }
  });
  grassMap.repeat.set(1, 1);
  /** Height of the road beside a point, blended between track points so cars don't step up and down. */
  const roadAt = (idx, x, z) => {
    const n = points.length;
    const here = points[idx]; const next = points[(idx + 1) % n]; const prev = points[(idx - 1 + n) % n];
    const along = (a, b) => ((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2 || 1);
    const forward = along(here, next);
    const [a, b, f] = forward >= 0 ? [here, next, Math.min(1, forward)] : [prev, here, Math.max(0, Math.min(1, along(prev, here)))];
    return a.y + (b.y - a.y) * f;
  };

  const monaco = /monaco/i.test(race.name); // its scene stays as it is
  const points = trackPoints(track, exaggerate);
  const locate = makeLocator(points);
  const cumulative = [0];
  for (let i = 1; i < points.length; i += 1) cumulative.push(cumulative[i - 1] + points[i].distanceTo(points[i - 1]));
  const center = new THREE.Vector3();
  points.forEach((p) => center.add(p));
  center.divideScalar(points.length);
  const radius = Math.max(...points.map((p) => p.distanceTo(center)));
  const groundY = Math.min(...points.map((p) => p.y));

  const trackGroup = buildTrack(points, track.corners);
  scene.add(trackGroup);
  const terrain = buildTerrain(points, grassMap);
  if (theme) Object.assign(terrain.mesh.material, { bumpMap: grassMap, bumpScale: 1.2 });
  scene.add(terrain.mesh);
  let trees = null;
  if (theme?.trees !== "palm") {
    trees = buildTrees(points, terrain.heightAt, Math.round(level.trees * Math.min(1.6, Math.max(1, theme?.treeMul || 1))), { smooth: Boolean(theme) });
    scene.add(trees);
  }
  const lane = replay && !monaco ? pitPath(replay, race.sessions.race?.pits, points) : null;
  if (lane) trackGroup.add(buildPitLane(lane, (x, z) => roadAt(locate(x, z), x, z)));
  decorate(trackGroup, points, track.corners, { mobile, heightAt: terrain.heightAt });
  const horizon = buildHorizon(center, radius, groundY);
  scene.add(horizon);
  scene.fog.near = radius * 1.2;
  scene.fog.far = Math.max(radius * 6, radius + 3600);

  // The circuit's own place and light
  let closed = false;
  let look3d = null; let updateHaze = null; let updateClouds = null; let rain = null; let cloudOver = null;
  if (theme) {
    const clouds = theme.skyPreset.night ? null : addClouds(scene, cloudTexture(), { center, radius, groundY, count: level === LEVELS.light ? 10 : 26 });
    look3d = applyTheme(theme, {
      scene, renderer, sun, sunDirection, terrain, trackGroup, points, center, radius, groundY, heightAt: terrain.heightAt, horizon, mobile, trees,
      clouds: clouds?.sprites, light: level === LEVELS.light, calmWater: level !== LEVELS.high, cityFloors: true, reflections: theme.skyPreset.night ? 0.6 : 0.75, isClosed: () => closed,
    });
    updateClouds = clouds?.update;
    updateHaze = addHaze(scene, { sky: theme.sky, radius, groundY });
    paintGround(terrain.mesh, theme.palette);
    if (!look3d.night) balanceDaylight({ scene, renderer, sun, sky: theme.sky });
    else bakeFloodlights({ scene, sun, trackGroup, terrain, woods: look3d.palms || trees, lamps: look3d.lamps, distTo: look3d.distTo });
    scene.add(shadeWalls(points, 20.5));
    rain = createRain(renderer, scene, camera, { level, trackGroup, dark: look3d.night });
    cloudOver = rainClouds({ scene, renderer, sun, clouds: clouds?.sprites, night: look3d.night });
  }
  const treesNear = splitTrees(look3d?.palms || trees, { simple: !monaco });
  joinScenery(trackGroup);

  // Orbit controls for the free camera
  const { OrbitControls } = THREE;
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI / 2 - 0.08;
  controls.minDistance = 6;
  controls.enabled = false;

  // ------------------------------------------------------------ cars
  const driverColor = (code) => race.drivers[code]?.color || "#888888";
  const teamOf = (code) => race.drivers[code]?.team || "";
  let cars = [];
  let tMin = 0; let tMax = 1; let t = 0; let playing = false; let speed = 1;
  let followCode = resume.followCode || null;
  let cameraMode = resume.cameraMode || "chase";

  const clearCars = () => { cars.forEach((c) => { scene.remove(c.group); labels.remove(c.label); release(c.group); release(c.label); }); cars = []; };
  const farCars = new Map(); // one light car per team, for cars too far away to see the detail

  const makeCar = (code) => {
    const group = new THREE.Group();
    // A car model you loaded yourself replaces every car when you chose "Every car".
    const simple = customCar(livery(teamOf(code), driverColor(code)), "#e8e8e8", { number: race.drivers[code]?.number }, false);
    let far = null;
    if (!simple.userData.custom) {
      joinWheels(simple);
      const team = teamOf(code) || code;
      if (!farCars.has(team)) farCars.set(team, mergeByMaterial(buildCar(livery(teamOf(code), driverColor(code)), "#e8e8e8", { lod: "low" }), { cache: false }));
      far = farCars.get(team).clone(true);
      far.visible = false;
    }
    const model = new THREE.Group();
    model.userData.wheels = simple.userData.wheels;
    model.add(simple, contactShadow());
    if (far) model.add(far);
    group.add(model);
    const label = labelSprite(code, driverColor(code));
    labels.add(label);
    scene.add(group);
    model.traverse((m) => { m.userData.code = code; });
    return { code, group, model, simple, far, detailed: null, label, heading: 0, speed: 0, out: false };
  };

  // Computers get the detailed car models from the race game, for cars near the camera only: from further away they look
  // the same and would cost a lot of drawing. Each team's car is downloaded and painted when it first comes close, one at a time.
  // Monaco keeps its own look.
  const templates = {}; const asked = new Set(); let painting = Promise.resolve();
  const wantsDetail = level.detailed > 0 && !monaco && !navigator.connection?.saveData;
  const DETAIL_WITHIN = 90; // metres
  const fetchModel = async (team, scheme) => {
    if (closed) return;
    let template;
    if (hasOwnTexture(team)) {
      const key = modelKey(team);
      const models = await loadRealCars(undefined, [key]);
      template = models?.[key] && realCar(models, team, scheme);
    } else template = (await paintedCars([{ team, scheme }], { sponsors: season >= 2026 })).get(team);
    if (!template || closed) return;
    trackPaint(template);
    template.userData.wheelsAt = findWheels(template);
    await renderer.compileAsync?.(template, camera, scene); // get the graphics card ready before showing it
    templates[team] = template; wake();
  };
  const swapDetail = () => {
    let made = false;
    const byDistance = cars.map((car) => ({ car, d: car.group.position.distanceTo(camera.position) })).sort((a, b) => a.d - b.d);
    byDistance.forEach(({ car, d }, i) => {
      const near = d < DETAIL_WITHIN;
      const detail = wantsDetail && near && car.group.visible && i < level.detailed && !car.simple.userData.custom;
      const team = teamOf(car.code);
      if (detail && !templates[team] && !asked.has(team)) {
        asked.add(team);
        painting = painting.then(() => fetchModel(team, livery(team, driverColor(car.code)))).catch(() => {});
      }
      if (detail && templates[team] && !car.detailed && !made) { // one new car a frame, so there is no hitch
        made = true;
        const template = templates[team];
        car.detailed = template.clone(true);
        car.detailed.traverse((m) => { m.userData.code = car.code; });
        car.model.add(car.detailed);
        car.discs = wheelDiscs(template.userData.wheelsAt);
        if (car.discs) car.detailed.add(car.discs);
      }
      const full = Boolean(detail && car.detailed);
      if (car.detailed) car.detailed.visible = full;
      if (car.far) car.far.visible = !near;
      car.simple.visible = !full && (near || !car.far);
    });
  };

  const setupRace = () => {
    clearCars();
    const finishers = (race.results.race || []).map((r) => r.driver_code);
    const codes = Object.keys(replay.cars).sort((a, b) => (finishers.indexOf(a) + 1 || 99) - (finishers.indexOf(b) + 1 || 99));
    cars = codes.map(makeCar);
    tMin = (replay.race_start ?? replay.start) - 30;
    tMax = replay.end;
    t = tMin;
    followCode = followCode && codes.includes(followCode) ? followCode : codes[0];
    SPEEDS.splice(0, SPEEDS.length, 1, 2, 5, 10, 20, 50);
    speed = 5;
  };

  const setupQuali = () => {
    clearCars();
    const order = race.qualifying.map((q) => q.driver_code).filter((c) => quali.laps[c]);
    cars = order.map(makeCar);
    tMin = -1;
    tMax = Math.max(...order.map((c) => quali.laps[c].lap_time)) + 2;
    t = tMin;
    followCode = followCode && order.includes(followCode) ? followCode : order[0];
    SPEEDS.splice(0, SPEEDS.length, 0.25, 0.5, 1, 2);
    speed = 1;
  };

  const placeAt = (car, time) => {
    if (mode === "race") return raceSample(car, time);
    const lap = quali.laps[car.code]; const k = Math.max(0, Math.min(time, lap.lap_time));
    return [interp(lap.t, lap.x, k) / 10, -interp(lap.t, lap.y, k) / 10];
  };
  const raceSample = (car, time) => {
    const p = positionAt(replay.cars[car.code], replay.step, time);
    return p && [p[0] / 10, -p[1] / 10];
  };

  const crossings = replay ? Object.fromEntries(Object.keys(replay.cars).map((code) => [code, lineCrossings(replay.lap_ends[code])])) : {};
  const finish = raceFinish(race.results.race, crossings, replay?.end ?? 0);
  const lapsDone = (code, time) => passed(crossings[code], time);
  // The result knows the distance. The timing feed adds the lap back to the pits at some races.
  const totalLaps = Math.max(0, ...(race.results.race || []).map((r) => r.laps || 0)) || race.strategy?.laps || (replay ? Math.max(...Object.values(replay.lap_ends).map((l) => l.length)) : 0);

  const weather = replay && theme ? raceWeather(race, totalLaps) : null;
  const weatherNow = () => {
    if (sky === "wet") return { wet: 0.8, rain: 1 };
    if (sky === "dry" || mode !== "race" || !weather) return { wet: 0, rain: 0 }; // the feed says nothing about rain in qualifying
    return weather(Math.max(0, ...cars.map((c) => lapsDone(c.code, t))), t / 60); // both clocks start with the session
  };
  const roadSlope = (idx) => {
    const n = points.length; const a = points[(idx - 1 + n) % n]; const b = points[(idx + 1) % n];
    const along = b.clone().sub(a).normalize();
    return new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y).normalize();
  };

  const updateCars = (dt = 0) => {
    for (const car of cars) {
      let pos; let ahead;
      let tele = null;
      if (mode === "race") {
        pos = raceSample(car, t);
        ahead = raceSample(car, t + 0.2);
        const data = replay.cars[car.code];
        const lastSample = data.t0 + (data.x.length - 1) * replay.step;
        car.out = !finish.finished(car.code, t) && (!pos || t > lastSample - 2 || finish.official(t));
        if (pos && ahead) { // over a second, so the number on the dash is steady
          const [from, to] = [raceSample(car, t - 0.5) || pos, raceSample(car, t + 0.5) || ahead];
          car.speed = Math.hypot(to[0] - from[0], to[1] - from[1]) * 3.6;
        }
      } else {
        const lap = quali.laps[car.code];
        const time = Math.max(0, Math.min(t, lap.lap_time));
        const at = (tt) => [interp(lap.t, lap.x, tt) / 10, -interp(lap.t, lap.y, tt) / 10];
        pos = at(time);
        ahead = at(Math.min(time + 0.2, lap.lap_time));
        if (ahead[0] === pos[0] && ahead[1] === pos[1]) ahead = null;
        const d = interp(lap.t, lap.d, time);
        tele = {
          speed: interp(lap.d, lap.speed, d), gear: interp(lap.d, lap.gear, d), rpm: interp(lap.d, lap.rpm, d),
          throttle: interp(lap.d, lap.throttle, d), brake: interp(lap.d, lap.brake, d),
          drs: lap.drs?.length ? interp(lap.d, lap.drs, d) : 0, hasDrs: Boolean(lap.drs?.length), d, finished: t >= lap.lap_time, lapTime: lap.lap_time, time,
        };
        car.speed = tele.speed;
        car.out = false;
      }
      car.tele = tele;
      car.group.visible = Boolean(pos) && !car.out;
      if (!pos) continue;
      const idx = locate(pos[0], pos[1]);
      const y = roadAt(idx, pos[0], pos[1]);
      car.group.position.set(pos[0], y + 0.08, pos[1]);
      // Face the way the car is moving; when it is parked or crawling (grid, pit lane), face along the track.
      const moved = ahead ? Math.hypot(ahead[0] - pos[0], ahead[1] - pos[1]) : 0;
      let target;
      if (moved > 0.6) target = Math.atan2(ahead[0] - pos[0], ahead[1] - pos[1]);
      else {
        const a = points[idx]; const b = points[(idx + 2) % points.length];
        target = Math.atan2(b.x - a.x, b.z - a.z);
      }
      {
        let diff = target - car.heading;
        diff = Math.atan2(Math.sin(diff), Math.cos(diff));
        // Smoothed in race time, so it looks the same at 30 and 144 frames a second and at every speed.
        car.heading += diff * (dt ? 1 - Math.exp(-dt * 9) : 1);
      }
      car.model.rotation.y = car.heading;
      if (car.lastPos && car.model.userData.wheels) {
        const moved = Math.hypot(pos[0] - car.lastPos[0], pos[1] - car.lastPos[1]);
        if (moved < 30) car.model.userData.wheels.forEach((w) => { w.rotation.x += moved / 0.36; });
      }
      car.lastPos = pos;
      // Pitch with the slope of the track
      const next = points[(idx + 2) % points.length];
      const prev = points[(idx - 2 + points.length) % points.length];
      const pitch = -Math.atan2(next.y - prev.y, next.distanceTo(prev)) * Math.cos(car.heading - Math.atan2(next.x - prev.x, next.z - prev.z));
      car.model.rotation.x += (pitch - car.model.rotation.x) * (dt ? 1 - Math.exp(-dt * 6) : 1);
      car.trackIndex = idx;
    }
  };

  // Running order for the tower
  const slots = Object.fromEntries((race.results.race || []).map((r) => [r.driver_code, r.grid_position || 99]));
  const gridSlot = (code) => slots[code] ?? 99;
  const order = () => {
    if (mode === "race") {
      if (finish.official(t)) return cars.map((car) => ({ code: car.code, out: car.out, laps: totalLaps })).sort((a, b) => finish.place(a.code) - finish.place(b.code));
      const forming = t < (replay.race_start ?? replay.start) + 5; // nobody has gone anywhere yet: list them as they line up
      return cars.map((car) => {
        const laps = lapsDone(car.code, t);
        const fraction = car.trackIndex != null ? cumulative[car.trackIndex] / cumulative[cumulative.length - 1] : 0;
        const lastEnd = laps ? crossings[car.code][laps - 1] : null;
        const adj = lastEnd != null && t - lastEnd < 8 && fraction > 0.8 ? 0 : fraction;
        return { code: car.code, out: car.out, progress: finish.finished(car.code, t) ? laps - (lastEnd || 0) / 1e8 : laps + adj, laps };
      }).sort((a, b) => (forming ? gridSlot(a.code) - gridSlot(b.code) : 0) || (a.out - b.out) || (b.progress - a.progress));
    }
    return cars.map((car) => ({ code: car.code, out: false, progress: car.tele.finished ? 1e6 - car.tele.lapTime : car.tele.d, tele: car.tele }))
      .sort((a, b) => b.progress - a.progress);
  };

  // ------------------------------------------------------------ camera
  // Trees and palms hide the cars from a camera behind them, and are not found by the ray below.
  const woods = [];
  (look3d?.palms || trees)?.children.forEach((m) => { if (theme && m.isInstancedMesh) for (let i = 0; i < m.count; i += 1) { const e = m.instanceMatrix.array; woods.push([e[i * 16 + 12], e[i * 16 + 14]]); } });
  const behindTree = (from, to) => {
    const dx = to.x - from.x; const dz = to.z - from.z; const l2 = dx * dx + dz * dz || 1;
    return woods.some(([x, z]) => { const f = Math.max(0, Math.min(1, ((x - from.x) * dx + (z - from.z) * dz) / l2)); return (from.x + dx * f - x) ** 2 + (from.z + dz * f - z) ** 2 < 20; });
  };
  // TV camera positions: close to the track and fairly low, so hills and cars keep their depth.
  // Each spot tries a few places and keeps the first with a clear view of its stretch of track.
  const tvCache = new Map();
  const sightRay = new THREE.Raycaster();
  const blocked = (from, to) => {
    const dir = to.clone().sub(from);
    const dist = dir.length();
    sightRay.set(from, dir.normalize());
    sightRay.far = dist - 4;
    const hits = sightRay.intersectObjects([trackGroup, terrain.mesh], true);
    return hits.some((h) => !(h.object.material?.alphaTest > 0) && !h.object.isSprite && !h.object.isInstancedMesh);
  };
  const tvSpot = (spot, sp, side, inside) => {
    if (tvCache.has(spot)) return tvCache.get(spot).clone();
    const n = points.length;
    const targets = [-14, 0, 14].map((o) => points[(spot + o + n) % n].clone().add(new THREE.Vector3(0, 1, 0)));
    const options = [[30, 9], [-30, 9], [22, 8], [-22, 8], [30, 15], [-30, 15], [16, 20]]; // high enough to see over the fence
    let best = null;
    for (const [dist, height] of options) {
      const pos = sp.clone().addScaledVector(side, dist * inside).add(new THREE.Vector3(0, height, 0));
      // Also keep clear of buildings right next to the camera
      const crowded = Array.from({ length: 8 }, (_, k) => pos.clone().add(new THREE.Vector3(Math.cos(k * Math.PI / 4) * 14, -1, Math.sin(k * Math.PI / 4) * 14)))
        .some((q) => blocked(pos, q.clone().addScaledVector(q.clone().sub(pos).normalize(), 4)));
      if (!crowded && !targets.some((tp) => blocked(pos, tp) || behindTree(pos, tp))) { best = pos; break; }
    }
    if (!best) best = sp.clone().addScaledVector(side, 16 * inside).add(new THREE.Vector3(0, 20, 0));
    tvCache.set(spot, best);
    return best.clone();
  };
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  let firstFrame = true;
  // Changing camera or car flies there instead of jumping. Trackside TV cameras still cut from one to the next, as on TV.
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let flight = null;
  const flyFromHere = () => { if (!calm && !firstFrame) flight = { from: camera.position.clone(), turn: camera.quaternion.clone(), fov: camera.fov, done: 0 }; };
  const fly = (dt) => {
    if (!flight || cameraMode === "free") { flight = null; return; }
    flight.done += dt / 0.9;
    if (flight.done >= 1) { flight = null; return; }
    const k = flight.done * flight.done * (3 - 2 * flight.done);
    camera.position.lerpVectors(flight.from, camera.position, k);
    camera.quaternion.slerpQuaternions(flight.turn, camera.quaternion, k);
    camera.fov = flight.fov + (camera.fov - flight.fov) * k;
    camera.updateProjectionMatrix();
  };
  let rush = 0; // 0 to 1 with the followed car's speed: the chase view widens a little as it gets faster
  const updateCamera = (dt) => {
    const car = cars.find((c) => c.code === followCode && c.group.visible) || cars.find((c) => c.group.visible);
    if (cameraMode === "overview") {
      camera.position.copy(center).add(new THREE.Vector3(0, radius * 2.1, radius * 0.3));
      camera.lookAt(center);
      camera.fov = 50; camera.updateProjectionMatrix();
      return;
    }
    if (cameraMode === "free" || !car) {
      controls.update();
      return;
    }
    const p = car.group.position;
    const h = car.heading;
    const forward = new THREE.Vector3(Math.sin(h), 0, Math.cos(h));
    let want; let look;
    if (cameraMode === "chase") {
      // Low and close behind the car, like a TV chase camera
      want = p.clone().addScaledVector(forward, -7.6).add(new THREE.Vector3(0, 2.1, 0));
      look = p.clone().addScaledVector(forward, 14).add(new THREE.Vector3(0, 0.9, 0));
    } else if (cameraMode === "onboard") {
      // The real onboard camera sits on the airbox, so the halo, mirrors and front wheels are in the picture
      want = p.clone().addScaledVector(forward, -0.62).add(new THREE.Vector3(0, car.detailed?.visible ? 1.36 : 1.3, 0));
      look = p.clone().addScaledVector(forward, 14).add(new THREE.Vector3(0, 0.1, 0));
    } else if (cameraMode === "heli") {
      want = p.clone().addScaledVector(forward, -60).add(new THREE.Vector3(30, 70, 0));
      look = p.clone();
    } else {
      // TV: fixed trackside cameras that cut as the car passes
      const n = points.length;
      const spot = Math.floor(((car.trackIndex ?? 0) + 10) / 40) * 40 % n;
      const sp = points[spot];
      const a = points[(spot + 1) % n];
      const side = new THREE.Vector3(-(a.z - sp.z), 0, a.x - sp.x).normalize();
      // Stand on the inside of the corner, away from the grandstands (pit side on straights).
      const b0 = points[(spot - 3 + n) % n]; const b1 = points[(spot + 3) % n];
      const turn = (sp.x - b0.x) * (b1.z - sp.z) - (sp.z - b0.z) * (b1.x - sp.x);
      const inside = Math.abs(turn) > 40 ? Math.sign(turn) : -1;
      want = tvSpot(spot, sp, side, inside);
      look = p.clone().add(new THREE.Vector3(0, 0.8, 0));
      camPos.copy(want);
    }
    // Chase and onboard cameras are fixed to the car (its heading is already smoothed).
    rush += (Math.min(1, (car.speed || 0) / 330) - rush) * (firstFrame ? 1 : 1 - Math.exp(-dt * 2));
    const rigid = cameraMode === "onboard" || cameraMode === "chase" || firstFrame;
    camPos.lerp(want, rigid ? 1 : 1 - Math.exp(-dt * 4 * Math.max(1, playing ? speed : 1)));
    // At 5x or 20x the car covers far more ground a second, so the camera has to turn faster to hold it.
    camLook.lerp(look, rigid ? 1 : 1 - Math.exp(-dt * 12 * Math.max(1, playing ? speed : 1)));
    camera.position.copy(camPos);
    camera.lookAt(camLook);
    camera.fov = cameraMode === "tv" ? Math.max(24, Math.min(55, 700 / Math.max(10, camera.position.distanceTo(p)))) : cameraMode === "onboard" ? 75 : cameraMode === "chase" ? 48 + 9 * rush : 55;
    camera.updateProjectionMatrix();
    firstFrame = false;
    for (const other of cars) {
      const distance = other.group.position.distanceTo(camera.position);
      other.label.visible = distance > 18 && !(cameraMode === "onboard" && other === car);
    }
    sun.position.copy(p).addScaledVector(sunDirection, 300);
    sun.target.position.copy(p);
  };

  // ------------------------------------------------------------ HUD
  const hudTop = target.querySelector("#hud-top");
  const tower = target.querySelector("#tower");
  const dash = target.querySelector("#dash");
  let lastHud = 0;
  const wetChip = target.querySelector("#wet");
  // ------------------------------------------------------------ laps painted on the road
  const versus = target.querySelector("#versus");
  let painted = null; let signs = []; let paintKey = ""; let aligned = null; let duel = null;
  const roadHeight = (x, z) => { const i = locate(x, z); return i < 0 ? groundY : roadAt(i, x, z); };
  const name = (code) => race.drivers[code]?.code || code;
  const clearPaint = () => {
    if (painted) { scene.remove(painted); release(painted); painted = null; }
    signs.forEach((s) => { labels.remove(s); release(s); }); signs = [];
    duel = null; versus.hidden = true;
  };
  /** Two drivers of one team share a colour, so the second one is drawn in white. */
  const pairColours = (a, b) => [driverColor(a), driverColor(a) === driverColor(b) || teamOf(a) === teamOf(b) ? "#ffffff" : driverColor(b)];
  const drawTrace = (canvasEl, a, b, colours) => {
    const w = canvasEl.width; const h = canvasEl.height; const g = canvasEl.getContext("2d"); const length = a.d[a.d.length - 1];
    g.clearRect(0, 0, w, h);
    for (const [lap, colour, width] of [[a, colours[0], 6], [b, colours[1], 2.5]]) {
      g.strokeStyle = colour; g.lineWidth = width; g.beginPath();
      lap.d.forEach((d, i) => g[i ? "lineTo" : "moveTo"]((d / length) * w, h - 4 - ((lap.speed[i] - 50) / 300) * (h - 8)));
      g.stroke();
    }
  };
  const refreshPaint = () => {
    if (!canPaint) return;
    const lap = lapsToPaint[followCode];
    if (!rival || rival === followCode || !lapsToPaint[rival]) rival = race.qualifying.map((q) => q.driver_code).find((c) => c !== followCode && lapsToPaint[c]) || null;
    const key = `${paint}|${followCode}|${paint === "rival" ? rival : ""}|${cameraMode === "overview"}`;
    const width = cameraMode === "overview" ? 11 : 0.5; // wide enough to see from high above
    if (key !== paintKey) {
      paintKey = key; clearPaint();
      const pick = target.querySelector("#rival-pick"); pick.hidden = paint !== "rival";
      if (paint === "rival") pick.querySelector("select").innerHTML = Object.keys(lapsToPaint).filter((c) => c !== followCode).map((c) => `<option ${c === rival ? "selected" : ""}>${c}</option>`).join("");
      if (paint !== "none" && !lap) { versus.hidden = false; versus.innerHTML = `<p>No qualifying telemetry was published for ${esc(name(followCode))}.</p>`; return; }
      if (paint === "pedals") {
        painted = lapBand(lap, roadHeight, (i) => pedalColour(lap.throttle[i], lap.brake[i]), width);
        signs = brakingZones(lap).map((zone) => { const s = brakeSign(zone); const x = lap.x[zone.i0] / 10; const z = -lap.y[zone.i0] / 10; s.position.set(x, roadHeight(x, z) + 6.5, z); labels.add(s); return s; });
        versus.innerHTML = `<b>${esc(name(followCode))}, qualifying lap</b><div class="key3d"><i style="background:${PEDAL.throttle}"></i>Throttle <i style="background:${PEDAL.brake}"></i>Brakes <i style="background:${PEDAL.coast}"></i>Neither</div>`;
      } else if (paint === "speed") {
        painted = lapBand(lap, roadHeight, (i) => speedColour(lap.speed[i]), width);
        versus.innerHTML = `<b>${esc(name(followCode))}, qualifying lap</b><div class="key3d"><span>60</span><i class="ramp" style="background:${speedCss}"></i><span>340 km/h</span></div>`;
      } else if (paint === "rival" && rival) {
        aligned ||= alignLaps(lapsToPaint, race.sessions.qualifying?.laps, rulerLap(lapsToPaint));
        const [a, b] = [aligned[followCode], aligned[rival]]; const colours = pairColours(followCode, rival);
        const parts = slices(a, b); const length = a.d[a.d.length - 1];
        const own = lap.d[lap.d.length - 1];
        painted = lapBand(lap, roadHeight, (i) => { const s = parts[Math.min(parts.length - 1, Math.floor((lap.d[i] / own) * parts.length))]; return s.first == null ? "#8a8a84" : s.first ? colours[0] : colours[1]; }, width);
        const sectors = sectorsBetween(race.sessions.qualifying?.laps, followCode, lap.lap, rival, lapsToPaint[rival].lap);
        const total = lapsToPaint[rival].lap_time - lap.lap_time;
        const cell = (gap) => (gap == null ? "–" : `<span class="${gap > 0 ? "gain" : gap < 0 ? "loss" : ""}">${gap > 0 ? "−" : "+"}${Math.abs(gap).toFixed(3)}</span>`);
        versus.innerHTML = `<b><i style="background:${colours[0]}"></i>${esc(name(followCode))} against <i style="background:${colours[1]}"></i>${esc(name(rival))}, qualifying laps</b>
          <table><tr><th></th>${sectors.map((s) => `<th>${s.name}</th>`).join("")}<th>Lap</th></tr>
          <tr><td>${esc(name(followCode))}</td>${sectors.map((s) => `<td>${s.a == null ? "–" : s.a.toFixed(3)}</td>`).join("")}<td>${lapTime(lap.lap_time)}</td></tr>
          <tr><td>Gap</td>${sectors.map((s) => `<td>${cell(s.gap)}</td>`).join("")}<td>${cell(total)}</td></tr></table>
          <div class="trace3d"><canvas width="560" height="110"></canvas><i id="trace-at" hidden></i></div>
          <div class="key3d"><span class="wide">Speed round the lap ·</span> <span id="gap-here"></span></div>`;
        drawTrace(versus.querySelector("canvas"), a, b, colours);
        duel = { a, b, gap: gapTrace(b, a), length };
      }
      if (painted) { scene.add(painted); versus.hidden = false; }
    }
    if (duel) {
      // Where the followed car is on the lap: by its own clock in qualifying, by its place on the road in the race
      const car = cars.find((c) => c.code === followCode);
      const d = mode === "quali" ? interpolate(duel.a.t, duel.a.d, Math.max(0, t)) : car?.trackIndex != null ? (cumulative[car.trackIndex] / cumulative[cumulative.length - 1]) * duel.length : null;
      const mark = versus.querySelector("#trace-at"); mark.hidden = d == null;
      if (d == null) return;
      mark.style.left = `${(d / duel.length) * 100}%`;
      const gap = duel.gap[Math.min(duel.gap.length - 1, Math.round((d / duel.length) * (duel.gap.length - 1)))];
      versus.querySelector("#gap-here").innerHTML = gap == null ? "" : `${esc(name(gap >= 0 ? followCode : rival))} ahead by ${Math.abs(gap).toFixed(2)} s here ${EST("The gap between sector lines is worked out by matching the two laps corner by corner.")}`;
    }
  };

  const drawHud = () => {
    const words = weatherWords(weatherNow());
    wetChip.hidden = !words;
    wetChip.innerHTML = words && (sky === "wet" ? "Rain added by you" : `${words} <abbr title="Rain comes from the circuit's sensor. How wet the track was is not published, so it is estimated from the tyres the cars were on.">est.</abbr>`);
    const rows = order();
    const leader = rows[0];
    if (mode === "race") {
      const lap = Math.min(totalLaps, (leader?.laps || 0) + 1);
      hudTop.innerHTML = `<b>${esc(race.name.toUpperCase())}</b><span>${t < (replay.race_start ?? replay.start) ? "FORMATION" : `LAP ${lap}/${totalLaps}`}</span>`;
    } else {
      hudTop.innerHTML = `<b>${esc(race.name.toUpperCase())}</b><span>QUALIFYING · ${lapTime(Math.max(0, t))}</span>`;
    }
    refreshPaint();
    const rowHeight = tower.firstElementChild?.offsetHeight || 21;
    const room = Math.floor((stage.clientHeight - 80 - (versus.hidden ? 0 : versus.offsetHeight + 10)) / rowHeight); // as many as fit
    const maxRows = mobile ? (isFullscreen(stage) ? 6 : 3) : Math.max(5, Math.min(rows.length, room));
    const shown = rows.slice(0, maxRows);
    if (followCode && !shown.some((r) => r.code === followCode)) {
      if (!mobile) shown.pop();
      const r = rows.find((x) => x.code === followCode);
      if (r) shown.push(r);
    }
    tower.innerHTML = shown.map((r) => {
      const i = rows.indexOf(r);
      let gap = "";
      if (mode === "quali") {
        const fastest = Math.min(...cars.map((c) => quali.laps[c.code].lap_time));
        gap = r.tele.finished ? (i === 0 && r.tele.lapTime === fastest ? lapTime(r.tele.lapTime) : `+${(r.tele.lapTime - fastest).toFixed(3)}`) : `${Math.round(r.tele.speed)}`;
      } else if (r.out) gap = "OUT";
      return `<div class="row ${r.code === followCode ? "sel" : ""} ${r.out ? "out" : ""}" data-code="${r.code}"><b>${i + 1}</b><i style="background:${driverColor(r.code)}"></i><span>${r.code}</span><em>${gap}</em></div>`;
    }).join("");

    const car = cars.find((c) => c.code === followCode);
    if (!car) { dash.innerHTML = ""; return; }
    const place = rows.findIndex((r) => r.code === car.code) + 1;
    const tele = car.tele;
    const speedKmh = Math.round(tele ? tele.speed : car.speed);
    const rpm = tele?.rpm ?? 0;
    const lights = 15;
    const lit = tele ? Math.max(0, Math.min(lights, Math.round(((rpm - 9500) / 2800) * lights))) : 0;
    const g = tele && !tele.finished ? pull(quali.laps[car.code], tele.d) : 0;
    dash.innerHTML = `
      <div class="dash-name"><i style="background:${driverColor(car.code)}"></i>${esc(race.drivers[car.code]?.name || car.code)}</div>
      ${tele ? `<div class="revs" title="${Math.round(rpm)} rpm">${Array.from({ length: lights }, (_, i) => `<span class="${i < lit ? (i < 5 ? "g" : i < 10 ? "r" : "b") : ""}"></span>`).join("")}</div>` : ""}
      <div class="dash-main"><div><div class="big">${speedKmh}</div><div class="unit">KM/H${tele ? "" : ` ${EST("Worked out from the car's recorded positions.")}`}</div></div>
      ${tele ? `<div><div class="big gear">${Math.round(tele.gear) || "N"}</div><div class="unit">GEAR</div></div>` : `<div><div class="big">P${place}</div><div class="unit">POSITION</div></div>`}</div>
      ${tele ? `<div class="pedal-rows"><span>THR</span><div><i class="thr" style="width:${Math.round(Math.max(0, Math.min(100, tele.throttle)))}%"></i></div><em>${Math.round(Math.max(0, Math.min(100, tele.throttle)))}%</em>
        <span>BRK</span><div><i class="brk" style="width:${braking(tele.brake) ? 100 : 0}%"></i></div><em>${braking(tele.brake) ? "on" : "off"}</em>
        <span>G</span><div class="g-force"><i class="${g < 0 ? "brk" : "thr"}" style="${g < 0 ? "right" : "left"}:50%;width:${Math.min(50, Math.abs(g) * 9)}%"></i></div><em>${Math.abs(g).toFixed(1)} ${EST("Forwards or backwards pull, worked out from how the speed changes.")}</em></div>
      <div class="dash-foot"><span>${Math.round(rpm)} RPM</span>${tele.hasDrs ? `<span class="drs ${tele.drs >= 10 ? "on" : ""}">DRS ${tele.drs >= 10 ? "open" : "closed"}</span>` : "<span>DRS not published</span>"}</div>` : '<div class="unit">Gear, revs and pedals are only published for qualifying laps</div>'}`;
  };

  // ------------------------------------------------------------ controls
  const speedSelect = target.querySelector("#speed");
  const followSelect = target.querySelector("#follow");
  const scrub = target.querySelector("#scrub");
  const playButton = target.querySelector("#play");
  const toolPlay = target.querySelector("#t-play");
  const setPlaying = (v) => { playing = v; playButton.textContent = playing ? "❚❚ Pause" : "▶ Play"; toolPlay.textContent = playing ? "❚❚" : "▶"; };
  const refreshControls = () => {
    speedSelect.innerHTML = SPEEDS.map((s) => `<option value="${s}" ${s === speed ? "selected" : ""}>${s}×</option>`).join("");
    followSelect.innerHTML = cars.map((c) => `<option value="${c.code}" ${c.code === followCode ? "selected" : ""}>${c.code}</option>`).join("");
    scrub.min = tMin; scrub.max = tMax; scrub.value = t;
  };
  const setMode = (m) => {
    mode = m;
    target.querySelectorAll("#mode button").forEach((b) => b.classList.toggle("active", b.dataset.mode === m));
    if (m === "race") setupRace(); else setupQuali();
    setPlaying(false);
    firstFrame = true;
    refreshControls();
    updateCars();
    drawHud();
  };
  target.querySelectorAll("#mode button").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  playButton.addEventListener("click", () => { if (t >= tMax) t = tMin; setPlaying(!playing); });
  speedSelect.addEventListener("change", () => { speed = Number(speedSelect.value); });
  followSelect.addEventListener("change", () => { flyFromHere(); followCode = followSelect.value; firstFrame = true; drawHud(); });
  toolPlay.addEventListener("click", (e) => { e.stopPropagation(); playButton.click(); });
  target.querySelector("#t-cam").addEventListener("click", (e) => {
    e.stopPropagation();
    const select = target.querySelector("#camera");
    select.selectedIndex = (select.selectedIndex + 1) % select.options.length;
    select.dispatchEvent(new Event("change"));
  });
  addFullscreen(stage, target.querySelector("#t-fs"), () => { resize(); firstFrame = true; });
  target.querySelector("#camera").addEventListener("change", (e) => {
    flyFromHere();
    cameraMode = e.target.value;
    controls.enabled = cameraMode === "free";
    if (cameraMode === "free") {
      const car = cars.find((c) => c.code === followCode);
      controls.target.copy(car ? car.group.position : center);
      camera.fov = 55; camera.updateProjectionMatrix();
    }
    firstFrame = true;
  });
  scrub.addEventListener("input", () => { t = Number(scrub.value); firstFrame = true; updateCars(); drawHud(); });
  tower.addEventListener("pointerdown", (e) => {
    const row = e.target.closest(".row");
    if (!row) return;
    flyFromHere();
    followCode = row.dataset.code; followSelect.value = followCode; firstFrame = true; drawHud();
  });
  // Click a car in the scene to follow it
  const raycaster = new THREE.Raycaster();
  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener("pointerup", (e) => {
    if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 6) return;
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObjects(cars.filter((c) => c.group.visible).map((c) => c.model), true)[0];
    if (hit?.object.userData.code) {
      flyFromHere(); followCode = hit.object.userData.code; followSelect.value = followCode; firstFrame = true; drawHud();
    }
  });
  let stopRecording = null;
  const recordButton = target.querySelector("#record");
  recordButton.addEventListener("click", async () => {
    if (stopRecording) {
      const stop = stopRecording; stopRecording = null;
      recordButton.textContent = "● Record";
      await stop();
      return;
    }
    stopRecording = startRecording(canvas, `f1iq-${season}-r${round}-3d-${mode}`);
    recordButton.textContent = "■ Stop";
    setPlaying(true);
  });

  // Draw only when something can have changed: playing, looking around, or just after any input.
  let awakeUntil = performance.now() + 4000;
  const wake = (ms = 1500) => { awakeUntil = Math.max(awakeUntil, performance.now() + ms); };
  ["pointerdown", "pointermove", "wheel", "input", "change", "click", "keydown"].forEach((type) => target.addEventListener(type, () => wake(), { passive: true, capture: true }));
  let onScreen = true;
  const watcher = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => { onScreen = entry.isIntersecting; wake(); });
  watcher?.observe(stage);

  let effects = null; // Monaco keeps its plain picture
  if (theme && level.effects) {
    try { effects = createEffects(renderer, scene, camera, { sky: theme.sky, level }); } catch (e) { console.warn("3D effects unavailable", e); }
  }
  renderer.info.autoReset = false; // a frame is drawn in several steps
  const draw = (dt) => {
    if (rain) {
      const now = weatherNow();
      const onTrack = cars.filter((c) => c.group.visible).map((c, i) => ({ x: c.group.position.x, y: c.group.position.y, z: c.group.position.z, kmh: c.speed, seed: i, at: (time) => placeAt(c, time) }));
      rain.update(now, { t, dt, speed, playing, cars: onTrack });
      cloudOver(Math.min(1, now.wet * 1.8)); updateHaze(camera, now.rain * 0.7 + now.wet * 0.3);
      const car = cars.find((c) => c.code === followCode && c.group.visible);
      if (cameraMode !== "overview" && cameraMode !== "free" && car) rain.reflect(car.group.position.clone().setY(car.group.position.y - 0.02), roadSlope(car.trackIndex), [trees, look3d.palms]);
      else rain.reflect(null);
    }
    renderer.info.reset();
    if (effects) effects.render({ dt, speed, moving: playing && cameraMode !== "free" && cameraMode !== "overview", car: cars.find((c) => c.code === followCode)?.group.position });
    else renderer.render(scene, camera);
    renderer.autoClear = false;
    renderer.render(labels, camera);
    renderer.autoClear = true;
  };

  // Hold a steady frame rate: lose a little when the computer or phone can't keep up, and take sharpness back when it can.
  const sharpest = renderer.getPixelRatio();
  const governor = createGovernor({ sharpest, softest: Math.min(sharpest, level.softest), dropEffect: () => Boolean(rain?.drop() || effects?.drop()), setSharpness: (r) => { renderer.setPixelRatio(r); resize(); } });
  const keepSmooth = (ms) => { if (!stopRecording) governor.sample(ms); }; // a recording must keep its size
  const fpsBox = target.querySelector("#fps");
  fpsBox.hidden = !saved().fps;
  target.querySelector("#fps-on").addEventListener("change", (e) => { save({ fps: e.target.checked }); fpsBox.hidden = !e.target.checked; });
  // Quality, look and hills change everything that is built, so the scene is made again and carries on from here.
  const rebuild = (patch = {}) => {
    const state = { mode, t, followCode, cameraMode, speed, playing, look, sky, paint, rival, exaggerate: Boolean(resume.exaggerate), ...patch };
    target.style.minHeight = `${target.offsetHeight}px`; // so the page doesn't jump
    runCleanup();
    render3d({ season, round, race, target, isCurrent, resume: state }).finally(() => { target.style.minHeight = ""; });
  };
  target.querySelector("#quality").addEventListener("change", (e) => { save({ quality: e.target.value }); rebuild(); });
  target.querySelector("#look")?.addEventListener("change", (e) => rebuild({ look: e.target.value }));
  target.querySelector("#paint")?.addEventListener("change", (e) => { paint = e.target.value; drawHud(); });
  target.querySelector("#rival")?.addEventListener("change", (e) => { rival = e.target.value; drawHud(); });
  target.querySelector("#weather")?.addEventListener("change", (e) => { sky = e.target.value; drawHud(); });
  target.querySelector("#exaggerate").addEventListener("change", (e) => rebuild({ exaggerate: e.target.checked }));

  const resize = () => {
    wake();
    const full = isFullscreen(stage);
    const width = full ? window.innerWidth : stage.clientWidth;
    // Phones get a tall stage; computers a wide one
    const height = full ? window.innerHeight
      : mobile ? Math.round(Math.max(380, Math.min(window.innerHeight * 0.66, width * 1.3)))
        : Math.round(Math.max(320, Math.min(window.innerHeight * 0.72, width * 0.6)));
    stage.style.height = full ? "" : `${height}px`;
    renderer.setSize(width, height, false);
    effects?.resize();
    rain?.resize();
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };

  // Free camera starts over the whole track
  camera.position.copy(center).add(new THREE.Vector3(0, radius * 1.1, radius * 0.9));
  controls.target.copy(center);

  setMode(mode);
  resize();
  if (resume.t != null) {
    t = resume.t; speed = resume.speed;
    setPlaying(resume.playing);
    target.querySelector("#camera").value = cameraMode;
    controls.enabled = cameraMode === "free";
    refreshControls(); updateCars(); drawHud();
  }
  let frame;
  let previous = performance.now();
  let drawnLast = false;
  const tick = (now) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - previous) / 1000);
    const ms = now - previous;
    previous = now;
    const drawing = onScreen && (playing || flight || now < awakeUntil);
    if (drawing && drawnLast) keepSmooth(ms);
    drawnLast = drawing;
    if (!drawing && !(playing && stopRecording)) return;
    if (playing) {
      t += dt * speed;
      if (t >= tMax) { t = tMax; setPlaying(false); }
      updateCars(dt * speed);
      scrub.value = t;
    }
    updateCamera(dt);
    fly(dt);
    if (scene.userData.sky) scene.userData.sky.position.copy(camera.position);
    updateClouds?.(camera);
    look3d?.tick(dt);
    // Cars far from the camera are drawn larger so they stay visible on the whole-track views.
    const followed = cars.find((c) => c.code === followCode);
    for (const car of cars) {
      const s = Math.min(10, Math.max(1, car.group.position.distanceTo(camera.position) / 90));
      car.model.scale.setScalar(s);
      // A car right in front of the lens would hide the one being followed. Qualifying laps overlap on track, so there it hides cars further away too.
      const overlap = mode === "quali" && (cameraMode === "onboard" || cameraMode === "chase") && followed && car.group.position.distanceTo(followed.group.position) < 12;
      car.model.visible = cameraMode === "free" || car === followed || !(overlap || car.group.position.distanceTo(camera.position) < 5.5);
      if (!car.model.visible) car.label.visible = false;
      car.label.position.copy(car.group.position); car.label.position.y += 2.4 * s;
      if (!car.group.visible) car.label.visible = false;
      else if (cameraMode === "free" || cameraMode === "overview") car.label.visible = true;
      if (car.discs) spin(car.discs, playing ? car.speed : 0);
      const k = Math.tan((camera.fov * Math.PI) / 360) / Math.tan((55 * Math.PI) / 360);
      car.label.scale.set(0.075 * k, 0.028 * k, 1);
    }
    for (const sign of signs) { const d = sign.position.distanceTo(camera.position); sign.visible = d > 12 && d < 260 && cameraMode !== "overview"; }
    swapDetail();
    treesNear(sun.target.position.x, sun.target.position.z);
    if (now - lastHud > 200) {
      drawHud(); lastHud = now;
      if (!fpsBox.hidden) fpsBox.textContent = `${Math.round(governor.fps)} fps · ${renderer.info.render.calls} calls · ${(renderer.info.render.triangles / 1e6).toFixed(1)}M triangles · ${governor.ratio}x`;
    }
    draw(dt);
  };
  frame = requestAnimationFrame(tick);
  cleanup.push(() => {
    cancelAnimationFrame(frame);
    watcher?.disconnect();
    if (stopRecording) stopRecording();
    closed = true;
    controls.dispose();
    release(scene);
    release(labels);
    effects?.dispose();
    rain?.dispose();
    farCars.forEach(release);
    renderer.dispose();
    renderer.forceContextLoss();
  });
  onResize(resize);
}
