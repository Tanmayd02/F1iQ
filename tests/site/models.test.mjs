// The detailed 3D cars and the blueprints made from them.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { CARS, carsOf } from "../../site/js/cars/cardata.js";
import { livery } from "../../site/js/liveries.js";
import { FRAMES, carShape } from "../../site/js/garage/carshape.js";
import { COMPONENTS } from "../../site/js/garage/components.js";
import { INSIDE } from "../../site/js/garage/drawing.js";
import { MODELS, classicModel, classicTitles, modelCredit, modelFor } from "../../site/js/garage/models.js";
import { classic } from "../../site/js/garage/classics.js";

const site = new URL("../../site/", import.meta.url); const has = (p) => existsSync(new URL(p, site)); const licences = readFileSync(new URL("assets/LICENSES.md", site), "utf8");

test("every 3D car is on file, belongs to a real car and credits its maker", () => {
  for (const [file, m] of Object.entries(MODELS)) {
    assert.ok(has(`assets/cars/${file}.glb`), file); assert.ok(carsOf(2026).some((c) => c.id === m.car), m.car);
    assert.ok(licences.includes(m.url), `${file} is missing from LICENSES.md`); assert.match(m.license, /^CC BY/);
  }
  for (const car of CARS) { const m = modelFor(car); assert.equal(Boolean(m), car.season === 2026, car.chassis); if (m) { const text = modelCredit(m); assert.ok(text.includes(m.artist) && text.includes(m.licenseUrl)); assert.equal(text.includes("no model of its own"), !m.own); } }
});

test("the 2010 cars match cars in the collection", () => {
  assert.equal(classicTitles.length, 12); assert.equal(new Set(classicTitles.map((t) => classicModel(t).file)).size, 12);
  for (const t of classicTitles) { assert.ok(classic(t)?.years.includes(2010), t); assert.ok(has(`assets/cars/${classicModel(t).file}.glb`), t); }
  assert.equal(classicModel("Ferrari F2004"), null);
});

test("every blueprint has its line art and an outline for each part you can see", () => {
  const parts = new Set(COMPONENTS.map((c) => c.id));
  for (const file of Object.keys(MODELS)) {
    const outlines = JSON.parse(readFileSync(new URL(`assets/blueprints/${file}.json`, site), "utf8")); const seen = new Set();
    for (const [view, [x, y, w, h]] of Object.entries(FRAMES)) {
      assert.ok(has(`assets/blueprints/${file}-${view}.webp`), `${file} ${view}`);
      for (const [id, loops] of Object.entries(outlines[view].parts)) { assert.ok(parts.has(id), id); seen.add(id); for (const [px, py] of loops.flat()) assert.ok(px >= x && px <= x + w && py >= y && py <= y + h, `${file} ${view} ${id} is outside the drawing`); }
    }
    for (const id of parts) assert.ok(seen.has(id) || INSIDE.includes(id), `${file} has nowhere to tap ${id}`);
    // The car faces left in the side and top views, as everywhere else on the site.
    for (const view of ["side", "top"]) { const front = Math.min(...outlines[view].parts["front-wing"].flat().map((p) => p[0])); const rear = Math.max(...outlines[view].parts["rear-wing"].flat().map((p) => p[0])); assert.ok(front < 0 && rear > 3400, `${file} ${view} faces the wrong way`); }
  }
  assert.ok(carShape(carsOf(2026)[0], livery("McLaren")));
});
