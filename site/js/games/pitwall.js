// Pit wall challenge: run a real race lap by lap with the tyre model fitted to
// that race, call the pit stops yourself and compare with the real strategy.
import { load, esc, lapTime, raceTime, signed, tyreBadge, TYRE_COLORS, pad2 } from "../data.js";
import { ALL_COMPOUNDS, SLICKS, simulateWet, realWetness, randomWetness, rivalStrategy } from "./rain.js";
import { cleanup } from "../lifecycle.js";
import { submit, pick } from "./scores.js";

const SPEEDS = [["slow", 900], ["normal", 450], ["fast", 180]];

function racesFrom(index) {
  const out = [];
  for (const s of index.seasons) for (const r of s.calendar) if (r.has_results && r.has_tracking) out.push({ season: s.season, round: r.round, name: r.name });
  return out;
}

export async function renderPitWall({ target, args, index, isCurrent }) {
  const races = racesFrom(index);
  let [season, round, code, weatherArg] = args;
  season = Number(season); round = Number(round);
  if (!races.some((r) => r.season === season && r.round === round)) ({ season, round } = races[0] || {});
  target.innerHTML = '<div class="loading">Loading the race…</div>';
  const race = await load(`${season}/${pad2(round)}/race.json`);
  if (!isCurrent()) return;
  const model = race.strategy;
  const finishers = (race.results.race || []).map((r) => r.driver_code).filter((c) => model?.actual_strategies?.[c] && model.driver_base_s?.[c]);
  if (!model || !finishers.length) {
    target.innerHTML = '<div class="empty">There is no tyre model for this race. Pick another one.</div>';
  }
  if (!finishers.includes(code)) code = finishers[0];
  const compounds = ALL_COMPOUNDS;
  const actualStints = model?.actual_strategies?.[code] || [];
  const realWet = model ? realWetness(race, model.laps) : [];
  const wasWet = realWet.some((w) => w > 0.15);
  const WEATHER = [["real", wasWet ? "Real weather (it rained)" : "Real weather (dry)"], ["showers", "Random showers"], ["dry", "Dry"]];
  let weatherMode = WEATHER.some(([k]) => k === weatherArg) ? weatherArg : (wasWet ? "real" : "showers");

  target.innerHTML = `
    <div class="panel pitwall">
      <div class="controls">
        <label>Race <select id="race">${races.map((r) => `<option value="${r.season}/${r.round}" ${r.season === season && r.round === round ? "selected" : ""}>${r.season} ${esc(r.name)}</option>`).join("")}</select></label>
        <label>Driver <select id="driver">${finishers.map((c) => `<option ${c === code ? "selected" : ""}>${c}</option>`).join("")}</select></label>
        <label>Weather <select id="weather">${WEATHER.map(([k, t]) => `<option value="${k}" ${k === weatherMode ? "selected" : ""}>${t}</option>`).join("")}</select></label>
        <button class="btn" id="random">Random race</button>
      </div>
      <div id="pw"></div>
      <p class="note">Lap times come from a tyre model fitted to this race's real laps: each compound's pace and wear, fuel burn and the pit lane time loss. A safety car may come out at a random lap, which makes a stop cheaper. When it rains, slicks lose seconds a lap: intermediates (green) are quickest on a damp track and full wets (blue) in heavy rain, but both overheat once the track dries. You see the rain radar for the next few laps, which is right most of the time. In a dry race you must use two different dry compounds; once you fit rain tyres that rule no longer applies.</p>
    </div>`;
  target.querySelector("#race").addEventListener("change", (e) => { location.hash = `#/games/pitwall/${e.target.value}`; });
  target.querySelector("#driver").addEventListener("change", (e) => { location.hash = `#/games/pitwall/${season}/${round}/${e.target.value}/${weatherMode}`; });
  target.querySelector("#weather").addEventListener("change", (e) => { weatherMode = e.target.value; reset(); });
  target.querySelector("#random").addEventListener("click", () => { const r = pick(races); location.hash = `#/games/pitwall/${r.season}/${r.round}`; });
  if (!finishers.length) return;

  const pw = target.querySelector("#pw");
  const base = model.driver_base_s[code];
  const total = model.laps;
  let scLap = null;
  let stints;
  let lap;
  let timer = null;
  let speedMs = 450;
  let pendingBox = null;
  let wet = [];
  let rivalStints = actualStints;

  const reset = () => {
    clearInterval(timer); timer = null;
    // A safety car in about half of the races, between laps 5 and 80% distance
    scLap = Math.random() < 0.5 ? 5 + Math.floor(Math.random() * Math.max(1, total * 0.8 - 5)) : null;
    wet = weatherMode === "real" ? realWet : weatherMode === "showers" ? randomWetness(total) : new Array(total + 2).fill(0);
    rivalStints = weatherMode === "real" ? actualStints : rivalStrategy(model, actualStints, wet);
    const first = rivalStints[0]?.compound || "MEDIUM";
    stints = [{ compound: first, laps: 0 }];
    lap = 0;
    pendingBox = null;
    draw();
  };

  const realSim = () => simulateWet(model, base, rivalStints, scLap, wet);
  const mySim = () => simulateWet(model, base, stints.filter((s) => s.laps > 0), scLap, wet);
  const weatherLabel = (w) => (w < 0.05 ? ["☀️", "Dry"] : w < 0.2 ? ["🌦️", "Damp"] : w < 0.45 ? ["🌧️", "Light rain"] : w < 0.7 ? ["🌧️", "Rain"] : ["⛈️", "Heavy rain"]);
  // The radar: next laps' rain, with a little noise so it isn't perfect.
  const radar = (from) => Array.from({ length: 6 }, (_, i) => {
    const k = Math.min(total, from + i);
    return Math.max(0, Math.min(1, (wet[k] || 0) + (i ? (Math.sin(k * 12.9898 + scLap) * 0.5) * 0.08 * i : 0)));
  });

  const draw = () => {
    const mine = mySim();
    const real = realSim();
    const done = lap >= total;
    const myTime = mine.laps.reduce((a, l) => a + l.time, 0);
    const realTime = real.laps.slice(0, lap).reduce((a, l) => a + l.time, 0);
    const delta = myTime - realTime;
    const current = stints[stints.length - 1];
    const tyre = model.compounds[current.compound] || {};
    const life = Math.max(0, 1 - current.laps / ((SLICKS.includes(current.compound) ? tyre.max_stint || 30 : 35) + 6));
    const nowWet = wet[Math.min(total, lap + 1)] || 0;
    const [icon, label] = weatherLabel(nowWet);
    const last = mine.laps[mine.laps.length - 1];
    const sc = scLap && lap + 1 >= scLap && lap + 1 < scLap + 4;
    pw.innerHTML = `
      <div class="pw-board">
        <div class="pw-cell"><span>Lap</span><b>${Math.min(lap + (done ? 0 : 1), total)}/${total}</b></div>
        <div class="pw-cell"><span>Tyre</span><b>${tyreBadge(current.compound)} ${current.laps} laps</b><div class="life"><i style="width:${life * 100}%;background:${life > 0.4 ? "#3ad16f" : life > 0.15 ? "#ffd23f" : "#e10600"}"></i></div></div>
        <div class="pw-cell"><span>Weather</span><b>${icon} ${label}</b><div class="life"><i style="width:${nowWet * 100}%;background:#3d9bff"></i></div></div>
        <div class="pw-cell"><span>Last lap</span><b>${last ? lapTime(last.time) : "–"}</b></div>
        <div class="pw-cell ${delta <= 0 ? "good" : "bad"}"><span>vs real strategy</span><b>${lap ? signed(delta, 1) : "–"}</b></div>
      </div>
      ${sc ? '<div class="pw-sc">SAFETY CAR · pit stops are cheaper now</div>' : ""}
      ${done ? "" : `<div class="pw-radar"><span>Rain radar</span>${radar(lap + 1).map((w, i) => `<div title="Lap ${Math.min(total, lap + 1 + i)}"><i style="height:${Math.max(4, w * 100)}%;background:${w < 0.05 ? "#3a4a6a" : w < 0.45 ? "#3ccf4e" : "#3d7bff"}"></i><small>${i === 0 ? "now" : `+${i}`}</small></div>`).join("")}</div>`}
      <div class="pw-stints">${stints.map((s) => `<span style="flex:${Math.max(1, s.laps)};background:${TYRE_COLORS[s.compound] || "#888"}">${s.laps > 2 ? s.compound[0] : ""}</span>`).join("")}<span class="todo" style="flex:${Math.max(0, total - lap)}"></span></div>
      <div class="pw-stints real">${rivalStints.map((s) => `<span style="flex:${s.laps};background:${TYRE_COLORS[s.compound] || "#888"}">${s.laps > 2 ? s.compound[0] : ""}</span>`).join("")}</div>
      <div class="pw-legend"><span>Your race</span><span>${code}'s ${weatherMode === "real" ? "real strategy" : "team, reacting to the weather"} (revealed at the end)</span></div>
      ${done ? "" : `
      <div class="pw-actions">
        <button class="btn primary" id="go">${timer ? "❚❚ Pause" : lap ? "▶ Resume" : "▶ Lights out"}</button>
        <label>Speed <select id="speed">${SPEEDS.map(([k, ms]) => `<option value="${ms}" ${ms === speedMs ? "selected" : ""}>${k}</option>`).join("")}</select></label>
      </div>
      <div class="pw-box">${pendingBox ? `<b>Boxing this lap for ${tyreBadge(pendingBox)}</b> <button class="btn" id="cancel">Stay out</button>` : `<span>Box, box for:</span>${compounds.map((c) => `<button class="btn tyre-btn" data-c="${c}" style="border-color:${TYRE_COLORS[c] || "#888"}">${tyreBadge(c)} ${c.toLowerCase()}</button>`).join("")}`}</div>`}
      <div id="result"></div>`;
    pw.querySelector(".pw-stints.real").style.visibility = done ? "visible" : "hidden";
    if (done) { finish(mine, real); return; }
    pw.querySelector("#go").addEventListener("click", toggle);
    pw.querySelector("#speed").addEventListener("change", (e) => { speedMs = Number(e.target.value); if (timer) { clearInterval(timer); timer = setInterval(step, speedMs); } });
    pw.querySelectorAll(".tyre-btn").forEach((b) => b.addEventListener("click", () => { pendingBox = b.dataset.c; draw(); }));
    pw.querySelector("#cancel")?.addEventListener("click", () => { pendingBox = null; draw(); });
  };

  const step = () => {
    if (lap >= total) { clearInterval(timer); timer = null; draw(); return; }
    if (pendingBox) { stints.push({ compound: pendingBox, laps: 0 }); pendingBox = null; }
    stints[stints.length - 1].laps += 1;
    lap += 1;
    if (lap >= total) { clearInterval(timer); timer = null; }
    draw();
  };
  const toggle = () => {
    if (timer) { clearInterval(timer); timer = null; } else timer = setInterval(step, speedMs);
    draw();
  };

  const finish = (mine, real) => {
    const used = new Set(stints.map((s) => s.compound));
    const usedRain = used.has("INTERMEDIATE") || used.has("WET");
    const illegal = !usedRain && [...used].filter((c) => SLICKS.includes(c)).length < 2;
    const gain = real.total - mine.total;
    // Place the result among the real finishers using their real race times
    const realTimes = model.actual_race_time_s || {};
    const offset = (realTimes[code] ?? real.total) - real.total;
    const myRaceTime = mine.total + offset + (illegal ? 30 : 0);
    const field = Object.entries(realTimes).filter(([c]) => c !== code).map(([, t]) => t);
    const place = field.filter((t) => t < myRaceTime).length + 1;
    const realPlace = (race.results.race || []).find((r) => r.driver_code === code)?.finish_position;
    const label = `${signed(-gain, 1)} s, ${race.name.replace(" Grand Prix", " GP")}`;
    const isBest = !illegal && submit("pitwall-any", gain, label);
    pw.querySelector("#result").innerHTML = `
      <div class="pw-result ${gain >= 0 && !illegal ? "good" : "bad"}">
        <h2>${illegal ? "Penalty: you only used one dry compound (+30 s added)" : gain >= 0 ? `You beat the real strategy by ${Math.abs(gain).toFixed(1)} s` : `The real strategy was ${Math.abs(gain).toFixed(1)} s faster`}</h2>
        <p>Your race: ${raceTime(mine.total)} with ${stints.length - 1} stop${stints.length === 2 ? "" : "s"}. ${code}'s ${weatherMode === "real" ? "real strategy" : "team"} in the same conditions: ${raceTime(real.total)}.${scLap ? ` There was a safety car from lap ${scLap}.` : ""}</p>
        ${weatherMode === "showers" ? `<p>${isBest ? "New best!" : ""}</p>` : `<p>With your strategy ${esc(race.drivers[code]?.name || code)} would have finished about <b>P${place}</b>${realPlace ? ` (really finished P${Math.round(realPlace)})` : ""}.${isBest ? " New best!" : ""}</p>`}
        <button class="btn primary" id="again">Race again</button>
      </div>`;
    pw.querySelector("#again").addEventListener("click", reset);
  };

  cleanup.push(() => clearInterval(timer));
  reset();
}
