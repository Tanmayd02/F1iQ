import test from "node:test";
import assert from "node:assert/strict";
import { CARS, RULES, SOURCES, carsOf, findCar, carsOfTeam } from "../../site/js/cars/cardata.js";
import { layout, sideView, topView, frontView, sheet } from "../../site/js/cars/blueprint.js";

const scheme = { base: "#ff8000", second: "#111111", accent: "#ffffff" };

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

test("blueprints keep to the season's rules", () => {
  const a = layout(findCar(2026, "audi")); const b = layout(findCar(2025, "mclaren"));
  assert.equal(a.rearAxle, 3400); assert.equal(b.rearAxle, 3600);
  assert.equal(a.tail - a.nose, 5440, "outline matches the published Audi length");
  assert.ok(a.cockpit - a.cell >= 1830 && a.cockpit - a.cell <= 2030, "cockpit position");
  assert.ok(a.engine - a.cockpit >= 360, "engine mounting face");
});

test("drawings are valid for every car and mode", () => {
  for (const car of CARS) for (const inside of [false, true]) for (const open of [false, true]) {
    const all = [sideView, topView, frontView].map((f) => f(car, { scheme, inside, open })).join("");
    assert.doesNotMatch(all, /NaN|undefined|Infinity/, `${car.chassis}`);
    for (const [tag] of all.matchAll(/<[a-z][^>]*>/gi)) {
      const names = [...tag.matchAll(/\s([\w:-]+)="/g)].map((m) => m[1]);
      assert.equal(new Set(names).size, names.length, `repeated attribute in ${tag.slice(0, 160)}`);
    }
  }
  assert.match(frontView(findCar(2026, "cadillac"), { scheme }), /Pull-rod front/);
  assert.match(frontView(findCar(2026, "ferrari"), { scheme }), /Push-rod front/);
  assert.match(frontView(findCar(2025, "sauber"), { scheme }), /not confirmed/);
  assert.match(sheet(findCar(2026, "ferrari"), { scheme }, "Test"), /^<\?xml/);
});
