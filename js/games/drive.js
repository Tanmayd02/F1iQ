// Race game: drive freely on a real track and race the field, who drive their
// real qualifying laps. Throttle, brakes and steering are yours.
import * as THREE from "../../vendor/three.min.js";
import { load, esc, lapTime, pad2 } from "../data.js";
import { cleanup, onResize } from "../lifecycle.js";
import { livery } from "../liveries.js";
import { skyAndLight, decorate } from "../scene3d/scenery.js";
import { cloudTexture, grassTexture, softTexture } from "../scene3d/textures.js";
import { circuitTheme, applyTheme, ultraPipeline } from "../scene3d/themes.js";
import { asphaltTexture, createRenderer, contactShadow, buildHorizon, canvasTexture, noise, trackPoints, buildTrack, buildTerrain, buildTrees, interp, labelSprite } from "../scene3d/world.js";
import { accel } from "./ghostcore.js";
import { prepareTrack, newCar, stepCar, progress, drsZones, inZone, botInput } from "./drivecore.js";
import { createRaceAudio } from "./sound.js";
import { COMPOUNDS, ORDER, isSlick, tyreGrip, wearFor, bestTyre, wetAt, stretchWetness } from "./tyres.js";
import { realWetness, randomWetness } from "./rain.js";
import { submit, best } from "./scores.js";
import { addFullscreen, isFullscreen } from "../fullscreen.js";
import { carFactory, garagePanel } from "../carmodels.js";
import { loadRealCars, realCar, loadClassicCars, classicCar, paintedCars, hasOwnTexture, modelFor } from "../scene3d/realcars.js";
import { currentSession, openSession, savedSession } from "./multiplayer.js";
import { MAX_PLAYERS, SEND_EVERY, cleanCode, cleanGrid, cleanRules, followCar, followRival, makeGrid, packCar, packRival, unpackCar, unpackRival } from "./netplay.js";

const PACE = { easy: 0.9, normal: 0.95, hard: 1.0 };
const INTRO = 8; // seconds of circuit flyover before the start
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

