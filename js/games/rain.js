// Rain for the pit wall challenge: track wetness lap by lap, and lap times for
// all five compounds (soft, medium, hard, intermediate, full wet) at any wetness.
// Wetness runs from 0 (dry) to 1 (standing water). Intermediates are quickest on
// a damp track (about 0.2 to 0.65), full wets above that, slicks below.

export const ALL_COMPOUNDS = ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"];
export const SLICKS = ["SOFT", "MEDIUM", "HARD"];
const SC_LAPS = 4;
const SC_SLOWDOWN = 1.4;

/** Dry compound pace and wear, filling in any slick the real race didn't use. */
export function dryCompounds(model) {
  const c = model.compounds || {};
  const med = c.MEDIUM || c.HARD || c.SOFT || { offset: 0, deg: 0.05, max_stint: 28 };
  const out = {
    SOFT: c.SOFT || { offset: med.offset - 0.55, deg: Math.max(0.06, (med.deg || 0) * 1.6), max_stint: Math.round((med.max_stint || 28) * 0.65) },
    MEDIUM: c.MEDIUM || { offset: med.offset, deg: Math.max(0.04, med.deg || 0), max_stint: med.max_stint || 28 },
    HARD: c.HARD || { offset: med.offset + 0.45, deg: Math.max(0.025, (med.deg || 0) * 0.6), max_stint: Math.round((med.max_stint || 28) * 1.4) },
  };
  // A race run mostly in the wet has no fitted slick pace: base it on the inters.
  if (!c.MEDIUM && !c.HARD && !c.SOFT && c.INTERMEDIATE) {
    const m = c.INTERMEDIATE.offset - 4;
    out.SOFT.offset = m - 0.55; out.MEDIUM.offset = m; out.HARD.offset = m + 0.45;
  }
  return out;
}

/** Seconds lost to the conditions on this compound at this wetness. */
export function wetPenalty(compound, w) {
  if (compound === "INTERMEDIATE") return w <= 0.45 ? 5 - 10 * w : 0.5 + 30 * (w - 0.45) ** 2 + 8 * (w - 0.45);
  if (compound === "WET") return Math.max(1, 9 - 8 * w);
  return 40 * w ** 1.5; // slicks
}

/** The quickest compound for a given wetness. */
export function bestFor(w, dry = "MEDIUM") {
  let best = dry; let t = wetPenalty(dry, w);
  for (const c of ["INTERMEDIATE", "WET"]) if (wetPenalty(c, w) < t) { best = c; t = wetPenalty(c, w); }
  return best;
}

export function lapTime(model, base, dry, compound, age, w, lap) {
  const medium = dry.MEDIUM.offset;
  let time;
  if (SLICKS.includes(compound)) {
    const tyre = dry[compound];
    const cliffAge = (tyre.max_stint || 30) + 6;
    const cliff = age > cliffAge ? 0.03 * (age - cliffAge) ** 2 : 0;
    time = base + tyre.offset + (tyre.deg || 0) * (age - 1) + cliff;
  } else {
    // Rain tyres overheat and wear fast on a drying track.
    const overheat = w < 0.25 ? (compound === "WET" ? 0.22 : 0.12) * (age - 1) * (0.25 - w) / 0.25 : 0.01 * (age - 1);
    time = base + medium + overheat;
  }
  return time + wetPenalty(compound, w) - model.fuel_s_per_lap * (lap - 1);
}

/** Simulate a strategy lap by lap with wetness wet[lap] (1-based). */
export function simulateWet(model, base, stints, safetyCarLap, wet) {
  const dry = dryCompounds(model);
  const laps = [];
  let lap = 1; let total = 0;
  const scLaps = new Set();
  if (safetyCarLap) for (let i = 0; i < SC_LAPS; i += 1) scLaps.add(safetyCarLap + i);
  stints.forEach((stint, index) => {
    for (let age = 1; age <= stint.laps && lap <= model.laps; age += 1, lap += 1) {
      const w = wet[lap] || 0;
      let time = lapTime(model, base, dry, stint.compound, age, w, lap);
      if (scLaps.has(lap)) time = Math.max(time, (base + dry.MEDIUM.offset) * SC_SLOWDOWN);
      if (age === 1 && index > 0) time += scLaps.has(lap) || scLaps.has(lap - 1) ? (model.sc_pit_loss_s || model.pit_loss_s * 0.6) : model.pit_loss_s;
      if (lap === 1) time += 4;
      laps.push({ lap, time, compound: stint.compound, age, wet: w });
      total += time;
    }
  });
  return { laps, total, complete: lap > model.laps };
}

