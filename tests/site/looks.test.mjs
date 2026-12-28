// Circuit looks and baked light in the 3D race view.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.self ??= globalThis; // three.js expects a browser global
const { LOOKS, circuitTheme, withLook } = await import("../../site/js/scene3d/themes.js");
const { floodLevel, shadeWalls } = await import("../../site/js/scene3d/ambience.js");
const { Vector3 } = await import("../../site/vendor/three.min.js");

test("Monaco keeps its own scene whatever look is asked for", () => {
  const monaco = circuitTheme({ name: "Monaco Grand Prix" });
  for (const [look] of LOOKS) assert.equal(withLook(monaco, look), null);
});

test("a look changes the light but not the place", () => {
  const usual = circuitTheme({ name: "Japanese Grand Prix" });
  assert.equal(withLook(usual, "usual"), usual);
  const night = withLook(usual, "night");
  assert.equal(night.skyPreset.night, true);
  assert.equal(night.flood, true);
  assert.equal(night.ground, usual.ground);
  assert.deepEqual(night.landmarks, usual.landmarks);
  assert.ok(!withLook(circuitTheme({ name: "Singapore Grand Prix" }), "day").skyPreset.night);
});

test("floodlights are brightest under a lamp and fade behind the fence", () => {
  const lamps = [{ x: 0, z: 0 }];
  assert.ok(floodLevel(0, 0, lamps, 0) > floodLevel(40, 0, lamps, 0));
  assert.ok(floodLevel(0, 0, [], 200) < 0.15);
});

test("wall shading sits just inside both walls", () => {
  const ring = Array.from({ length: 90 }, (_, i) => new Vector3(Math.cos(i * Math.PI / 45) * 300, 5, Math.sin(i * Math.PI / 45) * 300));
  const p = shadeWalls(ring, 20.5).geometry.attributes.position;
  for (let i = 0; i < p.count; i += 1) {
    const off = Math.abs(Math.hypot(p.getX(i), p.getZ(i)) - 300);
    assert.ok(off > 17 && off < 20.6);
  }
});
