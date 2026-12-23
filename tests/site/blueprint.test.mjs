import test from "node:test";
import assert from "node:assert/strict";
import { ERAS, SOURCES, eraOf, findEra, seasonsOf } from "../../site/js/blueprint/eras.js";
import { SHAPES } from "../../site/js/blueprint/shapes.js";
import { sideArt, topArt, frontArt, extent } from "../../site/js/blueprint/draw.js";
import { SPAN, sideFrame, spread, placePins, zoomFrame, poster } from "../../site/js/blueprint/sheet.js";
import { CHAMPION_CARS } from "../../site/js/blueprint/champions.js";
import { CAR_LIST } from "../../site/js/blueprint/carlist.js";
import { RULES as REGS, TOPICS } from "../../site/js/regs/regdata.js";
import { hasRule } from "../../site/js/regs/rules.js";
import { RULES as CAR_RULES } from "../../site/js/cars/cardata.js";

const soundSvg = (svg, about) => {
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|\[object/, about);
  for (const [tag] of svg.matchAll(/<[a-z][^>]*>/gi)) {
    const names = [...tag.matchAll(/\s([\w:-]+)="/g)].map((m) => m[1]);
    assert.equal(new Set(names).size, names.length, `${about}: repeated attribute in ${tag.slice(0, 120)}`);
  }
};

test("the eras cover every season from 1950 with no gaps", () => {
  for (let y = 1950; y <= 2026; y += 1) assert.equal(ERAS.filter((e) => seasonsOf(e, 2026).includes(y)).length, 1, String(y));
  assert.equal(eraOf(2027).id, "2026");
  assert.equal(findEra("nope"), undefined);
});

test("every rule names a part that is drawn, a source, and a full rule that exists", () => {
  for (const era of ERAS) {
    const parts = new Set([...sideArt(era.id).matchAll(/data-part="([^"]+)"/g)].map((m) => m[1]));
    const season = era.id === "2026" ? 2026 : 2025;
    for (const r of era.rules) {
      assert.ok(parts.has(r.part), `${era.id} ${r.title}: nothing is drawn for ${r.part}`);
      assert.ok(r.title && r.value && r.text);
      if (r.src) assert.ok(SOURCES[r.src], r.src);
      if (r.reg) { const reg = REGS.find((x) => x.id === r.reg); assert.ok(reg && TOPICS[reg.topic] && hasRule(reg, season), `${era.id} ${r.reg}`); }
      const e = extent(era.id);
      assert.ok(r.at[0] >= e.front && r.at[0] <= e.back && r.at[1] >= 0 && r.at[1] <= e.top, `${era.id} ${r.title} points off the car`);
    }
  }
});

test("the drawings are valid, fit the frame, and keep to the published sizes", () => {
  for (const era of ERAS) {
    for (const [name, art] of [["side", sideArt(era.id)], ["ghost", sideArt(era.id, { ghost: true })], ["top", topArt(era.id)], ["front", frontArt(era.id)], ["poster", poster(era)]]) soundSvg(art, `${era.id} ${name}`);
    const e = extent(era.id);
    assert.ok(e.back - e.front < SPAN && e.top < 1380, era.id);
  }
  for (const [season, id] of [[2025, "2022"], [2026, "2026"]]) {
    assert.equal(SHAPES[id].wheelbase, CAR_RULES[season].wheelbase); assert.equal(SHAPES[id].width, CAR_RULES[season].width);
    assert.deepEqual(SHAPES[id].tyreF.slice(0, 2), CAR_RULES[season].tyreFront); assert.deepEqual(SHAPES[id].tyreR.slice(0, 2), CAR_RULES[season].tyreRear);
  }
});

test("numbers never overlap or leave the drawing, even on a small phone", () => {
  for (const width of [340, 390, 1200]) for (const era of ERAS) {
    const f = sideFrame(era.id, width); const spots = placePins(era.rules, f, width);
    for (const s of spots) assert.ok(s.x >= 19 && s.x <= width - 19, `${era.id} at ${width}`);
    for (const y of new Set(spots.map((s) => s.y))) {
      const xs = spots.filter((s) => s.y === y).map((s) => s.x).sort((a, b) => a - b);
      xs.slice(1).forEach((x, i) => assert.ok(x - xs[i] >= 40, `${era.id} at ${width}: ${x - xs[i]}`));
    }
  }
  assert.deepEqual(spread([], 40, 0, 100), []);
  const f = sideFrame("2026", 390); const z = zoomFrame(f, [4300, 900]);
  assert.ok(z[0] >= f.box[0] && z[0] + z[2] <= f.box[0] + f.box[2] + 0.01);
});

test("every champion's car is in the car list for that season", () => {
  for (let y = 1950; y <= 2025; y += 1) {
    const car = CAR_LIST.find((c) => c.title === CHAMPION_CARS[y]);
    assert.ok(car, `${y}: ${CHAMPION_CARS[y]}`); assert.ok(car.years.includes(y), `${y}: ${car.title} raced ${car.years}`);
  }
  assert.equal(new Set(CAR_LIST.map((c) => c.title)).size, CAR_LIST.length);
});
