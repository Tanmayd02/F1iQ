// Run with: node --test tests/site/*.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { simulate, optimise } from "../../site/js/views/strategy.js";

const model = {
  laps: 50,
  fuel_s_per_lap: 0,
  pit_loss_s: 20,
  sc_pit_loss_s: 10,
  compounds: {
    SOFT: { offset: -1, deg: 0.2, max_stint: 20 },
    MEDIUM: { offset: 0, deg: 0.05, max_stint: 35 },
    HARD: { offset: 0.5, deg: 0.02, max_stint: 50 },
  },
};

test("simulate adds up laps, wear and pit loss", () => {
  const result = simulate(model, 90, [{ compound: "MEDIUM", laps: 25 }, { compound: "HARD", laps: 25 }]);
  assert.equal(result.laps.length, 50);
  assert.ok(result.complete);
  // Lap 26 is the first lap on hards: base + hard offset + pit loss.
  assert.equal(result.laps[25].time, 90 + 0.5 + 20);
  assert.equal(result.laps[25].age, 1);
});

test("a stop under the safety car is cheaper", () => {
  const stints = [{ compound: "MEDIUM", laps: 25 }, { compound: "HARD", laps: 25 }];
  const sc = simulate(model, 90, stints, 25);
  // Lap 26 runs behind the safety car (40% slower) and pays the cheaper pit loss.
  assert.equal(sc.laps[25].time, 90 * 1.4 + 10);
});

test("optimiser uses two compounds and the full distance", () => {
  const best = optimise(model, 90);
  assert.ok(best.length > 0);
  for (const option of best) {
    assert.equal(option.stints.reduce((a, s) => a + s.laps, 0), 50);
    assert.ok(new Set(option.stints.map((s) => s.compound)).size >= 2);
  }
  for (let i = 1; i < best.length; i += 1) assert.ok(best[i].total >= best[i - 1].total);
});
