// Braking zones and driver comparisons in the 3D race view.
import test from "node:test";
import assert from "node:assert/strict";
import { braking, brakingZones, pull, sectorsBetween, slices } from "../../site/js/analysis/lapzones.js";

// 300 km/h, brakes at 200 m down to 100, back up from 300 m
const speed = (d) => (d < 200 ? 300 : d < 300 ? 300 - 2 * (d - 200) : Math.min(300, 100 + (d - 300) * 0.5));
const d = Array.from({ length: 80 }, (_, i) => i * 10);
const lap = { d, speed: d.map(speed), brake: d.map((x) => (x >= 200 && x < 300 ? 100 : 0)) };

test("a braking zone knows where it starts and how much speed it takes off", () => {
  const [zone, ...rest] = brakingZones(lap);
  assert.equal(rest.length, 0);
  assert.equal(zone.d, 200); assert.equal(zone.from, 300); assert.equal(zone.to, 100);
});

test("a short gap doesn't split a zone, and a brush of the brakes isn't one", () => {
  assert.equal(brakingZones({ ...lap, brake: lap.brake.map((b, i) => (i === 25 ? 0 : b)) }).length, 1);
  assert.equal(brakingZones({ ...lap, brake: d.map((x) => (x === 50 ? 100 : 0)) }).length, 0);
});

test("the brake is on or off, and values in between are filled in", () => { assert.equal(braking(12), false); assert.equal(braking(100), true); });

test("pull is negative under braking, positive on throttle and none at steady speed", () => {
  assert.ok(pull(lap, 250) < -3); assert.ok(pull(lap, 400) > 0.5); assert.equal(pull(lap, 100), 0);
});

test("sector gaps use the official times and stay empty when one is missing", () => {
  const laps = { A: { lap: [4, 5], s1: [20, 21], s2: [30, 31], s3: [25, null] }, B: { lap: [9], s1: [20.5], s2: [30.8], s3: [25] } };
  const [s1, s2, s3] = sectorsBetween(laps, "A", 5, "B", 9);
  assert.ok(Math.abs(s1.gap + 0.5) < 1e-9); assert.ok(s2.gap < 0); assert.equal(s3.gap, null);
  assert.equal(sectorsBetween(laps, "A", 99, "B", 9)[0].a, null);
});

test("each slice goes to the quicker driver", () => {
  const t = (rate) => ({ d, t: d.map((x) => x * rate) });
  assert.ok(slices(t(0.012), t(0.0121), 10).every((s) => s.first === true));
  assert.ok(slices(t(0.012), t(0.012), 10).every((s) => s.first === null));
});
