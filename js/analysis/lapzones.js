// Braking, acceleration and driver-against-driver numbers from qualifying telemetry, for the 3D race view.
import { interpolate } from "./laps.js";

const G = 9.81;
/** The feed only says brake on or off. Values in between come from filling in between readings. */
export const braking = (value) => value > 50;

/**
 * Where a lap brakes. Each zone: { i0, i1, d, from, to }: first and last reading, distance, speed going in and slowest speed out.
 * Brushes of the brake that take off less than minDrop km/h are left out.
 */
export function brakingZones(lap, minDrop = 40) {
  const zones = []; const n = lap.d.length;
  for (let i = 0; i < n; i += 1) {
    if (!braking(lap.brake[i])) continue;
    let end = i;
    for (let k = i; k < n && k <= end + 3; k += 1) if (braking(lap.brake[k])) end = k; // a gap of 30 m or less is one zone
    const from = Math.max(...lap.speed.slice(Math.max(0, i - 2), i + 1));
    const to = Math.min(...lap.speed.slice(i, Math.min(n, end + 4)));
    if (from - to >= minDrop) zones.push({ i0: i, i1: end, d: lap.d[i], from: Math.round(from), to: Math.round(to) });
    i = end;
  }
  return zones;
}

/** Forwards pull in g at a distance, worked out from how the speed changes over 40 m. Negative when braking. */
export function pull(lap, d) {
  const a = Math.max(lap.d[0], d - 20); const b = Math.min(lap.d[lap.d.length - 1], d + 20);
  if (b - a < 10) return 0;
  const va = interpolate(lap.d, lap.speed, a) / 3.6; const vb = interpolate(lap.d, lap.speed, b) / 3.6;
  return (vb * vb - va * va) / (2 * (b - a) * G);
}

/** Official sector times of two qualifying laps side by side. [{ name, a, b, gap }], gap positive when b is slower. */
export function sectorsBetween(sessionLaps, a, lapA, b, lapB) {
  const row = (code, number) => {
    const l = sessionLaps?.[code]; const i = l?.lap?.indexOf(number) ?? -1;
    return i < 0 ? [null, null, null] : [l.s1[i], l.s2[i], l.s3[i]];
  };
  const [ra, rb] = [row(a, lapA), row(b, lapB)];
  return ["S1", "S2", "S3"].map((name, i) => ({ name, a: ra[i], b: rb[i], gap: ra[i] != null && rb[i] != null ? rb[i] - ra[i] : null }));
}

/** Who is quicker through each of count equal slices of two aligned laps: [{ d0, d1, first }], first true for a, null when level. */
export function slices(a, b, count = 30) {
  const length = a.d[a.d.length - 1];
  return Array.from({ length: count }, (_, s) => {
    const d0 = (s * length) / count; const d1 = ((s + 1) * length) / count;
    const time = (lap) => interpolate(lap.d, lap.t, d1) - interpolate(lap.d, lap.t, d0);
    const gap = time(b) - time(a);
    return { d0, d1, first: Math.abs(gap) < 0.002 || Math.abs(gap) > 1 ? null : gap > 0 }; // over a second is a hole in the feed
  });
}
