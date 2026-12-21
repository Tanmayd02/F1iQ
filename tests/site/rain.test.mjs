import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { bestFor, wetPenalty, simulateWet, realWetness, randomWetness, rivalStrategy } from "../../site/js/games/rain.js";

test("each compound is quickest in its own conditions", () => {
  assert.equal(bestFor(0), "MEDIUM");
  assert.equal(bestFor(0.4), "INTERMEDIATE");
  assert.equal(bestFor(0.9), "WET");
  assert.ok(wetPenalty("MEDIUM", 0.5) > 10);
});

test("random showers stay between dry and soaked", () => {
  const w = randomWetness(50, () => 0.5);
  assert.equal(w.length, 52);
  assert.ok(w.every((x) => x >= 0 && x <= 1));
  assert.ok(Math.max(...w) > 0.3);
});

const wetRace = new URL("../../site/data/2025/12/race.json", import.meta.url);
test("the wet 2025 British GP reads as wet early and dry at the end", { skip: !existsSync(wetRace) }, () => {
  const race = JSON.parse(readFileSync(wetRace));
  const wet = realWetness(race, race.strategy.laps);
  assert.ok(wet[2] > 0.3, `lap 2 ${wet[2]}`);
  assert.ok(wet[race.strategy.laps] < 0.1, `last lap ${wet.at(-2)}`);
});

const dryRace = new URL("../../site/data/2025/04/race.json", import.meta.url);
test("in the dry the team follows its real stints, and a rain spell makes it fit inters", { skip: !existsSync(dryRace) }, () => {
  const race = JSON.parse(readFileSync(dryRace));
  const model = race.strategy;
  const code = Object.keys(model.actual_strategies)[0];
  const actual = model.actual_strategies[code];
  const dry = new Array(model.laps + 2).fill(0);
  assert.deepEqual(rivalStrategy(model, actual, dry).map((s) => s.compound), actual.map((s) => s.compound));
  const wet = dry.slice(); for (let k = 10; k <= 25; k += 1) wet[k] = 0.5;
  const plan = rivalStrategy(model, actual, wet);
  assert.ok(plan.some((s) => s.compound === "INTERMEDIATE"));
  const base = model.driver_base_s[code];
  const onSlicks = simulateWet(model, base, actual, null, wet).total;
  assert.ok(simulateWet(model, base, plan, null, wet).total < onSlicks);
});
