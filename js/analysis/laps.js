// Lining up qualifying laps so they can be compared at the same place on track.
//
// The timing feed gives speed about four times a second. Adding speed up into distance drifts by a few
// dozen metres a lap, differently for each car, which is worth up to a second in a slow corner. So each
// lap is pinned twice: every car is at the same place when it crosses a sector line (official times), and
// within a sector its corners are matched to the reference lap by the shape of the speed trace.

/** Value of ys at x on a rising xs, straight lines between points, held flat past the ends. */
export function interpolate(xs, ys, x) {
  const n = xs.length;
  if (!n) return null;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0; let hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const f = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + (ys[hi] - ys[lo]) * f;
}

/** The first reading comes a moment after the line, but the distance count starts at 0 there. Add the bit already covered. */
function fromLine(lap) {
  const lead = Math.max(0, ((lap.t[0] || 0) * (lap.speed?.[0] || 0)) / 3.6 - lap.d[0]);
  return lead ? { ...lap, d: lap.d.map((d) => d + lead) } : lap;
}

/** Track position for a spot before the first reading: carry on straight back, so cars don't wait on the line. */
const before = (d, values, x) => values[0] - ((values[3] - values[0]) * (d[0] - x)) / (d[3] - d[0]);

/** The feed misses the first and last moments of a lap: start at 0 on the line and run on to the official lap time. */
function closeEnds(lap) {
  const { d, t } = lap;
  let first = 0;
  while (first < t.length - 1 && t[first + 1] === t[0]) first += 1;
  const keep = t.map((v, i) => i).filter((i) => i > first && t[i] < lap.lap_time && (i === 0 || t[i] > t[i - 1]));
  const last = keep[keep.length - 1];
  const speed = lap.speed?.[last] || 200;
  return {
    t: [0, ...keep.map((i) => t[i]), lap.lap_time],
    d: [0, ...keep.map((i) => d[i]), d[last] + Math.max(1, ((lap.lap_time - t[last]) * speed) / 3.6)],
  };
}

/** Official times at the sector lines of one lap, or null when a sector is missing. */
export function sectorMarks(laps, lapNumber) {
  const i = laps?.lap?.indexOf(lapNumber) ?? -1;
  if (i < 0 || laps.s1[i] == null || laps.s2[i] == null || laps.s3[i] == null) return null;
  return [laps.s1[i], laps.s1[i] + laps.s2[i]];
}

/** Distances where the reference lap is slowest through each real corner. */
function corners(d, speed) {
  const out = [];
  for (let i = 15; i < d.length - 15; i += 1) {
    const near = speed.slice(i - 12, i + 13);
    if (speed[i] !== Math.min(...near) || speed[i] > Math.max(...near) - 50) continue;
    if (!out.length || d[i] - out[out.length - 1] >= 60) out.push(d[i]);
  }
  return out;
}

/** How far this lap's speed trace is shifted at one corner, in metres (positive: its count runs ahead). */
function cornerShift(at, refSpeed, lapSpeed) {
  let best = 0; let bestError = Infinity;
  const target = [];
  for (let k = -12; k <= 12; k += 1) target.push(refSpeed(at + k * 10));
  for (let shift = -70; shift <= 70; shift += 2) {
    let error = 0;
    for (let k = -12; k <= 12; k += 1) error += (lapSpeed(at + k * 10 + shift) - target[k + 12]) ** 2;
    error *= 1 + (shift / 200) ** 2; // between equal fits, prefer the smaller move
    if (error < bestError) { bestError = error; best = shift; }
  }
  return best;
}

const CHANNELS = ["speed", "throttle", "brake", "gear", "rpm", "drs", "x", "y"];
const STEPPED = new Set(["brake", "gear", "drs"]);

/**
 * laps: { code: lap } from quali.json. sessionLaps: race.json sessions.qualifying.laps.
 * Returns { code: lap } on the reference lap's distance grid, so index i is the same spot for everyone.
 */
