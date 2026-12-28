// Motion blur, grading and spinning wheels in the 3D race view.
import test from "node:test";
import assert from "node:assert/strict";
globalThis.self ??= globalThis; // three.js expects a browser global
const { gradeFor, shutter } = await import("../../site/js/scene3d/effects.js");
const { findWheels, wheelDiscs } = await import("../../site/js/scene3d/wheelblur.js");
const THREE = await import("../../site/vendor/three.min.js");

test("streaks are the same length at any frame rate and replay speed", () => {
  const streak = (dt, speed) => shutter({ dt, speed, moved: 80 * dt * speed, on: true }) * 80 * dt * speed;
  assert.ok(Math.abs(streak(1 / 60, 1) - streak(1 / 30, 1)) < 1e-9);
  assert.ok(Math.abs(streak(1 / 60, 1) - streak(1 / 60, 5)) < 1e-9);
});

test("no blur when paused or when the camera cuts", () => {
  assert.equal(shutter({ dt: 1 / 60, speed: 1, moved: 1, on: false }), 0);
  assert.equal(shutter({ dt: 1 / 60, speed: 1, moved: 300, on: true }), 0);
});

test("every sky has a grade", () => { for (const sky of ["clear", "night", "golden", "unknown"]) assert.ok(gradeFor(sky).contrast > 0); });

test("wheels are found from the tyres and get a disc on their outer face", () => {
  const car = new THREE.Group(); const mat = new THREE.MeshStandardMaterial(); mat.name = "tyre_tread";
  for (const x of [-0.8, 0.8]) for (const z of [-1.7, 1.7]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 24).rotateZ(Math.PI / 2), mat); m.position.set(x, 0.36, z); car.add(m); }
  const wheels = findWheels(car);
  assert.equal(wheels.length, 4);
  for (const w of wheels) { assert.ok(Math.abs(Math.abs(w.x) - 0.95) < 0.01); assert.ok(Math.abs(w.r - 0.36) < 0.02); }
  assert.ok(wheelDiscs(wheels).geometry.attributes.position.count > 100);
});
