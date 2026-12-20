// Physics for the ghost racer, with no rendering so it can be tested on its own.
// The car runs on the real racing line. The player controls throttle and brakes;
// each corner has a grip limit taken from the real pole lap's minimum speeds.

export const GRIP = 1.03; // you may carry 3% more speed than the real car through corners
const TOLERANCE = 1.5; // m/s over the limit before the car runs wide
const DRAG = 0.00107; // gives a top speed of about 340 km/h
const POWER = 760000 / 798; // W per kg
const TRACTION = 12.5; // m/s² at low speed

export function accel(v, input) {
  const drag = DRAG * v * v;
  if (input.brake) return -(32 + 0.003 * v * v);
  if (input.throttle) return Math.min(TRACTION, POWER / Math.max(v, 1)) - drag;
  return -(1.2 + drag * 1.4);
}

function interp(xs, ys, x) {
  const n = xs.length;
  if (x <= xs[0]) return ys[0];
  if (x >= xs[n - 1]) return ys[n - 1];
  let lo = 0; let hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (xs[mid] <= x) lo = mid; else hi = mid; }
  const f = (x - xs[lo]) / (xs[hi] - xs[lo] || 1);
  return ys[lo] + (ys[hi] - ys[lo]) * f;
}

/**
 * The real pole lap sets the car's envelope: you can go GRIP times its speed anywhere.
 * Braking zones (where the real car slows by more than 25 km/h) are hard limits:
 * arrive too fast and you run wide. Elsewhere the limit just caps your speed.
 */
export function buildCourse(lap, grip = GRIP) {
  const d = lap.d;
  const raw = lap.speed.map((v) => v / 3.6);
  const s = raw.map((_, i) => {
    let sum = 0; let n = 0;
    for (let k = -2; k <= 2; k += 1) { const j = i + k; if (j >= 0 && j < raw.length) { sum += raw[j]; n += 1; } }
    return sum / n;
  });
  const zones = [];
  let i = 0;
  while (i < s.length - 1) {
    if (s[i + 1] < s[i] - 0.05) {
      const start = i;
      while (i < s.length - 1 && s[i + 1] < s[i] + 0.05) i += 1;
      if (s[start] - s[i] > 7) zones.push({ start: d[start], apex: d[i], end: d[i] + 15, apexSpeed: s[i] * grip, entrySpeed: s[start] * grip, index: i });
    }
    i += 1;
  }
  const length = d[d.length - 1];
  const envelope = (x) => interp(d, s, x) * grip;
  const zoneAt = (x) => zones.find((z) => x >= z.start && x <= z.end) || null;
  return { length, zones, envelope, zoneAt, lapTime: lap.lap_time, startSpeed: s[0] * grip, timeAt: (x) => interp(d, lap.t, x) - lap.t[0] };
}

export function brakingDistance(v, target) {
  if (v <= target) return 0;
  const mid = (v + target) / 2;
  return (v * v - target * target) / (2 * (32 + 0.003 * mid * mid));
}

/** The next braking zone, and whether the car must brake now to make it. */
export function nextCorner(state, course) {
  for (const z of course.zones) {
    if (state.d > z.apex) continue;
    const inZone = state.d >= z.start;
    const look = state.d + Math.max(4, state.v * 0.12);
    const target = inZone ? course.envelope(Math.min(look, z.apex)) : z.entrySpeed;
    const dist = inZone ? 0 : z.start - state.d;
    const need = brakingDistance(state.v, target);
    return { zone: z, dist, target, apexSpeed: z.apexSpeed, need, mustBrake: inZone ? state.v > target - 0.3 : need >= dist - 2 };
  }
  return null;
}

export function newState(course) {
  return { d: 0, v: course.startSpeed, t: 0, off: 0, offCount: 0 };
}

/** Advance the car by dt seconds. Returns "off" when it runs wide. */
export function step(state, input, course, dt) {
  let event = null;
  let control = input;
  if (state.off > 0) {
    state.off -= dt;
    control = { throttle: false, brake: false };
  } else if (input.assist) {
    const next = nextCorner(state, course);
    if (next?.mustBrake) control = { throttle: false, brake: true };
  }
  state.v = Math.max(8, state.v + accel(state.v, control) * dt);
  const limit = course.envelope(state.d);
  const hard = course.zoneAt(state.d);
  if (hard && state.off <= 0 && state.v > limit + TOLERANCE) {
    state.v = limit * 0.6;
    state.off = 1.2;
    state.offCount += 1;
    event = "off";
  } else if (state.v > limit) {
    // Engine and grip limit: the car simply can't go faster here
    state.v = hard ? limit + (state.v - limit) * 0.9 : limit;
  }
  state.d += state.v * dt;
  state.t += dt;
  return event;
}

/** An ideal driver: flat out, braking at the last moment. Used to check the model is fair. */
export function idealLap(course, dt = 1 / 120) {
  const state = newState(course);
  while (state.d < course.length && state.t < 600) step(state, { throttle: true, assist: true }, course, dt);
  return state;
}
