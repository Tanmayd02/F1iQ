import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { CARS, findCar } from "../../site/js/cars/cardata.js";
import { PHOTOS, photoFor, photoUrl } from "../../site/js/cars/photos.js";

test("every car has a real photo of its everyday look", () => {
  for (const car of CARS) assert.ok(photoFor(car), `${car.season} ${car.chassis}`);
});

test("every photo is free to use, credited, and belongs to a livery we list", () => {
  for (const [key, photos] of Object.entries(PHOTOS)) {
    const [season, id] = key.split("/"); const car = findCar(Number(season), id);
    assert.ok(car, key);
    const titles = ["", ...car.specials.map((s) => s.title), ...(car.earlier || []).map((s) => s.title)];
    for (const p of photos) {
      assert.ok(titles.includes(p.livery), `${key}: no livery called ${p.livery}`);
      assert.match(p.license, /^(CC BY(-SA)? [\d.]+|CC0|Public domain)$/, `${key} ${p.livery}`);
      assert.ok(p.artist && p.licenseUrl.startsWith("https://creativecommons.org/"), `${key} ${p.livery} needs a credit`);
      assert.ok(p.caption.includes(season), `${key} ${p.livery} must be from that season`);
      const name = p.file.slice(3);
      assert.equal(createHash("md5").update(name).digest("hex").slice(0, 2), p.file.slice(0, 2), name);
      assert.ok(photoUrl(p, 500).endsWith(`/500px-${encodeURIComponent(name)}`));
    }
    assert.equal(new Set(photos.map((p) => p.livery)).size, photos.length, `${key} repeats a livery`);
  }
});

test("a livery without a free photo has none, rather than the wrong one", () => {
  const car = findCar(2026, "mercedes");
  assert.equal(photoFor(car, car.specials.find((s) => s.title === "MANUFAKTUR blue")), null);
});
