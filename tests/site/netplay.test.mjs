import test from "node:test";
import assert from "node:assert/strict";
import { carAt, cleanCode, cleanGrid, cleanName, cleanRules, createClock, followCar, followRival, makeCode, makeGrid, packCar, packRival, unpackCar, unpackRival } from "../../site/js/games/netplay.js";

test("race codes are easy to read and survive being typed or pasted", () => {
  for (let i = 0; i < 200; i += 1) { const c = makeCode(); assert.match(c, /^[A-HJKMNP-Z2-9]{6}$/); assert.equal(cleanCode(c), c); }
  assert.equal(cleanCode(" abc-d23 "), "ABCD23");
  assert.equal(cleanCode("https://example.com/F1iQ/#/games/drive/2026/13/ABCD23"), "ABCD23");
  for (const bad of ["", null, "ABC", "ABCD0O", "VER", "<script>"]) assert.equal(cleanCode(bad), "");
});

test("names and rules from other devices are made safe", () => {
  assert.equal(cleanName("<img src=x onerror=1>"), "img src=x on");
  assert.equal(cleanName({}), "Driver");
  assert.deepEqual(cleanRules({ laps: 1e9, level: "x", grid: null, onlineCars: 0, weather: "showers", wear: "2" }),
    { laps: 3, level: "normal", grid: "back", onlineCars: 0, weather: "showers", wear: 1 });
  assert.deepEqual(cleanRules(null), cleanRules({}));
});

test("the shared clock trusts the quickest reply", () => {
  const c = createClock();
  c.add(100, 5160, 220); // slow: 60 ms out
  c.add(200, 5210, 220);
  c.add(300, 5400, 400);
  assert.ok(c.ready);
  assert.equal(c.ping, 20);
  assert.equal(c.offset(), 5000);
});

test("players share the grid and nobody gets a computer driver in the same car", () => {
  const order = ["A", "B", "C", "D", "E", "F", "G", "H"];
  const humans = [{ id: "host", team: "B" }, { id: "p2", team: "C" }];
  const back = makeGrid(humans, order, { onlineCars: 6, grid: "back" });
  assert.deepEqual(back.map((g) => g.code || g.id), ["A", "D", "E", "F", "host", "p2"]);
  assert.deepEqual(makeGrid(humans, order, { onlineCars: 6, grid: "pole" }).map((g) => g.code || g.id), ["host", "p2", "A", "D", "E", "F"]);
  assert.deepEqual(makeGrid(humans, order, { onlineCars: 6, grid: "middle" }).map((g) => g.code || g.id), ["A", "D", "host", "p2", "E", "F"]);
  assert.equal(makeGrid(humans, order, { onlineCars: 0, grid: "back" }).length, 2);
  assert.deepEqual(cleanGrid(back, ["host", "p2"], order), back);
  assert.equal(cleanGrid([{ id: "stranger" }], ["host"], order), null);
  assert.equal(cleanGrid([{ code: "A" }, { code: "A" }], [], order), null);
});

const extra = { progress: 1234.5, tyre: "SOFT", pit: true, finished: null, best: 81.2345, used: ["MEDIUM", "SOFT"] };
test("cars survive the trip, and nonsense is refused", () => {
  const s = unpackCar(JSON.parse(JSON.stringify(packCar(1000.4, { x: 1.234, z: -5, heading: 0.5, v: 70, yawRate: 0.1, braking: true }, extra))));
  assert.equal(s.x, 1.23); assert.equal(s.tyre, "SOFT"); assert.ok(s.pit && s.braking); assert.equal(s.finished, null); assert.deepEqual(s.used, extra.used);
  assert.equal(unpackCar([1, null, 2]), null);
  assert.equal(unpackCar("hello"), null);
  assert.equal(unpackRival([1, 2, "x", 0, 0, 0, 0, "", 0]), null);
  assert.equal(unpackRival(packRival({ d: 5, v: 1e6, lane: 1, tyre: { compound: "HARD", wear: 0.2 }, pit: null, finished: null, best: null, used: [] })).v, 130);
});

test("a car seen through a slow, jittery connection stays close to the real one", () => {
  // A car at 70 m/s in a long corner; updates 15 times a second arrive 60 to 140 ms late.
  const real = (t) => { const w = 0.3; const v = 70; return { x: (v / w) * (1 - Math.cos(w * t)), z: (v / w) * Math.sin(w * t), heading: w * t, v, yawRate: w }; };
  const packets = [];
  for (let t = 0; t < 10; t += 1 / 15) packets.push({ arrives: t + 0.06 + Math.random() * 0.08, data: packCar(t * 1000, real(t), { ...extra, progress: 70 * t }) });
  const shown = { ...real(0), progress: 0 }; let snap = null; let worst = 0;
  for (let t = 0; t < 9.5; t += 1 / 60) {
    for (const p of packets) if (p.arrives <= t && !p.seen) { p.seen = true; const s = unpackCar(p.data); if (!snap || s.t > snap.t) snap = s; }
    if (snap) followCar(shown, snap, t * 1000, 1 / 60);
    if (t > 1) worst = Math.max(worst, Math.hypot(shown.x - real(t).x, shown.z - real(t).z));
  }
  assert.ok(worst < 0.5, `worst error ${worst.toFixed(2)} m`);
});

test("a silent car stops instead of driving off for ever", () => {
  const s = unpackCar(packCar(0, { x: 0, z: 0, heading: 0, v: 80, yawRate: 0 }, extra));
  assert.ok(carAt(s, 60000).z < 50);
  const r = followRival({ d: 100, v: 80, lane: 0 }, { d: 100, v: 80, lane: 0 }, 0, 60000, 0.02);
  assert.equal(r.v, 0); assert.ok(r.d < 150);
});