export function alignLaps(laps, sessionLaps, reference) {
  laps = Object.fromEntries(Object.entries(laps).map(([code, lap]) => [code, fromLine(lap)]));
  const ref = laps[reference];
  const refEnds = closeEnds(ref);
  const length = refEnds.d[refEnds.d.length - 1];
  const step = ref.d[1] - ref.d[0] || 10;
  const grid = [];
  for (let x = 0; x < length; x += step) grid.push(Math.round(x));
  grid.push(Math.round(length));
  const refMarks = sectorMarks(sessionLaps?.[reference], ref.lap);
  const out = {};
  for (const [code, lap] of Object.entries(laps)) {
    const ends = closeEnds(lap);
    const own = ends.d[ends.d.length - 1];
    const marks = sectorMarks(sessionLaps?.[code], lap.lap);
    const at = (time) => interpolate(ends.t, ends.d, time);
    const refAt = (time) => interpolate(refEnds.t, refEnds.d, time);
    // Distance on the reference lap -> distance in this car's own count: sector lines first, then corners.
    const from = [0, ...(marks && refMarks ? refMarks.map(refAt) : []), length];
    const to = [0, ...(marks && refMarks ? marks.map(at) : []), own];
    if (code !== reference && lap.speed?.length && ref.speed?.length) {
      const refSpeed = (x) => interpolate(ref.d, ref.speed, x);
      const lapSpeed = (x) => interpolate(lap.d, lap.speed, interpolate(from, to, x));
      const pins = corners(ref.d, ref.speed).map((x) => [x, interpolate(from, to, x + cornerShift(x, refSpeed, lapSpeed))]);
      for (const [x, y] of pins) {
        const i = from.findIndex((v) => v > x);
        // Leave room round every pin, so the order of places never flips.
        if (i < 1 || x - from[i - 1] < 30 || from[i] - x < 30 || y - to[i - 1] < 20 || to[i] - y < 20) continue;
        from.splice(i, 0, x); to.splice(i, 0, y);
      }
    }
    const spots = grid.map((x) => interpolate(from, to, x));
    const next = { ...lap, d: grid, t: spots.map((x) => interpolate(ends.d, ends.t, x)) };
    for (const key of CHANNELS) {
      const values = lap[key];
      if (!values?.length) continue;
      next[key] = STEPPED.has(key)
        ? spots.map((x) => values[Math.max(0, Math.min(values.length - 1, Math.round((x - lap.d[0]) / step)))])
        : spots.map((x) => ((key === "x" || key === "y") && x < lap.d[0] ? before(lap.d, values, x) : interpolate(lap.d, values, x)));
    }
    out[code] = next;
  }
  return out;
}

/** Laps with enough telemetry to draw. The feed sometimes returns an empty lap. */
export const usableLaps = (laps) => Object.fromEntries(Object.entries(laps || {}).filter(([, l]) => l.d?.length > 50 && l.x?.length > 50));

/** The lap to use as the ruler: the one whose length is typical, since a feed dropout makes a lap come out short. */
export function rulerLap(laps) {
  const lengths = Object.entries(laps).map(([code, lap]) => { const { d } = closeEnds(fromLine(lap)); return [code, d[d.length - 1]]; }).sort((a, b) => a[1] - b[1]);
  return lengths[Math.floor(lengths.length / 2)]?.[0];
}

/** Seconds behind the reference at every point. Null where the feed dropped out and the number can't be right. */
export function gapTrace(lap, reference) {
  const limit = 1.2 + Math.abs(lap.lap_time - reference.lap_time);
  const gaps = lap.t.map((t, i) => t - reference.t[i]);
  const bad = gaps.map((g) => Math.abs(g) > limit);
  // The feed drifts away and back around a dropout, so drop 200 m either side too.
  return gaps.map((g, i) => (bad.slice(Math.max(0, i - 20), i + 21).some(Boolean) ? null : g));
}

/** Fastest driver through each of `count` equal slices of the lap. */
export function miniSectors(laps, count) {
  const codes = Object.keys(laps);
  const { d } = laps[codes[0]];
  const size = d[d.length - 1] / count;
  return Array.from({ length: count }, (_, s) => {
    const times = codes.map((code) => interpolate(laps[code].d, laps[code].t, (s + 1) * size) - interpolate(laps[code].d, laps[code].t, s * size));
    const middle = [...times].sort((a, b) => a - b)[Math.floor(times.length / 2)];
    // A slice more than a second off everyone else's is a hole in the feed, not a fast corner.
    let best = null;
    times.forEach((time, i) => { if (Math.abs(time - middle) < 1 && (best == null || time < times[best])) best = i; });
    return { d0: s * size, d1: (s + 1) * size, code: codes[best ?? 0], time: times[best ?? 0] };
  });
}
