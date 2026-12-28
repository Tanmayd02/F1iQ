// How the Garage's 3D car comes apart, and what each piece of it is made of.
import test from "node:test";
import assert from "node:assert/strict";
import { STAGES, share } from "../../site/js/garage/stages.js";
import { kindOf, lampColour } from "../../site/js/garage/finish.js";
import { COMPONENTS } from "../../site/js/garage/components.js";

test("every part belongs to one stage", () => {
  assert.deepEqual(STAGES.flat().sort(), COMPONENTS.map((c) => c.id).sort());
});

test("parts are home at the start, fully out at the end, and never turn back on the way", () => {
  for (const id of STAGES.flat()) {
    assert.equal(share(id, 0), 0); assert.ok(Math.abs(share(id, 1) - 1) < 1e-9, id);
    let last = 0; for (let k = 0; k <= 1; k += 0.02) { const now = share(id, k); assert.ok(now >= last); last = now; }
  }
});

test("outer parts leave before what is under them", () => {
  for (const k of [0.2, 0.4, 0.6]) { assert.ok(share("tyres", k) > share("brake-ducts", k)); assert.ok(share("sidepods", k) > share("power-unit", k)); assert.ok(share("brake-ducts", k) > share("front-suspension", k)); }
});

test("materials are recognised by the names the models use", () => {
  const names = { sf25_carbon1: "carbon", "black_s.002": "carbon", tyre_sides: "rubber", TIRE_TREAD: "rubber", "sidewall.009": "rubber", "discs.010": "disc", "chrome.007": "metal", gm_cadillac_wheel_hub: "metal", rear_light: "light", vehicle_revs_type2: "light", generic_lcd: "light", glass: "", sf25_decals: "", redbull_color: "" };
  for (const [name, kind] of Object.entries(names)) assert.equal(kindOf(name), kind, name);
  assert.equal(lampColour("rear_light"), "#ff2418"); assert.equal(lampColour("kers_green"), "#36e07a");
});
