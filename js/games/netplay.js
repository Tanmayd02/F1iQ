// The rules of online racing, with no network or rendering so they can be tested:
// race codes, a shared clock, compact car updates, and guessing where a car is now
// from an update that is already a little old.
//
// Everything that comes from another player's device goes through the clean*/unpack*
// functions, which only let through values of the right kind and size.

import { ORDER } from "./tyres.js";

export const MAX_PLAYERS = 4;
export const SEND_EVERY = 1 / 15; // seconds between car updates
const LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I, L, O, 0 or 1: easy to read out
const CODE_LENGTH = 6;

export function makeCode(random = Math.random) {
  return Array.from({ length: CODE_LENGTH }, () => LETTERS[Math.floor(random() * LETTERS.length)]).join("");
}
/** The race code typed or pasted (a whole invite link works too), or "" if it isn't one. */
export function cleanCode(text) {
  const last = String(text ?? "").trim().split("/").pop().toUpperCase().replace(/[\s-]/g, "");
  return last.length === CODE_LENGTH && [...last].every((c) => LETTERS.includes(c)) ? last : "";
}
export const cleanName = (text) => (typeof text === "string" ? text : "").replace(/[\p{C}<>&"'`]/gu, "").replace(/\s+/g, " ").trim().slice(0, 12) || "Driver";

const num = (v, lo, hi, fallback = 0) => (typeof v === "number" && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : fallback);
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const round = (v, digits) => { const k = 10 ** digits; return Math.round(v * k) / k; };

/** Race settings, chosen by the host and the same for everyone. */
export function cleanRules(r = {}) {
  return {
    laps: oneOf(r?.laps, [1, 3, 5, 10, 15, 20], 3),
    level: oneOf(r?.level, ["easy", "normal", "hard"], "normal"),
    grid: oneOf(r?.grid, ["back", "middle", "pole"], "back"),
    onlineCars: oneOf(r?.onlineCars, [0, 6, 10, 20], 10),
    weather: oneOf(r?.weather, ["dry", "real", "showers"], "dry"),
    wear: oneOf(r?.wear, [0, 1, 2], 1),
  };
}

/**
 * The difference between the host's clock and this device's, from ping replies.
 * The quickest of the recent replies is the most trustworthy one.
 */
export function createClock() {
  let samples = [];
  return {
    add(sent, hostTime, received) {
      samples.push({ rtt: received - sent, offset: hostTime - (sent + received) / 2 });
      samples = samples.slice(-10);
    },
    reset() { samples = []; },
    get ready() { return samples.length >= 3; },
    get ping() { return samples.length ? Math.min(...samples.map((s) => s.rtt)) : null; },
    offset() { return samples.length ? samples.reduce((a, b) => (b.rtt < a.rtt ? b : a)).offset : 0; },
  };
}

/**
 * Starting grid. humans: [{ id, team }], order: driver codes fastest first.
 * The players start next to each other; computer drivers fill the other slots,
 * fastest first, leaving out the cars the players picked.
 */
export function makeGrid(humans, order, rules) {
  const taken = new Set(humans.map((h) => h.team));
  const rivals = order.filter((c) => !taken.has(c)).slice(0, Math.max(0, rules.onlineCars - humans.length));
  const total = rivals.length + humans.length;
  const first = rules.grid === "pole" ? 0 : rules.grid === "middle" ? Math.floor((total - humans.length) / 2) : total - humans.length;
  return [...rivals.slice(0, first).map((code) => ({ code })), ...humans.map((h) => ({ id: h.id })), ...rivals.slice(first).map((code) => ({ code }))];
}
/** A grid received from the host, or null if it makes no sense. */
export function cleanGrid(grid, ids, order) {
  if (!Array.isArray(grid) || grid.length > 24) return null;
  const seen = new Set(); const out = [];
  for (const slot of grid) {
    const key = ids.includes(slot?.id) ? { id: slot.id } : order.includes(slot?.code) ? { code: slot.code } : null;
    const tag = key && JSON.stringify(key);
    if (!key || seen.has(tag)) return null;
    seen.add(tag); out.push(key);
  }
  return out;
}

const packUsed = (used) => used.slice(-8).map((c) => ORDER.indexOf(c)).join("");
const unpackUsed = (text) => [...(typeof text === "string" ? text : "").slice(0, 8)].map((d) => ORDER[Number(d)]).filter(Boolean);

/** A player's car as a short list. `t` is the time on the host's clock, in ms. */
export function packCar(t, car, extra) {
  return [Math.round(t), round(car.x, 2), round(car.z, 2), round(car.heading, 4), round(car.v, 2), round(car.yawRate || 0, 3), round(extra.progress, 2),
    ORDER.indexOf(extra.tyre), (extra.pit ? 1 : 0) + (car.braking ? 2 : 0), extra.finished ? round(extra.finished, 3) : 0, extra.best ? round(extra.best, 3) : 0, packUsed(extra.used)];
}
export function unpackCar(a) {
  if (!Array.isArray(a) || a.length < 12 || ![0, 1, 2, 3, 4, 5, 6].every((i) => Number.isFinite(a[i]))) return null;
  const flags = num(a[8], 0, 3);
  return {
    t: a[0], x: num(a[1], -2e4, 2e4), z: num(a[2], -2e4, 2e4), heading: num(a[3], -1e4, 1e4), v: num(a[4], 0, 130), yawRate: num(a[5], -4, 4), progress: num(a[6], -1e4, 2e5),
    tyre: ORDER[a[7]] || "MEDIUM", pit: !!(flags & 1), braking: !!(flags & 2), finished: num(a[9], 0, 1e5) || null, best: num(a[10], 0, 1e4) || null, used: unpackUsed(a[11]),
  };
}

/** A computer driver, as the host has them. */
export const packRival = (r) => [round(r.d, 2), round(r.v, 2), round(r.lane, 2), ORDER.indexOf(r.tyre.compound), r.pit ? 1 : 0, r.finished ? round(r.finished, 3) : 0, r.best ? round(r.best, 3) : 0, packUsed(r.used), round(r.tyre.wear, 2)];
export function unpackRival(a) {
  if (!Array.isArray(a) || a.length < 9 || ![0, 1, 2].every((i) => Number.isFinite(a[i]))) return null;
  return { d: num(a[0], -1e4, 2e5), v: num(a[1], 0, 130), lane: num(a[2], -20, 20), tyre: ORDER[a[3]] || "MEDIUM", pit: !!a[4], finished: num(a[5], 0, 1e5) || null, best: num(a[6], 0, 1e4) || null, used: unpackUsed(a[7]), wear: num(a[8], 0, 5) };
}

const MAX_GUESS = 0.6; // seconds: with no news for longer than this, a car waits where it is

/** Where a car is at time `now` (ms, host's clock), driving on in the arc it was in. */
export function carAt(s, now) {
  const age = Math.max(0, Math.min(MAX_GUESS, (now - s.t) / 1000));
  const heading = s.heading + s.yawRate * age;
  const mid = s.heading + (s.yawRate * age) / 2;
  return { x: s.x + Math.sin(mid) * s.v * age, z: s.z + Math.cos(mid) * s.v * age, heading, progress: s.progress + s.v * age };
}

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** Move the car shown on screen on by dt and ease it towards where the last update puts it. */
export function followCar(shown, s, now, dt) {
  const want = carAt(s, now);
  const stale = (now - s.t) / 1000 > MAX_GUESS;
  const step = stale ? 0 : s.v * dt;
  shown.x += Math.sin(shown.heading) * step; shown.z += Math.cos(shown.heading) * step;
  // Far off (a long gap in the connection): jump there instead of sliding across the grass
  const k = Math.hypot(want.x - shown.x, want.z - shown.z) > 25 ? 1 : 1 - Math.exp(-dt * 9);
  shown.x += (want.x - shown.x) * k; shown.z += (want.z - shown.z) * k;
  shown.heading += wrap(want.heading - shown.heading) * (k === 1 ? 1 : 1 - Math.exp(-dt * 12));
  shown.progress = want.progress;
  shown.v = stale ? 0 : s.v; shown.yawRate = s.yawRate;
  return shown;
}

/** The same for a computer driver, who only moves along the lap and between lanes. */
export function followRival(r, s, t, now, dt) {
  const age = Math.max(0, (now - t) / 1000);
  const stale = age > MAX_GUESS;
  const want = s.d + s.v * Math.min(MAX_GUESS, age);
  r.v = stale ? 0 : s.v;
  r.d += r.v * dt;
  const k = Math.abs(want - r.d) > 25 ? 1 : 1 - Math.exp(-dt * 9);
  r.d += (want - r.d) * k;
  r.lane += (s.lane - r.lane) * (1 - Math.exp(-dt * 9));
  return r;
}
