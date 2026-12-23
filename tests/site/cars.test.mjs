import test from "node:test";
import assert from "node:assert/strict";
import { CARS, RULES, SOURCES, carsOf, findCar, carsOfTeam } from "../../site/js/cars/cardata.js";

test("every team has a car in both seasons, with unique ids", () => {
  assert.equal(carsOf(2026).length, 11);
  assert.equal(carsOf(2025).length, 10);
  assert.equal(new Set(CARS.map((c) => `${c.season}/${c.id}`)).size, CARS.length);
  assert.deepEqual(carsOfTeam("Ferrari").map((c) => c.season), [2026, 2025]);
});

test("every fact points at a real source, and unknowns stay unknown", () => {
  for (const [name, url] of Object.values(SOURCES)) { assert.ok(name); assert.match(url, /^https:\/\//); }
  for (const c of CARS) {
    assert.ok(c.sources.length, c.chassis);
    for (const id of [...c.sources, ...[...c.specials, ...(c.earlier || [])].map((s) => s.src), ...RULES[c.season].sources]) assert.ok(SOURCES[id], `${c.chassis}: ${id}`);
    for (const s of [...c.specials, ...(c.earlier || [])]) {
      if (s.scheme) for (const k of ["base", "second", "accent"]) assert.match(s.scheme[k], /^#[0-9a-f]{6}$/i, `${c.chassis} ${s.title}`);
      if (/don't describe the/.test(s.text)) assert.equal(s.scheme, null, `${c.chassis} ${s.title} must not invent colours`);
    }
  }
});

test("a car that changed its look mid-season shows the current one first", () => {
  const c = findCar(2026, "cadillac");
  assert.match(c.when, /Austrian/);
  assert.equal(c.scheme.base, "#f2f2f2");
  assert.equal(c.earlier.length, 1);
  for (const x of CARS.filter((car) => car.earlier)) assert.ok(x.scheme && x.when && x.earlier.every((e) => e.when && e.scheme), x.chassis);
});
