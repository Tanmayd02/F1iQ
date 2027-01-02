import { esc, lapTime, raceTime, signed, tyreBadge, TYRE_COLORS } from "../data.js";
import { lineChart } from "../charts.js";
import { onResize } from "../lifecycle.js";

const SC_LAPS = 4;
const SC_SLOWDOWN = 1.4;

/**
 * Race-time model, fitted per race from real lap times:
 *   lap = driver base + compound offset + wear × (tyre age − 1) − fuel × (lap − 1) [+ cliff]
 * Each pit stop costs the pit lane time loss (less under a safety car).
 */
export function simulate(model, base, stints, safetyCarLap = null) {
  const laps = [];
  let lap = 1;
  let total = 0;
  const scLaps = new Set();
  if (safetyCarLap) for (let i = 0; i < SC_LAPS; i += 1) scLaps.add(safetyCarLap + i);
  stints.forEach((stint, index) => {
    const tyre = model.compounds[stint.compound];
    for (let age = 1; age <= stint.laps && lap <= model.laps; age += 1, lap += 1) {
      const cliffAge = (tyre?.max_stint || 30) + 6;
      const cliff = age > cliffAge ? 0.03 * (age - cliffAge) ** 2 : 0;
      let time = base + (tyre?.offset || 0) + (tyre?.deg || 0) * (age - 1) - model.fuel_s_per_lap * (lap - 1) + cliff;
      if (scLaps.has(lap)) time = Math.max(time, base * SC_SLOWDOWN);
      if (age === 1 && index > 0) {
        time += scLaps.has(lap) || scLaps.has(lap - 1) ? (model.sc_pit_loss_s || model.pit_loss_s * 0.6) : model.pit_loss_s;
      }
      if (lap === 1) time += 4; // standing start
      laps.push({ lap, time, compound: stint.compound, age });
      total += time;
    }
  });
  return { laps, total, complete: lap > model.laps };
}

function legal(stints, dry) {
  if (!dry) return true;
  return new Set(stints.map((s) => s.compound)).size >= 2;
}