/** Real wetness lap by lap, read from the tyres the field really used. */
export function realWetness(race, laps) {
  const field = race.sessions?.race?.laps || {};
  const wet = new Array(laps + 2).fill(0);
  const times = [];
  for (let k = 1; k <= laps; k += 1) {
    let n = 0; let inter = 0; let full = 0; const lapTimes = [];
    for (const d of Object.values(field)) {
      const i = d.lap?.indexOf(k);
      if (i == null || i < 0) continue;
      n += 1;
      if (d.tyre?.[i] === "I") inter += 1;
      if (d.tyre?.[i] === "W") full += 1;
      if (d.time?.[i]) lapTimes.push(d.time[i]);
    }
    lapTimes.sort((a, b) => a - b);
    times[k] = lapTimes[Math.floor(lapTimes.length / 2)] || null;
    wet[k] = n ? (inter / n) * 0.45 + (full / n) * 0.85 : 0;
  }
  // Very slow laps on rain tyres mean heavier rain than the tyre choice alone says.
  const dryish = times.filter((t, k) => t && wet[k] < 0.05).sort((a, b) => a - b);
  const ref = dryish[Math.floor(dryish.length / 4)] || Math.min(...times.filter(Boolean));
  for (let k = 1; k <= laps; k += 1) {
    if (wet[k] > 0.2 && times[k] && ref) wet[k] = Math.min(1, wet[k] + Math.max(0, times[k] / ref - 1.12) * 0.8);
  }
  wet[laps + 1] = wet[laps];
  return wet;
}

/** Random showers: one or two spells of rain that build, then dry out. */
export function randomWetness(laps, rng = Math.random) {
  const wet = new Array(laps + 2).fill(0);
  const spells = rng() < 0.6 ? 1 : 2;
  for (let s = 0; s < spells; s += 1) {
    const start = 2 + Math.floor(rng() * Math.max(1, laps * 0.75));
    const length = 5 + Math.floor(rng() * laps * 0.35);
    const peak = 0.3 + rng() * 0.65;
    for (let k = 1; k <= laps; k += 1) {
      const into = k - start;
      if (into < 0) continue;
      let w;
      if (into < 3) w = peak * (into + 1) / 3; // building
      else if (into < length) w = peak;
      else w = Math.max(0, peak - (into - length) * 0.06); // drying line
      wet[k] = Math.max(wet[k], w);
    }
  }
  wet[laps + 1] = wet[laps];
  return wet;
}

/**
 * The real team's plan, adapting to the weather: they follow the real stint
 * lengths in the dry, and switch tyres when the conditions call for it.
 */
export function rivalStrategy(model, actual, wet) {
  const stints = [];
  let planIndex = 0; let planLeft = actual[0]?.laps || model.laps;
  let current = null; let age = 0;
  for (let k = 1; k <= model.laps; k += 1) {
    const w = wet[k - 1] ?? 0; // they see the track as it was last lap
    const plan = actual[Math.min(planIndex, actual.length - 1)]?.compound || "MEDIUM";
    const planSlick = SLICKS.includes(plan) ? plan : "MEDIUM";
    let want = current || (wet[1] > 0.18 ? bestFor(wet[1], planSlick) : planSlick);
    const best = bestFor(w, planSlick);
    if (current && k > 1) {
      const loss = wetPenalty(current, w) - wetPenalty(best, w);
      if (loss > 3) want = best === planSlick || SLICKS.includes(best) ? planSlick : best;
      else if (SLICKS.includes(current) && planLeft <= 0 && planIndex < actual.length - 1 && w < 0.15) {
        planIndex += 1; planLeft = actual[planIndex].laps;
        want = SLICKS.includes(actual[planIndex].compound) ? actual[planIndex].compound : planSlick;
        if (want === current) want = current === "HARD" ? "MEDIUM" : "HARD";
      }
    }
    if (want !== current) { stints.push({ compound: want, laps: 0 }); current = want; age = 0; }
    stints[stints.length - 1].laps += 1; age += 1;
    if (SLICKS.includes(current)) planLeft -= 1;
  }
  return stints;
}
