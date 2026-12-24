// Run with: node --test tests/site/analysis.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { alignLaps, gapTrace, miniSectors, rulerLap } from "../../site/js/analysis/laps.js";
import { lineCrossings, passed, positionAt, stackTags } from "../../site/js/analysis/motion.js";
import { quantile, qualiGap } from "../../site/js/analysis/stats.js";
import { spreadLabels } from "../../site/js/charts.js";
import { find } from "../../site/js/search.js";

// A 5 km lap with four corners. `stretch` is how far the car's own distance count is out, `slower` its pace.
function lap(stretch, slower, first = 0) {
  const real = Array.from({ length: 501 }, (_, i) => i * 10);
  const speed = real.map((x) => 300 - 200 * Math.max(0, ...[900, 2000, 3100, 4300].map((c) => 1 - Math.abs(x - c) / 150)));
  let t = first; const time = real.map((x, i) => { if (i) t += (10 * 3.6 * slower) / ((speed[i] + speed[i - 1]) / 2); return t; });
  const at = (x) => time[Math.round(x / 10)];
  return {
    lap: { lap: 5, d: real.map((x) => x * stretch), t: time.slice(0, 501).map((v) => +v.toFixed(3)), speed, throttle: speed, x: real, y: real.map(() => 0), lap_time: time[500] + 0.001 },
    session: { lap: [5], s1: [at(1700)], s2: [at(3500) - at(1700)], s3: [time[500] + 0.001 - at(3500)] },
  };
}

test("a gap between two laps ends on the official difference and grows evenly", () => {
  const a = lap(1, 1); const b = lap(1.012, 1.01); // 1% slower, and its distance count runs 1.2% long
  const laps = alignLaps({ AAA: a.lap, BBB: b.lap }, { AAA: a.session, BBB: b.session }, "AAA");
  const gaps = gapTrace(laps.BBB, laps.AAA);
  const official = b.lap.lap_time - a.lap.lap_time;
  assert.ok(Math.abs(gaps.at(-1) - official) < 1e-6);
  gaps.forEach((g, i) => assert.ok(Math.abs(g - (laps.AAA.t[i] / a.lap.lap_time) * official) < 0.06, `at ${laps.AAA.d[i]} m: ${g}`));
  assert.ok(miniSectors(laps, 10).every((s) => s.code === "AAA"));
});

test("the ruler is a lap of typical length, not one cut short by the feed", () => {
  assert.notEqual(rulerLap({ AAA: lap(1, 1).lap, BBB: lap(1.001, 1).lap, CCC: lap(0.8, 1).lap }), "CCC");
});

test("a car moves through its samples on a curve and stops at the end of its recording", () => {
  const car = { t0: 10, x: [0, 100, 200, 200, 200], y: [0, 0, 0, 100, 200] };
  assert.deepEqual(positionAt(car, 1, 11), [100, 0]);
  assert.deepEqual(positionAt(car, 1, 14), [200, 200]);
  assert.ok(positionAt(car, 1, 12.5)[0] > 200, "swings wide of the straight line between samples");
  assert.equal(positionAt(car, 1, 9.9), null);
  assert.equal(positionAt(car, 1, 14.1), null);
  const hole = { t0: 0, x: [0, 100, 5000, 5100], y: [0, 0, 0, 0] };
  assert.equal(positionAt(hole, 1, 1.5)[0], 2550);
});

test("laps completed are counted from the line crossings", () => {
  const crossings = lineCrossings([90, null, 180, 270]);
  assert.deepEqual([0, 89.9, 90, 200, 999].map((t) => passed(crossings, t)), [0, 0, 1, 2, 3]);
  assert.equal(passed(lineCrossings(undefined), 50), 0);
});

test("names never sit on top of one another", () => {
  const ends = spreadLabels([{ y: 50 }, { y: 51 }, { y: 52 }, { y: 200 }], 13, 0, 205).map((l) => l.at).sort((a, b) => a - b);
  ends.slice(1).forEach((y, i) => assert.ok(y - ends[i] >= 13 - 1e-9));
  assert.ok(ends.at(-1) <= 205);
  const tags = stackTags([{ x: 0, y: 0 }, { x: 5, y: 2 }, { x: 8, y: 1 }]).map((t) => t.y + t.drop);
  assert.ok(tags[1] - tags[0] >= 15 && tags[2] - tags[1] >= 15);
});

test("a qualifying gap compares the last part both drivers reached", () => {
  const a = { q1_s: 90, q2_s: 89, q3_s: 88 }; const b = { q1_s: 90.5, q2_s: null, q3_s: null };
  assert.deepEqual(qualiGap(a, b), { gap: 0.5, part: "Q1" });
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
});

test("search ignores accents and puts today's drivers first", () => {
  const entries = [{ title: "Sergio Pérez", weight: 30 }, { title: "Luis Pérez-Sala", weight: 0 }, { title: "Mexico City Grand Prix 2026", words: "Mexico gp" }];
  assert.equal(find(entries, "perez")[0].title, "Sergio Pérez");
  assert.equal(find(entries, "mex 2026")[0].title, "Mexico City Grand Prix 2026");
  assert.deepEqual(find(entries, "zzz"), []);
});
