// Smooth movement from positions sampled once a second: used by the map replay and the 3D view.

/** Value between p1 and p2 on a curve that also passes through the samples either side. */
const curve = (p0, p1, p2, p3, f) => p1 + 0.5 * f * (p2 - p0 + f * (2 * p0 - 5 * p1 + 4 * p2 - p3 + f * (3 * (p1 - p2) + p3 - p0)));

/** Where a car is at time t, or null outside its recording. Straight lines between samples would cut every corner. */
export function positionAt(car, step, t) {
  const last = car.x.length - 1;
  const at = (t - car.t0) / step;
  if (at < 0 || at > last) return null;
  const i = Math.min(Math.floor(at), last);
  const f = at - i;
  const a = Math.max(0, i - 1); const b = Math.min(last, i + 1); const c = Math.min(last, i + 2);
  const x = [car.x[a], car.x[i], car.x[b], car.x[c]];
  const y = [car.y[a], car.y[i], car.y[b], car.y[c]];
  // Across a hole in the feed the neighbours say nothing about the bend, so go straight.
  const hop = (m, n) => Math.hypot(x[n] - x[m], y[n] - y[m]);
  if (hop(0, 1) > 1300 || hop(1, 2) > 1300 || hop(2, 3) > 1300) return [x[1] + (x[2] - x[1]) * f, y[1] + (y[2] - y[1]) * f];
  return [curve(...x, f), curve(...y, f)];
}

/** Times a car crossed the line, ready for quick counting. */
export const lineCrossings = (ends) => (ends || []).filter((t) => t != null).sort((a, b) => a - b);

/** How many of those times have passed. */
export function passed(crossings, t) {
  let lo = 0; let hi = crossings.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (crossings[mid] <= t) lo = mid + 1; else hi = mid; }
  return lo;
}

/** Labels beside dots on a map: where two would overlap, list them one under another. tags: [{ x, y }] */
export function stackTags(tags, line = 15) {
  tags.forEach((tag, i) => {
    const near = tags.slice(0, i).filter((o) => Math.abs(o.x - tag.x) < 40 && Math.abs(o.y + o.drop - tag.y) < line);
    tag.drop = near.length ? Math.max(...near.map((o) => o.y + o.drop)) + line - tag.y : 0;
  });
  return tags;
}
