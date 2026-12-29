// Free-driving physics for the race game, with no rendering so it can be tested.
// A simple single-track ("bicycle") car model: throttle, brakes, steering, aero grip
// that grows with speed, understeer when you ask for more grip than the tyres have,
// and less grip on kerbs and grass.

import { accel, DRAG } from "./ghostcore.js";

export const HALF_WIDTH = 6.5; // m
const KERB = 1.4;
const WALL = 13.5;
const WHEELBASE = 3.6;
// The player's car pulls a little harder than the rivals' model: more traction out of
// slow corners and less drag, so exits and straights feel quick.
const PLAYER_TRACTION = 14.5; // m/s²
const PLAYER_POWER = 780000 / 798;
const PLAYER_DRAG = DRAG * 0.96;
function playerAccel(v, input) {
  if (!input.throttle || input.brake) return accel(v, input);
  return Math.min(PLAYER_TRACTION, PLAYER_POWER / Math.max(v, 1)) - PLAYER_DRAG * v * v;
}

/** Lateral grip in m/s² at speed v (m/s): mechanical grip plus downforce. */
export function gripAt(v, surface = "track") {
  const base = Math.min(52, 17 + 0.0048 * v * v);
  // Kerbs are grippy painted concrete: you can use them, as in a real car
  return surface === "grass" ? base * 0.4 : surface === "kerb" ? base * 1.02 : base;
}

/**
 * The track as a closed centre line of points [{x, y, z}] (metres, scene axes).
 * Returns a helper that finds where a car is relative to it.
 */
export function makeTrack(points) {
  const n = points.length;
  const cumulative = [0];
  for (let i = 1; i < n; i += 1) cumulative.push(cumulative[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  const length = cumulative[n - 1] + Math.hypot(points[0].x - points[n - 1].x, points[0].z - points[n - 1].z);
  // Coarse grid for nearest-point lookups
  const cell = 30;
  const grid = new Map();
  points.forEach((p, i) => {
    const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
    if (!grid.has(key)) grid.set(key, []);
    grid.get(key).push(i);
  });
  const nearestIndex = (x, z, hint = -1) => {
    let best = -1; let bestD = Infinity;
    if (hint >= 0) {
      for (let o = -6; o <= 6; o += 1) {
        const i = (hint + o + n) % n; const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2;
        if (d < bestD) { bestD = d; best = i; }
      }
      if (bestD < 40 * 40) return best;
    }
    const cx = Math.floor(x / cell); const cz = Math.floor(z / cell);
    for (let r = 1; r <= 3; r += 1) {
      for (let dx = -r; dx <= r; dx += 1) for (let dz = -r; dz <= r; dz += 1) {
        for (const i of grid.get(`${cx + dx},${cz + dz}`) || []) {
          const d = (points[i].x - x) ** 2 + (points[i].z - z) ** 2;
          if (d < bestD) { bestD = d; best = i; }
        }
      }
      if (best >= 0) break;
    }
    if (best < 0) points.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bestD) { bestD = d; best = i; } });
    return best;
  };
  /** Where (x, z) is: segment index, distance along the lap, signed offset (+ = left), height, track heading. */
  const locate = (x, z, hint) => {
    const i = nearestIndex(x, z, hint);
    // Project onto the segment before or after the nearest point
    let bestT = 0; let bestA = i; let bestOff = 0; let bestD = Infinity;
    for (const a of [(i - 1 + n) % n, i]) {
      const b = (a + 1) % n;
      const ax = points[a].x; const az = points[a].z;
      const sx = points[b].x - ax; const sz = points[b].z - az;
      const len2 = sx * sx + sz * sz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * sx + (z - az) * sz) / len2));
      const px = ax + sx * t; const pz = az + sz * t;
      const d = (x - px) ** 2 + (z - pz) ** 2;
      if (d < bestD) {
        bestD = d; bestT = t; bestA = a;
        const len = Math.sqrt(len2);
        // left of travel is (sz, -sx)/len in scene axes (x east, z south)
        bestOff = ((x - px) * (sz / len) + (z - pz) * (-sx / len));
      }
    }
    const b = (bestA + 1) % n;
    const segLen = (b === 0 ? length : cumulative[b]) - cumulative[bestA];
    const y = points[bestA].y + (points[b].y - points[bestA].y) * bestT;
    const heading = Math.atan2(points[b].x - points[bestA].x, points[b].z - points[bestA].z);
    return { index: bestA, along: cumulative[bestA] + segLen * bestT, offset: bestOff, y, heading };
  };
  // Safe speed at each point from the centre line's curvature (the racing line is
  // straighter, so allow a bit more grip than the centre line suggests).
  // Neighbours about 10 m away on each side, so tight hairpins aren't smoothed out.
  const away = (i, dir) => { let j = i; let d = 0; for (let k = 0; k < 8 && d < 10; k += 1) { const nj = (j + dir + n) % n; d += Math.hypot(points[nj].x - points[j].x, points[nj].z - points[j].z); j = nj; } return points[j]; };
  const vmax = points.map((p, i) => {
    const a = away(i, -1); const c = away(i, 1);
    const ab = Math.hypot(p.x - a.x, p.z - a.z); const bc = Math.hypot(c.x - p.x, c.z - p.z); const ac = Math.hypot(c.x - a.x, c.z - a.z);
    const cross = Math.abs((p.x - a.x) * (c.z - a.z) - (p.z - a.z) * (c.x - a.x));
    const k = (2 * cross) / Math.max(ab * bc * ac, 1e-6); // 1 / radius
    const kk = k;
    return kk > 0.0048 ? Math.min(100, 0.97 * Math.sqrt(17 / (kk - 0.0048))) : 100;
  });
  /** Index of the point at distance `along` into the lap. */
  const indexAt = (along) => {
    const s = ((along % length) + length) % length;
    let lo = 0; let hi = n - 1;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cumulative[mid] <= s) lo = mid; else hi = mid; }
    return cumulative[hi] <= s ? hi : lo;
  };
  /** World position at distance `along`, `offset` metres to the left, facing along the track. */
  const posAt = (along, offset = 0) => {
    const s = ((along % length) + length) % length;
    const i = indexAt(s); const j = (i + 1) % n;
    const segLen = (j === 0 ? length : cumulative[j]) - cumulative[i];
    const t = segLen > 0 ? (s - cumulative[i]) / segLen : 0;
    const a = points[i]; const b = points[j];
    const heading = Math.atan2(b.x - a.x, b.z - a.z);
    return { x: a.x + (b.x - a.x) * t + Math.cos(heading) * offset, z: a.z + (b.z - a.z) * t - Math.sin(heading) * offset, y: a.y + (b.y - a.y) * t, heading, index: i };
  };
  return { points, length, cumulative, locate, n, vmax, indexAt, posAt };
}

