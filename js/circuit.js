// The latest race on the home page: the real circuit as a raised ribbon, with every car on the lead lap
// placed by its time gap at the flag. Track shape and height come from track3d.json, which starts at the
// start line and runs in the driving direction.
import { esc } from "./data.js";

const ASPHALT = [58, 58, 55];
const WALL = [44, 44, 41];
const PAGE = [21, 21, 20];
const TILT = (47 * Math.PI) / 180; // how far above the horizon we look from
const mix = (a, b, t) => `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;

const rgb = (hex) => { const v = parseInt(hex.slice(1), 16); return [v >> 16, (v >> 8) & 255, v & 255]; };
const dark = (hex) => mix(rgb(hex), [12, 12, 11], 0.48);

/** Cars on the lead lap with their gap to the winner in seconds, in finishing order. */
export function fieldAtFlag(race) {
  const results = race?.results?.race || [];
  const laps = race?.sessions?.race?.laps || {};
  const most = results[0]?.laps;
  if (!most) return [];
  return results.filter((r) => r.laps === most && r.result_group === "finished").map((r, i) => {
    const gaps = laps[r.driver_code]?.gap || [];
    return { code: r.driver_code, finish: r.finish_position, gap: i === 0 ? 0 : gaps.findLast((g) => g != null) ?? null };
  }).filter((c) => c.gap != null);
}

/** Smooth closed line through the track points, evenly enough spaced to draw as short slabs. */
export function smoothTrack(track) {
  const src = track.x.map((x, i) => [x, track.y[i], track.z?.[i] || 0]);
  const n = src.length;
  // Two light passes take the timing feed's jitter out of the edges and the height.
  let pts = src;
  for (let pass = 0; pass < 2; pass += 1) pts = pts.map((p, i) => p.map((v, k) => (pts[(i - 1 + n) % n][k] + v * 2 + pts[(i + 1) % n][k]) / 4));
  let total = 0;
  const at = pts.map((p, i) => { const here = total; const q = pts[(i + 1) % n]; total += Math.hypot(q[0] - p[0], q[1] - p[1]); return here; });
  return { pts, at, total };
}

/** Point and heading a share (0 to 1) of the way round. */
export function along({ pts, at, total }, share) {
  const d = (((share % 1) + 1) % 1) * total;
  let i = at.findLastIndex((v) => v <= d);
  if (i < 0) i = 0;
  const p = pts[i]; const q = pts[(i + 1) % pts.length];
  const t = (d - at[i]) / ((at[i + 1] ?? total) - at[i] || 1);
  return { x: p[0] + (q[0] - p[0]) * t, y: p[1] + (q[1] - p[1]) * t, z: p[2] + (q[2] - p[2]) * t, a: Math.atan2(q[1] - p[1], q[0] - p[0]) };
}

/** Map metres to screen: the circuit's usual map angle, turned a little if that fills the space better. */
function fit(line, rotation, width, height, pad) {
  const zs = line.pts.map((p) => p[2]); const low = Math.min(...zs); const climb = Math.max(...zs) - low;
  const sin = Math.sin(TILT); const cos = Math.cos(TILT);
  let best = null;
  for (let turn = -30; turn <= 30; turn += 5) {
    const a = ((rotation + turn) * Math.PI) / 180; const c = Math.cos(a); const s = Math.sin(a);
    const flat = line.pts.map(([x, y]) => [x * c - y * s, x * s + y * c]);
    const xs = flat.map((p) => p[0]); const ys = flat.map((p) => p[1]);
    const w = Math.max(...xs) - Math.min(...xs); const h = (Math.max(...ys) - Math.min(...ys)) * sin;
    const scale = Math.min((width - pad.x * 2) / w, (height - pad.top - pad.bottom) / h) * (1 - Math.abs(turn) * 0.002);
    if (!best || scale > best.scale) best = { scale, c, s, x0: Math.min(...xs), w, y0: Math.min(...ys), h, a };
  }
  const { scale } = best;
  // Hills are a few dozen metres on a circuit kilometres long, so heights are drawn larger than life.
  const base = Math.max(12, Math.min(width, height) * 0.045);
  const lift = climb ? Math.min(3.2 * scale, (Math.min(width, height) * 0.13) / climb) : 0;
  const ox = (width - best.w * scale) / 2; const oy = pad.top + (height - pad.top - pad.bottom - best.h * scale) / 2 + best.h * scale;
  const flat = (x, y) => [ox + (x * best.c - y * best.s - best.x0) * scale, oy - (x * best.s + y * best.c - best.y0) * scale * sin];
  return {
    scale, turn: best.a, flat,
    depth: (x, y) => x * best.s + y * best.c,
    up: (z) => base + (z - low) * lift * cos,
    top(x, y, z) { const [px, py] = flat(x, y); return [px, py - this.up(z)]; },
  };
}

function polygon(ctx, points, fill) {
  ctx.beginPath(); points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
  ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = fill; ctx.lineWidth = 0.6; ctx.stroke();
}

function drawTrack(ctx, line, view, half, paint) {
  const { pts } = line; const n = pts.length;
  const normal = pts.map((p, i) => { const a = pts[(i - 1 + n) % n]; const b = pts[(i + 1) % n]; const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / d, (b[0] - a[0]) / d]; });
  const edge = (i, side, w = half) => { const p = pts[i]; return [p[0] + normal[i][0] * side * w, p[1] + normal[i][1] * side * w, p[2]]; };
  // How sharply the road turns, summed over a few points: that is where the kerbs go.
  const bend = pts.map((_, i) => { let sum = 0; for (let k = -3; k <= 3; k += 1) { const a = normal[(i + k + n) % n]; const b = normal[(i + k + 1 + n) % n]; sum += Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]); } return sum; });

  // Shadow on the ground
  ctx.lineJoin = "round";
  for (const [w, alpha] of [[5, 0.1], [3.4, 0.14], [2.2, 0.2]]) {
    ctx.beginPath(); pts.forEach((p, i) => { const [x, y] = view.flat(p[0], p[1]); if (i) ctx.lineTo(x + 5, y + 7); else ctx.moveTo(x + 5, y + 7); }); ctx.closePath();
    ctx.strokeStyle = `rgba(0,0,0,${alpha})`; ctx.lineWidth = half * view.scale * w; ctx.stroke();
  }

  const order = pts.map((_, i) => i).sort((a, b) => view.depth(pts[b][0], pts[b][1]) - view.depth(pts[a][0], pts[a][1]));
  for (const i of order) {
    const j = (i + 1) % n;
    for (const side of [-1, 1]) {
      const a = edge(i, side); const b = edge(j, side);
      const facing = -(normal[i][0] * side * Math.sin(view.turn) + normal[i][1] * side * Math.cos(view.turn));
      if (facing <= -0.05) continue;
      const lit = 0.5 + 0.5 * (normal[i][0] * side * Math.cos(view.turn) - normal[i][1] * side * Math.sin(view.turn)) * -1;
      const [ax, ay] = view.top(...a); const [bx, by] = view.top(...b); const [, ag] = view.flat(a[0], a[1]); const [, bg] = view.flat(b[0], b[1]);
      const shade = ctx.createLinearGradient(0, Math.min(ay, by), 0, Math.max(ag, bg));
      const face = WALL.map((v) => v * (0.72 + lit * 0.75));
      shade.addColorStop(0, mix(face, PAGE, 0)); shade.addColorStop(1, mix(face, PAGE, 0.86));
      // The top of the wall is a barrier painted for the winning team; bare wall below it.
      const band = Math.min(Math.max(5, half * view.scale * 0.95), ag - ay, bg - by);
      polygon(ctx, [[ax, ay + band], [bx, by + band], [bx, bg], [ax, ag]], shade);
      polygon(ctx, [[ax, ay], [bx, by], [bx, by + band], [ax, ay + band]], mix(rgb(paint), [12, 12, 11], 0.52 - lit * 0.42));
    }
    const slope = (pts[j][2] - pts[i][2]) * 0.12;
    const face = ASPHALT.map((v) => v * (1 + Math.max(-0.2, Math.min(0.25, slope))));
    polygon(ctx, [view.top(...edge(i, -1)), view.top(...edge(j, -1)), view.top(...edge(j, 1)), view.top(...edge(i, 1))], mix(face, PAGE, 0));
    // White line at both edges, red and white kerb on the inside of a corner
    for (const side of [-1, 1]) {
      const inside = Math.abs(bend[i]) > 0.42 && Math.sign(bend[i]) === side;
      const w = inside ? 0.62 : 0.86;
      polygon(ctx, [view.top(...edge(i, side)), view.top(...edge(j, side)), view.top(...edge(j, side, half * w)), view.top(...edge(i, side, half * w))], inside ? (i % 2 ? "#e10600" : "#eeedea") : "#a5a49f");
    }
  }

  // Chequered line where the lap starts
  const start = along(line, 0); const step = (half * 2) / 6;
  for (let row = 0; row < 3; row += 1) for (let col = 0; col < 6; col += 1) {
    const corner = (r, c) => { const f = r * step; const s = -half + c * step; return view.top(start.x + Math.cos(start.a) * f - Math.sin(start.a) * s, start.y + Math.sin(start.a) * f + Math.cos(start.a) * s, start.z); };
    polygon(ctx, [corner(row, col), corner(row, col + 1), corner(row + 1, col + 1), corner(row + 1, col)], (row + col) % 2 ? "#eeedea" : "#151514");
  }
}

/** A small slab in the team colour, pointing down the road. */
function drawCar(ctx, view, p, half, color, solo) {
  const l = half * 1.7; const w = half * 0.62; const high = Math.max(4, half * view.scale * 0.55);
  const corner = (f, s) => view.top(p.x + Math.cos(p.a) * f * l - Math.sin(p.a) * s * w, p.y + Math.sin(p.a) * f * l + Math.cos(p.a) * s * w, p.z);
  const foot = [corner(1, 0.34), corner(1, -0.34), corner(0.2, -1), corner(-1, -1), corner(-1, 1), corner(0.2, 1)];
  const roof = foot.map(([x, y]) => [x, y - high]);
  ctx.globalAlpha = solo ? 1 : 0.92;
  foot.forEach((a, i) => { const j = (i + 1) % foot.length; polygon(ctx, [a, foot[j], roof[j], roof[i]], dark(color)); });
  polygon(ctx, roof, color);
  ctx.globalAlpha = 1;
}

/**
 * Draw the circuit into `box`. cars: [{ code, finish, gap, color, tag }]; the ones with `tag` get a name plate.
 * Returns a function that draws it again at the box's current size.
 */
export function circuitScene(box, track, cars, { lapSeconds, label, paint = "#5a5a55" }) {
  const line = smoothTrack(track);
  box.innerHTML = `<canvas role="img" aria-label="${esc(label)}"></canvas><canvas aria-hidden="true"></canvas>
    ${cars.filter((c) => c.tag).map((c) => `<a class="plate" data-code="${esc(c.code)}" href="${esc(c.href)}" style="--c:${esc(c.color)}"><b>${c.finish}</b><i></i><span>${esc(c.code)}</span>${c.gap ? `<em>+${c.gap.toFixed(1)}</em>` : ""}</a>`).join("")}`;
  const [ground, top] = box.querySelectorAll("canvas");
  let frame = 0;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const draw = (animate) => {
    cancelAnimationFrame(frame);
    const width = box.clientWidth; const height = box.clientHeight;
    if (!width || !height) return;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    for (const canvas of [ground, top]) { canvas.width = width * ratio; canvas.height = height * ratio; canvas.getContext("2d").setTransform(ratio, 0, 0, ratio, 0, 0); }
    const small = width < 520;
    const view = fit(line, track.rotation || 0, width, height, { x: small ? 20 : 32, top: small ? 84 : 104, bottom: 24 });
    const half = (small ? 5.5 : 8) / view.scale;
    drawTrack(ground.getContext("2d"), line, view, half, paint);

    const placed = cars.map((c) => ({ ...c, share: 1 - c.gap / lapSeconds }));
    // Name plates stand above their car, stacked upwards where cars finished close together.
    const plates = [];
    for (const c of placed.filter((x) => x.tag)) {
      const el = box.querySelector(`.plate[data-code="${c.code}"]`);
      const w = el.offsetWidth; const h = el.offsetHeight;
      const [x, y] = view.top(...Object.values(along(line, c.share)).slice(0, 3));
      const left = Math.max(0, Math.min(width - w, x - 12));
      let up = y - 28 - h;
      while (plates.some((p) => left < p.left + p.w + 6 && left + w + 6 > p.left && up < p.up + h + 4 && up + h + 4 > p.up)) up -= 4;
      up = Math.max(0, up);
      plates.push({ el, left, up, w, h, x, y, color: c.color });
      el.style.transform = `translate(${Math.round(left)}px, ${Math.round(up)}px)`;
    }

    const ctx = top.getContext("2d");
    const place = (t) => {
      ctx.clearRect(0, 0, width, height);
      if (t === 1) for (const p of plates) { ctx.beginPath(); ctx.moveTo(p.x, p.y - 6); ctx.lineTo(p.x, p.up + p.h); ctx.strokeStyle = "rgba(238,237,234,.55)"; ctx.lineWidth = 1; ctx.stroke(); }
      const now = placed.map((c) => ({ c, p: along(line, c.share - (1 - t) * 0.16) })).sort((a, b) => view.depth(b.p.x, b.p.y) - view.depth(a.p.x, a.p.y));
      for (const { c, p } of now) drawCar(ctx, view, p, half, c.color, c.tag);
    };
    if (!animate || still) { place(1); box.classList.add("ready"); return; }
    const from = performance.now();
    const tick = (now) => {
      const t = Math.min(1, (now - from) / 1100); const eased = 1 - (1 - t) ** 3;
      place(t === 1 ? 1 : Math.min(eased, 0.9999));
      if (t < 1) frame = requestAnimationFrame(tick); else box.classList.add("ready");
    };
    box.classList.add("shown");
    frame = requestAnimationFrame(tick);
  };
  draw(true);
  return { redraw: () => draw(false), stop: () => cancelAnimationFrame(frame) };
}
