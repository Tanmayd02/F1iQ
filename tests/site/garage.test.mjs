import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CARS, findCar } from "../../site/js/cars/cardata.js";
import { livery } from "../../site/js/liveries.js";
import { TYPES, allLiveries, findLivery, liveriesOf, liveryAt } from "../../site/js/cars/liverymeta.js";
import { COMPONENTS, REASONS } from "../../site/js/garage/components.js";
import { TRUST, completeness, specSheet } from "../../site/js/garage/specs.js";
import { FRAMES, art, carShape, zones } from "../../site/js/garage/carshape.js";
import { before, flatten, phases, updatesOf } from "../../site/js/garage/store.js";
import { CLASSICS, classic, makerFor, titlesOf } from "../../site/js/garage/classics.js";
import { CHAMPION_CARS } from "../../site/js/blueprint/champions.js";

const read = (name) => JSON.parse(readFileSync(new URL(`../../site/garage/${name}.json`, import.meta.url)));
const parts = new Set(COMPONENTS.map((c) => c.id));
const updates = { 2025: flatten(read("updates-2025")), 2026: flatten(read("updates-2026")) };

test("every upgrade names a car, a part and a reason we can show", () => {
  for (const [season, list] of Object.entries(updates)) for (const u of list) {
    const at = `${season} round ${u.round} ${u.team} ${u.component}`;
    assert.ok(findCar(Number(season), u.team), at); assert.ok(parts.has(u.part), `${at}: ${u.part}`);
    assert.ok(u.reasons.length && u.reasons.every((r) => REASONS[r]), at); assert.match(u.url, /^https:\/\/www\.fia\.com\/.+#page=\d+$/, at);
  }
  for (const car of CARS) assert.ok(updatesOf(updates[car.season], car).length, `${car.chassis} has no upgrades`);
});

test("an upgrade is compared with the same team's earlier version", () => {
  for (const u of updates[2026]) { const old = before(updates[2026], u); if (old) { assert.equal(old.team, u.team); assert.equal(old.part, u.part); assert.ok(old.round < u.round); } }
});

test("the timeline keeps every upgrade exactly once", () => {
  for (const car of CARS) { const mine = updatesOf(updates[car.season], car); assert.equal(phases(mine, 24).reduce((n, p) => n + p.items.length, 0), mine.length, car.chassis); }
});

test("every value on a technical sheet has a label and a source, and gaps say so", () => {
  for (const car of CARS) {
    for (const r of specSheet(car).flatMap((g) => g.rows)) {
      const at = `${car.chassis} ${r.key}`; assert.ok(r.label && TRUST[r.status], at); assert.equal(r.status === "unknown", !r.value, at);
      if (r.value) { assert.ok(r.source, `${at} has no source`); assert.match(r.url, /^https:\/\//, at); }
    }
    const c = completeness(car); assert.ok(c.known > 20 && c.known <= c.total, car.chassis);
  }
});

test("every livery has a type, a story and its own address", () => {
  const all = allLiveries(); assert.equal(new Set(all.map((l) => l.id)).size, all.length);
  for (const l of all) { assert.ok(TYPES[l.type], l.id); assert.ok(l.text, l.id); assert.equal(findLivery(l.id)?.title, l.title); }
  assert.equal(liveryAt(findCar(2026, "ferrari"), 18).title, "Blueprint"); assert.equal(liveriesOf(findCar(2026, "ferrari"))[0].title, "Season livery");
});

test("every blueprint view draws cleanly, with only known parts to tap", () => {
  const drawn = new Set();
  for (const car of CARS) {
    const shape = carShape(car, car.scheme || livery(car.team)); const seen = new Set();
    for (const view of Object.keys(FRAMES)) { assert.doesNotMatch(art(shape, view), /NaN|undefined/, `${car.chassis} ${view}`); for (const id of Object.keys(zones(shape, view))) { assert.ok(parts.has(id), id); seen.add(id); } }
    for (const id of parts) assert.ok(seen.has(id), `${car.chassis} has nowhere to tap ${id}`);
    drawn.add(Object.keys(FRAMES).map((v) => art(shape, v)).join(""));
  }
  assert.equal(drawn.size, CARS.length, "two cars have the same drawing");
});

test("gallery photos are credited and free to use", () => {
  for (const [key, list] of Object.entries(read("photos"))) { const [season, id] = key.split("/"); assert.ok(findCar(Number(season), id), key); for (const p of list) { assert.ok(p.a, p.f); assert.match(p.l, /^(CC|Public|No restrictions|GFDL|Attribution|FAL)/i, p.f); assert.match(p.f, /^\w\w\//); } }
});

test("the historic collection knows its champions", () => {
  assert.ok(CLASSICS.length > 700); assert.deepEqual(titlesOf("McLaren MP4/4"), [1988]); assert.equal(makerFor(classic("McLaren MP4/4")), "Honda");
  for (const [year, title] of Object.entries(CHAMPION_CARS)) if (year < 2025) assert.ok(classic(title), `${year} ${title}`);
});

test("a season's own colours stay with that season's standard livery", async () => {
  const { standardScheme, schemeFor } = await import("../../site/js/garage/ui.js");
  const find = (season, id) => CARS.find((c) => c.season === season && c.id === id);
  assert.notEqual(standardScheme(find(2025, "red-bull")).base, standardScheme(find(2026, "red-bull")).base);
  assert.ok(!standardScheme(find(2025, "mclaren")).parts);
  for (const c of CARS) for (const s of c.specials || []) if (s.scheme && !s.scheme.parts) assert.ok(!schemeFor(c, s).parts, `${c.chassis} ${s.title}`);
});