/** A car at distance `along` into the lap (negative = behind the start line). */
export function newCar(track, along = 0, offset = 0, speed = 0) {
  const p = track.posAt(along, offset);
  const car = { x: p.x, z: p.z, y: p.y, heading: p.heading, v: speed, steer: 0, slip: 0, surface: "track", hint: p.index, along: 0, lap: 0, lastAlong: null, yawRate: 0, braking: false };
  const where = track.locate(car.x, car.z, p.index);
  car.along = where.along; car.lastAlong = where.along; car.hint = where.index;
  car.lap = along < 0 ? -1 : 0;
  return car;
}

/** Should the driving aid brake now? Looks ahead for corners we're too fast for. */
export function assistBrake(car, track, gripMul = 1) {
  const gk = Math.sqrt(gripMul);
  const brakeDecel = 30;
  const reach = (car.v * car.v) / (2 * brakeDecel) + 25;
  const start = track.indexAt(car.along);
  for (let k = 1; k < track.n; k += 1) {
    const i = (start + k) % track.n;
    let dist = track.cumulative[i] - car.along;
    if (dist < 0) dist += track.length;
    if (dist > reach) break;
    const limit = track.vmax[i] * gk;
    if (car.v > limit && car.v * car.v - limit * limit > 2 * brakeDecel * Math.max(0, dist - 8)) return true;
  }
  return car.v > track.vmax[start] * gk + 2;
}

/**
 * Advance the car. input: { throttle, brake, steer (-1 left .. 1 right), assist }.
 * Returns events: "wall", "lap".
 */