export async function renderDrive({ target, args, index, isCurrent, mode = "race" }) {
  // "quali": one flying lap against a driver's real qualifying lap, shown as a ghost car.
  const quali = mode === "quali";
  const route = quali ? "#/games/ghost/" : "#/games/drive/";
  const races = racesWithLaps(index);
  let [season, round, ghostArg] = args;
  season = Number(season); round = Number(round);
  if (!races.some((r) => r.season === season && r.round === round)) {
    const spa = races.find((r) => /Belgian/.test(r.name)) || races[0];
    ({ season, round } = spa);
  }
  const mobile = window.matchMedia("(max-width: 640px)").matches || matchMedia("(pointer: coarse)").matches;
  const storeKey = quali ? "f1iq-ghost" : "f1iq-drive";
  const settings = { laps: 3, level: "normal", grid: "back", cars: mobile ? 10 : 20, assist: false, team: "", ghost: "", steering: "buttons", wear: 1, weather: "dry", tyre: "MEDIUM", onlineCars: 10, name: "", gfx: "high", era: "2026" };
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey) || "{}");
    // Driving aids now start off; earlier saved settings had them on by default
    if (!saved.aidsV2) { delete saved.assist; saved.aidsV2 = true; }
    // Graphics now start on High (Ultra is a choice in Settings); earlier saves had Ultra as the default
    if (!saved.gfxV2) { delete saved.gfx; saved.gfxV2 = true; }
    Object.assign(settings, saved);
  } catch { /* ignore */ }
  if (quali) Object.assign(settings, { laps: 1, cars: 2, wear: 0, weather: "dry", tyre: "SOFT" });
  // Online race with friends, if there is one. It carries on across circuit changes.
  let net = quali ? null : currentSession();
  const RACE_RULES = Object.keys(cleanRules());
  const stored = () => { try { return JSON.parse(localStorage.getItem(storeKey) || "{}"); } catch { return {}; } };
  const saveSettings = () => {
    const out = { ...settings };
    // As a guest you race by the host's settings: keep your own for later
    if (net && !net.isHost) { const mine = cleanRules(stored()); for (const k of RACE_RULES) out[k] = mine[k]; }
    localStorage.setItem(storeKey, JSON.stringify(out));
  };
  const raceName = races.find((r) => r.season === season && r.round === round)?.name || "Grand Prix";

  // The game screen, with a loading screen until the world is built
  target.innerHTML = `
    <div class="panel drive-game">
      <div class="stage3d drive-stage" id="stage">
        <canvas id="gl"></canvas>
        <div class="d-tower" id="tower"></div>
        <div class="d-delta" id="delta"></div>
        <div class="d-timer"><div class="d-timer-head"><span>LAP</span><b id="lapno">1/${settings.laps}</b></div><b class="d-timer-now" id="laptime">0:00.000</b><div class="d-timer-row"><span>LAST</span><b id="lastlap">–</b></div><div class="d-timer-row best"><span>BEST</span><b id="bestlap">–</b></div></div>
        <canvas class="d-map" id="map" width="240" height="240"></canvas>
        <div class="d-dials"><canvas id="gauge" width="560" height="200"></canvas></div>
        <div class="d-aero">${season >= 2026 ? '<span class="d-mode" id="xmode">STRAIGHT MODE</span><span class="d-drs" id="drs">OVERTAKE</span><span class="d-energy" id="energy"><i id="energybar"></i><b id="energypct">100%</b></span>' : '<span class="d-drs" id="drs">DRS</span>'}<span class="d-tow" id="tow">TOW</span></div>
        <div class="d-tyre" id="tyrebox"><canvas id="tyrecv" width="88" height="88"></canvas><div><b id="tyrename">Medium</b><small id="tyrewear">100%</small><small id="wxline">Dry</small></div></div>
        <div class="d-pit" id="pitbox"><button class="d-pitbtn" id="boxbtn">BOX</button><button class="d-nexttyre" id="nexttyre" title="Tyre for your next stop">M</button></div>
        <div class="d-rain" id="rainfx"></div>
        <div class="d-banner" id="banner"><small>Round ${round} · ${season}</small><b>${esc(raceName)}</b></div>
        <div class="d-lights" id="lights">${"<i></i>".repeat(5)}</div>
        <div class="g-msg" id="msg"></div>
        <div class="g-steer">
          <button class="pedal steer" id="left" aria-label="Steer left">◀</button>
          <button class="pedal steer" id="right" aria-label="Steer right">▶</button>
        </div>
        <div class="g-pedals">
          <button class="pedal drs" id="drsbtn">${season >= 2026 ? "BOOST" : "DRS"}</button>
          <button class="pedal brake" id="brake">BRAKE</button>
          <button class="pedal throttle" id="throttle">GAS</button>
        </div>
        <div class="d-skip" id="skip">Tap or press Enter to skip</div>
        <div class="g-overlay d-menu" id="overlay"></div>
        <div class="d-loading" id="loading">
          <div class="d-loading-brand">${quali ? "BEAT THE GHOST" : "RACE THE FIELD"}</div>
          <div class="d-loading-track">${esc(raceName)} · ${season}</div>
          <div class="d-loading-bar"><i id="loadbar"></i></div>
          <div class="d-loading-row"><span id="loadstep">Loading lap data</span><b id="loadpct">0%</b></div>
          <p class="d-loading-tip">Tip: a lap only counts if you stay inside the barriers. Brake in a straight line, then turn in.</p>
        </div>
        <div class="stage-tools ghost-tools"><button class="tool" id="t-snd" title="Sound on or off">🔊</button><button class="tool" id="t-cam" title="Next camera">🎥</button><button class="tool" id="t-fs" title="Full screen">⛶</button><button class="tool" id="t-menu" title="Menu">☰</button></div>
      </div>
      <div id="garage"></div>
      <p class="muted small">On computers the cars are models by <a href="https://sketchfab.com/Tyler_Dave" target="_blank" rel="noopener">Dave Love</a> (Ferrari, Haas, Cadillac and the 2010 cars), <a href="https://sketchfab.com/sohyalebret" target="_blank" rel="noopener">kevin</a> (Audi) and <a href="https://sketchfab.com/abuhossain844" target="_blank" rel="noopener">Abu Saif</a> (Red Bull, Aston Martin; painted here, and repainted for teams without a model), <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>, simplified for the game.</p>
      <p class="note">Your rivals drive their real qualifying laps, at the pace you pick. Hold <b>↑</b> or <b>W</b> (or Gas) to accelerate, <b>↓</b>, <b>S</b> or <b>Space</b> (or Brake) to brake, and steer with <b>←</b> <b>→</b> or the arrow buttons. Hold Brake when stopped to reverse. In 2025 races, press <b>E</b> (or the DRS button) on a straight to open the rear wing when DRS shows green. In 2026 races there is no DRS: wings open into straight mode by themselves, and <b>E</b> (or Boost) spends battery energy; within a second of the car ahead you get overtake mode with extra energy. Tuck in behind a car for a tow. Tyres wear out and the rain comes and goes: press <b>BOX</b> (or <b>P</b>) to pit at the end of the lap, and tap the tyre next to it (or <b>T</b>) to pick what goes on. A game controller works too (right trigger gas, left trigger brake, stick to steer, A for DRS or Boost), and on a phone you can steer by tilting it (Settings). To race your friends, pick <b>Race friends online</b> and send them the link or the race code. With driving aids on, the car brakes for corners and keeps itself straight when you let go of the steering.</p>
    </div>`;
  const stage = target.querySelector("#stage");
  // No text selection, magnifier or long-press menu while holding the touch buttons
  ["selectstart", "contextmenu"].forEach((ev) => stage.addEventListener(ev, (e) => e.preventDefault()));
  stage.classList.toggle("quali-mode", quali);
  // Touch buttons only on touch screens; keyboard and controllers elsewhere
  const touchScreen = matchMedia("(pointer: coarse)").matches || (navigator.maxTouchPoints || 0) > 0;
  stage.classList.toggle("no-touch", !touchScreen);
  const loadbar = target.querySelector("#loadbar");
  const progressTo = async (pct, text) => {
    loadbar.style.width = `${pct}%`;
    target.querySelector("#loadpct").textContent = `${pct}%`;
    target.querySelector("#loadstep").textContent = text;
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  };
  const p = pad2(round);
  // The car models load while the circuit is built: only the files the teams in this race need
  const raceP = load(`${season}/${p}/race.json`);
  const teamsOf = (r) => [...new Set(Object.values(r?.drivers || {}).map((d) => d.team).filter(Boolean))];
  const realP = raceP.then((r) => {
    const need = [...new Set(teamsOf(r).filter(hasOwnTexture).map(modelFor))];
    return need.length ? loadRealCars(undefined, need) : null;
  }).catch(() => null);
  const paintedP = raceP.then((r) => (circuitTheme(r) && settings.era !== "2010" ? paintedCars(teamsOf(r).filter((t) => !hasOwnTexture(t)).map((team) => {
    const d = Object.values(r.drivers).find((x) => x.team === team);
    return { team, scheme: livery(team, d?.color || "#888") };
  }), { sponsors: season >= 2026, light: mobile }) : new Map())).catch(() => new Map());
  const [race, track3d, qualiData, makeCar, realTemplates, classicStart] = await Promise.all([
    raceP,
    load(`${season}/${p}/track3d.json`).catch(() => null),
    load(`${season}/${p}/quali.json`).catch(() => null),
    carFactory(),
    realP,
    !mobile && settings.era === "2010" ? loadClassicCars() : null,
  ]);
  let classicTemplates = classicStart;
  if (!isCurrent()) return;
  const laps = qualiData?.laps || {};
  const order = Object.keys(laps).sort((a, b) => laps[a].lap_time - laps[b].lap_time);
  if (!track3d || !order.length) {
    target.innerHTML = '<div class="empty">This race has no lap data for the game. Pick another one.</div>';
    return;
  }
  const name = (c) => race.drivers?.[c]?.name || c;
  if (!laps[settings.team]) settings.team = order[0];
  if (ghostArg && laps[ghostArg]) settings.ghost = ghostArg;
  if (!laps[settings.ghost]) settings.ghost = order[0];
  if (quali) settings.team = settings.ghost;
  garagePanel(target.querySelector("#garage"), () => { location.reload(); });
  await progressTo(15, "Building the circuit");

  // ------------------------------------------------------------ world
  const canvas = target.querySelector("#gl");
  const renderer = createRenderer(canvas, mobile);
  // 1.5x is sharp on phones and Retina laptops at about half the pixels of 2x; Ultra on a computer keeps 2x
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, !mobile && settings.gfx === "ultra" ? 2 : 1.5));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.3, 12000);
  const { sun, sunDirection } = skyAndLight(scene, renderer, { mobile });
  // The sun's shadow follows your car: a tighter box gives crisper shadows under the cars
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45 });
  sun.shadow.camera.updateProjectionMatrix();
  if (!mobile) sun.shadow.mapSize.set(settings.gfx === "ultra" ? 4096 : 2048, settings.gfx === "ultra" ? 4096 : 2048);
  sun.shadow.radius = 3;
  const themeFor = circuitTheme(race);
  const points = trackPoints(track3d, 1);
  const trackGroup = buildTrack(points, track3d.corners);
  scene.add(trackGroup);
  await progressTo(35, "Shaping the hills");
  // Themed circuits get a finer grass texture with blades and clumps (also used
  // as a bump map, so the ground catches the light); Monaco keeps the original.
  const grassMap = themeFor ? grassTexture(mobile) : canvasTexture(256, (ctx, size) => {
    noise(ctx, size, "#ffffff", 90, 12000);
    for (let i = 0; i < size; i += 32) { ctx.fillStyle = "rgba(0,0,0,.05)"; ctx.fillRect(0, i, size, 16); }
  });
  const terrain = buildTerrain(points, grassMap);
  if (themeFor) {
    const tm = terrain.mesh.material;
    tm.bumpMap = grassMap; tm.bumpScale = 1.2; tm.needsUpdate = true;
  }
  scene.add(terrain.mesh);
  await progressTo(50, "Planting trees");
  // Laptops get "Ultra" graphics on the circuits with their own look (every one but Monaco)
  const theme = circuitTheme(race);
  // Detailed car models on computers (not at Monaco, which stays as it was).
  // A car model of your own from the Garage still comes first.
  // Every team in its 2026 livery: models with their own textures keep them, the rest are painted per pixel
  const painted = theme ? await paintedP : new Map();
  const carFor = (code, compound, opts, isPlayer) => {
    const own = makeCar(scheme(code), compound, opts, isPlayer);
    if (own.userData.custom || !theme) return own;
    const team = race.drivers?.[code]?.team || "";
    let car = null;
    if (settings.era === "2010" && classicTemplates) car = classicCar(classicTemplates, team);
    else if (painted.has(team) && !hasOwnTexture(team)) car = painted.get(team).clone(true);
    else if (realTemplates && hasOwnTexture(team) && realTemplates[modelFor(team)]) car = realCar(realTemplates, team, scheme(code));
    if (!car) return own;
    if (isPlayer) return car;
    // Rivals carry both: the detailed liveried car up close, the light built-in car (same colours) further away
    if (mobile) car.traverse((m) => { if (m.isMesh) m.castShadow = false; });
    const far = makeCar(scheme(code), compound, { ...opts, lod: "low" }, false);
    const farParts = [...far.children];
    far.add(car);
    far.userData.lod = { near: car, far: farParts, close: true };
    return far;
  };
  // Shows the detailed model only on the rivals nearest the camera
  let lodAt = 0;
  // How many rivals get the detailed car: lowered further if the frame rate drops
  let lodMost = mobile ? 2 : settings.gfx === "ultra" ? 8 : 6;
  const lodCam = new THREE.Vector3();
  const updateLods = (now) => {
    if (now - lodAt < 250) return;
    lodAt = now;
    camera.getWorldPosition(lodCam);
    const range = mobile ? 40 : 90, most = lodMost;
    const list = carObjects.filter((m) => m.userData.lod).map((m) => ({ m, d: m.position.distanceTo(lodCam) })).sort((a, b) => a.d - b.d);
    list.forEach(({ m, d }, i) => {
      const close = (d < (m.userData.lod.close ? range * 1.15 : range)) && i < most;
      const lod = m.userData.lod;
      if (lod.close === close) return;
      lod.close = close;
      lod.near.visible = close;
      for (const p of lod.far) p.visible = !close;
    });
  };
  const ultra = !!theme && !mobile && settings.gfx !== "high";
  const trees = buildTrees(points, terrain.heightAt, Math.round((mobile ? 550 : ultra ? 3600 : 1800) * Math.min(2.2, Math.max(1, theme?.treeMul || 1))), { classic: !theme, light: !!theme && !ultra });
  scene.add(trees);
  await progressTo(62, "Filling the grandstands");
  decorate(trackGroup, points, track3d.corners, { mobile, lean: !!theme });
  const center = new THREE.Vector3();
  points.forEach((q) => center.add(q)); center.divideScalar(points.length);
  let radius = 0;
  points.forEach((q) => { radius = Math.max(radius, q.distanceTo(center)); });
  scene.fog.near = radius * 1.2; scene.fog.far = Math.max(radius * 6, radius + 3600);
  const groundY = Math.min(...points.map((q) => q.y));
  const horizon = buildHorizon(center, radius, groundY);
  scene.add(horizon);
  await progressTo(72, "Painting the sky");

  // Clouds
  const cloudMat = new THREE.SpriteMaterial({ map: cloudTexture(), transparent: true, depthWrite: false, fog: false, opacity: 0.9 });
  for (let i = 0; i < (mobile ? 18 : 40); i += 1) {
    const s = new THREE.Sprite(cloudMat);
    const a = Math.random() * Math.PI * 2; const r = radius * (0.6 + Math.random() * 2.2);
    s.position.set(center.x + Math.cos(a) * r, groundY + 380 + Math.random() * 420, center.z + Math.sin(a) * r);
    const w = 400 + Math.random() * 700;
    s.scale.set(w, w * 0.45, 1);
    s.userData.cloud = true;
    scene.add(s);
  }
  // Sun glare
  const flare = new THREE.Lensflare();
  flare.addElement(new THREE.LensflareElement(softTexture(1, 128), 420, 0, new THREE.Color(1, 0.97, 0.9)));
  // No ghost rings: on the road they looked like white or blue spots
  flare.position.copy(center).addScaledVector(sunDirection, 5000);
  scene.add(flare);
  // This circuit's own look (Monaco keeps the original scene)
  const themed = theme ? applyTheme(theme, {
    scene, renderer, sun, sunDirection, terrain, trackGroup, points, center, radius, groundY, heightAt: terrain.heightAt,
    horizon, mobile, flare, trees, ultra, clouds: scene.children.filter((o) => o.userData.cloud),
  }) : null;
  let pipeline = null;
  if (ultra) {
    try { pipeline = ultraPipeline(renderer, scene, camera, { night: themed.night }); } catch (e) { console.warn("Ultra graphics unavailable", e); }
  }
  // Smoothness: every 3 s of racing, if frames drop, first turn off the heavy
  // Ultra effects, then lower the resolution step by step (never below 1x).
  let perfStart = 0; let perfFrames = 0; let pipelineLight = false;
  const adaptPerf = () => {
    if (phase !== "run" || document.hidden) { perfStart = 0; return; }
    const t = performance.now();
    if (!perfStart) { perfStart = t; perfFrames = 0; return; }
    perfFrames += 1;
    if (t - perfStart < 2000) return;
    const fps = (perfFrames * 1000) / (t - perfStart);
    perfStart = t; perfFrames = 0;
    if (fps >= (mobile ? 42 : 52)) return;
    if (pipeline && !pipelineLight) { pipeline.lighter(); pipelineLight = true; say("Graphics eased for smoothness"); return; }
    const ratio = renderer.getPixelRatio();
    if (ratio > 1.05) { renderer.setPixelRatio(Math.max(1, ratio * 0.85)); resize(); return; }
    if (lodMost > 1) { lodMost -= 1; lodAt = 0; }
  };

  // Tyre smoke and dust
  const smokeTex = softTexture(0.9);
  const smoke = [];
  for (let i = 0; i < (mobile ? 60 : 140); i += 1) {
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
      s.material.opacity = 0.3 * s.userData.life;
    }
  };

  // ------------------------------------------------------------ track for driving
  const ref = laps[order[0]];
  const road = prepareTrack(track3d, ref);
  const scheme = (code) => livery(race.drivers?.[code]?.team || "", race.drivers?.[code]?.color || "#888");

  // Rain: falling streaks around the camera, a darker sky, and a shiny wet track
  const DROPS = mobile ? 700 : 1600;
  const rainPos = new Float32Array(DROPS * 6);
  const rainSeed = new Float32Array(DROPS * 3);
  for (let i = 0; i < DROPS; i += 1) { rainSeed[i * 3] = Math.random() * 60 - 30; rainSeed[i * 3 + 1] = Math.random() * 30; rainSeed[i * 3 + 2] = Math.random() * 60 - 30; }
  const rainGeom = new THREE.BufferGeometry();
  rainGeom.setAttribute("position", new THREE.BufferAttribute(rainPos, 3));
  const rainMat = new THREE.LineBasicMaterial({ color: "#c8d6e8", transparent: true, opacity: 0, depthWrite: false, fog: false });
  const rain = new THREE.LineSegments(rainGeom, rainMat);
  rain.frustumCulled = false; rain.visible = false;
  scene.add(rain);
  const asphaltMat = trackGroup.children[0]?.material;
  const dryLook = { fog: scene.fog.color.clone(), far: scene.fog.far, sun: sun.intensity, exposure: renderer.toneMappingExposure, rough: asphaltMat?.roughness ?? 0.82 };
  const wetFog = new THREE.Color("#8d97a6");
  let rainT = 0; let shownWet = -1;
  const applyWeather = (dt, camPosNow) => {
    const w = wetNow;
    if (Math.abs(w - shownWet) > 0.01) {
      shownWet = w;
      scene.fog.color.copy(dryLook.fog).lerp(wetFog, Math.min(1, w * 1.3));
      scene.fog.far = dryLook.far * (1 - 0.55 * Math.min(1, w));
      sun.intensity = dryLook.sun * (1 - 0.65 * Math.min(1, w * 1.2));
      renderer.toneMappingExposure = dryLook.exposure * (1 - 0.15 * w);
      if (asphaltMat) { asphaltMat.roughness = dryLook.rough - 0.55 * Math.min(1, w * 1.5); asphaltMat.color.setScalar(1 - 0.35 * Math.min(1, w * 1.5)); }
      els.rainfx.style.opacity = String(Math.min(0.5, w * 0.6));
    }
    const raining = w > 0.12;
    rain.visible = raining;
    if (!raining) return;
    rainT += dt;
    rainMat.opacity = Math.min(0.55, 0.15 + w * 0.5);
    const fall = 28; const len = 0.6 + w * 0.6;
    for (let i = 0; i < DROPS; i += 1) {
      const x = camPosNow.x + rainSeed[i * 3]; const z = camPosNow.z + rainSeed[i * 3 + 2];
      const y = camPosNow.y - 8 + ((rainSeed[i * 3 + 1] - rainT * fall) % 30 + 30) % 30;
      const k = i * 6;
      rainPos[k] = x; rainPos[k + 1] = y; rainPos[k + 2] = z;
      rainPos[k + 3] = x + 0.05; rainPos[k + 4] = y + len; rainPos[k + 5] = z;
    }
    rainGeom.attributes.position.needsUpdate = true;
  };

  // Sharper tarmac, kerbs and grass at low viewing angles
  const aniso = renderer.capabilities.getMaxAnisotropy();
  scene.traverse((o) => {
    const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of mats) if (m.map) { m.map.anisotropy = aniso; m.map.needsUpdate = true; }
  });

  // The grid painted in the driving direction, so every car sits in its own box
  trackGroup.children.filter((c) => c.userData.gridPaint).forEach((c) => trackGroup.remove(c));
  const GRID_LANE = 2.4; const slotCentre = (k) => -(6 + k * 8);
  {
    const parts = [];
    const strip = (along, offset, width, length) => {
      const q = road.posAt(along, offset);
      const g = new THREE.PlaneGeometry(width, length).rotateX(-Math.PI / 2).rotateY(q.heading);
      g.translate(q.x, q.y + 0.085, q.z);
      parts.push(g);
    };
    for (let k = 0; k < 22; k += 1) {
      const c = slotCentre(k); const lane = k % 2 === 0 ? GRID_LANE : -GRID_LANE;
      strip(c + 3.05, lane, 2.7, 0.22); // front bar, just ahead of the front wing
      for (const side of [-1.3, 1.3]) strip(c + 1.2, lane + side, 0.14, 3.9); // side lines
    }
    const paintMat = new THREE.MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 });
    scene.add(new THREE.Mesh(THREE.mergeGeometries(parts), paintMat));
    // Chequered start line across the track
    const cq = document.createElement("canvas"); cq.width = 256; cq.height = 16;
    const cc = cq.getContext("2d");
    for (let x = 0; x < 256; x += 8) for (let y = 0; y < 16; y += 8) { cc.fillStyle = (x + y) % 16 ? "#111" : "#f2f2f2"; cc.fillRect(x, y, 8, 8); }
    const cqTex = new THREE.CanvasTexture(cq); cqTex.colorSpace = THREE.SRGBColorSpace;
    const q0 = road.posAt(0);
    const line = new THREE.Mesh(new THREE.PlaneGeometry(13, 1.2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: cqTex, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }));
    line.position.set(q0.x, q0.y + 0.085, q0.z); line.rotation.y = q0.heading;
    scene.add(line);
  }

  // Pit lane: on the side where the circuit's pit building stood, with a pit wall,
  // its own tarmac, and a row of team garages where the stops happen.
  const oldPits = trackGroup.children.filter((c) => c.userData.pitBuilding);
  let pitSide = -1; const garageAlong = {};
  let pitLaneAt = () => pitSide * 11.0; // the pit lane's centre at a distance from the line
  let pitWallSpan = null; const PIT_WALL = 7.6; const HALF_CAR = 1.0;
  // The pit wall is solid: a car stays on the side it is on (track or pit lane) along the wall
  const pitWallBlock = (car) => {
    if (!pitWallSpan) return;
    const d = car.along > road.length / 2 ? car.along - road.length : car.along;
    const at = road.locate(car.x, car.z, car.hint);
    const off = at.offset * pitSide;
    if (d < pitWallSpan[0] || d > pitWallSpan[1]) { car.laneSide = off > PIT_WALL ? "lane" : "track"; return; }
    if (!car.laneSide) car.laneSide = off > PIT_WALL ? "lane" : "track";
    let keep = null;
    if (car.laneSide === "track" && off > PIT_WALL - HALF_CAR) keep = PIT_WALL - HALF_CAR - 0.05;
    if (car.laneSide === "lane" && off < PIT_WALL + HALF_CAR) keep = PIT_WALL + HALF_CAR + 0.05;
    if (keep == null) return;
    const q = road.posAt(at.along, keep * pitSide);
    car.x = q.x; car.z = q.z;
    // Scrape along the wall: turn the nose back along it and lose some speed
    let diff = q.heading - car.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (Math.abs(diff) < Math.PI / 2) car.heading += diff * 0.5;
    const hit = Math.abs(Math.sin(diff)) * Math.abs(car.v);
    car.v *= hit > 6 ? 0.55 : 0.97;
    if (hit > 6 && performance.now() - lastMsg > 1500) { say("Into the pit wall!"); shake = 0.5; audio?.thud(0.8); }
  };
  if (oldPits.length) {
    const o = road.locate(oldPits[0].position.x, oldPits[0].position.z);
    if (Math.abs(o.along) < 400 || Math.abs(o.along - road.length) < 400) pitSide = Math.sign(o.offset) || -1;
    oldPits.forEach((c) => trackGroup.remove(c));
  }
  {
    const along0 = -300; const along1 = 230; const step = 4;
    // Pit entry and exit: the lane peels away from the track edge and widens over
    // 90 m at the start, and narrows back into the track over 90 m at the end.
    const ENTRY = 90; const EXIT = 90;
    const blend = (d) => {
      const t = d < along0 + ENTRY ? (d - along0) / ENTRY : d > along1 - EXIT ? (along1 - d) / EXIT : 1;
      const k = Math.max(0, Math.min(1, t));
      return k * k * (3 - 2 * k);
    };
    const laneInner = (d) => 6.3 + (7.9 - 6.3) * blend(d);
    const laneOuter = (d) => 8.6 + (15.2 - 8.6) * blend(d);
    pitLaneAt = (d) => pitSide * Math.min(11.0, (laneInner(d) + laneOuter(d)) / 2);
    const ribbonAt = (inner, outer, from, to, lift) => {
      const pos = []; const idx = []; const uv = [];
      const fi = typeof inner === "function" ? inner : () => inner;
      const fo = typeof outer === "function" ? outer : () => outer;
      let k = 0;
      for (let d = from; d <= to; d += step, k += 1) {
        const a = road.posAt(d, pitSide * fi(d)); const b = road.posAt(d, pitSide * fo(d));
        pos.push(a.x, a.y + lift, a.z, b.x, b.y + lift, b.z);
        uv.push(0, (d - from) / 13, 1, (d - from) / 13);
        if (d + step <= to) { const j = k * 2; idx.push(j, j + 1, j + 2, j + 1, j + 3, j + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); g.computeVertexNormals();
      return g;
    };
    const lane = new THREE.Mesh(ribbonAt(laneInner, laneOuter, along0, along1, 0.07), new THREE.MeshStandardMaterial({ map: asphaltTexture(true), roughness: 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    lane.receiveShadow = true; scene.add(lane);
    // White lines: the pit lane edge, and the fast lane / working lane split
    const lineMat = new THREE.MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.6, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -7, polygonOffsetUnits: -7 });
    scene.add(new THREE.Mesh(ribbonAt((d) => laneInner(d) + 0.1, (d) => laneInner(d) + 0.3, along0 + 8, along1 - 8, 0.08), lineMat));
    scene.add(new THREE.Mesh(ribbonAt((d) => laneOuter(d) - 0.3, (d) => laneOuter(d) - 0.1, along0 + 8, along1 - 8, 0.08), lineMat));
    // Speed limit lines across the lane where the limiter starts and ends
    for (const d of [along0 + ENTRY + 10, along1 - EXIT - 10]) scene.add(new THREE.Mesh(ribbonAt(7.9, 15.2, d, d + 0.8, 0.085), lineMat));
    // Entry and exit boards and orange bollards on the gore between track and lane
    const board = (text, d) => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 128;
      const g = c.getContext("2d"); g.fillStyle = "#1a1d24"; g.fillRect(0, 0, 256, 128);
      g.fillStyle = "#ffffff"; g.font = "900 52px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(text, 128, 56);
      g.fillStyle = "#ffcc00"; g.fillRect(0, 108, 256, 20);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      const q = road.posAt(d, pitSide * 17.5);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.6), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, side: THREE.DoubleSide }));
      m.position.set(q.x, q.y + 2.6, q.z); m.rotation.y = q.heading + Math.PI; scene.add(m);
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.2, 8), new THREE.MeshStandardMaterial({ color: "#888", metalness: 0.6, roughness: 0.4 }));
      pole.position.set(q.x, q.y + 1.1, q.z); scene.add(pole);
    };
    board("PIT IN", along0 - 20);
    board("PIT OUT", along1 - EXIT + 20);
    const bollardMat = new THREE.MeshStandardMaterial({ color: "#ff7a1a", roughness: 0.5 });
    const bollards = [];
    for (let d = along0 + 20; d < along0 + ENTRY + 30; d += 6) {
      const q = road.posAt(d, pitSide * (laneInner(d) - 0.35));
      bollards.push(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 8).translate(q.x, q.y + 0.4, q.z));
    }
    for (let d = along1 - EXIT - 30; d < along1 - 20; d += 6) {
      const q = road.posAt(d, pitSide * (laneInner(d) - 0.35));
      bollards.push(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 8).translate(q.x, q.y + 0.4, q.z));
    }
    if (bollards.length) { const bm = new THREE.Mesh(THREE.mergeGeometries(bollards), bollardMat); bm.castShadow = true; scene.add(bm); }
    scene.add(new THREE.Mesh(ribbonAt(12.9, 13.05, -120, 120, 0.08), lineMat));
    // Pit wall: a low concrete wall with a fence on top, open at the entry and exit
    const wallMat = new THREE.MeshStandardMaterial({ color: "#d9dce2", roughness: 0.8 });
    const wallParts = [];
    for (let d = -140; d < 130; d += 4) {
      const q = road.posAt(d + 2, pitSide * 7.6);
      const g = new THREE.BoxGeometry(0.45, 1.05, 4.05).rotateY(q.heading); g.translate(q.x, q.y + 0.55, q.z);
      wallParts.push(g);
    }
    pitWallSpan = [-140, 130];
    const pitWall = new THREE.Mesh(THREE.mergeGeometries(wallParts), wallMat);
    pitWall.castShadow = true; pitWall.receiveShadow = true; scene.add(pitWall);
    // Team garages: one box per team, in team colours, then hospitality glass above
    const teams = [...new Set(order.map((c) => race.drivers?.[c]?.team).filter(Boolean))];
    const per = 16; const first = -(teams.length * per) / 2 + 20;
    const garageTex = (team, color) => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 192;
      const g = c.getContext("2d");
      g.fillStyle = "#e9ebef"; g.fillRect(0, 0, 256, 192);
      g.fillStyle = "#2b3d55"; g.fillRect(0, 0, 256, 56); // glass level
      for (let x = 0; x < 256; x += 32) { g.fillStyle = "rgba(255,255,255,.12)"; g.fillRect(x + 2, 4, 28, 48); }
      g.fillStyle = color; g.fillRect(0, 60, 256, 22);
      g.fillStyle = "#fff"; g.font = "800 15px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      g.fillText(team.toUpperCase().slice(0, 26), 128, 71);
      // The open garage: lit interior, a back wall in team colour, tool racks
      g.fillStyle = "#1a1d24"; g.fillRect(14, 88, 228, 104);
      const grd = g.createLinearGradient(0, 88, 0, 192); grd.addColorStop(0, "#3a404c"); grd.addColorStop(1, "#16181e");
      g.fillStyle = grd; g.fillRect(20, 92, 216, 100);
      g.fillStyle = color; g.globalAlpha = 0.55; g.fillRect(20, 92, 216, 30); g.globalAlpha = 1;
      for (let x = 30; x < 230; x += 40) { g.fillStyle = "#555c68"; g.fillRect(x, 128, 26, 40); g.fillStyle = "#c8ccd4"; g.fillRect(x + 3, 132, 20, 3); }
      g.fillStyle = "#f5f6f8"; g.fillRect(20, 92, 216, 3);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return t;
    };
    teams.forEach((team, i) => { garageAlong[team] = first + i * per; });
    const roofMat = new THREE.MeshStandardMaterial({ color: "#c9ced8", roughness: 0.6, metalness: 0.2 });
    // The garage block's ends: dark glass above, grey cladding panels below (not plain white)
    const sideMat = themeFor ? new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.35, map: (() => {
      const c = document.createElement("canvas"); c.width = 256; c.height = 192; const g = c.getContext("2d");
      g.fillStyle = "#8d949f"; g.fillRect(0, 0, 256, 192);
      for (let x = 0; x < 256; x += 32) { g.fillStyle = "#7d848f"; g.fillRect(x, 60, 2, 132); }
      for (let y = 92; y < 192; y += 34) { g.fillStyle = "#7d848f"; g.fillRect(0, y, 256, 2); }
      g.fillStyle = "#223247"; g.fillRect(0, 0, 256, 56);
      for (let x = 0; x < 256; x += 32) { g.fillStyle = "rgba(255,255,255,.14)"; g.fillRect(x + 2, 4, 28, 48); }
      g.fillStyle = "#5b6270"; g.fillRect(0, 56, 256, 4);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
    })() }) : roofMat;
    teams.forEach((team, i) => {
      const code = order.find((c) => race.drivers?.[c]?.team === team);
      const color = livery(team, race.drivers?.[code]?.color || "#888").base;
      const d = first + i * per;
      const q = road.posAt(d, pitSide * 20.5);
      const front = new THREE.MeshStandardMaterial({ map: garageTex(team, color), roughness: 0.55 });
      const box = new THREE.Mesh(new THREE.BoxGeometry(per - 0.4, 9, 10), [sideMat, sideMat, roofMat, roofMat, front, front]);
      box.position.set(q.x, q.y + 4.5, q.z);
      box.rotation.y = q.heading + (pitSide > 0 ? Math.PI / 2 : -Math.PI / 2);
      box.castShadow = true; box.receiveShadow = true;
      scene.add(box);
    });
  }

  // Pit crews: people in team colours who run out and change the tyres
  // while a car is stopped at its garage.
  const crewPool = [];
  const crewMats = new Map();
  const crewMat = (color) => {
    if (!crewMats.has(color)) crewMats.set(color, new THREE.MeshStandardMaterial({ color, roughness: 0.7 }));
    return crewMats.get(color);
  };
  const darkSuit = new THREE.MeshStandardMaterial({ color: "#1b1d22", roughness: 0.8 });
  const helmetMat = new THREE.MeshStandardMaterial({ color: "#f2f2f2", roughness: 0.3, metalness: 0.1 });
  const toolMat = new THREE.MeshStandardMaterial({ color: "#2a2d33", metalness: 0.6, roughness: 0.35 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: "#141414", roughness: 0.85 });
  const visorMat = new THREE.MeshStandardMaterial({ color: "#101418", roughness: 0.15, metalness: 0.6 });
  // Shared shapes: one set of geometry for every crew member
  const shapes = {
    leg: new THREE.CapsuleGeometry(0.075, 0.62, 4, 8).translate(0, 0.38, 0),
    torso: new THREE.CapsuleGeometry(0.17, 0.36, 4, 10).translate(0, 0.3, 0),
    arm: new THREE.CapsuleGeometry(0.055, 0.42, 4, 8).translate(0, -0.24, 0),
    head: new THREE.SphereGeometry(0.135, 14, 10),
    visor: new THREE.SphereGeometry(0.138, 14, 6, -0.9, 1.8, 1.25, 0.55),
  };
  const person = (mat) => {
    const p = new THREE.Group();
    const legs = new THREE.Group();
    for (const x of [-0.1, 0.1]) { const l = new THREE.Mesh(shapes.leg, darkSuit); l.position.x = x; legs.add(l); }
    const torso = new THREE.Group(); torso.position.y = 0.8;
    const body = new THREE.Mesh(shapes.torso, mat); body.userData.paint = true; torso.add(body);
    const head = new THREE.Mesh(shapes.head, helmetMat); head.position.y = 0.78; torso.add(head);
    const visor = new THREE.Mesh(shapes.visor, visorMat); visor.position.y = 0.78; torso.add(visor);
    // Arms reach forward to the wheel
    for (const x of [-0.22, 0.22]) { const arm = new THREE.Mesh(shapes.arm, mat); arm.userData.paint = true; arm.position.set(x, 0.58, 0.02); arm.rotation.x = -1.1; torso.add(arm); }
    p.add(legs, torso);
    p.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    p.userData = { torso, legs };
    return p;
  };
  // A real stop has about twenty people; six read better on screen and cost far less to draw:
  // a wheel-gun operator at each corner and a jack at each end.
  const makeCrew = () => {
    const g = new THREE.Group(); g.visible = false;
    const members = [];
    const add = (x, z, face, role) => {
      const p = person(darkSuit); p.position.set(x, 0, z); p.rotation.y = face; g.add(p);
      members.push({ p, role, x, z });
      if (role === "gun") { const gun = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.42, 8).rotateX(Math.PI / 2), toolMat); gun.position.set(0, 0.32, 0.42); p.userData.torso.add(gun); }
      return p;
    };
    for (const [wx, wz] of [[0.86, 1.78], [-0.86, 1.78], [0.84, -1.6], [-0.84, -1.6]]) {
      const side = Math.sign(wx);
      add(wx + side * 0.8, wz, -side * Math.PI / 2, "gun");
    }
    add(0, 3.6, Math.PI, "jack"); add(0, -3.2, 0, "jack");
    g.userData.members = members;
    scene.add(g);
    return g;
  };
  /** Show crews at the cars that are stopped: [{ model, color, t (seconds into the stop) }]. */
  const updateCrews = (stops, time) => {
    while (crewPool.length < stops.length) crewPool.push(makeCrew());
    crewPool.forEach((g, i) => {
      const s = stops[i];
      g.visible = !!s;
      if (!s) return;
      g.position.copy(s.model.position); g.position.y -= 0.08;
      g.rotation.y = s.model.rotation.y;
      const mat = crewMat(s.color);
      g.userData.members.forEach((m, k) => {
        const torso = m.p.userData.torso;
        if (m.p.userData.mat !== mat) { m.p.userData.mat = mat; torso.children.forEach((c) => { if (c.userData.paint) c.material = mat; }); }
        // Run in from a step away during the first moment, then work
        const arrive = Math.min(1, s.t / 0.35);
        const out = Math.sign(m.x || 1) * (1 - arrive) * 1.5;
        m.p.position.x = m.x + out;
        const crouch = m.role === "gun" || m.role === "jack" ? 0.35 : 0.1;
        m.p.userData.legs.scale.y = 1 - crouch;
        torso.position.y = 0.8 * (1 - crouch) + Math.sin(time * 22 + k) * 0.02;
        torso.rotation.x = crouch * 0.9;
      });
    });
  };

  // Start-light gantry just ahead of the grid: five pods of red lights facing the cars
  const start = road.posAt(4);
  const old = trackGroup.userData.gantry || [];
  if (old.length && Math.hypot(old[3].position.x - start.x, old[3].position.z - start.z) < 60) old.forEach((m) => trackGroup.remove(m));
  const gantry = new THREE.Group();
  gantry.position.set(start.x, start.y, start.z);
  gantry.rotation.y = start.heading;
  const steel = new THREE.MeshStandardMaterial({ color: "#9aa3b2", metalness: 0.7, roughness: 0.35 });
  for (const side of [-1, 1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.25, 7.4, 12), steel);
    post.position.set(side * 9.8, 3.7, 0);
    gantry.add(post);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(20, 0.5, 0.5), steel);
  beam.position.y = 7.2; gantry.add(beam);
  const housing = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.5, 0.45), new THREE.MeshStandardMaterial({ color: "#111318", roughness: 0.4 }));
  housing.position.set(0, 6.3, -0.1); gantry.add(housing);
  const lightOff = new THREE.MeshStandardMaterial({ color: "#2a0a0a", roughness: 0.3 });
  const lightOn = new THREE.MeshStandardMaterial({ color: "#ff2020", emissive: "#ff1010", emissiveIntensity: 3, roughness: 0.3 });
  const pods = [];
  for (let k = 0; k < 5; k += 1) {
    const pod = [];
    for (const dy of [0.32, -0.32]) {
      const bulb = new THREE.Mesh(new THREE.CircleGeometry(0.26, 18), lightOff);
      bulb.position.set(-2.2 + k * 1.1, 6.3 + dy, -0.34);
      bulb.rotation.y = Math.PI; // face the grid
      gantry.add(bulb); pod.push(bulb);
    }
    pods.push(pod);
  }
  scene.add(gantry);
  const hudLights = [...target.querySelectorAll("#lights i")];
  const setLights = (count) => {
    pods.forEach((pod, k) => pod.forEach((b) => { b.material = k < count ? lightOn : lightOff; }));
    hudLights.forEach((el, k) => el.classList.toggle("on", k < count));
  };
  await progressTo(85, `Bringing ${Math.min(order.length, settings.cars)} cars to the grid`);

  // ------------------------------------------------------------ race state
  let player; let rivals = []; let carObjects = [];
  let remotes = []; // the other people in an online race
  const others = () => (remotes.length ? [...rivals, ...remotes] : rivals);
  let raceId = 0; let goTime = 0; // online: which race this is, and lights out on the host's clock (ms)
  let lastSnap = null; let sendIn = 0; let waiting = null;
  let comeBack = null; // the online room to go back to after finishing a race alone
  let borrowed = false; // racing by the host's settings: put your own back afterwards
  let phase = "ready"; // ready (menu), wait (online: others are loading), intro (flyover), lights, run, done
  let introT = 0; let throttleLevel = 0; let lastLap = null;
  let flyingFrom = null; // quali: race time when the flying lap started
  const ghostKey = () => `ghost-${season}-${round}-${settings.ghost}`;
  let lightsT = 0; let goAt = 0; let raceT = 0;
  let lapStartT = 0; let bestLap = null; const lapTimes = [];
  let lastMsg = 0; let finishOrder = [];
  const input = { throttle: false, brake: false, steer: 0 };
  const steerKeys = { left: false, right: false };
  let steerValue = 0;
  // DRS: zones on the long straights. In the race it opens from lap 2 if you are
  // within a second of the car ahead where the zone starts; in qualifying always.
  const zones = drsZones(road);
  let drsZone = null; let drsEligible = false; let drsOpen = false; let drsWanted = false; let tow = 0;
  // 2026 rules: no DRS. Every car runs low-drag "straight mode" wings on the straights each lap,
  // and the battery is the weapon: harvest under braking, deploy with Boost. Within a second of
  // the car ahead at the start of a straight you get Overtake mode: extra energy and a stronger boost.
  const era26 = season >= 2026;
  let battery = 1; let boostOn = false; let overtake = false; let straightMode = false;
  const audio = createRaceAudio();
  let tiltSteer = null; let pad = null; let padPrev = {};
  let lightsShown = 0;
  // Tyres, pit stops and weather
  const realLaps = race.strategy?.laps || Math.max(0, ...Object.values(race.sessions?.race?.laps || {}).map((d) => Math.max(0, ...(d.lap || [0]))));
  const realWet = realLaps ? realWetness(race, realLaps) : [];
  const wasWet = realWet.some((w) => w > 0.15);
  let wet = null; let wetNow = 0; let nextTyre = "HARD"; let boxCalled = false;
  // Distance from the line, negative before it: where each car stops at its garage
  const signedAlong = (along) => (along > road.length / 2 ? along - road.length : along);
  const stopAt = (code) => garageAlong[race.drivers?.[code]?.team] ?? 10;
  const PIT_IN = 300; const PIT_OUT = 220; const PIT_SPEED = 22.2; const PIT_LANE = pitSide * 11.0; const RIVAL_PIT_LANE = pitSide * 11.4;
  const buildWeather = () => {
    if (settings.weather === "real") return stretchWetness(realWet.length ? realWet : [0, 0, 0], settings.laps);
    if (settings.weather === "showers") return randomWetness(settings.laps);
    return null;
  };
  const CAMS = ["chase", "cockpit", "tv", "high"];
  let camMode = "chase";

  const els = {
    lapno: target.querySelector("#lapno"), laptime: target.querySelector("#laptime"), bestlap: target.querySelector("#bestlap"),
    tower: target.querySelector("#tower"), msg: target.querySelector("#msg"), overlay: target.querySelector("#overlay"),
    lastlap: target.querySelector("#lastlap"), delta: target.querySelector("#delta"), banner: target.querySelector("#banner"), skip: target.querySelector("#skip"),
    gauge: target.querySelector("#gauge"), map: target.querySelector("#map"),
    tyrename: target.querySelector("#tyrename"), tyrewear: target.querySelector("#tyrewear"), wxline: target.querySelector("#wxline"),
    nexttyre: target.querySelector("#nexttyre"), boxbtn: target.querySelector("#boxbtn"), rainfx: target.querySelector("#rainfx"),
    drs: target.querySelector("#drs"), tow: target.querySelector("#tow"), drsbtn: target.querySelector("#drsbtn"),
    xmode: target.querySelector("#xmode"), energy: target.querySelector("#energy"), energybar: target.querySelector("#energybar"), energypct: target.querySelector("#energypct"),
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
  /** Put the cars on the grid. `plan` is an online race: { grid, wet, players }. */
  const setup = (plan = null) => {
    if (!net && borrowed) { const mine = cleanRules(stored()); for (const k of RACE_RULES) settings[k] = mine[k]; borrowed = false; }
    disposeCars();
    clearTimeout(waiting);
    const field = plan ? plan.grid.filter((g) => g.code).map((g) => g.code)
      : quali ? [settings.ghost] : order.filter((c) => c !== settings.team).slice(0, Math.max(1, settings.cars - 1));
    const slots = plan ? plan.grid.length : field.length + 1;
    const playerSlot = plan ? plan.grid.findIndex((g) => g.id === net.id)
      : quali ? 1 : settings.grid === "pole" ? 0 : settings.grid === "middle" ? Math.floor(slots / 2) : slots - 1;
    const slotOf = (i) => (plan ? plan.grid.findIndex((g) => g.code === field[i]) : i >= playerSlot ? i + 1 : i);
    // In qualifying you start from the pit exit side, 350 m before the line.
    const slotAlong = (k) => (quali ? -350 : slotCentre(k));
    const slotLane = (k) => (quali ? 0 : k % 2 === 0 ? GRID_LANE : -GRID_LANE);
    const laneOf = (k) => (k % 2 === 0 ? GRID_LANE : -GRID_LANE);
    // Player
    const pCar = newCar(road, slotAlong(playerSlot), slotLane(playerSlot), 0);
    const pModel = carFor(settings.team, "#e10600", { number: race.drivers?.[settings.team]?.number }, true);
    pModel.add(contactShadow());
    scene.add(pModel); carObjects.push(pModel);
    wet = plan ? plan.wet : quali ? null : buildWeather(); wetNow = wet ? wet[1] : 0;
    const startTyre = !isSlick(settings.tyre) || !wet || wet[1] < 0.18 ? settings.tyre : bestTyre(wet[1], "MEDIUM");
    player = { code: "YOU", car: pCar, model: pModel, finished: null, tyre: { compound: startTyre, wear: 0 }, stops: 0, pit: null, used: [startTyre] };
    nextTyre = startTyre === "HARD" ? "MEDIUM" : "HARD"; boxCalled = false;
    // Rivals in grid order (fastest first), skipping the player's slot
    const pace = PACE[settings.level];
    rivals = field.map((code, i) => {
      const k = slotOf(i);
      const lap = laps[code];
      const L = lap.d[lap.d.length - 1];
      const model = carFor(code, "#e8e8e8", { number: race.drivers?.[code]?.number, lod: "high" }, false);
      if (quali) {
        // The ghost: see-through, casts no shadow
        model.traverse((m) => {
          if (!m.isMesh) return;
          m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.4; m.material.depthWrite = false; m.castShadow = false;
        });
      } else model.add(contactShadow());
      const tag = labelSprite(quali ? `${code} GHOST` : code, race.drivers?.[code]?.color || "#fff");
      // A small name board over the car, sized in metres so it shrinks with distance
      tag.material.sizeAttenuation = true; tag.material.depthTest = true;
      tag.scale.set(1.4, 0.52, 1); tag.position.y = 1.75;
      model.add(tag);
      scene.add(model); carObjects.push(model);
      // Start position: the same distance behind the line as the grid slot
      const startD = slotAlong(k) * (L / road.length);
      return { code, lap, L, d: startD, hint: -1, off: 0, tag, home: [-1.2, 1.2][k % 2], v: 0, lane: laneOf(k), laneTarget: laneOf(k), pace: pace * (0.985 + Math.random() * 0.02), react: 0.15 + Math.random() * 0.35, model, finished: null, laps: 0, lapStart: 0, best: null,
        tyre: { compound: wet && wet[1] > 0.18 ? bestTyre(wet[1]) : (i < 10 ? (Math.random() < 0.6 ? "MEDIUM" : "SOFT") : (Math.random() < 0.5 ? "HARD" : "MEDIUM")), wear: 0 }, stops: 0, pit: null, used: [], defendT: 0, pitPlan: null, pitAt: 0.8 + Math.random() * 0.25, wearMul: 0.9 + Math.random() * 0.2, gamble: Math.random() * 0.06 };
    });
    rivals.forEach((r) => r.used.push(r.tyre.compound));
    // The other players, each in the car they picked
    remotes = (plan?.players || []).filter((p) => p.id !== net.id).map((p) => {
      const k = plan.grid.findIndex((g) => g.id === p.id);
      const team = laps[p.team] ? p.team : order[0];
      const car = newCar(road, slotAlong(k), slotLane(k), 0);
      car.progress = progress(car, road);
      const model = carFor(team, "#e8e8e8", { number: race.drivers?.[team]?.number, lod: "high" }, false);
      model.add(contactShadow());
      const tag = labelSprite(p.name.length > 6 ? `${p.name.slice(0, 5)}…` : p.name, "#ffd400");
      tag.material.sizeAttenuation = true; tag.material.depthTest = true;
      tag.scale.set(1.9, 0.71, 1); tag.position.y = 1.95;
      model.add(tag);
      scene.add(model); carObjects.push(model);
      return { id: p.id, human: true, name: p.name, code: team, car, v: 0, lane: slotLane(k), hint: car.hint, model, tag, snap: null, tyre: { compound: "MEDIUM", wear: 0 }, pit: null, finished: null, best: null, used: [] };
    });
    lastSnap = null; sendIn = 0;
    if (quali) { rivals[0].d = 0; rivals[0].ghostT = laps[settings.ghost].t.map((t) => t - laps[settings.ghost].t[0]); }
    phase = "ready"; raceT = 0; finishOrder = []; lapTimes.length = 0; bestLap = null; lastLap = null; flyingFrom = null;
    drsZone = null; drsEligible = false; drsOpen = false; drsWanted = false; tow = 0; lightsShown = 0;
    battery = 1; boostOn = false; overtake = false; straightMode = false;
    player.startPos = playerSlot + 1;
    audio?.idle();
    els.bestlap.textContent = quali && best(ghostKey()) ? lapTime(best(ghostKey()).value) : "–"; els.lastlap.textContent = "–";
    target.querySelector("#lapno").textContent = quali ? "OUT" : `1/${settings.laps}`;
    setLights(0);
    drawMapBase();
    placeAll(0);
    if (plan) {
      phase = "wait";
      els.overlay.classList.remove("show"); stage.classList.remove("menu-open");
    } else showMenu(net ? "lobby" : "main");
  };
  const restart = () => setup();

  const rivalProgress = (r) => (r.d / r.L) * road.length;
  const playerProgress = () => progress(player.car, road);

  const summary = () => (quali
    ? `Ghost: ${name(settings.ghost)}, ${lapTime(laps[settings.ghost].lap_time)} · aids ${settings.assist ? "on" : "off"}`
    : `${settings.laps} lap${settings.laps > 1 ? "s" : ""} · ${net ? (settings.onlineCars ? `${settings.onlineCars} cars` : "just the players") : `${settings.cars} cars`} · ${settings.level} rivals · ${{ dry: "dry", real: wasWet ? "real weather (rain)" : "real weather (dry)", showers: "showers" }[settings.weather]} · tyre wear ${["off", "normal", "fast"][settings.wear]} · aids ${settings.assist ? "on" : "off"}`);
  const option = (id, label, values, current) => `<label>${label}<select id="${id}">${values.map(([v, t]) => `<option value="${v}" ${String(v) === String(current) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  let notice = ""; let menuView = "main";
  const teamName = (c) => `${race.drivers?.[c]?.team || c} (${c})`;
  const roomLeft = () => { const t = Math.max(0, Math.round((net.until - Date.now()) / 1000)); return `${Math.floor(t / 60)}:${pad2(t % 60)}`; };
  const roomClock = () => `<p class="d-room">Room open for <b id="n-left">${roomLeft()}</b></p>`;
  const lobbyHtml = () => {
    if (net.status !== "open") {
      return `
        <div class="d-menu-card">
          <div class="d-menu-tag">Race friends online</div>
          <h2>${net.isHost ? "Opening your race" : `Looking for race ${esc(net.code)}`}</h2>
          <p class="d-menu-sub">${net.isHost ? "This takes a few seconds." : esc(net.detail || "The host needs to have the race open on their screen.")}</p>
          ${net.isHost ? "" : `<p class="d-menu-sub">You'll join by yourself as soon as the host is there.</p>${roomClock()}`}
          <button class="d-menu-link" id="n-leave">Cancel</button>
        </div>`;
    }
    const present = net.players.filter((p) => !p.away);
    const loading = present.filter((p) => p.at !== net.track);
    const away = net.players.filter((p) => p.away);
    const taken = new Set(net.players.filter((p) => p.id !== net.id).map((p) => p.team));
    const waitFor = present.length < 2 ? (away.length ? `Waiting for ${esc(away.map((p) => p.name).join(", "))} to come back` : "Waiting for a friend to join") : loading.length ? `Waiting for ${esc(loading.map((p) => p.name).join(", "))} to load` : "";
    return `
      <div class="d-menu-card">
        <div class="d-menu-tag">${esc(race.name)}</div>
        <div class="d-code"><span>Race code<b>${esc(net.code)}</b></span><button class="d-menu-btn" id="n-share">${navigator.share && mobile ? "Send link" : "Copy link"}</button></div>
        ${net.isHost && net.players.length < 2 ? '<p class="d-net-tip">Send the link, then come back here. Your friend waits in line and joins when this page is on your screen.</p>' : ""}
        <ul class="d-players">${net.players.map((p) => `<li><i class="d-dot" style="background:${race.drivers?.[p.team]?.color || "#888"}"></i><b>${esc(p.name)}</b><small>${p.id === net.id ? "you" : p.away ? "away, place kept" : p.at === net.track ? "ready" : "loading"}</small></li>`).join("")}</ul>
        ${roomClock()}
        <div class="d-settings">${option("n-team", "Your car", order.filter((c) => !taken.has(c)).map((c) => [c, teamName(c)]), net.me().team)}</div>
        <p class="d-menu-sub">${esc(summary())}</p>
        ${net.isHost ? `
        <button class="d-menu-btn primary" id="n-go" ${waitFor ? "disabled" : ""}>${waitFor || "Start the race"}</button>
        <div class="d-two"><button class="d-menu-btn" data-view="circuits">Circuit</button><button class="d-menu-btn" data-view="settings">Settings</button></div>`
      : '<button class="d-menu-btn primary" disabled>Waiting for the host to start</button><button class="d-menu-btn" data-view="settings">Settings</button>'}
        <button class="d-menu-link" id="n-leave">Leave</button>
      </div>`;
  };
  const showMenu = (view) => {
    if (view !== "racemenu") phase = "ready";
    menuView = view;
    stage.classList.add("menu-open");
    const b = best(quali ? ghostKey() : `drive-${season}-${round}`);
    let html = "";
    if (view === "online") {
      const code = cleanCode(ghostArg);
      html = `
        <div class="d-menu-card">
          <div class="d-menu-tag">Race friends online</div>
          ${notice ? `<p class="d-net-error">${esc(notice)}</p>` : ""}
          <div class="d-settings"><label>Your name<input id="n-name" maxlength="12" autocomplete="off" placeholder="Name" value="${esc(settings.name)}"></label></div>
          <div class="d-settings"><label>Race code<input id="n-code" class="d-code-in" maxlength="200" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ABC234" value="${esc(code)}"></label></div>
          <button class="d-menu-btn ${code ? "primary" : ""}" id="n-join">Join a race</button>
          <button class="d-menu-btn ${code ? "" : "primary"}" id="n-host">Create a new race</button>
          <p class="d-menu-hint">Up to ${MAX_PLAYERS} players. Your devices connect straight to each other, so players can see each other's internet address. Race people you know.</p>
          <button class="d-menu-link" data-view="main">← Back</button>
        </div>`;
      notice = "";
    } else if (view === "lobby" && net) {
      html = lobbyHtml();
    } else if (view === "racemenu") {
      html = `
        <div class="d-menu-card">
          <div class="d-menu-tag">Online race</div>
          <p class="d-menu-sub">The race keeps going while this is open.</p>
          <button class="d-menu-btn primary" id="n-resume">Back to the race</button>
          ${net?.isHost ? '<button class="d-menu-btn" id="n-end">End the race for everyone</button>' : ""}
          <button class="d-menu-link" id="n-leave">Leave the race</button>
        </div>`;
    } else if (view === "circuits") {
      html = `
        <div class="d-menu-card wide">
          <div class="d-menu-tag">Choose a circuit</div>
          <div class="d-circuits">${races.slice().reverse().map((r) => `<button class="d-circuit ${r.season === season && r.round === round ? "on" : ""}" data-go="${r.season}/${r.round}"><small>${r.season} · R${r.round}</small>${esc(r.name.replace(" Grand Prix", ""))}</button>`).join("")}</div>
          <button class="d-menu-link" data-view="main">← Back</button>
        </div>`;
    } else if (view === "settings") {
      html = `
        <div class="d-menu-card">
          <div class="d-menu-tag">Settings</div>
          <div class="d-settings">
            ${quali ? option("s-ghost", "Ghost", order.map((c, i) => [c, `P${i + 1} ${c} · ${lapTime(laps[c].lap_time)}`]), settings.ghost) : `
            ${net ? "" : option("s-team", "Your team", order.map((c) => [c, teamName(c)]), settings.team)}
            ${option("s-tyre", "Start tyre", ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"].map((c) => [c, COMPOUNDS[c].name]), settings.tyre)}
            ${net && !net.isHost ? "" : `${option("s-laps", "Laps", [1, 3, 5, 10, 15, 20].map((n) => [n, String(n)]), settings.laps)}
            ${option("s-weather", "Weather", [["dry", "Dry"], ["real", wasWet ? "Real weather (it rained)" : "Real weather (it was dry)"], ["showers", "Random showers"]], settings.weather)}
            ${option("s-wear", "Tyre wear", [["0", "Off"], ["1", "Normal"], ["2", "Fast (more pit stops)"]], String(settings.wear))}
            ${option("s-level", "Rivals", Object.keys(PACE).map((k) => [k, k[0].toUpperCase() + k.slice(1)]), settings.level)}
            ${option("s-grid", "Start", [["back", "From the back"], ["middle", "Mid-field"], ["pole", "Pole position"]], settings.grid)}
            ${option("s-cars", "Cars", [...(net ? [[0, "Just the players"]] : []), ...[6, 10, 20].map((n) => [n, String(n)])], net ? settings.onlineCars : settings.cars)}`}`}
            ${option("s-assist", "Driving aids", [["1", season >= 2026 ? "On (brakes for corners, uses Boost)" : "On (brakes for corners, opens DRS)"], ["0", "Off"]], settings.assist ? "1" : "0")}
            ${mobile ? option("s-steer", "Steering", [["buttons", "Arrow buttons"], ["tilt", "Tilt the phone"]], settings.steering) : option("s-gfx", "Graphics", [["ultra", "Ultra (3D grass, shading, glow)"], ["high", "High (faster)"]], settings.gfx || "high")}
            ${!mobile && theme ? option("s-era", "Car models", [["2026", "2026 cars"], ["2010", "2010 cars (classic)"]], settings.era || "2026") : ""}
          </div>
          <button class="d-menu-btn primary" data-view="apply">Save</button>
          <button class="d-menu-link" data-view="main">← Back</button>
        </div>`;
    } else {
      html = `
        <div class="d-menu-card">
          <div class="d-menu-tag">${quali ? "Qualifying" : "Ready to race?"}</div>
          <h2>${esc(race.name)}</h2>
          <p class="d-menu-sub">${esc(summary())}</p>
          ${b ? `<p class="d-menu-sub">Your best here: ${esc(b.label)}</p>` : ""}
          <button class="d-menu-btn primary" id="startbtn">${quali ? "Start your lap" : "Start the race"}</button>
          ${quali ? "" : '<button class="d-menu-btn" data-view="online">Race friends online</button>'}
          <button class="d-menu-btn" data-view="circuits">Choose a circuit</button>
          <button class="d-menu-btn" data-view="settings">Settings</button>
          <p class="d-menu-hint">${mobile ? "Turn your phone sideways and tap ⛶ for full screen." : (quali ? `↑ gas · ↓ brake · ← → steer · E ${season >= 2026 ? "boost" : "DRS"} · Enter to start` : `↑ gas · ↓ brake (hold to reverse) · ← → steer · E ${season >= 2026 ? "boost" : "DRS"} · P box · T pick tyre · Enter to start`)}</p>
        </div>`;
    }
    els.overlay.innerHTML = html;
    els.overlay.classList.add("show");
    onlineButtons(html);
    els.overlay.querySelector("#startbtn")?.addEventListener("click", startIntro);
    els.overlay.querySelectorAll("[data-go]").forEach((btn) => btn.addEventListener("click", () => {
      if (net && btn.dataset.go === `${season}/${round}`) { showMenu("lobby"); return; }
      if (net) net.setRace({ track: btn.dataset.go });
      location.hash = `${route}${btn.dataset.go}`;
    }));
    els.overlay.querySelectorAll("[data-view]").forEach((btn) => btn.addEventListener("click", async () => {
      if (btn.dataset.view === "apply") {
        const v = (id) => els.overlay.querySelector(`#${id}`).value;
        if (net) {
          Object.assign(settings, { tyre: v("s-tyre"), assist: v("s-assist") === "1" });
          if (net.isHost) Object.assign(settings, { laps: Number(v("s-laps")), level: v("s-level"), grid: v("s-grid"), onlineCars: Number(v("s-cars")), weather: v("s-weather"), wear: Number(v("s-wear")) });
        } else if (quali) Object.assign(settings, { ghost: v("s-ghost"), team: v("s-ghost"), assist: v("s-assist") === "1" });
        else Object.assign(settings, { team: v("s-team"), laps: Number(v("s-laps")), level: v("s-level"), grid: v("s-grid"), cars: Number(v("s-cars")), assist: v("s-assist") === "1", weather: v("s-weather"), tyre: v("s-tyre"), wear: Number(v("s-wear")) });
        if (mobile) settings.steering = v("s-steer");
        const gfxBefore = settings.gfx;
        if (!mobile) settings.gfx = v("s-gfx");
        if (!mobile && theme) settings.era = v("s-era");
        saveSettings();
        if (settings.era === "2010" && !classicTemplates) {
          btn.disabled = true; btn.textContent = "Loading the 2010 cars…";
          classicTemplates = await loadClassicCars();
          btn.disabled = false;
        }
        // The graphics level shapes how the scene is built, so rebuild the page for it
        if (!mobile && theme && settings.gfx !== gfxBefore) { location.reload(); return; }
        // The 2026 liveries are only built when a race starts on 2026 cars
        if (theme && settings.era !== "2010" && !painted.size && teamsOf(race).some((t) => !hasOwnTexture(t))) { location.reload(); return; }
        if (net?.isHost) net.setRace({ rules: settings });
        setup(); return;
      }
      showMenu(net && btn.dataset.view === "main" ? "lobby" : btn.dataset.view);
    }));
  };
  const startIntro = () => {
    audio?.unlock();
    if (settings.steering === "tilt" && mobile) enableTilt();
    stage.classList.toggle("tilt", settings.steering === "tilt" && mobile);
    els.overlay.classList.remove("show");
    stage.classList.remove("menu-open");
    phase = "intro"; introT = 0;
    els.banner.classList.add("show"); els.skip.classList.add("show");
  };
  const startLights = () => {
    phase = "lights"; lightsT = 0; goAt = 5 + 0.4 + Math.random() * 1.4;
    target.querySelector("#lights").classList.add("show");
    els.banner.classList.remove("show"); els.skip.classList.remove("show");
  };
  const skipIntro = () => { if (phase === "intro") startLights(); };
  stage.addEventListener("pointerdown", (e) => { if (!e.target.closest("button, select, .d-menu-card")) skipIntro(); });
  target.querySelector("#t-menu").addEventListener("click", (e) => { e.stopPropagation(); if (net?.racing) showMenu("racemenu"); else if (comeBack) resume(comeBack); else setup(); });

  // ------------------------------------------------------------ online race
  const here = `${season}/${round}`;
  const syncRules = () => { if (net) Object.assign(settings, net.rules); };
  const readied = new Set();
  const attach = () => {
    net.onChange = netChanged; net.onMessage = netMessage;
    if (net.isHost && net.track !== here) net.setRace({ track: here });
    net.update({ team: laps[net.me().team] ? net.me().team : "", at: here });
  };
  const join = (options) => {
    settings.name = els.overlay.querySelector("#n-name").value.trim().slice(0, 12); saveSettings();
    net = openSession({ ...options, name: settings.name || "Driver", team: settings.team, rules: settings, track: here });
    attach();
    showMenu("lobby");
  };
  const resume = (ticket) => {
    comeBack = null;
    net = openSession({ ...ticket, name: settings.name || "Driver", team: settings.team, rules: settings, track: here });
    setup();
    attach();
  };
  const leave = () => { net?.close(); };
  const invite = () => `${location.origin}${location.pathname}${route}${here}/${net.code}`;
  const onlineButtons = () => {
    const on = (id, fn) => els.overlay.querySelector(`#${id}`)?.addEventListener("click", fn);
    on("n-host", () => join({ host: true }));
    on("n-join", () => {
      const code = cleanCode(els.overlay.querySelector("#n-code").value);
      if (!code) { say("Type the 6 letters and numbers of the race code"); return; }
      join({ code });
    });
    on("n-leave", leave);
    on("n-resume", () => { els.overlay.classList.remove("show"); stage.classList.remove("menu-open"); });
    on("n-end", endRace);
    on("n-go", startOnline);
    on("n-share", async () => {
      const url = invite();
      try {
        if (navigator.share && mobile) await navigator.share({ title: "F1IQ race", text: `Race me at ${race.name}. Code ${net.code}`, url });
        else { await navigator.clipboard.writeText(url); say("Link copied. Send it to your friend"); }
      } catch (e) { if (e?.name !== "AbortError") say(`Tell your friend the code: ${net.code}`); }
    });
    els.overlay.querySelector("#n-team")?.addEventListener("change", (e) => { net.update({ team: e.target.value }); });
  };
  const netChanged = () => {
    if (!net) return;
    if (net.status === "closed") { netClosed(net.error); return; }
    syncRules();
    if (net.status === "open" && !net.isHost && net.track && net.track !== here) {
      if (races.some((r) => `${r.season}/${r.round}` === net.track)) location.hash = `${route}${net.track}/${net.code}`;
      return;
    }
    // Your car went to someone else, or isn't in this race: take the next free one
    if (net.status === "open" && !net.me().team) {
      const taken = new Set(net.players.map((p) => p.team));
      net.update({ team: (!taken.has(settings.team) && settings.team) || order.find((c) => !taken.has(c)) });
      return;
    }
    if (phase !== "ready") return;
    if (net.me().team && net.me().team !== settings.team && laps[net.me().team]) { settings.team = net.me().team; setup(); return; }
    if (menuView === "lobby") {
      target.querySelector("#lapno").textContent = `1/${settings.laps}`;
      showMenu("lobby");
    }
  };
  /** The session is over: finish a running race alone, otherwise go back to the menu. */
  const netClosed = (why) => {
    const wasGuest = net && !net.isHost;
    net = null;
    comeBack = why ? savedSession() : null;
    borrowed = wasGuest;
    if (why && (phase === "run" || phase === "lights")) {
      remotes.forEach((r) => scene.remove(r.model)); finishOrder = finishOrder.filter((c) => !c.human); remotes = [];
      if (wasGuest) for (const r of rivals) { r.laps = Math.floor(r.d / r.L); r.lapStart = raceT; r.laneTarget = r.home; r.pit = r.pit ? { state: "out" } : null; }
      say(comeBack ? "Connection lost. You can go back to the room after this race" : "Connection lost. Racing on without your friends");
      return;
    }
    if (phase === "done" && why) { say(why); fillResults(); return; }
    notice = why || "";
    setup();
    if (why) showMenu("online");
  };
  const startOnline = () => {
    const humans = net.players.filter((p) => !p.away).map((p) => ({ ...p })).sort(() => Math.random() - 0.5);
    const plan = { grid: makeGrid(humans, order, net.rules), wet: buildWeather(), players: humans };
    raceId = Math.floor(Math.random() * 1e9);
    net.racing = true; readied.clear();
    net.send({ t: "prepare", n: raceId, grid: plan.grid, wet: plan.wet });
    setup(plan);
    say("Waiting for everyone");
    waiting = setTimeout(giveLights, 20000); // don't wait for ever for a slow phone
    checkReady();
  };
  const checkReady = () => { if (phase === "wait" && net?.isHost && net.players.every((p) => p.away || p.id === net.id || readied.has(p.id))) giveLights(); };
  const giveLights = () => {
    if (phase !== "wait" || !net?.isHost) return;
    clearTimeout(waiting);
    const hold = 5.4 + Math.random() * 1.4;
    const go = net.now() + 1500 + hold * 1000;
    net.send({ t: "lights", n: raceId, go, hold });
    onlineLights(go, hold);
  };
  const onlineLights = (go, hold) => {
    audio?.unlock();
    if (settings.steering === "tilt" && mobile) enableTilt();
    stage.classList.toggle("tilt", settings.steering === "tilt" && mobile);
    phase = "lights"; goTime = go; goAt = hold; lightsT = -1.5; lightsShown = 0;
    target.querySelector("#lights").classList.add("show");
  };
  const backToLobby = () => {
    if (net) net.racing = false;
    target.querySelector("#lights").classList.remove("show");
    setup();
  };
  const endRace = () => { net.send({ t: "end", n: raceId }); backToLobby(); };
  const addFinisher = (c, time) => {
    c.finished = time;
    if (!finishOrder.includes(c)) finishOrder.push(c);
    if (net) finishOrder.sort((a, b) => a.finished - b.finished || String(a.code).localeCompare(b.code)); // news can arrive out of order
  };
  const gotCar = (id, packed) => {
    const r = remotes.find((o) => o.id === id); const snap = unpackCar(packed);
    if (!r || !snap || (r.snap && snap.t <= r.snap.t)) return;
    r.snap = snap; r.packed = packed;
    r.tyre.compound = snap.tyre; r.pit = snap.pit ? (r.pit?.state === "net" ? r.pit : { state: "net" }) : null; r.used = snap.used; r.best = snap.best;
    if (snap.finished && !r.finished) { addFinisher(r, snap.finished); say(`${r.name} finishes P${finishOrder.indexOf(r) + 1}`); }
  };
  const netMessage = (m, from) => {
    if (m.t === "left") {
      const r = remotes.find((o) => o.id === m.id);
      if (r) {
        say(`${r.name} left the race`);
        // Someone who had already finished keeps their place in the results
        if (!r.finished) { scene.remove(r.model); remotes = remotes.filter((o) => o !== r); }
      }
      if (net?.isHost) setTimeout(checkReady, 0);
      return;
    }
    if (net.isHost) {
      if (m.n !== raceId) return;
      if (m.t === "ready") { readied.add(from); checkReady(); }
      if (m.t === "car") gotCar(from, m.a);
      return;
    }
    if (m.t === "prepare" && Number.isFinite(m.n)) {
      const grid = cleanGrid(m.grid, net.players.map((p) => p.id), order);
      if (!grid || !grid.some((g) => g.id === net.id)) { leave(); return; }
      raceId = m.n; net.racing = true;
      const wetness = Array.isArray(m.wet) && m.wet.length > 1 ? m.wet.slice(0, 40).map((w) => Math.max(0, Math.min(1, Number(w) || 0))) : null;
      setup({ grid, wet: wetness, players: net.players.filter((p) => grid.some((g) => g.id === p.id)) });
      say("Waiting for everyone");
      net.send({ t: "ready", n: raceId });
      return;
    }
    if (m.n !== raceId) return;
    if (m.t === "lights" && phase === "wait" && Number.isFinite(m.go) && Number.isFinite(m.hold)) onlineLights(m.go, Math.max(5, Math.min(8, m.hold)));
    if (m.t === "end") backToLobby();
    if (m.t === "snap" && Number.isFinite(m.at) && (!lastSnap || m.at > lastSnap.at)) {
      const list = Array.isArray(m.rivals) ? m.rivals.map(unpackRival) : [];
      if (list.length !== rivals.length || list.some((r) => !r)) return;
      lastSnap = { at: m.at, rivals: list, wet: Math.max(0, Math.min(1, Number(m.wet) || 0)) };
      for (const [id, packed] of Object.entries(m.cars || {})) if (id !== net.id) gotCar(id, packed);
      rivals.forEach((r, i) => {
        const o = list[i];
        r.tyre.compound = o.tyre; r.tyre.wear = o.wear; r.used = o.used; r.best = o.best; r.pit = o.pit ? (r.pit?.state === "net" ? r.pit : { state: "net" }) : null;
        if (o.finished && !r.finished) addFinisher(r, o.finished);
      });
    }
  };
  /** Send your own car (and as host everyone else's) to the other players. */
  const sendCars = (dt) => {
    sendIn -= dt;
    if (sendIn > 0) return;
    sendIn = Math.max(0, sendIn + SEND_EVERY);
    const mine = packCar(net.now(), player.car, { progress: playerProgress(), tyre: player.tyre.compound, pit: !!player.pit, finished: player.finished, best: bestLap, used: player.used });
    if (!net.isHost) { net.send({ t: "car", n: raceId, a: mine }); return; }
    const cars = { [net.id]: mine };
    for (const r of remotes) if (r.packed) cars[r.id] = r.packed;
    net.send({ t: "snap", n: raceId, at: Math.round(net.now()), wet: Math.round(wetNow * 100) / 100, cars, rivals: rivals.map(packRival) });
  };
  /** Move the cars that are driven somewhere else. */
  const stepOnline = (dt) => {
    const now = net ? net.now() : 0;
    for (const r of remotes) {
      if (!r.snap || !net) continue;
      followCar(r.car, r.snap, now, dt);
      const w = road.locate(r.car.x, r.car.z, r.hint);
      r.hint = w.index; r.car.y = w.y; r.lane = w.offset; r.v = r.car.v; r.car.braking = r.snap.braking;
    }
    if (net && !net.isHost && lastSnap) rivals.forEach((r, i) => followRival(r, lastSnap.rivals[i], lastSnap.at, now, dt));
  };

  let fillResults = () => {};
  const finishRace = () => {
    if (phase !== "run") return; // back in the menu already
    phase = "done";
    audio?.cheer();
    player.best = bestLap;
    const standings = () => {
      const finished = finishOrder.slice();
      const rows = finished.concat([player, ...others()].filter((c) => !c.finished).sort((x, y) => progressOf(y) - progressOf(x)));
      return { rows, winner: finished[0], pos: rows.indexOf(player) + 1, fastest: rows.filter((c) => c.best).sort((x, y) => x.best - y.best)[0] };
    };
    const { rows: atFlag, pos: posAtFlag } = standings();
    const label = `P${posAtFlag} of ${atFlag.length}${bestLap ? `, best lap ${lapTime(bestLap)}` : ""}`;
    submit(`drive-${season}-${round}`, posAtFlag * 1000 + (bestLap || 999), label, true);
    submit("drive-any", -posAtFlag, `P${posAtFlag} at ${race.name.replace(" Grand Prix", "")}`, false);
    const gapOf = (c, winner) => {
      if (c.finished) return c === winner ? lapTime(c.finished) : `+${(c.finished - winner.finished).toFixed(3)}`;
      // Still running: estimate the gap from the distance left at the car's speed
      const left = Math.max(0, settings.laps * road.length - progressOf(c));
      const lead = winner ? winner.finished : raceT;
      const down = Math.floor(left / road.length);
      if (down >= 1 && winner) return `+${down} lap${down > 1 ? "s" : ""}`;
      return `+${(raceT - lead + left / Math.max(c === player ? c.car.v : c.v, 30)).toFixed(1)}`;
    };
    const colorOf = (c) => (c === player ? "#ffd400" : race.drivers?.[c.code]?.color || "#888");
    const headHtml = ({ pos, fastest }) => {
      const gained = (player.startPos || pos) - pos;
      return `
          <div><small>Finished</small><b>P${pos}</b></div>
          <div><small>Started</small><b>P${player.startPos || "–"}</b></div>
          <div><small>Places</small><b class="${gained > 0 ? "good" : gained < 0 ? "bad" : ""}">${gained > 0 ? `+${gained}` : gained}</b></div>
          <div><small>Best lap</small><b class="${fastest === player ? "purple" : ""}">${bestLap ? lapTime(bestLap) : "–"}</b></div>`;
    };
    const tableHtml = ({ rows, winner, fastest }) => `<table class="mini">
          <tr><th>Pos</th><th>Driver</th><th>Time</th><th>Best lap</th><th>Tyres</th></tr>
          ${rows.map((c, i) => `<tr class="${c === player ? "me" : c.human ? "friend" : ""}"><td>${i + 1}</td><td><i class="d-dot" style="background:${colorOf(c)}"></i>${c === player ? "You" : esc(c.human ? c.name : name(c.code))}</td><td>${gapOf(c, winner)}</td><td class="${c === fastest ? "purple" : ""}">${c.best ? lapTime(c.best) : "–"}</td><td>${(c.used || []).map((u) => `<em class="d-cmp" style="--tc:${COMPOUNDS[u].color}">${COMPOUNDS[u].short}</em>`).join("")}</td></tr>`).join("")}
        </table>`;
    const titleOf = (pos) => (pos === 1 ? "You won!" : pos <= 3 && atFlag.length > 3 ? "Podium!" : "Race over");
    const buttons = () => (net && !net.isHost
      ? '<button class="btn primary big" disabled>Waiting for the host</button><button class="d-menu-link" id="n-leave">Leave</button>'
      : `<button class="btn primary big" id="again">${net || comeBack ? "Back to the room" : "Race again"}</button>${net ? "" : '<button class="d-menu-link" id="tomenu">Menu</button>'}`);
    const now = standings();
    els.overlay.innerHTML = `
      <div class="g-card d-results">
        <div class="d-menu-tag">${esc(race.name)} · ${settings.laps} lap${settings.laps > 1 ? "s" : ""}</div>
        <h2>${titleOf(now.pos)}</h2>
        <div class="d-res-head">${headHtml(now)}</div>
        <div class="d-res-table">${tableHtml(now)}</div>
        ${lapTimes.length > 1 ? `<p class="muted">Your laps: ${lapTimes.map((t) => `<span class="${t === bestLap ? "purple" : ""}">${lapTime(t)}</span>`).join(" · ")}</p>` : ""}
        <div class="d-res-buttons"></div>
      </div>`;
    const wireButtons = () => {
      els.overlay.querySelector(".d-res-buttons").innerHTML = buttons();
      els.overlay.querySelector("#again")?.addEventListener("click", () => { if (net) endRace(); else if (comeBack) resume(comeBack); else { restart(); startIntro(); } });
      els.overlay.querySelector("#tomenu")?.addEventListener("click", restart);
      els.overlay.querySelector("#n-leave")?.addEventListener("click", leave);
    };
    wireButtons();
    els.overlay.classList.add("show");
    // Online, your friends may still be racing: keep the table up to date
    fillResults = () => {
      const table = els.overlay.querySelector(".d-res-table");
      if (phase !== "done" || !table) return;
      const s = standings();
      table.innerHTML = tableHtml(s);
      els.overlay.querySelector("h2").textContent = titleOf(s.pos);
      els.overlay.querySelector(".d-res-head").innerHTML = headHtml(s);
      if (!net) wireButtons();
    };
  };
  const progressOf = (c) => (c === player ? playerProgress() : c.human ? c.car.progress : rivalProgress(c));
  const finishQuali = (time) => {
    phase = "done";
    const ghostTime = laps[settings.ghost].lap_time;
    const gap = time - ghostTime;
    const label = `${lapTime(time)} (${gap >= 0 ? "+" : "−"}${Math.abs(gap).toFixed(3)})${settings.assist ? " with aids" : ""}`;
    const isBest = submit(ghostKey(), time, label, true);
    if (!settings.assist) submit("ghost-any", -gap, `${gap >= 0 ? "+" : "−"}${Math.abs(gap).toFixed(3)} at ${race.name.replace(" Grand Prix", "")}`);
    const grid = order.map((c) => laps[c].lap_time).filter((t) => t < time).length + 1;
    lastLap = time; els.lastlap.textContent = lapTime(time);
    if (isBest) els.bestlap.textContent = lapTime(time);
    setTimeout(() => {
      els.overlay.innerHTML = `
        <div class="g-card d-results">
          <h2>${gap < 0 ? "You beat the ghost!" : "Lap complete"}</h2>
          <div class="big-score">${lapTime(time)}</div>
          <p><b class="${gap < 0 ? "good" : "bad"}">${gap >= 0 ? "+" : "−"}${Math.abs(gap).toFixed(3)} s</b> vs ${esc(name(settings.ghost))}</p>
          <p class="muted">That would have put you P${grid} on the real grid.${isBest ? " New best here!" : ""}</p>
          <button class="btn primary big" id="again">Go again</button>
        </div>`;
      els.overlay.classList.add("show");
      els.overlay.querySelector("#again").addEventListener("click", restart);
    }, 1500);
  };

  // ------------------------------------------------------------ controls
  const keys = { ArrowUp: "throttle", KeyW: "throttle", ArrowDown: "brake", KeyS: "brake", Space: "brake", ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right" };
  const toggleDrs = () => {
    if (era26) { boostOn = !boostOn && battery > 0.02; if (boostOn && overtake) say("Overtake mode!"); return; }
    drsWanted = !drsOpen;
  };
  const onKey = (down) => (e) => {
    if (e.target?.tagName === "INPUT") return; // typing a name or race code
    if (down && (e.code === "KeyE" || e.code === "ShiftLeft" || e.code === "ShiftRight") && phase === "run") { e.preventDefault(); toggleDrs(); return; }
    if (down && e.code === "KeyM") { soundBtn.click(); return; }
    if (down && e.code === "KeyP" && !quali) { e.preventDefault(); callBox(); return; }
    if (down && e.code === "KeyT" && !quali) { e.preventDefault(); cycleTyre(); return; }
    if (down && e.code === "Enter" && document.activeElement?.tagName !== "SELECT") {
      if (phase === "intro") { skipIntro(); return; }
      if (phase === "ready" && els.overlay.querySelector("#startbtn")) { startIntro(); return; }
    }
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

  target.querySelector("#drsbtn").addEventListener("pointerdown", (e) => { e.preventDefault(); toggleDrs(); });
  // Pit stops: call the car in, and pick the tyre for the stop
  const callBox = () => {
    if (phase !== "run" || player.pit || player.finished) return;
    if (player.car.lap >= settings.laps - 1 && !boxCalled) { say("No stop on the last lap"); return; }
    boxCalled = !boxCalled;
    say(boxCalled ? `Box, box! ${COMPOUNDS[nextTyre].name}s ready` : "Stay out");
  };
  const adviceGiven = new Set();
  const tyreAdvice = (t) => {
    const advise = (key, text, tyre) => { if (adviceGiven.has(key)) return; adviceGiven.add(key); say(text); if (tyre) nextTyre = tyre; };
    if (isSlick(t.compound) && wetNow > 0.22) advise("rain", "It's raining! Box for inters (press BOX)", wetNow > 0.7 ? "WET" : "INTERMEDIATE");
    else if (t.compound === "INTERMEDIATE" && wetNow > 0.75) advise("heavy", "Heavy rain: full wets are faster", "WET");
    else if (!isSlick(t.compound) && wetNow < 0.12 && (wet ? wetAt(wet, player.car.lap + 1.5) : 0) < 0.15) advise("dry", "Track is drying: box for slicks", "MEDIUM");
    else if (settings.wear && t.wear > 0.78 && player.car.lap < settings.laps - 1) advise(`worn${player.stops}`, "Tyres are going off: box this lap?");
  };
  const cycleTyre = () => {
    nextTyre = ORDER[(ORDER.indexOf(nextTyre) + 1) % ORDER.length];
    if (boxCalled) say(`${COMPOUNDS[nextTyre].name}s ready`);
  };
  target.querySelector("#boxbtn").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); callBox(); });
  target.querySelector("#nexttyre").addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); cycleTyre(); });
  // Sound on/off
  const soundBtn = target.querySelector("#t-snd");
  const showSound = () => { soundBtn.textContent = audio && !audio.muted ? "🔊" : "🔇"; };
  soundBtn.addEventListener("click", (e) => { e.stopPropagation(); if (audio) { audio.unlock(); audio.toggle(); } showSound(); say(audio && !audio.muted ? "Sound on" : "Sound off"); });
  showSound();
  stage.addEventListener("pointerdown", () => audio?.unlock(), { once: true });
  // Tilt steering on phones: hold the phone sideways like a steering wheel
  const onTilt = (e) => {
    if (e.beta == null) return;
    const angle = screen.orientation?.angle ?? window.orientation ?? 0;
    const raw = angle === 90 ? e.beta : angle === 270 || angle === -90 ? -e.beta : e.gamma;
    tiltSteer = Math.max(-1, Math.min(1, raw / 22));
    if (Math.abs(tiltSteer) < 0.06) tiltSteer = 0;
  };
  let tiltOn = false;
  const enableTilt = () => {
    if (tiltOn) return;
    const go = () => { window.addEventListener("deviceorientation", onTilt); tiltOn = true; };
    if (typeof DeviceOrientationEvent !== "undefined" && DeviceOrientationEvent.requestPermission) {
      DeviceOrientationEvent.requestPermission().then((r) => { if (r === "granted") go(); else say("Tilt steering needs motion access"); }).catch(() => say("Tilt steering needs motion access"));
    } else go();
  };
  // Game controllers (standard mapping)
  const readPad = () => {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const gp = pads[0];
    if (!gp) { pad = null; return; }
    const b = (i) => gp.buttons[i] ? gp.buttons[i].value || (gp.buttons[i].pressed ? 1 : 0) : 0;
    const axis = Math.abs(gp.axes[0] || 0) > 0.08 ? gp.axes[0] : 0;
    pad = { steer: axis, throttle: b(7) > 0.15, brake: b(6) > 0.15, active: axis !== 0 || b(7) > 0.15 || b(6) > 0.15 };
    const edge = (i, fn) => { const on = b(i) > 0.5; if (on && !padPrev[i]) fn(); padPrev[i] = on; };
    edge(0, () => { if (phase === "run") toggleDrs(); else if (phase === "intro") skipIntro(); else if (phase === "ready" && els.overlay.querySelector("#startbtn")) startIntro(); });
    edge(9, () => { if (phase === "ready" && els.overlay.querySelector("#startbtn")) startIntro(); else if (phase === "intro") skipIntro(); });
    edge(3, () => target.querySelector("#t-cam").click());
  };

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
    // DRS zones in green
    c.strokeStyle = "#2fd17a"; c.lineWidth = 5;
    for (const z of zones) {
      c.beginPath();
      const len = ((z.to - z.from) + road.length) % road.length;
      for (let d = 0; d <= len; d += 20) { const q = road.posAt(z.from + d); const [x, y] = mapT(q.x, q.z); if (d) c.lineTo(x, y); else c.moveTo(x, y); }
      c.stroke();
    }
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
    for (const r of remotes) {
      const [x, y] = mapT(r.car.x, r.car.z);
      map.fillStyle = race.drivers?.[r.code]?.color || "#aaa"; map.strokeStyle = "#ffd400"; map.lineWidth = 3;
      map.beginPath(); map.arc(x, y, 7, 0, Math.PI * 2); map.fill(); map.stroke();
    }
    const [x, y] = mapT(player.car.x, player.car.z);
    map.fillStyle = "#ffd400"; map.strokeStyle = "#000"; map.lineWidth = 2;
    map.beginPath(); map.arc(x, y, 8, 0, Math.PI * 2); map.fill(); map.stroke();
  };
  const gauge = els.gauge.getContext("2d");
  const drawGauge = () => {
    const g = gauge;
    const kmh = Math.abs(player.car.v) * 3.6;
    const { gear, rpm } = gearFor(kmh);
    const braking = player.car.braking;
    g.clearRect(0, 0, 560, 200);
    const dial = (cx, frac, colors, big, small, label) => {
      const cy = 100; const r = 78;
      g.fillStyle = "rgba(8,14,32,.78)"; g.beginPath(); g.arc(cx, cy, 96, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgba(255,255,255,.14)"; g.lineWidth = 2; g.stroke();
      const a0 = Math.PI * 0.75; const a1 = Math.PI * 2.25;
      g.lineCap = "round"; g.lineWidth = 13;
      g.strokeStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke();
      if (frac > 0.005) {
        const grad = g.createLinearGradient(cx - r, 0, cx + r, 0);
        colors.forEach((c, i) => grad.addColorStop(i / (colors.length - 1), c));
        g.strokeStyle = grad; g.beginPath(); g.arc(cx, cy, r, a0, a0 + (a1 - a0) * Math.min(1, frac)); g.stroke();
      }
      g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
      g.font = "800 46px system-ui, sans-serif"; g.fillText(big, cx, cy - 4);
      g.font = "700 15px system-ui, sans-serif"; g.fillStyle = "rgba(255,255,255,.65)"; g.fillText(label, cx, cy + 32);
      if (small) { g.font = "700 14px ui-monospace, Menlo, monospace"; g.fillStyle = "rgba(255,255,255,.8)"; g.fillText(small, cx, cy + 66); }
    };
    dial(100, braking ? 1 : throttleLevel, braking ? ["#ff3b3b", "#ff7a3b"] : ["#2fd17a", "#c6f432", "#ffd400"], braking ? "BRK" : `${Math.round(throttleLevel * 100)}%`, "", braking ? "BRAKE" : "THROTTLE");
    dial(460, (rpm - 9000) / 3500, ["#3d7bff", "#8b5cf6", "#ff3b3b"], String(Math.round(kmh)), `${Math.round(rpm)} RPM`, "KM/H");
    // Gear in the middle
    g.fillStyle = "rgba(8,14,32,.85)";
    g.beginPath(); g.roundRect(222, 38, 116, 124, 18); g.fill();
    g.strokeStyle = rpm > 12100 ? "#ff3b3b" : "rgba(255,255,255,.18)"; g.lineWidth = 3; g.stroke();
    g.fillStyle = rpm > 12100 ? "#ff3b3b" : "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
    g.font = "900 82px system-ui, sans-serif";
    g.fillText(player.car.v < -0.2 ? "R" : player.car.v < 0.5 && phase !== "run" ? "N" : String(gear), 280, 94);
    g.font = "700 14px system-ui, sans-serif"; g.fillStyle = "rgba(255,255,255,.6)"; g.fillText("GEAR", 280, 146);
  };
  const tyreCtx = target.querySelector("#tyrecv").getContext("2d");
  const drawTyre = () => {
    const t = player.tyre; const info = COMPOUNDS[t.compound];
    const life = Math.max(0, 1 - t.wear);
    const g = tyreCtx; g.clearRect(0, 0, 88, 88);
    g.lineWidth = 10; g.lineCap = "round";
    g.strokeStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.arc(44, 44, 36, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = life > 0.35 ? info.color : life > 0.15 ? "#ff9a3b" : "#ff3b3b";
    g.beginPath(); g.arc(44, 44, 36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.01, life)); g.stroke();
    g.fillStyle = "#16161c"; g.beginPath(); g.arc(44, 44, 27, 0, Math.PI * 2); g.fill();
    g.strokeStyle = info.color; g.lineWidth = 4; g.beginPath(); g.arc(44, 44, 22, 0, Math.PI * 2); g.stroke();
    g.fillStyle = "#fff"; g.font = "900 22px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(info.short, 44, 45);
    els.tyrename.textContent = info.name;
    els.tyrewear.textContent = settings.wear ? `${Math.round(life * 100)}% left` : "No wear";
    els.wxline.textContent = wetNow < 0.05 ? "☀ Dry" : wetNow < 0.25 ? "🌦 Damp" : wetNow < 0.6 ? "🌧 Wet" : "⛈ Heavy rain";
    els.nexttyre.textContent = COMPOUNDS[nextTyre].short;
    els.nexttyre.style.setProperty("--tc", COMPOUNDS[nextTyre].color);
    els.boxbtn.classList.toggle("on", boxCalled || !!player.pit);
    els.boxbtn.textContent = player.pit ? "IN PIT" : boxCalled ? "BOXING" : "BOX";
  };
  const drawTower = (rows) => {
    const me = rows.indexOf(player);
    const show = mobile ? rows.map((c, i) => i).filter((i) => i < 1 || Math.abs(i - me) <= 1 || rows[i].human) : rows.map((c, i) => i).filter((i) => i < 3 || Math.abs(i - me) <= 2 || rows[i].human);
    let html = ""; let lastI = -1;
    for (const i of show) {
      if (i - lastI > 1) html += '<div class="d-gap">⋯</div>';
      const c = rows[i];
      const col = c === player ? "#ffd400" : race.drivers?.[c.code]?.color || "#888";
      const ty = c.tyre ? COMPOUNDS[c.tyre.compound] : null;
      const tag = c.pit ? '<em class="d-inpit">PIT</em>' : ty && !quali ? `<em class="d-cmp" style="--tc:${ty.color}">${ty.short}</em>` : "";
      html += `<div class="${c === player ? "me" : c.human ? "friend" : ""}"><b>${i + 1}</b><i style="background:${col}"></i>${c === player ? "YOU" : esc(c.human ? c.name : c.code)}${tag}</div>`;
      lastI = i;
    }
    els.tower.innerHTML = html;
  };

  // ------------------------------------------------------------ simulation
  const tmpV = new THREE.Vector3();
  // The road's slope under a car: its wheels sit on the road at both axles, so the
  // nose no longer digs into a crest or floats over a dip. Returns { y, pitch }.
  const onRoad = (along) => {
    const f = road.posAt(along + 1.8); const b = road.posAt(along - 1.6);
    return { y: (f.y + b.y) / 2, pitch: -Math.atan2(f.y - b.y, 3.4) };
  };
  const placeAll = (dt) => {
    const pc = player.car;
    const ground = onRoad(pc.along);
    player.model.position.set(pc.x, ground.y + 0.08, pc.z);
    player.model.rotation.order = "YXZ";
    player.model.rotation.y = pc.heading + Math.min(0.08, pc.slip * 0.1) * Math.sign(pc.yawRate);
    // A little roll in corners and pitch under braking and power
    const roll = Math.max(-0.035, Math.min(0.035, (pc.yawRate || 0) * pc.v * 0.0011));
    const pitch = pc.braking && pc.v > 5 ? 0.014 : (input.throttle || pad?.throttle) && phase === "run" && pc.v < 60 ? -0.007 : 0;
    player.model.rotation.z += (roll - player.model.rotation.z) * Math.min(1, dt * 8);
    player.model.userData.pitch = (player.model.userData.pitch || 0) + (pitch - (player.model.userData.pitch || 0)) * Math.min(1, dt * 6);
    player.model.rotation.x = player.model.userData.pitch + ground.pitch;
    if (player.model.userData.wheels) player.model.userData.wheels.forEach((w) => { w.rotation.x += (pc.v * dt) / 0.36; });
    for (const r of rivals) {
      let p;
      if (quali) {
        // The ghost follows the real driver's own line exactly
        p = rivalPos(r.lap, r.d, 0);
        const w = road.locate(p.x, p.z, r.hint);
        r.hint = w.index; p.y = w.y; p.along = w.along;
      } else {
        // Race cars drive in lanes across the track, so they can never overlap.
        p = road.posAt(rivalProgress(r), r.lane);
        const q = road.posAt(rivalProgress(r) + 3, r.lane);
        p.heading = Math.atan2(q.x - p.x, q.z - p.z);
        r.off = r.lane;
      }
      const g = onRoad(quali ? p.along : rivalProgress(r));
      r.model.position.set(p.x, g.y + 0.08, p.z);
      r.model.rotation.order = "YXZ";
      r.model.rotation.y = p.heading;
      r.model.rotation.x = g.pitch;
      const dist = Math.hypot(p.x - pc.x, p.z - pc.z);
      r.tag.visible = dist > 9 && dist < 140;
      if (r.model.userData.wheels) r.model.userData.wheels.forEach((w) => { w.rotation.x += (r.v * dt) / 0.36; });
    }
    placeRemotes(dt);
  };

  const placeRemotes = (dt) => {
    for (const r of remotes) {
      const c = r.car;
      const g = onRoad(c.along || 0);
      r.model.position.set(c.x, g.y + 0.08, c.z);
      r.model.rotation.order = "YXZ";
      r.model.rotation.y = c.heading;
      r.model.rotation.x = g.pitch;
      const dist = Math.hypot(c.x - player.car.x, c.z - player.car.z);
      r.tag.visible = dist > 7 && dist < 400;
      if (r.model.userData.wheels) r.model.userData.wheels.forEach((w) => { w.rotation.x += (c.v * dt) / 0.36; });
    }
  };

  const stepRivals = (dt) => {
    if (quali) {
      const g = rivals[0];
      const t = flyingFrom == null ? 0 : raceT - flyingFrom;
      const prev = g.d;
      g.d = flyingFrom == null ? 0 : interp(g.ghostT, g.lap.d, Math.min(t, g.ghostT[g.ghostT.length - 1]));
      g.v = dt > 0 ? Math.max(0, (g.d - prev) / dt) : 0;
      g.model.visible = flyingFrom != null && Math.hypot(g.model.position.x - player.car.x, g.model.position.z - player.car.z) > 4;
      return;
    }
    const people = [{ ref: player, prog: playerProgress(), v: player.car.v, lane: road.locate(player.car.x, player.car.z, player.car.hint).offset },
      ...remotes.map((o) => ({ ref: o, prog: o.car.progress, v: o.v, lane: o.lane }))];
    const CAR = 5.8; const WIDE = 2.3; const LANES = [-3.6, -1.2, 1.2, 3.6];
    const cars = () => [...rivals.map((o) => ({ ref: o, prog: rivalProgress(o), v: o.v, lane: o.lane })), ...people];
    const zonesOn = (along) => zones.find((z) => inZone(z, along));
    for (const r of rivals) {
      if (raceT < r.react) continue;
      const dd = ((r.d % r.L) + r.L) % r.L;
      const profile = interp(r.lap.d, r.lap.speed, dd);
      let target = (profile / 3.6) * r.pace;
      const myProg = rivalProgress(r);
      // The person closest to this car on the road is the one to give room to and defend from
      const { prog: pProg, lane: pLane } = people.reduce((x, y) => (Math.abs(y.prog - myProg) < Math.abs(x.prog - myProg) ? y : x));
      const along = ((myProg % road.length) + road.length) % road.length;
      const all = cars().filter((o) => o.ref !== r && !o.ref.pit);
      const blocking = (lane, from, to) => all.find((o) => Math.abs(o.lane - lane) < WIDE && o.prog - myProg > from && o.prog - myProg < to);
      // Tyres: wear, grip and the weather slow them down in corners most
      const g = tyreGrip(r.tyre.compound, r.tyre.wear, wetNow);
      target *= profile < 270 ? Math.sqrt(g) : 0.55 + 0.45 * Math.sqrt(g);
      if (!r.finished) r.tyre.wear += wearFor(r.tyre.compound, r.v * dt, { wet: wetNow, rate: settings.wear }) * r.wearMul;
      // Strategy: stop for worn tyres, or for the right tyre when it rains or dries
      const lapsLeft = settings.laps - myProg / road.length;
      if (!r.pit && !r.pitPlan && !r.finished && lapsLeft > 1.05) {
        const kmLeft = (lapsLeft * road.length) / 1000;
        const dry = kmLeft < COMPOUNDS.SOFT.lifeKm * 0.85 / Math.max(1, settings.wear) ? "SOFT" : kmLeft < COMPOUNDS.MEDIUM.lifeKm * 0.85 / Math.max(1, settings.wear) ? "MEDIUM" : "HARD";
        const want = bestTyre(wetNow, dry);
        const weatherCall = tyreGrip(want, 0, wetNow) - g > 0.07 + r.gamble;
        const wornCall = settings.wear && r.tyre.wear > r.pitAt && kmLeft > road.length / 1000 * 0.8;
        if (weatherCall || wornCall) r.pitPlan = isSlick(want) && isSlick(r.tyre.compound) && want === r.tyre.compound && wornCall ? (dry === "HARD" ? "MEDIUM" : dry) : want;
      }
      if (r.pitPlan && !r.pit && along > road.length - PIT_IN && along < road.length - PIT_IN + 80) { r.pit = { state: "in" }; r.laneTarget = RIVAL_PIT_LANE; }
      if (r.pit) {
        r.laneTarget = pitLaneAt(signedAlong(along)) + pitSide * 0.4;
        r.lane += Math.max(-dt * 2.2, Math.min(dt * 2.2, r.laneTarget - r.lane));
        if (r.pit.state === "in" && signedAlong(along) >= stopAt(r.code) && signedAlong(along) > -250) { r.pit.state = "stop"; r.pit.t = 2.2 + Math.random() * 1.0; r.pit.total = r.pit.t; r.v = 0; }
        if (r.pit.state === "stop") {
          r.v = 0; r.pit.t -= dt;
          if (r.pit.t <= 0) { r.tyre = { compound: r.pitPlan, wear: 0 }; r.used.push(r.pitPlan); r.stops += 1; r.pitPlan = null; r.pit.state = "out"; }
          continue;
        }
        if (r.pit.state === "out" && signedAlong(along) > PIT_OUT) { r.pit = null; r.laneTarget = r.home; }
        target = Math.min(target, PIT_SPEED);
        const a = r.v < target ? accel(r.v, { throttle: true }) : -32;
        r.v = Math.max(0, Math.min(Math.max(target, 0), r.v + a * dt));
        if (a < 0) r.v = Math.max(r.v, target);
        r.d += r.v * dt;
        if (!r.finished && r.d >= settings.laps * r.L) addFinisher(r, raceT);
        continue;
      }
      // Racecraft: a tow behind a car, DRS within a second, and defending from you
      const inFront = all.filter((o) => o.prog > myProg && o.prog - myProg < 40 && Math.abs(o.lane - r.lane) < 2.6).sort((x, y) => x.prog - y.prog)[0];
      if (inFront && profile > 230) target *= 1 + 0.03 * (1 - (inFront.prog - myProg) / 40);
      const zone = zonesOn(along);
      if (zone && r.laps >= 1 && profile > 230) {
        const gapAhead = Math.min(...all.filter((o) => o.prog > myProg).map((o) => o.prog - myProg), Infinity);
        if (gapAhead / Math.max(r.v, 20) < 1) target *= 1.045;
      }
      r.defendT -= dt;
      const youBehind = myProg - pProg;
      // Racing room: with you alongside, move away from you if there's space, and never squeeze you
      if (Math.abs(youBehind) < 6.5 && Math.abs(pLane - r.lane) < 3.4 && !r.pit) {
        const away = Math.sign(r.lane - pLane) || (r.lane >= 0 ? 1 : -1);
        const room = LANES.filter((l) => Math.sign(l - r.lane) === away && Math.abs(l - r.lane) < 2.6 && !blocking(l, -CAR - 1, CAR + 1))[0];
        if (room != null) r.laneTarget = room;
        else if (Math.sign(r.laneTarget - r.lane) === -away) r.laneTarget = r.lane; // don't move into you
        r.defendT = Math.max(r.defendT, 3);
      }
      if (youBehind > 12 && youBehind < 35 && profile > 230 && r.defendT <= 0 && r.lane === r.laneTarget && Math.abs(pLane - r.lane) > 1.2) {
        const cover = LANES.filter((l) => Math.abs(l - r.lane) < 2.5 && Math.abs(l - r.lane) > 0.5).sort((x, y) => Math.abs(x - pLane) - Math.abs(y - pLane))[0];
        if (cover != null && Math.abs(cover - pLane) < Math.abs(r.lane - pLane)) { r.laneTarget = cover; r.defendT = 7; }
      }
      // Follow the car in front in my lane...
      const ahead = all.filter((o) => Math.abs(o.lane - r.lane) < WIDE && o.prog > myProg && o.prog - myProg < 18).sort((x, y) => x.prog - y.prog)[0];
      if (ahead) {
        target = Math.min(target, ahead.v + (ahead.prog - myProg - CAR - 2) * 1.2);
        // ...and pull out to pass when the lane beside is clear.
        if (r.lane === r.laneTarget && r.v > ahead.v - 1) {
          const free = LANES.filter((l) => Math.abs(l - r.lane) > 1.5 && Math.abs(l - r.lane) < 5 && !blocking(l, -CAR - 3, 16)).sort((x, y) => Math.abs(x - r.lane) - Math.abs(y - r.lane))[0];
          if (free != null) r.laneTarget = free;
        }
      } else if (r.lane === r.laneTarget && Math.abs(r.lane - r.home) > 0.1 && !blocking(r.home, -CAR - 3, 14) && Math.random() < dt * 0.4) r.laneTarget = r.home;
      // Abort a move into a lane that has filled up beside me
      if (r.laneTarget !== r.lane && blocking(r.laneTarget, -CAR - 1, CAR + 1)) r.laneTarget = r.lane;
      r.lane += Math.max(-dt * 2.2, Math.min(dt * 2.2, r.laneTarget - r.lane));
      const a = r.v < target ? accel(r.v, { throttle: true }) : -32;
      r.v = Math.max(0, r.v + a * dt);
      if (a < 0) r.v = Math.max(r.v, target);
      else r.v = Math.min(r.v, Math.max(target, 0));
      r.d += r.v * dt;
      const done = Math.floor(r.d / r.L);
      if (done > r.laps) {
        if (done >= 1) { const lt = raceT - r.lapStart; if (!r.best || lt < r.best) r.best = lt; }
        r.laps = done; r.lapStart = raceT;
      }
      if (!r.finished && r.d >= settings.laps * r.L) addFinisher(r, raceT);
    }
    // Last safety net: no two rivals may overlap. The one behind drops back.
    const order2 = rivals.slice().sort((x, y) => rivalProgress(y) - rivalProgress(x));
    for (let i = 1; i < order2.length; i += 1) {
      const r = order2[i];
      for (let j = 0; j < i; j += 1) {
        const o = order2[j];
        const gap = rivalProgress(o) - rivalProgress(r);
        if (gap < CAR && Math.abs(o.lane - r.lane) < WIDE - 0.2) {
          r.d -= (CAR - gap) * (r.L / road.length);
          r.v = Math.min(r.v, o.v);
        }
      }
    }
  };

  const collide = () => {
    if (quali) return;
    const pc = player.car;
    const fx = Math.sin(pc.heading); const fz = Math.cos(pc.heading);
    const lx = fz; const lz = -fx;
    const LEN = 5.3; const WID = 1.85;
    for (const r of others()) {
      const rx = r.model.position.x - pc.x; const rz = r.model.position.z - pc.z;
      const lon = rx * fx + rz * fz; const lat = rx * lx + rz * lz;
      if (Math.abs(lon) >= LEN || Math.abs(lat) >= WID) continue;
      const nose = Math.abs(lat) < 1.1; // nose to tail rather than side by side
      const closing = lon > 0 ? pc.v - r.v : r.v - pc.v;
      if (nose) {
        // Bump: the car behind takes the speed of the one in front, nothing worse
        if (lon > 0) { pc.v = Math.min(pc.v, r.v - 0.5); pc.x -= fx * (LEN - lon) * 0.5; pc.z -= fz * (LEN - lon) * 0.5; }
        else if (!r.human) r.v = Math.min(r.v, pc.v - 0.5);
      } else {
        // Side by side: ease the two cars apart, sharing the move
        const push = (WID - Math.abs(lat)) * (lat > 0 ? -1 : 1);
        pc.x += lx * push * 0.5; pc.z += lz * push * 0.5;
        if (!r.human) { r.lane -= push * 0.5; r.laneTarget = r.lane; } // friends move their own cars
      }
      if ((closing > 4 || !nose) && performance.now() - lastMsg > 1500) { say("Contact!"); audio?.thud(nose ? 0.6 : 0.35); }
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
    pipeline?.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const camPos = new THREE.Vector3();
  let shake = 0; let tvSpot = null;
  let previous = performance.now();
  let frame;
  let hudTick = 0; let resultsIn = 5;
  const tick = (now) => {
    // Online, everyone's race runs on the same clock, so a slow frame may not slow your car down
    const dt = Math.min(net?.racing ? 0.25 : 0.05, (now - previous) / 1000);
    previous = now;
    themed?.tick(dt);
    const pc = player.car;
    readPad();
    if (pad?.active) steerValue = pad.steer;
    else if (tiltOn && settings.steering === "tilt" && tiltSteer != null && !steerKeys.left && !steerKeys.right) steerValue += (tiltSteer - steerValue) * Math.min(1, dt * 12);
    else {
      // Keys and buttons steer more gently at speed, so small lane changes are easy
      const rate = 3.2 / (1 + pc.v / 45);
      const want = ((steerKeys.right ? 1 : 0) - (steerKeys.left ? 1 : 0)) * (pc.v > 50 ? 0.75 : 1);
      // Returning to centre (or switching sides) stays quick
      const step = dt * (Math.abs(want) < Math.abs(steerValue) || Math.sign(want) !== Math.sign(steerValue) ? 3.2 : rate);
      steerValue += Math.max(-step, Math.min(step, want - steerValue));
    }
    if (!pad?.active && !(tiltOn && settings.steering === "tilt") && !steerKeys.left && !steerKeys.right && Math.abs(steerValue) < dt * 6) steerValue = 0;

    if (phase === "lights") {
      lightsT = net ? goAt - (goTime - net.now()) / 1000 : lightsT + dt;
      const on = Math.max(0, Math.min(5, Math.floor(lightsT)));
      setLights(lightsT < goAt ? on : 0);
      if (lightsT < goAt && on > lightsShown) { lightsShown = on; audio?.beep(false); }
      if (lightsT >= goAt) {
        phase = "run"; raceT = 0; lapStartT = 0;
        audio?.beep(true);
        say("Lights out!");
        setTimeout(() => target.querySelector("#lights").classList.remove("show"), 1200);
      }
    } else if (phase === "intro") {
      introT += dt;
      if (introT > INTRO) startLights();
    } else if (phase === "run" || phase === "done") {
      raceT = net ? Math.max(raceT, (net.now() - goTime) / 1000) : raceT + dt;
      // DRS: check at the start of each zone whether it may open
      const zoneNow = zones.find((z) => inZone(z, pc.along)) || null;
      if (era26) {
        if (zoneNow !== drsZone) {
          drsZone = zoneNow;
          if (zoneNow && !quali && phase === "run" && pc.lap >= 1) {
            const me = playerProgress();
            const gapAhead = Math.min(...others().map((r) => progressOf(r) - me).filter((g) => g > 0), Infinity);
            overtake = gapAhead / Math.max(pc.v, 20) < 1;
            if (overtake) { battery = Math.min(1, battery + 0.25); say("Overtake mode ready: press Boost"); }
          } else if (!zoneNow) overtake = false;
        }
        drsEligible = false; drsOpen = false;
      } else if (zoneNow !== drsZone) {
        drsZone = zoneNow; drsOpen = false; drsWanted = false;
        if (zoneNow) {
          if (quali) drsEligible = true;
          else {
            const me = playerProgress();
            const gapAhead = Math.min(...others().map((r) => progressOf(r) - me).filter((g) => g > 0), Infinity);
            drsEligible = phase === "run" && pc.lap >= 1 && gapAhead / Math.max(pc.v, 20) < 1;
          }
          if (drsEligible) say("DRS enabled");
        } else drsEligible = false;
      }
      if (drsZone && drsEligible && (drsWanted || (settings.assist && pc.v > 40)) && !input.brake && !pc.braking) drsOpen = true;
      if (drsOpen && (input.brake || pc.braking || !drsZone)) { drsOpen = false; drsWanted = false; }
      // Slipstream: a car close ahead in your line cuts your drag
      tow = 0;
      if (!quali) {
        const fx = Math.sin(pc.heading); const fz = Math.cos(pc.heading);
        for (const r of others()) {
          const rx = r.model.position.x - pc.x; const rz = r.model.position.z - pc.z;
          const lon = rx * fx + rz * fz; const lat = Math.abs(rx * fz - rz * fx);
          if (lon > 5 && lon < 40 && lat < 2.6) tow = Math.max(tow, (1 - (lon - 5) / 35) * (1 - lat / 2.6));
        }
      }
      let dragCut = (drsOpen ? 0.3 : 0) + tow * 0.32;
      if (era26) {
        const braking = input.brake || pc.braking || !!pad?.brake;
        const onGas = (input.throttle || !!pad?.throttle) && !braking;
        straightMode = !!drsZone && !braking && phase === "run";
        if (straightMode) dragCut += 0.14;
        if (settings.assist && onGas && drsZone && battery > 0.35 && !player.pit) boostOn = true;
        if (boostOn && (braking || battery <= 0 || player.pit)) boostOn = false;
        if (boostOn && onGas) {
          dragCut += overtake ? 0.3 : 0.18;
          if (!overtake) battery = Math.max(0, battery - dt * 0.11);
        }
        // Harvest: most under braking, a little when lifting off
        if (braking && pc.v > 8) battery = Math.min(1, battery + dt * 0.09);
        else if (!onGas && pc.v > 8) battery = Math.min(1, battery + dt * 0.03);
      }
      // Weather follows the leader's lap; grip from the tyre, its wear and the wetness
      const leadLaps = Math.max(playerProgress(), ...others().map(progressOf)) / road.length;
      wetNow = net && !net.isHost && lastSnap ? lastSnap.wet : wet ? wetAt(wet, Math.max(0, leadLaps)) : 0;
      const pt = player.tyre;
      const gripMul = quali ? 1 : tyreGrip(pt.compound, pt.wear, wetNow);
      if (phase === "run" && !player.finished) tyreAdvice(pt);
      // Pit lane: in at the end of the lap, stop just past the line, out at the end of the pit lane
      if (phase === "run" && boxCalled && !player.pit && pc.along > road.length - PIT_IN && pc.along < road.length - PIT_IN + 80) {
        player.pit = { state: "in" }; drsOpen = false; say("Pit lane: speed limiter on");
      }
      const pit = player.pit;
      if (pit?.state === "in" && signedAlong(pc.along) >= stopAt(settings.team) && signedAlong(pc.along) > -250) { pit.state = "stop"; pit.t = 2.1 + Math.random() * 0.6; pit.total = pit.t; pc.v = 0; }
      if (pit?.state === "stop") {
        pc.v = 0; pit.t -= dt;
        say(`Tyre change ${Math.max(0, pit.total - pit.t).toFixed(1)}s`);
        if (pit.t <= 0) {
          player.tyre = { compound: nextTyre, wear: 0 }; player.stops += 1; player.used.push(nextTyre);
          pit.state = "out"; boxCalled = false; adviceGiven.clear();
          say(`${pit.total.toFixed(1)}s stop · ${COMPOUNDS[nextTyre].name}s`);
          nextTyre = isSlick(nextTyre) ? (nextTyre === "HARD" ? "MEDIUM" : "HARD") : nextTyre;
        }
      }
      if (pit?.state === "out" && signedAlong(pc.along) > PIT_OUT) { player.pit = null; say("Pit exit"); }
      const sub = Math.max(3, Math.ceil(dt / 0.017));
      for (let i = 0; i < sub; i += 1) {
        if (pit?.state === "stop") break;
        let control;
        if (phase === "done") control = { throttle: pc.v < 25, brake: pc.v > 30, steer: 0, assist: true, gripMul };
        else if (player.pit) {
          // The pit limiter drives the car down the pit lane
          const bot = botInput(pc, road, pitLaneAt(signedAlong(pc.along)), gripMul);
          control = { throttle: pc.v < PIT_SPEED - 0.5, brake: pc.v > PIT_SPEED + 1.5, steer: bot.steer, assist: false, gripMul, inPit: true };
        } else control = { throttle: input.throttle || !!pad?.throttle, brake: input.brake || !!pad?.brake, steer: steerValue, assist: settings.assist, dragCut, gripMul };
        const ev = stepCar(pc, control, road, dt / sub);
        pitWallBlock(pc);
        if (!quali && phase === "run") pt.wear += wearFor(pt.compound, Math.abs(pc.v) * dt / sub, { slip: pc.slip, wet: wetNow, rate: settings.wear });
        if (ev.includes("wall")) { say("Into the barrier!"); shake = 0.6; audio?.thud(1); }
        if (ev.includes("lap") && phase === "run" && quali) {
          if (pc.lap === 0 && flyingFrom == null) { flyingFrom = raceT; lapStartT = raceT; say("Flying lap!"); target.querySelector("#lapno").textContent = "FLYING"; }
          else if (pc.lap >= 1 && !player.finished) { player.finished = raceT - flyingFrom; finishQuali(player.finished); }
        } else if (ev.includes("lap") && phase === "run") {
          if (pc.lap >= 1) {
            const lt = raceT - lapStartT;
            lapTimes.push(lt); lastLap = lt; els.lastlap.textContent = lapTime(lt);
            if (!bestLap || lt < bestLap) { bestLap = lt; els.bestlap.textContent = lapTime(lt); if (pc.lap > 1) say("Fastest lap!"); }
          }
          if (pc.lap >= 1) lapStartT = raceT;
          if (pc.lap >= settings.laps && !player.finished) { drsOpen = false; addFinisher(player, raceT); say(finishOrder[0] === player ? "You win!" : `Finished P${finishOrder.indexOf(player) + 1}`); setTimeout(finishRace, 1800); }
          else if (pc.lap === settings.laps - 1 && settings.laps > 1) say("Final lap!");
        }
      }
      if (net && !net.isHost) stepOnline(dt);
      else {
        const parts = Math.ceil(dt / 0.05);
        for (let i = 0; i < parts; i += 1) stepRivals(dt / parts);
        stepOnline(dt);
      }
      collide();
      if (net) sendCars(dt);
      if (pc.surface !== "track" && pc.v > 5) shake = Math.max(shake, pc.surface === "grass" ? 0.35 : 0.15);
      if (phase === "run" && pc.surface === "grass" && now - lastMsg > 2500) say("Off the track!");
    }
    placeAll(dt);

    // Smoke: sliding, locking up, launches and grass
    const pm = player.model;
    const fwd = tmpV.set(Math.sin(pc.heading), 0, Math.cos(pc.heading));
    const wheelspin = phase === "run" && input.throttle && pc.v < 22 && raceT < 4;
    const lockup = pc.braking && pc.v > 30 && !settings.assist && input.brake && pc.slip > 0.05;
    if ((pc.slip > 0.45 || wheelspin || lockup || (pc.surface === "grass" && pc.v > 8)) && Math.random() < 0.35) {
      const side = new THREE.Vector3(fwd.z, 0, -fwd.x);
      const rear = pm.position.clone().addScaledVector(fwd, -1.9).add(new THREE.Vector3(0, 0.4, 0));
      const color = pc.surface === "grass" ? "#9b8a62" : "#e6e6e6";
      puff(rear.clone().addScaledVector(side, 0.8), color, 1.2);
      puff(rear.clone().addScaledVector(side, -0.8), color, 1.2);
    }
    // Spray off the tyres in the wet
    if (wetNow > 0.25 && phase !== "ready") {
      const sprayFrom = (pos, heading, v) => {
        if (v < 25 || Math.random() > wetNow * 0.8) return;
        const back = pos.clone().add(new THREE.Vector3(-Math.sin(heading) * 2.6, 0.5, -Math.cos(heading) * 2.6));
        puff(back, "#c9d2dd", 1.6 + wetNow * 1.4);
      };
      sprayFrom(pm.position, pc.heading, pc.v);
      for (const r of others()) if (r.model.position.distanceTo(pm.position) < 70) sprayFrom(r.model.position, r.model.rotation.y, r.v);
    }
    updateSmoke(dt);

    // Camera
    const pos = pm.position;
    const left = new THREE.Vector3(fwd.z, 0, -fwd.x);
    let want; let look; let fov = 58 + Math.min(16, pc.v / 6); let rigid = phase === "ready" || phase === "wait" || phase === "lights";
    if (phase === "intro") {
      // Flyover: sweep round the circuit from high up, then dive in behind your car
      const k = Math.min(1, introT / INTRO);
      const orbit = (t) => {
        const a = start.heading + Math.PI * 0.75 + t * 1.6;
        return new THREE.Vector3(center.x + Math.sin(a) * radius * 0.8, center.y + radius * 0.2 + 45, center.z + Math.cos(a) * radius * 0.8);
      };
      const chase = pos.clone().addScaledVector(fwd, -6).add(new THREE.Vector3(0, 1.55, 0));
      if (k < 0.65) { want = orbit(k / 0.65); look = center.clone(); fov = 50; } else {
        const e = (k - 0.65) / 0.35; const ease = e * e * (3 - 2 * e);
        want = orbit(1).lerp(chase, ease);
        look = center.clone().lerp(pos.clone().addScaledVector(fwd, 14).add(new THREE.Vector3(0, 0.9, 0)), ease);
        fov = 50 + 8 * ease;
      }
      rigid = true;
    } else if (camMode === "cockpit") {
      want = pos.clone().addScaledVector(fwd, -0.4).add(new THREE.Vector3(0, 1.05, 0));
      look = pos.clone().addScaledVector(fwd, 30).add(new THREE.Vector3(0, 0.7, 0));
      fov = 72; rigid = true;
    } else if (camMode === "tv") {
      if (!tvSpot || tvSpot.distanceTo(pos) > 140) {
        // Trackside cameras on the side away from the pit garages, inside the fence
        const ahead = road.posAt(pc.along + 90, -pitSide * 16.5);
        tvSpot = new THREE.Vector3(ahead.x, ahead.y + 7, ahead.z);
      }
      want = tvSpot; look = pos.clone().add(new THREE.Vector3(0, 0.6, 0));
      fov = Math.max(14, Math.min(50, 900 / Math.max(10, tvSpot.distanceTo(pos)))); rigid = true;
    } else if (camMode === "high") {
      want = pos.clone().addScaledVector(fwd, -18).add(new THREE.Vector3(0, 9, 0));
      look = pos.clone().addScaledVector(fwd, 16);
      fov = 55;
    } else {
      want = pos.clone().addScaledVector(fwd, -6).add(new THREE.Vector3(0, 1.55, 0)).addScaledVector(left, -steerValue * 0.45);
      look = pos.clone().addScaledVector(fwd, 14).add(new THREE.Vector3(0, 0.9, 0));
    }
    camPos.lerp(want, rigid ? 1 : 1 - Math.exp(-dt * 10));
    // Never let the camera dip into the road or a hillside (over crests, down steep hills)
    if (phase !== "intro" && camMode !== "cockpit") {
      const behind = Math.max(road.posAt(pc.along - 6, 0).y, road.posAt(pc.along - 3, 0).y);
      const floor = (Math.abs(behind - pc.y) < 12 ? Math.max(behind, pc.y) : pc.y) + 0.9;
      if (camPos.y < floor) camPos.y = floor;
    }
    camera.position.copy(camPos);
    if (shake > 0) {
      camera.position.x += (Math.random() - 0.5) * shake * 0.25;
      camera.position.y += (Math.random() - 0.5) * shake * 0.25;
      shake = Math.max(0, shake - dt * 2);
    }
    if (camMode === "chase" && phase === "run" && pc.v > 40) camera.position.y += Math.sin(now * 0.09) * Math.min(0.015, (pc.v - 40) * 0.0003);
    camera.lookAt(look);
    applyWeather(dt, camera.position);
    camera.fov = fov; camera.updateProjectionMatrix();
    sun.position.copy(pos).addScaledVector(sunDirection, 300);
    sun.target.position.copy(pos);
    if (scene.userData.sky) scene.userData.sky.position.copy(camera.position);

    // HUD
    hudTick -= dt;
    throttleLevel += Math.max(-dt * 5, Math.min(dt * 5, ((input.throttle || pad?.throttle) && !player.car.braking && phase === "run" ? 1 : 0) - throttleLevel));
    if (!quali && hudTick > 0.15) drawTyre();
    els.tow.className = `d-tow ${tow > 0.15 && phase === "run" ? "on" : ""}`;
    if (era26) {
      els.drs.className = `d-drs ${boostOn && overtake ? "open" : overtake ? "ready" : ""}`;
      els.xmode.className = `d-mode ${straightMode ? "on" : ""}`;
      els.energybar.style.width = `${Math.round(battery * 100)}%`;
      if (hudTick > 0.15) els.energypct.textContent = `${Math.round(battery * 100)}%`;
      els.energy.classList.toggle("boost", boostOn);
      els.drsbtn.classList.toggle("ready", overtake && !boostOn);
      els.drsbtn.classList.toggle("down", boostOn);
    } else {
      els.drs.className = `d-drs ${drsOpen ? "open" : drsZone && drsEligible ? "ready" : ""}`;
      els.drsbtn.classList.toggle("ready", !!(drsZone && drsEligible && !drsOpen));
      els.drsbtn.classList.toggle("down", drsOpen);
    }
    // Sound
    if (audio) {
      if (phase === "run" || phase === "done" || phase === "lights") {
        const { gear, rpm } = gearFor(Math.abs(pc.v) * 3.6);
        let nearest = null; let nd = Infinity;
        for (const r of others()) { const d = r.model.position.distanceTo(pm.position); if (d < nd) { nd = d; nearest = r; } }
        const pan = nearest ? (() => { const rx = nearest.model.position.x - pc.x; const rz = nearest.model.position.z - pc.z; return -(rx * Math.cos(pc.heading) - rz * Math.sin(pc.heading)) / Math.max(8, nd); })() : 0;
        audio.update({ rpm, gear, throttle: phase === "lights" ? (input.throttle ? 1 : 0.15) : throttleLevel, speed: pc.v, slip: pc.slip || 0, surface: pc.surface, running: phase !== "lights", rival: nearest && !quali ? { dist: nd, pan, speed: nearest.v } : null });
      } else audio.idle();
    }
    stage.classList.toggle("cinematic", phase === "intro" || phase === "ready");
    drawGauge();
    if (hudTick <= 0) {
      hudTick = 0.2;
      const rows = finishOrder.concat([player, ...others()].filter((c) => !c.finished).sort((a, b) => progressOf(b) - progressOf(a)));
      if (!quali) drawTower(rows); else els.tower.innerHTML = "";
      drawMap();
      const left = net && phase === "ready" && els.overlay.querySelector("#n-left");
      if (left) left.textContent = roomLeft();
      if (phase === "done" && remotes.length && (resultsIn -= 1) <= 0) { resultsIn = 5; fillResults(); }
    }
    const lapNow = Math.min(settings.laps, Math.max(1, pc.lap + 1));
    els.lapno.textContent = `${lapNow}/${settings.laps}`;
    els.laptime.textContent = lapTime(phase === "run" && !(quali && flyingFrom == null) ? raceT - lapStartT : 0);
    if (quali) {
      const g = rivals[0];
      if (flyingFrom != null && phase === "run") {
        const s = Math.max(0, Math.min(pc.along, road.length)) * (g.L / road.length);
        const delta = (raceT - flyingFrom) - interp(g.lap.d, g.ghostT, s);
        els.delta.className = `d-delta show ${delta <= 0 ? "good" : "bad"}`;
        els.delta.innerHTML = `<span>vs ${esc(g.code)}</span><b>${delta <= 0 ? "−" : "+"}${Math.abs(delta).toFixed(3)}</b>`;
      } else els.delta.className = "d-delta";
    }
    if (now - lastMsg > 1500 && phase !== "wait") els.msg.classList.remove("show");
    {
      // Pit crews at every car stopped in the pits. Other players' cars only say they
      // are in the pit lane, so a stop is when one of them is standing still there.
      const stops = [];
      if (player?.pit?.state === "stop") stops.push({ model: player.model, color: scheme(settings.team).base, t: player.pit.total - player.pit.t });
      for (const r of others()) {
        if (r.pit?.state === "stop") stops.push({ model: r.model, color: scheme(r.code).base, t: (r.pit.total ?? 3) - r.pit.t });
        else if (r.pit?.state === "net" && (r.car?.v ?? r.v ?? 1) < 1) {
          r.pit.since ??= now;
          stops.push({ model: r.model, color: scheme(r.code).base, t: (now - r.pit.since) / 1000 });
        }
      }
      // Only the stops near the camera get a crew
      updateCrews(stops.filter((x) => x.model === player.model || x.model.position.distanceTo(camera.position) < 70), now / 1000);
    }
    updateLods(now);
    if (pipeline) {
      pipeline.render();
    } else renderer.render(scene, camera);
    adaptPerf();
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
  syncRules();
  setup();
  // Compile every car's shaders while loading (near and far versions), so nothing stalls mid-race
  const lods = carObjects.map((m) => m.userData.lod).filter(Boolean);
  for (const l of lods) { l.near.visible = true; for (const q of l.far) q.visible = true; }
  renderer.compile(scene, camera);
  lodAt = 0; for (const l of lods) l.close = null;
  await progressTo(100, "Ready");
  if (!isCurrent()) return;
  target.querySelector("#loading").classList.add("done");
  camPos.copy(player.model.position).add(new THREE.Vector3(0, 3, 0));
  frame = requestAnimationFrame(tick);
  const back = quali || net ? null : savedSession(); // the page reloaded during an online race
  if (back && [back.code, ""].includes(cleanCode(ghostArg))) {
    resume(back);
  } else if (net) { attach(); showMenu("lobby"); netChanged(); } else if (!quali && cleanCode(ghostArg)) showMenu("online");
  onResize(resize);
  cleanup.push(() => {
    cancelAnimationFrame(frame);
    clearTimeout(waiting);
    if (net) {
      net.onChange = null; net.onMessage = null;
      // Another circuit keeps the lobby together; anything else leaves it
      if (net.racing || !location.hash.startsWith("#/games/drive")) net.close();
    }
    window.removeEventListener("keydown", kd);
    window.removeEventListener("keyup", ku);
    window.removeEventListener("deviceorientation", onTilt);
    audio?.close();
    renderer.dispose();
  });
}
