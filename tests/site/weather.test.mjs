// Rain in the 3D race view: when it falls, how wet the track is, and where the spray goes.
import test from "node:test";
import assert from "node:assert/strict";
import { raceWeather, weatherWords } from "../../site/js/analysis/weather.js";
globalThis.self ??= globalThis; // three.js expects a browser global
const { sprayPuffs } = await import("../../site/js/scene3d/wetroad.js");

const race = ({ rain, tyre }) => ({
  weather_series: { minute: rain.map((_, i) => i), rain },
  sessions: { race: { laps: { AAA: { lap: tyre.map((_, i) => i + 1), tyre, time: tyre.map(() => 90) } } } },
});

test("a dry race has no weather", () => {
  assert.equal(raceWeather(race({ rain: [0, 0, 0, 0], tyre: ["M", "M", "M"] }), 3), null);
});

test("rain follows the sensor's clock and wetness follows the tyres", () => {
  const at = raceWeather(race({ rain: [0, 0, 0, 0, 1, 1, 1, 1, 1, 0, 0, 0, 0], tyre: ["M", "M", "I", "I", "I", "M"] }), 6);
  assert.equal(at(0, 0).rain, 0);
  assert.ok(at(3, 6).rain > 0.5);
  assert.ok(at(3, 6).wet > 0.4);
  assert.equal(at(0.2, 0).wet, 0);
  assert.equal(at(3, 12).rain, 0);
});

test("rain on dry tyres is only a light shower", () => {
  const { wet, rain } = raceWeather(race({ rain: [1, 1, 1, 1, 1], tyre: ["M", "M", "M"] }), 3)(1, 2);
  assert.ok(wet > 0.06 && wet < 0.2 && rain <= 0.25);
  assert.equal(weatherWords({ wet, rain }), "Damp track, raining");
  assert.equal(weatherWords({ wet: 0, rain: 0 }), "");
});

test("spray hangs along the car's own path, and holds still when the time does", () => {
  const at = (t) => [t * 60, 0]; // 60 m a second along x
  const go = (o) => sprayPuffs(at, 100, { kmh: 216, wet: 0.7, ...o });
  assert.deepEqual(go(), go());
  for (const [x, z] of go()) { assert.ok(x < 6003 && x > 6000 - 72); assert.ok(Math.abs(z) < 3.5); }
  assert.equal(go({ kmh: 40 }).length, 0);
  assert.equal(go({ wet: 0 }).length, 0);
});
