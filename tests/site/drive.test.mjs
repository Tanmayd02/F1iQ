import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { prepareTrack, newCar, stepCar, botInput, progress, drsZones, inZone } from "../../site/js/games/drivecore.js";

const base = new URL("../../site/data/", import.meta.url);
const races = [["2025", "13"], ["2025", "08"], ["2025", "17"], ["2025", "21"]].filter(([s, r]) => existsSync(new URL(`${s}/${r}/quali.json`, base)));

for (const [season, round] of races) {
  test(`a driving bot gets round ${season} R${round} within reach of pole`, () => {
    const quali = JSON.parse(readFileSync(new URL(`${season}/${round}/quali.json`, base)));
    const track3d = JSON.parse(readFileSync(new URL(`${season}/${round}/track3d.json`, base)));
    const race = JSON.parse(readFileSync(new URL(`${season}/${round}/race.json`, base)));
    const pole = Object.keys(quali.laps).sort((a, b) => quali.laps[a].lap_time - quali.laps[b].lap_time)[0];
    const lap = quali.laps[pole];
    const track = prepareTrack(track3d, lap);
    assert.ok(Math.abs(track.length - lap.d[lap.d.length - 1]) / track.length < 0.08, `track ${track.length} vs lap ${lap.d.at(-1)}`);
    const car = newCar(track, -10, 0, 0);
    const dt = 1 / 120;
    let t = 0; let walls = 0; let lapStart = null; let lapTime = null;
    while (t < 400 && lapTime == null) {
      const ev = stepCar(car, { ...botInput(car, track), assist: false }, track, dt);
      t += dt;
      if (ev.includes("wall")) walls += 1;
      if (ev.includes("lap")) { if (lapStart == null) lapStart = t; else lapTime = t - lapStart; }
      if (lapStart != null && car.lap === 1 && progress(car, track) > track.length * 2) break;
    }
    console.log(`${season} R${round}: bot lap ${lapTime?.toFixed(2)} s, pole ${lap.lap_time.toFixed(2)} s, walls ${walls}`);
    assert.ok(lapTime, "bot completed a flying lap");
    assert.ok(walls === 0, "bot stayed off the walls");
    assert.ok(lapTime > lap.lap_time * 0.97 && lapTime < lap.lap_time * 1.16, `lap ${lapTime} vs pole ${lap.lap_time}`);
  });
}

test("DRS zones sit on the long straights and DRS raises top speed", () => {
  const [season, round] = races[0] || [];
  if (!season) return;
  const quali = JSON.parse(readFileSync(new URL(`${season}/${round}/quali.json`, base)));
  const track3d = JSON.parse(readFileSync(new URL(`${season}/${round}/track3d.json`, base)));
  const lap = Object.values(quali.laps).sort((a, b) => a.lap_time - b.lap_time)[0];
  const track = prepareTrack(track3d, lap);
  const zones = drsZones(track);
  assert.ok(zones.length >= 1 && zones.length <= 3);
  for (const z of zones) {
    assert.ok(z.length >= 200, "zone is a real straight");
    const mid = (z.from + z.length / 2) % track.length;
    assert.ok(inZone(z, mid));
    assert.ok(track.vmax[track.indexAt(mid)] >= 95, "no corner inside a zone");
  }
  const top = (dragCut) => { const car = { v: 70, x: 0, z: 0, heading: 0 }; for (let i = 0; i < 6000; i += 1) car.v = Math.max(0, car.v + (stepFree(car.v, dragCut)) / 120); return car.v; };
  const stepFree = (v, dragCut) => { const c = newCar(track, zones[0].from, 0, v); stepCar(c, { throttle: true, dragCut }, track, 1 / 120); return (c.v - v) * 120; };
  assert.ok(top(0.3) > top(0) + 3, "DRS adds top speed");
});

test("on a wet track the driving aids still keep the car off the walls", () => {
  const [season, round] = races[0] || [];
  if (!season) return;
  const quali = JSON.parse(readFileSync(new URL(`${season}/${round}/quali.json`, base)));
  const track3d = JSON.parse(readFileSync(new URL(`${season}/${round}/track3d.json`, base)));
  const lap = Object.values(quali.laps).sort((a, b) => a.lap_time - b.lap_time)[0];
  const track = prepareTrack(track3d, lap);
  const car = newCar(track, 0, 0, 0);
  let walls = 0;
  for (let t = 0; t < 200 && car.lap < 1; t += 1 / 120) {
    const ev = stepCar(car, { ...botInput(car, track, 0, 0.6), assist: false, gripMul: 0.6 }, track, 1 / 120);
    if (ev.includes("wall")) walls += 1;
  }
  assert.equal(car.lap, 1, "finished the lap");
  assert.equal(walls, 0);
});
