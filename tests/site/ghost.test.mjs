import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCourse, idealLap, newState, step } from "../../site/js/games/ghostcore.js";

// A synthetic 2 km lap: a long straight at 300 km/h, a slow corner at 90 km/h, then back up.
function syntheticLap() {
  const d = []; const speed = []; const t = [];
  let time = 0;
  for (let i = 0; i <= 200; i += 1) {
    const x = i * 10;
    let v = 300;
    if (x > 900 && x <= 1000) v = 300 - (x - 900) * 2.1; // braking zone
    else if (x > 1000 && x <= 1300) v = 90 + (x - 1000) * 0.7; // traction out
    d.push(x); speed.push(v);
    if (i) time += 10 / (((speed[i - 1] + v) / 2) / 3.6);
    t.push(time);
  }
  return { d, speed, t, lap_time: time };
}

test("one braking zone is found and the ideal lap is a little faster than the real one", () => {
  const course = buildCourse(syntheticLap());
  assert.equal(course.zones.length, 1);
  const ideal = idealLap(course);
  assert.equal(ideal.offCount, 0);
  assert.ok(ideal.t < course.lapTime, `${ideal.t} vs ${course.lapTime}`);
  assert.ok(ideal.t > course.lapTime * 0.93);
});

test("never braking runs wide at the corner", () => {
  const course = buildCourse(syntheticLap());
  const state = newState(course);
  let offs = 0;
  while (state.d < course.length && state.t < 120) if (step(state, { throttle: true }, course, 1 / 120) === "off") offs += 1;
  assert.ok(offs >= 1);
});
