import test from "node:test";
import assert from "node:assert/strict";
import { tyreGrip, wearFor, bestTyre, wetAt, stretchWetness } from "../../site/js/games/tyres.js";

test("softs grip most in the dry, rain tyres win as it gets wetter", () => {
  assert.ok(tyreGrip("SOFT", 0, 0) > tyreGrip("MEDIUM", 0, 0));
  assert.ok(tyreGrip("MEDIUM", 0, 0) > tyreGrip("HARD", 0, 0));
  assert.ok(tyreGrip("HARD", 0, 0) > tyreGrip("INTERMEDIATE", 0, 0));
  assert.equal(bestTyre(0), "MEDIUM");
  assert.equal(bestTyre(0.4), "INTERMEDIATE");
  assert.equal(bestTyre(0.9), "WET");
});

test("worn tyres lose grip, and fall off a cliff past their life", () => {
  const fresh = tyreGrip("SOFT", 0, 0); const half = tyreGrip("SOFT", 0.5, 0); const done = tyreGrip("SOFT", 1, 0); const gone = tyreGrip("SOFT", 1.4, 0);
  assert.ok(fresh > half && half > done && done > gone);
  assert.ok(done - gone > 0.1, "cliff");
});

test("softs wear fastest, sliding wears more, off means no wear", () => {
  assert.ok(wearFor("SOFT", 5000) > wearFor("MEDIUM", 5000));
  assert.ok(wearFor("MEDIUM", 5000) > wearFor("HARD", 5000));
  assert.ok(wearFor("MEDIUM", 5000, { slip: 0.5 }) > wearFor("MEDIUM", 5000));
  assert.ok(wearFor("INTERMEDIATE", 5000, { wet: 0 }) > wearFor("INTERMEDIATE", 5000, { wet: 0.5 }));
  assert.equal(wearFor("SOFT", 5000, { rate: 0 }), 0);
});

test("wetness is spread over the game's laps", () => {
  const real = [0, 0, 0.2, 0.6, 0.6, 0.2, 0, 0];
  const w = stretchWetness(real, 3);
  assert.equal(w.length, 5);
  assert.ok(Math.max(...w) > 0.3);
  assert.ok(wetAt(w, 1.5) >= 0);
});
