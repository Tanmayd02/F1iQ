import test from "node:test";
import assert from "node:assert/strict";
import { DOCS, FLAGS, NEXT, RACE_POINTS, RULES, SPRINT_POINTS, TOPICS, regSeasons } from "../../site/js/regs/regdata.js";
import { findRules, hasRule, isChanged, racePoints, ruleIn, sourceOf, sprintPoints } from "../../site/js/regs/rules.js";
import { RULES as CAR_RULES } from "../../site/js/cars/cardata.js";

const ids = (season, f) => findRules(season, f).map((r) => r.id);
const rule = (id) => RULES.find((r) => r.id === id);

test("every rule has a topic, text, a headline and an official source", () => {
  assert.equal(new Set(RULES.map((r) => r.id)).size, RULES.length);
  for (const r of RULES) {
    assert.ok(TOPICS[r.topic], r.id);
    const seasons = regSeasons.filter((s) => hasRule(r, s));
    assert.ok(seasons.length, r.id);
    for (const s of seasons) {
      const { value, art, doc, page } = ruleIn(r, s);
      assert.ok(value && art && page && DOCS[s][doc], `${r.id} ${s}`);
      assert.match(sourceOf(r, s).url, /^https:\/\/www\.fia\.com\/.+\.pdf#page=\d+$/);
    }
  }
  for (const [, url] of [...regSeasons.flatMap((s) => Object.values(DOCS[s])), DOCS.flags]) assert.match(url, /^https:\/\/www\.fia\.com\//);
  for (const r of NEXT.rules) assert.ok(r.title && r.text && r.source && r.url);
  for (const f of FLAGS) assert.ok(f.name && f.look && f.text);
});

test("a rule is marked as changed exactly when its headline differs between the seasons", () => {
  for (const r of RULES) {
    const differs = !hasRule(r, 2025) || !hasRule(r, 2026) || ruleIn(r, 2025).value !== ruleIn(r, 2026).value;
    assert.equal(isChanged(r), differs, r.id);
  }
});

test("search looks at the rule as it stands that season", () => {
  assert.deepEqual(ids(2025, { query: "drs" }), ["moving-wings"]);
  assert.ok(ids(2026, { query: "SAFETY car" }).includes("safety-car"));
  assert.ok(ids(2026, { query: "ferme" }).includes("parc-ferme"), "accents don't matter");
  assert.deepEqual(ids(2025, { query: "rain hazard" }), []);
  assert.deepEqual(ids(2026, { query: "rain hazard" }), ["rain-hazard"]);
  assert.deepEqual(ids(2025, { topic: "tyres", query: "monaco sets" }), ["wet-tyres", "two-compounds"]);
  assert.deepEqual(ids(2026, { query: "zzz" }), []);
  assert.equal(ids(2026, {}).length, RULES.filter((r) => hasRule(r, 2026)).length);
});

test("points follow the finishing place and how much of the race was run", () => {
  const full = RACE_POINTS.length - 1;
  assert.equal(racePoints(1, full), 25); assert.equal(racePoints(10, full), 1); assert.equal(racePoints(11, full), 0);
  assert.equal(racePoints(1, 0), 6); assert.equal(racePoints(6, 0), 0); assert.equal(racePoints(1, 2), 19);
  assert.equal(sprintPoints(1), 8); assert.equal(sprintPoints(8), 1); assert.equal(sprintPoints(9), 0);
  assert.equal(SPRINT_POINTS.length, 8);
});

test("the rules agree with the Cars section", () => {
  for (const s of regSeasons) {
    const car = CAR_RULES[s]; const mm = (n) => `${n.toLocaleString("en-GB")} mm`;
    assert.equal(ruleIn(rule("size"), s).value, `${mm(car.wheelbase)} wheelbase, ${mm(car.width)} wide`);
    assert.ok(ruleIn(rule("electric-power"), s).value.includes(`${car.ersKw} kW`));
    const weight = ruleIn(rule("weight"), s);
    assert.ok(`${weight.value} ${weight.text}`.includes(`${car.weight} kg`));
  }
});