export function optimise(model, base, safetyCarLap = null, limit = 6) {
  const compounds = Object.keys(model.compounds).filter((c) => ["SOFT", "MEDIUM", "HARD"].includes(c));
  const dry = compounds.length > 0;
  const options = dry ? compounds : Object.keys(model.compounds);
  const total = model.laps;
  const maxStint = (c) => Math.min(total, (model.compounds[c].max_stint || 30) + 8);
  const minStint = 5;
  const results = [];
  const push = (stints) => {
    if (!legal(stints, dry)) return;
    if (stints.some((s) => s.laps > maxStint(s.compound) || s.laps < minStint)) return;
    const sim = simulate(model, base, stints, safetyCarLap);
    results.push({ stints, total: sim.total });
  };
  for (const c1 of options) for (const c2 of options) {
    for (let l1 = minStint; l1 <= total - minStint; l1 += 1) {
      push([{ compound: c1, laps: l1 }, { compound: c2, laps: total - l1 }]);
    }
  }
  for (const c1 of options) for (const c2 of options) for (const c3 of options) {
    for (let l1 = minStint; l1 <= total - 2 * minStint; l1 += 1) {
      for (let l2 = minStint; l1 + l2 <= total - minStint; l2 += 1) {
        push([{ compound: c1, laps: l1 }, { compound: c2, laps: l2 }, { compound: c3, laps: total - l1 - l2 }]);
      }
    }
  }
  results.sort((x, y) => x.total - y.total);
  // Keep the best split for each set of compounds.
  const seen = new Set();
  return results.filter((r) => {
    // The model treats H-S and S-H much the same, so show one of each mix of tyres.
    const key = r.stints.map((s) => s.compound).sort().join("-");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, limit);
}

const describe = (stints) => stints.map((s) => `${s.compound[0]}${s.laps}`).join(" → ");

export function renderStrategy({ race, target }) {
  const model = race.strategy;
  const finishers = (race.results.race || []).map((r) => r.driver_code).filter((c) => model.driver_base_s[c]);
  let driver = finishers[0] || Object.keys(model.driver_base_s)[0];
  let safetyCarLap = null;
  const actualFor = (code) => (model.actual_strategies[code] || []).filter((s) => model.compounds[s.compound]).map((s) => ({ ...s }));
  let stints = actualFor(driver);
  const compounds = Object.keys(model.compounds);

  target.innerHTML = `
    ${model.wet ? '<div class="panel" style="border-color:#2f8fff"><b>Wet or mixed race.</b> The model assumes steady conditions, so changing weather makes its numbers unreliable here. It works best for dry races.</div>' : ""}
    <div class="grid cols-2">
      <div class="panel">
        <h2>What-if strategy</h2>
        <div class="controls">
          <label>Driver <select id="driver">${Object.keys(model.driver_base_s).sort().map((c) => `<option ${c === driver ? "selected" : ""}>${c}</option>`).join("")}</select></label>
          <label>Safety car on lap <input type="number" id="sc" min="0" max="${model.laps}" placeholder="none" style="width:80px"></label>
        </div>
        <div class="timeline" id="timeline" title="Drag a pit stop to move it, tap a stint to change tyre"></div>
        <div class="note" style="margin:-4px 0 10px">Drag the white pit-stop markers to move a stop. Tap a stint to change its tyre.</div>
        <div class="sim-stints" id="stints"></div>
        <div class="controls">
          <button class="btn" id="add">+ Add stint</button>
          <button class="btn" id="actual">Reset to real strategy</button>
          <button class="btn primary" id="best">Find fastest strategy</button>
        </div>
        <div id="check" class="note"></div>
      </div>
      <div class="panel">
        <h2>Predicted race</h2>
        <div id="outcome"></div>
        <div id="best-list" style="margin-top:12px"></div>
      </div>
    </div>
    <div class="panel"><h2>Lap by lap</h2><div id="chart"></div></div>
    <div class="panel"><h2>Model for this race</h2><div id="model"></div>
      <p class="note">Fitted from this race's clean laps. Lap time = driver's typical pace + compound pace + tyre wear × tyre age − fuel burn (${model.fuel_s_per_lap}s a lap) + a tyre cliff past the longest stint anyone ran. Each stop costs ${model.pit_loss_s.toFixed(1)} s in the pit lane${model.sc_pit_loss_s ? ` (${model.sc_pit_loss_s.toFixed(1)} s under a safety car)` : ""}. It ignores traffic, track position and weather changes, so treat it as a what-if, not a prediction. Dry races need two different compounds.</p></div>`;

  const drawModel = () => {
    target.querySelector("#model").innerHTML = `<div class="table-wrap"><table><thead><tr><th>Compound</th><th class="num">Pace vs typical lap</th><th class="num">Wear per lap</th><th class="num">Longest stint</th><th class="num">Clean laps used</th></tr></thead><tbody>
      ${Object.entries(model.compounds).map(([c, m]) => `<tr><td>${tyreBadge(c)} ${c}</td><td class="num">${signed(m.offset)}</td><td class="num">${signed(m.deg)}</td><td class="num">${m.max_stint}</td><td class="num">${m.laps_used}</td></tr>`).join("")}
      </tbody></table></div>`;
  };

  const drawStints = () => {
    target.querySelector("#stints").innerHTML = stints.map((s, i) => `
      <div class="stint-edit">
        <span class="muted" style="width:56px">Stint ${i + 1}</span>
        <select data-i="${i}" class="compound">${compounds.map((c) => `<option ${c === s.compound ? "selected" : ""}>${c}</option>`).join("")}</select>
        <input type="number" data-i="${i}" class="laps" min="1" max="${model.laps}" value="${s.laps}"> laps
        ${tyreBadge(s.compound)}
        ${stints.length > 1 ? `<button class="btn remove" data-i="${i}">✕</button>` : ""}
      </div>`).join("");
    target.querySelectorAll(".compound").forEach((el) => el.addEventListener("change", () => { stints[+el.dataset.i].compound = el.value; update(); }));
    target.querySelectorAll(".laps").forEach((el) => el.addEventListener("change", () => { stints[+el.dataset.i].laps = Math.max(1, +el.value || 1); update(); }));
    target.querySelectorAll(".remove").forEach((el) => el.addEventListener("click", () => { stints.splice(+el.dataset.i, 1); update(); }));
  };

  const timeline = target.querySelector("#timeline");
  const drawTimeline = () => {
    let lap = 0;
    timeline.innerHTML = stints.map((s, i) => {
      const left = (lap / model.laps) * 100;
      lap += s.laps;
      return `<div class="tl-stint" data-i="${i}" style="left:${left}%;width:${(s.laps / model.laps) * 100}%;background:${TYRE_COLORS[s.compound] || "#888"}"><span>${s.compound[0]} ${s.laps}</span></div>
        ${i < stints.length - 1 ? `<div class="tl-pit" style="left:${(lap / model.laps) * 100}%"><em>L${lap}</em></div>` : ""}`;
    }).join("");
  };
  let drag = null;
  timeline.addEventListener("pointerdown", (e) => {
    const rect = timeline.getBoundingClientRect();
    const x = e.clientX - rect.left;
    let lap = 0; let best = null; let bestD = 16;
    stints.slice(0, -1).forEach((st, i) => { lap += st.laps; const px = (lap / model.laps) * rect.width; if (Math.abs(px - x) < bestD) { bestD = Math.abs(px - x); best = i; } });
    if (best == null) {
      const stint = e.target.closest(".tl-stint");
      if (stint) {
        const st = stints[+stint.dataset.i];
        st.compound = compounds[(compounds.indexOf(st.compound) + 1) % compounds.length];
        update();
      }
      return;
    }
    drag = best;
    timeline.setPointerCapture(e.pointerId);
  });
  let pending = false;
  timeline.addEventListener("pointermove", (e) => {
    if (drag == null) return;
    const rect = timeline.getBoundingClientRect();
    const lapAt = Math.round(((e.clientX - rect.left) / rect.width) * model.laps);
    const before = stints.slice(0, drag).reduce((a, st) => a + st.laps, 0);
    const pair = stints[drag].laps + stints[drag + 1].laps;
    const first = Math.max(1, Math.min(pair - 1, lapAt - before));
    if (first === stints[drag].laps) return;
    stints[drag].laps = first;
    stints[drag + 1].laps = pair - first;
    if (!pending) { pending = true; requestAnimationFrame(() => { pending = false; update(); }); }
  });
  const endDrag = () => { drag = null; };
  timeline.addEventListener("pointerup", endDrag);
  timeline.addEventListener("pointercancel", endDrag);

  const update = () => {
    drawStints();
    drawTimeline();
    const base = model.driver_base_s[driver];
    const used = stints.reduce((a, s) => a + s.laps, 0);
    const check = target.querySelector("#check");
    if (used !== model.laps) {
      check.innerHTML = `<span class="bad">Stints add up to ${used} laps; the race is ${model.laps} laps.</span>`;
    } else if (!legal(stints, compounds.some((c) => ["SOFT", "MEDIUM", "HARD"].includes(c)))) {
      check.innerHTML = '<span class="bad">Dry races need at least two different compounds.</span>';
    } else check.textContent = `${stints.length - 1} stop${stints.length === 2 ? "" : "s"} · ${describe(stints)}`;

    const mine = simulate(model, base, stints, safetyCarLap);
    const actualStints = actualFor(driver);
    const actualSim = actualStints.length ? simulate(model, base, actualStints, safetyCarLap) : null;
    const real = model.actual_race_time_s[driver];
    const delta = actualSim ? mine.total - actualSim.total : null;
    target.querySelector("#outcome").innerHTML = `
      <div class="result-big">${raceTime(mine.total)}</div>
      <div class="muted">${esc(driver)} with ${esc(describe(stints))}</div>
      <table style="margin-top:12px"><tbody>
        ${actualSim ? `<tr><td>Model, real strategy (${esc(describe(actualStints))})</td><td class="num">${raceTime(actualSim.total)}</td></tr>
        <tr><td>Your strategy vs real strategy</td><td class="num ${delta < 0 ? "good" : delta > 0 ? "bad" : ""}"><b>${signed(delta, 1)} s</b></td></tr>` : ""}
        ${real ? `<tr><td>Real race time (sum of laps)</td><td class="num">${raceTime(real)}</td></tr>` : ""}
      </tbody></table>`;

    const realLaps = race.sessions.race?.laps[driver];
    const series = [
      { name: "Your strategy", color: "#ffd23f", width: 2.5, xs: mine.laps.map((l) => l.lap), ys: mine.laps.map((l) => l.time), extra: mine.laps.map((l) => `${l.compound[0]} ${l.age}L`) },
    ];
    if (actualSim) series.push({ name: "Real strategy (model)", color: "#a9b6d6", dashed: true, xs: actualSim.laps.map((l) => l.lap), ys: actualSim.laps.map((l) => l.time) });
    if (realLaps) series.push({ name: "Real lap times", color: race.drivers[driver]?.color || "#4fc3f7", xs: realLaps.lap, ys: realLaps.time });
    const times = mine.laps.map((l) => l.time).sort((x, y) => x - y);
    lineChart(target.querySelector("#chart"), series, {
      height: 340, legend: true, xLabel: "Lap", yLabel: "Lap time", yFormat: lapTime, tooltipTitle: (x) => `Lap ${x}`,
      yMax: times[Math.floor(times.length * 0.9)] + 6, yMin: times[0] - 1.5,
    });
  };

  target.querySelector("#driver").addEventListener("change", (e) => {
    driver = e.target.value;
    stints = actualFor(driver);
    if (!stints.length) stints = [{ compound: compounds[0], laps: model.laps }];
    target.querySelector("#best-list").innerHTML = "";
    update();
  });
  target.querySelector("#sc").addEventListener("change", (e) => { safetyCarLap = Number(e.target.value) || null; update(); });
  target.querySelector("#add").addEventListener("click", () => {
    const last = stints[stints.length - 1];
    const half = Math.max(1, Math.floor(last.laps / 2));
    last.laps -= half;
    stints.push({ compound: compounds.find((c) => c !== last.compound) || last.compound, laps: half });
    update();
  });
  target.querySelector("#actual").addEventListener("click", () => { stints = actualFor(driver); update(); });
  target.querySelector("#best").addEventListener("click", () => {
    const list = optimise(model, model.driver_base_s[driver], safetyCarLap);
    const box = target.querySelector("#best-list");
    box.innerHTML = `<h3>Fastest strategies by the model</h3><table><tbody>${list.map((r, i) => `
      <tr><td>${r.stints.map((s) => `<span style="color:${TYRE_COLORS[s.compound]}">${s.compound[0]}</span>${s.laps}`).join(" → ")}</td>
      <td class="num">${raceTime(r.total)}</td><td class="num muted">${i ? `+${(r.total - list[0].total).toFixed(1)}s` : ""}</td>
      <td><button class="btn use" data-i="${i}">Use</button></td></tr>`).join("")}</tbody></table>`;
    box.querySelectorAll(".use").forEach((b) => b.addEventListener("click", () => { stints = list[+b.dataset.i].stints.map((s) => ({ ...s })); update(); }));
  });

  if (!stints.length) stints = [{ compound: compounds[0], laps: model.laps }];
  drawModel();
  update();
  onResize(update);
}
