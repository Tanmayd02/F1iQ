import test from "node:test";
import assert from "node:assert/strict";
import { CARS, carsOf, findCar } from "../../site/js/cars/cardata.js";
import { STATUS, NO_FILTERS, facts, filterCars, isFiltered, matchingLiveries, missingFacts } from "../../site/js/cars/catalog.js";

const drivers = (car) => ({ "2026/ferrari": ["Lewis Hamilton", "Charles Leclerc"], "2025/red-bull": ["Max Verstappen"], "2026/cadillac": ["Sergio Pérez"] }[`${car.season}/${car.id}`] || []);
const find = (cars, f) => filterCars(cars, { ...NO_FILTERS, ...f }, drivers).map((c) => `${c.season}/${c.id}`);

test("no filters shows every car", () => {
  assert.equal(find(CARS, {}).length, CARS.length);
  assert.equal(isFiltered(NO_FILTERS), false);
  assert.equal(isFiltered({ ...NO_FILTERS, query: "  " }), false);
});

test("search finds teams, drivers, cars, engines and seasons", () => {
  assert.deepEqual(find(CARS, { query: "ferrari 067/6 hamilton" }), ["2026/ferrari"]);
  assert.deepEqual(find(CARS, { query: "HAMILTON" }), ["2026/ferrari"]);
  assert.deepEqual(find(CARS, { query: "perez" }), ["2026/cadillac"], "accents don't matter");
  assert.deepEqual(find(CARS, { query: "mcl40" }), ["2026/mclaren"]);
  assert.deepEqual(find(carsOf(2026), { query: "honda" }), ["2026/aston-martin"]);
  assert.deepEqual(find(CARS, { query: "mclaren 2025" }), ["2025/mclaren"]);
  assert.deepEqual(find(CARS, { query: "zzz" }), []);
});

test("search finds liveries by name and race, and says which", () => {
  assert.deepEqual(find(CARS, { query: "godzilla" }), ["2026/haas"]);
  assert.deepEqual(find(carsOf(2026), { query: "sao paulo" }), ["2026/audi"]);
  const williams = findCar(2026, "williams");
  assert.deepEqual(matchingLiveries(williams, "williams las vegas").map((s) => s.title), ["Blue chrome"]);
  assert.deepEqual(matchingLiveries(williams, "williams"), [], "a search for the car isn't about a livery");
  assert.deepEqual(find([williams], { query: "chrome spanish" }), [], "words must match the same livery");
});

test("filters narrow the list together", () => {
  assert.deepEqual(find(carsOf(2026), { front: "pull" }).sort(), ["2026/alpine", "2026/cadillac", "2026/williams"]);
  assert.deepEqual(find(carsOf(2026), { front: "pull", engine: "Ferrari" }), ["2026/cadillac"]);
  assert.deepEqual(find(carsOf(2026), { livery: "no" }), ["2026/red-bull"]);
  assert.ok(find(carsOf(2025), { front: "unknown" }).includes("2025/sauber"));
  const full = find(CARS, { data: "full" }); const gaps = find(CARS, { data: "gaps" });
  assert.ok(full.includes("2026/ferrari")); assert.ok(gaps.includes("2025/sauber"));
  assert.equal(full.length + gaps.length, CARS.length);
});

test("every fact has a label, and missing ones are shown as not confirmed", () => {
  for (const car of CARS) {
    const rows = facts(car);
    assert.equal(new Set(rows.map((f) => f.label)).size, rows.length, `${car.chassis} repeats a fact`);
    for (const f of rows) { assert.ok(STATUS[f.status]); assert.equal(f.status === "unknown", !f.value, `${car.chassis} ${f.label}`); }
  }
  assert.deepEqual(missingFacts(findCar(2025, "sauber")), ["Front suspension", "Rear suspension", "Gearbox", "Brakes"]);
});
