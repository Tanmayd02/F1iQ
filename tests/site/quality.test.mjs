// Quality levels of the 3D race view.
import test from "node:test";
import assert from "node:assert/strict";
import { LEVELS, createGovernor, pickLevel } from "../../site/js/scene3d/quality.js";

test("phones start light, and a level picked by hand wins", () => {
  assert.equal(pickLevel({ mobile: true, gpu: "Apple M3 Max" }), "light");
  assert.equal(pickLevel({ saveData: true }), "light");
  assert.equal(pickLevel({ gpu: "Intel Iris Xe" }), "standard");
  assert.equal(pickLevel({ gpu: "NVIDIA GeForce RTX 4070" }), "high");
  assert.equal(pickLevel({ mobile: true, choice: "high" }), "high");
  assert.equal(pickLevel({ choice: "nonsense" }), "standard");
});

test("phones get no full-screen effects, mirrors or detailed cars", () => {
  const { effects, occlusion, mirror, detailed } = LEVELS.light;
  assert.deepEqual([effects, occlusion, mirror, detailed], [false, false, false, 0]);
});

test("slow frames drop effects first, then sharpness, never below the floor", () => {
  let effects = 2; const set = [];
  const g = createGovernor({ sharpest: 1.5, softest: 1, dropEffect: () => (effects ? (effects -= 1, true) : false), setSharpness: (r) => set.push(r) });
  for (let i = 0; i < 125; i += 1) g.sample(40);
  assert.equal(effects, 0); assert.deepEqual(set, []);
  for (let i = 0; i < 600; i += 1) g.sample(40);
  assert.deepEqual(set, [1.25, 1]);
  for (let i = 0; i < 3000; i += 1) g.sample(16);
  assert.equal(g.ratio, 1.5); assert.equal(effects, 0);
});

test("one long stall changes nothing", () => {
  const g = createGovernor({ sharpest: 2, softest: 1, setSharpness: () => assert.fail() });
  for (let i = 0; i < 100; i += 1) g.sample(i % 10 ? 16 : 900);
});