const REVERSE_TOP = 6; const REVERSE_ACCEL = 4; // m/s, m/s²
export function stepCar(car, input, track, dt) {
  const events = [];
  // Steering: less lock at speed, smoothed like a real rack
  // Speed-sensitive steering: full lock asks for just a little more than the tyres
  // can give, so a held steering button turns hard without spinning into a skid.
  const gm = input.gripMul || 1;
  const gripSteer = car.v > 25 ? Math.atan((gripAt(car.v, car.surface) * gm * 1.2 * WHEELBASE) / (car.v * car.v)) : 1;
  const maxSteer = Math.min(0.6 / (1 + Math.abs(car.v) / 22), gripSteer);
  let wanted = -(input.steer || 0) * maxSteer;
  if (input.assist) {
    // Gentle help: steer towards the track direction when the player isn't steering
    const where = track.locate(car.x, car.z, car.hint);
    let diff = where.heading - car.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    if (!input.steer) wanted = Math.max(-maxSteer, Math.min(maxSteer, diff * 1.2 - where.offset * 0.02));
  }
  car.steer += (wanted - car.steer) * Math.min(1, dt * 10);

  // Longitudinal
  let pedals = input;
  if (input.assist && assistBrake(car, track, gm)) pedals = { throttle: false, brake: true };
  car.braking = !!pedals.brake;
  let a = input.bot ? accel(car.v, pedals) : playerAccel(car.v, pedals);
  // DRS and slipstream cut drag: input.dragCut is the share of drag removed (0..0.5)
  if (pedals.throttle && !pedals.brake && input.dragCut) a += DRAG * car.v * car.v * Math.min(0.5, input.dragCut);
  if (car.surface === "grass") a -= 4 + 0.003 * car.v * car.v;
  // Reverse: hold the brake at a standstill and the car backs up slowly (players only)
  if (!input.bot && pedals.brake && !pedals.throttle && car.v <= 0.3) car.revT = (car.revT || 0) + dt;
  else if (!pedals.brake) car.revT = 0;
  if (!input.bot && car.v < 0) {
    // Rolling backwards: gas or brake bring it back to a stop, holding the brake keeps reversing
    if (pedals.throttle) car.v = Math.min(0, car.v + 10 * dt);
    else if (pedals.brake) car.v = Math.max(-REVERSE_TOP, car.v - REVERSE_ACCEL * dt);
    else car.v = Math.min(0, car.v + 3 * dt);
    if (pedals.throttle && car.v === 0) car.v = Math.max(0, a * dt);
  } else if (!input.bot && car.revT > 0.35) car.v = Math.max(-REVERSE_TOP, car.v - REVERSE_ACCEL * dt);
  else car.v = Math.max(0, car.v + a * dt);

  // Lateral: yaw rate from steering, capped by grip (understeer beyond it)
  const grip = gripAt(car.v, car.surface) * gm;
  let yawRate = car.v * Math.tan(car.steer) / WHEELBASE;
  const latAccel = Math.abs(yawRate * car.v);
  car.slip = 0;
  if (latAccel > grip && Math.abs(car.v) > 1) {
    car.slip = Math.min(1, (latAccel - grip) / grip);
    yawRate = Math.sign(yawRate) * grip / Math.abs(car.v);
    car.v = car.v < 0 ? Math.min(0, car.v + car.slip * 18 * dt) : Math.max(0, car.v - car.slip * 18 * dt); // scrubbing speed
  }
  car.yawRate = yawRate;
  car.heading += yawRate * dt;
  car.x += Math.sin(car.heading) * car.v * dt;
  car.z += Math.cos(car.heading) * car.v * dt;

  // Where are we?
  const where = track.locate(car.x, car.z, car.hint);
  car.hint = where.index;
  car.y = where.y;
  const edge = Math.abs(where.offset);
  car.surface = edge <= HALF_WIDTH ? "track" : edge <= HALF_WIDTH + KERB ? "kerb" : "grass";
  if (input.inPit) car.surface = "track"; // the pit lane is tarmac too
  if (edge > WALL) {
    // Bounce off the barrier back towards the track
    const lx = Math.cos(where.heading); const lz = -Math.sin(where.heading);
    const push = (edge - WALL + 0.3) * Math.sign(where.offset);
    car.x -= lx * push; car.z -= lz * push;
    let diff = where.heading - car.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    car.heading += diff * 0.6;
    car.v *= 0.45;
    events.push("wall");
  }
  // Lap counting: crossing the start line forwards
  if (car.lastAlong != null && car.lastAlong > track.length * 0.8 && where.along < track.length * 0.2) { car.lap += 1; events.push("lap"); }
  if (car.lastAlong != null && car.lastAlong < track.length * 0.2 && where.along > track.length * 0.8) car.lap -= 1; // reversed over the line
  car.lastAlong = where.along;
  car.along = where.along;
  return events;
}

