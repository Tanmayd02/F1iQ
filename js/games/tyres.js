// Tyres for the race game: grip for each compound as it wears and as the track
// gets wet, and how fast each one wears. No rendering, so it can be tested.
//
// Grip is a multiplier on the car's dry grip (a fresh medium on a dry track = 1).
// Wetness runs from 0 (dry) to 1 (standing water), as in rain.js.

export const COMPOUNDS = {
  SOFT: { short: "S", color: "#ff3b3b", name: "Soft", grip: 1.035, lifeKm: 26 },
  MEDIUM: { short: "M", color: "#ffd23f", name: "Medium", grip: 1.0, lifeKm: 42 },
  HARD: { short: "H", color: "#e8e8e8", name: "Hard", grip: 0.97, lifeKm: 62 },
  INTERMEDIATE: { short: "I", color: "#3ccf4e", name: "Intermediate", grip: 0.92, lifeKm: 40 },
  WET: { short: "W", color: "#2f8fff", name: "Wet", grip: 0.85, lifeKm: 46 },
};
export const ORDER = ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"];
export const isSlick = (c) => c === "SOFT" || c === "MEDIUM" || c === "HARD";

/** Grip multiplier for a compound at this wear (0 new .. 1 worn out, can go past 1) and wetness. */
export function tyreGrip(compound, wear, wet) {
  const c = COMPOUNDS[compound] || COMPOUNDS.MEDIUM;
  const w = Math.max(0, Math.min(1, wet));
  let g;
  if (isSlick(compound)) g = c.grip * (1 - 0.55 * Math.min(1, w * 1.4));
  else if (compound === "INTERMEDIATE") g = w < 0.6 ? 0.92 - 0.1 * w : 0.86 - 0.45 * (w - 0.6);
  else g = w < 0.6 ? 0.85 - 0.08 * w : 0.802 - 0.03 * (w - 0.6);
  // Wear: a gentle fade, then a cliff once the tyre is past its life
  const fade = 0.13 * Math.min(1, wear) ** 1.6;
  const cliff = wear > 1 ? Math.min(0.3, 0.35 * (wear - 1)) : 0;
  return g * (1 - fade - cliff);
}

/**
 * Wear added for `metres` driven. Sliding wears tyres faster; rain tyres wear fast
 * on a dry track. `rate` is the race setting (0 off, 1 normal, 2 fast).
 */
export function wearFor(compound, metres, { slip = 0, wet = 0, rate = 1 } = {}) {
  if (!rate) return 0;
  const c = COMPOUNDS[compound] || COMPOUNDS.MEDIUM;
  let life = c.lifeKm * 1000;
  if (!isSlick(compound) && wet < 0.2) life *= compound === "WET" ? 0.35 : 0.45; // overheating
  return (metres / life) * (1 + Math.min(1, slip) * 3) * rate;
}

/** The tyre that grips best right now, keeping `dry` as the slick of choice. */
export function bestTyre(wet, dry = "MEDIUM") {
  let best = dry; let g = tyreGrip(dry, 0.3, wet);
  for (const c of ["INTERMEDIATE", "WET"]) { const x = tyreGrip(c, 0.3, wet); if (x > g) { best = c; g = x; } }
  return best;
}

/** Wetness at a point in the race: `wet` is per lap (1-based), `lapFloat` is laps done (e.g. 2.4). */
export function wetAt(wet, lapFloat) {
  if (!wet) return 0;
  const k = Math.max(1, Math.floor(lapFloat) + 1);
  const f = lapFloat - Math.floor(lapFloat);
  const a = wet[Math.min(k, wet.length - 1)] || 0; const b = wet[Math.min(k + 1, wet.length - 1)] || 0;
  return a + (b - a) * Math.max(0, f);
}

/** Stretch the real race's lap-by-lap wetness over a race of `laps` laps. */
export function stretchWetness(realWet, laps) {
  const real = realWet.length - 2;
  const out = new Array(laps + 2).fill(0);
  for (let k = 1; k <= laps + 1; k += 1) {
    const x = Math.min(real, Math.max(1, ((k - 0.5) / laps) * real + 0.5));
    const i = Math.floor(x); const f = x - i;
    out[k] = (realWet[i] || 0) * (1 - f) + (realWet[Math.min(real, i + 1)] || 0) * f;
  }
  return out;
}
