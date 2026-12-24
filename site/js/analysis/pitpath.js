// Where the pit lane runs. No public map has it, but every pit stop drives through it, so it is read from a real one.
import { lineCrossings, positionAt } from "./motion.js";

const AWAY = 7; // metres from the middle of the track before a car counts as off it

const spaced = (path, gap) => {
  const out = [path[0]];
  for (const p of path) {
    const last = out[out.length - 1];
    if (Math.hypot(p[0] - last[0], p[1] - last[1]) >= gap) out.push(p);
  }
  return out;
};

/** The middle of the lane as [x, z] in metres every few metres, or null. points: the track's middle line, { x, z }. */
export function pitPath(replay, pits, points) {
  const cell = 40; const grid = new Map();
  points.forEach((p) => { const k = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(p); });
  const fromTrack = (x, z) => {
    let best = Infinity; const cx = Math.floor(x / cell); const cz = Math.floor(z / cell);
    for (let a = -2; a <= 2; a += 1) for (let b = -2; b <= 2; b += 1) for (const p of grid.get(`${cx + a},${cz + b}`) || []) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    return best;
  };
  const runs = [];
  for (const stop of (pits || []).filter((p) => p.lane_duration > 10 && p.lane_duration < 45).slice(0, 14)) {
    const car = replay.cars[stop.driver_code];
    // The timing books a stop on the lap into the pits at some tracks and the lap out at others: look at both lines.
    const crossings = lineCrossings(replay.lap_ends[stop.driver_code]);
    const [before, after] = [crossings[stop.lap_number - 2], crossings[stop.lap_number - 1]];
    if (!car || before == null || after == null) continue;
    let run = []; let best = [];
    for (let t = before - 45; t <= after + 50; t += 0.5) {
      const p = positionAt(car, replay.step, t);
      const spot = p && [p[0] / 10, -p[1] / 10];
      if (spot && fromTrack(...spot) > AWAY) { run.push(spot); if (run.length > best.length) best = run; } else run = [];
    }
    if (best.length < 8) continue;
    const path = spaced(best, 6);
    const length = path.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);
    const holes = path.some((p, i) => i && Math.hypot(p[0] - path[i - 1][0], p[1] - path[i - 1][1]) > 40); // the feed lost the car
    if (length > 120 && length < 1300 && !holes) runs.push({ path, length });
  }
  if (runs.length < 2) return null;
  // The typical stop: the longest may include a trip through a run-off area.
  runs.sort((a, b) => a.length - b.length);
  const { path } = runs[Math.floor(runs.length / 2)];
  // Cars swerve into their box. Averaging along the lane leaves its own line.
  return path.map((_, i) => {
    const near = path.slice(Math.max(0, i - 4), i + 5);
    return [near.reduce((s, p) => s + p[0], 0) / near.length, near.reduce((s, p) => s + p[1], 0) / near.length];
  });
}