/**
 * DRS zones: the longest flat-out straights (where no corner limits the speed).
 * Returns up to 3 zones as { from, to } distances into the lap, longest first.
 * A zone may wrap past the start line (to < from).
 */
export function drsZones(track, minLength = 300) {
  const { n, vmax, cumulative, length } = track;
  const fast = vmax.map((v) => v >= 95);
  if (fast.every(Boolean)) return [{ from: 0, to: length }];
  // Start scanning just after a slow point so runs don't split at the line
  const s0 = fast.indexOf(false);
  const runs = []; let run = null;
  for (let k = 1; k <= n; k += 1) {
    const i = (s0 + k) % n;
    if (fast[i]) { if (!run) run = { a: i, b: i, len: 0 }; else { run.len += ((cumulative[i] - cumulative[run.b]) + length) % length; run.b = i; } }
    else if (run) { runs.push(run); run = null; }
  }
  if (run) runs.push(run);
  return runs.filter((r) => r.len >= minLength).sort((x, y) => y.len - x.len).slice(0, 3)
    .map((r) => ({ from: (cumulative[r.a] + 60) % length, to: (cumulative[r.b] - 40 + length) % length, length: r.len - 100 }));
}

/** Is distance `along` inside the zone (handles zones that wrap past the line)? */
export const inZone = (zone, along) => (zone.from <= zone.to ? along >= zone.from && along <= zone.to : along >= zone.from || along <= zone.to);

/** Total distance covered (laps plus distance into the current lap). */
export const progress = (car, track) => car.lap * track.length + car.along;

/** A simple driver bot that follows the track. Used for tests. */
export function botInput(car, track, offset = 0, gripMul = 1) {
  const ahead = track.posAt(car.along + 12 + car.v * 0.25, offset);
  const want = Math.atan2(ahead.x - car.x, ahead.z - car.z);
  let diff = want - car.heading; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
  const brake = assistBrake(car, track, gripMul);
  return { throttle: !brake, brake, steer: Math.max(-1, Math.min(1, -diff * 4)) };
}

/**
 * Centre line from track3d.json, turned to run in the driving direction and to
 * start at the start line (where the real lap `lap` begins). Returns makeTrack(...).
 */
export function prepareTrack(track3d, lap, exaggerate = 1) {
  const raw = track3d.x.map((x, i) => ({ x, y: track3d.z[i] * exaggerate, z: -track3d.y[i] }));
  // Drop repeated points (and a closing duplicate)
  const pts = raw.filter((p, i) => i === 0 || Math.hypot(p.x - raw[i - 1].x, p.z - raw[i - 1].z) > 0.2);
  if (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].z - pts[pts.length - 1].z) < 0.2) pts.pop();
  const nearest = (x, z) => { let b = 0; let bd = Infinity; pts.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = i; } }); return b; };
  const lx = (k) => lap.x[k] / 10; const lz = (k) => -lap.y[k] / 10;
  const i0 = nearest(lx(0), lz(0));
  const k1 = lap.d.findIndex((d) => d > 120);
  const i1 = nearest(lx(k1), lz(k1));
  const n = pts.length;
  const forward = ((i1 - i0 + n) % n) < n / 2;
  const ordered = forward ? pts.slice(i0).concat(pts.slice(0, i0)) : pts.slice(0, i0 + 1).reverse().concat(pts.slice(i0 + 1).reverse());
  return makeTrack(resample(ordered, 4));
}

/** Smooth closed curve through the points (Catmull-Rom), about `step` metres apart. */
function resample(pts, step) {
  const n = pts.length;
  const out = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = pts[(i - 1 + n) % n]; const p1 = pts[i]; const p2 = pts[(i + 1) % n]; const p3 = pts[(i + 2) % n];
    const len = Math.hypot(p2.x - p1.x, p2.z - p1.z);
    const parts = Math.max(1, Math.round(len / step));
    for (let k = 0; k < parts; k += 1) {
      const t = k / parts; const t2 = t * t; const t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * ((2 * b) + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y), z: f(p0.z, p1.z, p2.z, p3.z) });
    }
  }
  return out;
}
