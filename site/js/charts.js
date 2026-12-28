// Small dependency-free SVG charts. Read them with a mouse, a finger (drag along the chart) or the arrow keys.
import { esc } from "./data.js";

const NS = "http://www.w3.org/2000/svg";
const tooltip = () => document.getElementById("tooltip");

export function showTooltip(event, html) {
  const tip = tooltip();
  tip.innerHTML = html;
  tip.hidden = false;
  const { innerWidth, innerHeight } = window;
  const { offsetWidth: w, offsetHeight: h } = tip;
  const touch = event.pointerType === "touch";
  let x = event.clientX + 16;
  if (x + w > innerWidth - 8) x = event.clientX - w - 16;
  // A finger covers what is under it, so on touch the box sits above.
  let y = touch ? event.clientY - h - 28 : event.clientY + 14;
  if (y + h > innerHeight - 8) y = innerHeight - h - 8;
  tip.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
  tip.style.top = `${Math.max(8, y)}px`;
}

export function hideTooltip() {
  tooltip().hidden = true;
}

function svgEl(name, attrs = {}, parent) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.appendChild(node);
  return node;
}

let measureContext = null;
/** Width of a label in pixels, so margins fit the text instead of cutting it off. */
function textWidth(text, size = 11) {
  measureContext ||= document.createElement("canvas").getContext("2d");
  measureContext.font = `${size}px "Titillium Web", system-ui, sans-serif`;
  return measureContext.measureText(String(text)).width;
}

/** Move labels apart so none overlap, keeping their order and staying inside top..bottom. */
export function spreadLabels(labels, gap, top, bottom) {
  const list = [...labels].sort((a, b) => a.y - b.y);
  list.forEach((l) => { l.at = l.y; });
  for (let i = 1; i < list.length; i += 1) list[i].at = Math.max(list[i].at, list[i - 1].at + gap);
  if (list.length) list[list.length - 1].at = Math.min(list[list.length - 1].at, bottom);
  for (let i = list.length - 2; i >= 0; i -= 1) list[i].at = Math.min(list[i].at, list[i + 1].at - gap);
  if (list.length && list[0].at < top) {
    list[0].at = top;
    for (let i = 1; i < list.length; i += 1) list[i].at = Math.max(list[i].at, list[i - 1].at + gap);
  }
  return labels;
}

/** Follow a mouse, a finger or the arrow keys over a chart. Moves are drawn once per frame. */
function track(target, { move, leave, step, click }) {
  let queued = null;
  const run = () => { const e = queued; queued = null; if (e) move(e); };
  const queue = (e) => {
    const first = !queued;
    queued = { clientX: e.clientX, clientY: e.clientY, pointerType: e.pointerType };
    if (first) requestAnimationFrame(run);
  };
  target.style.touchAction = "pan-y";
  let down = null;
  target.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; queue(e); });
  target.addEventListener("pointermove", queue);
  target.addEventListener("pointerleave", (e) => { if (e.pointerType !== "touch") { queued = null; leave(); } });
  target.addEventListener("pointercancel", () => { queued = null; leave(); });
  if (click) target.addEventListener("click", (e) => {
    // On touch the first tap reads the value; a mouse click opens it.
    if (e.pointerType === "touch" || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6)) return;
    click();
  });
  if (step) {
    target.setAttribute("tabindex", "0");
    target.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); step(e.key === "ArrowRight" ? 1 : -1); }
      if (e.key === "Enter" && click) click();
      if (e.key === "Escape") leave();
    });
    target.addEventListener("blur", leave);
  }
}
// A finger lifting off leaves the reading on screen; touching elsewhere or scrolling clears it.
if (typeof document !== "undefined") {
  document.addEventListener("pointerdown", (e) => { if (!e.target.closest?.(".chart, .tip-on")) hideTooltip(); });
  document.addEventListener("scroll", () => hideTooltip(), { passive: true });
  // Anything with data-tip gets the same box: on hover, tap or keyboard focus.
  const tipFor = (e) => e.target.closest?.("[data-tip]");
  document.addEventListener("pointerover", (e) => { const el = tipFor(e); if (el) showTooltip(e, esc(el.dataset.tip)); });
  document.addEventListener("pointerout", (e) => { if (tipFor(e) && e.pointerType !== "touch") hideTooltip(); });
  document.addEventListener("focusin", (e) => { const el = tipFor(e); if (el?.matches(":focus-visible")) { const r = el.getBoundingClientRect(); showTooltip({ clientX: r.left, clientY: r.bottom }, esc(el.dataset.tip)); } });
  document.addEventListener("focusout", (e) => { if (tipFor(e)) hideTooltip(); });
}

const swatch = (color, dashed) => `<i class="key${dashed ? " dashed" : ""}" style="--c:${color}"></i>`;

function niceTicks(min, max, count = 6) {
  if (min === max) return [min];
  const span = max - min;
  const step0 = span / count;
  const mag = 10 ** Math.floor(Math.log10(step0));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => span / s <= count) || mag * 10;
  const ticks = [];
  for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) ticks.push(+v.toFixed(10));
  return ticks;
}

/**
 * Line chart.
 * series: [{ name, color, dashed, width, opacity, xs: [], ys: [], dim }]
 * options: { height, xLabel, yLabel, invertY, yMin, yMax, xFormat, yFormat, bands: [{x0,x1,color,label}],
 *            xMarkers: [{x,label}], step: true, tooltipTitle: (x) => string, onHover }
 */
export function lineChart(container, series, options = {}) {
  container.innerHTML = "";
  container.classList.add("chart");
  const width = Math.max(container.clientWidth || 600, 300);
  const height = options.height || 320;
  const narrow = width < 520;
  const yText = options.yFormat || ((v) => v);
  const labelled = series.filter((s) => s.label && s.xs.length);
  const margin = {
    top: options.xMarkers ? 24 : 12, bottom: 38,
    right: labelled.length ? Math.max(...labelled.map((s) => textWidth(s.label, 11))) + 24 : 14,
  };

  const all = series.filter((s) => s.xs.length);
  const xs = all.flatMap((s) => s.xs.filter((v, i) => v != null && s.ys[i] != null));
  const ys = all.flatMap((s) => s.ys.filter((v) => v != null && !Number.isNaN(v)));
  if (!xs.length) {
    container.innerHTML = '<div class="empty">Nothing to show for this choice.</div>';
    return;
  }
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": options.title || [options.yLabel, options.xLabel && `by ${options.xLabel.toLowerCase()}`].filter(Boolean).join(" ") || "Chart" });
  container.appendChild(svg);
  const xMin = options.xMin ?? Math.min(...xs);
  const xMax = options.xMax ?? Math.max(...xs);
  let yMin = options.yMin ?? Math.min(...ys);
  let yMax = options.yMax ?? Math.max(...ys);
  if (yMin === yMax) { yMin -= 1; yMax += 1; }
  const padY = options.yMin != null ? 0 : (yMax - yMin) * 0.04;
  yMin -= padY; yMax += options.yMax != null ? 0 : padY;

  const plotH = height - margin.top - margin.bottom;
  const yTicks = options.yTicks || niceTicks(yMin, yMax, Math.max(3, Math.floor(plotH / 45)));
  margin.left = Math.max(...yTicks.map((v) => textWidth(yText(v), 11)), 14) + 12 + (options.yLabel && !narrow ? 20 : 0);
  if (!narrow) margin.left = Math.max(margin.left, options.leftMin || 0); // lines up charts stacked on one another
  const plotW = width - margin.left - margin.right;
  const sx = (x) => margin.left + ((x - xMin) / (xMax - xMin || 1)) * plotW;
  const sy = (y) => options.invertY
    ? margin.top + ((y - yMin) / (yMax - yMin)) * plotH
    : margin.top + plotH - ((y - yMin) / (yMax - yMin)) * plotH;

  // Bands (e.g. safety car laps)
  for (const band of options.bands || []) {
    const x0 = sx(Math.max(band.x0, xMin));
    const x1 = sx(Math.min(band.x1, xMax));
    svgEl("rect", { x: x0, y: margin.top, width: Math.max(x1 - x0, 1), height: plotH, fill: band.color, class: "band" }, svg);
  }

  const axis = svgEl("g", { class: "axis" }, svg);
  const yFormat = options.yFormat || ((v) => v);
  const xFormat = options.xFormat || ((v) => v);
  for (const tick of yTicks) {
    svgEl("line", { x1: margin.left, x2: width - margin.right, y1: sy(tick), y2: sy(tick), class: options.zeroLine && tick === 0 ? "zero-line" : "grid-line" }, axis);
    svgEl("text", { x: margin.left - 8, y: sy(tick) + 4, "text-anchor": "end" }, axis).textContent = yFormat(tick);
  }
  // Thin out x labels that would overlap on narrow screens
  let xTicks = options.xTicks || niceTicks(xMin, xMax, Math.max(3, Math.floor(plotW / 80)));
  const longest = Math.max(...xTicks.map((t) => String(xFormat(t)).length), 1);
  const every = Math.ceil((xTicks.length * (longest * 7 + 10)) / plotW);
  if (every > 1) xTicks = xTicks.filter((t, i) => i % every === 0 || i === xTicks.length - 1 && (xTicks.length - 1) % every > every / 2);
  for (const tick of xTicks) {
    svgEl("text", { x: sx(tick), y: height - margin.bottom + 18, "text-anchor": "middle" }, axis).textContent = xFormat(tick);
  }
  let lastMarker = -Infinity;
  for (const marker of [...(options.xMarkers || [])].sort((a, b) => a.x - b.x)) {
    if (marker.x < xMin || marker.x > xMax) continue;
    const x = sx(marker.x);
    svgEl("line", { x1: x, x2: x, y1: margin.top, y2: margin.top + plotH, class: "grid-line" }, axis);
    if (x - lastMarker < textWidth(marker.label, 11) + 5) continue;
    lastMarker = x;
    svgEl("text", { x, y: margin.top - 8, "text-anchor": "middle" }, axis).textContent = marker.label;
  }
  if (options.xLabel) svgEl("text", { x: margin.left + plotW / 2, y: height - 2, "text-anchor": "middle" }, axis).textContent = options.xLabel;
  if (options.yLabel && narrow) {
    const caption = document.createElement("div");
    caption.className = "chart-caption"; caption.textContent = options.yLabel;
    container.insertBefore(caption, svg);
  } else if (options.yLabel) {
    svgEl("text", { x: 10, y: margin.top + plotH / 2, transform: `rotate(-90 10 ${margin.top + plotH / 2})`, "text-anchor": "middle" }, axis).textContent = options.yLabel;
  }

  const clipId = `clip${Math.random().toString(36).slice(2)}`;
  const defs = svgEl("defs", {}, svg);
  const clip = svgEl("clipPath", { id: clipId }, defs);
  svgEl("rect", { x: margin.left, y: margin.top - 4, width: plotW, height: plotH + 8 }, clip);
  const plot = svgEl("g", { "clip-path": `url(#${clipId})` }, svg);

  const marks = new Map(); // series -> its line, dots and label, so one can be picked out
  const ends = [];
  for (const s of all) {
    let d = "";
    let pen = false;
    for (let i = 0; i < s.xs.length; i += 1) {
      const x = s.xs[i];
      const y = s.ys[i];
      if (x == null || y == null || Number.isNaN(y)) { pen = false; continue; }
      if (options.step && pen) d += `H${sx(x).toFixed(1)}V${sy(y).toFixed(1)}`;
      else d += `${pen ? "L" : "M"}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`;
      pen = true;
    }
    const group = svgEl("g", { class: "mark" }, plot);
    marks.set(s, [group]);
    const path = svgEl("path", { d, class: `series${s.dim ? " dim" : ""}`, stroke: s.color }, group);
    if (s.dashed) path.setAttribute("stroke-dasharray", "5 4");
    if (s.width) path.style.strokeWidth = s.width;
    if (s.opacity) path.style.strokeOpacity = s.opacity;
    if (s.dots) {
      s.xs.forEach((x, i) => {
        const y = s.ys[i];
        if (x == null || y == null || Number.isNaN(y)) return;
        svgEl("circle", { cx: sx(x), cy: sy(y), r: s.dots === true ? 4 : s.dots, fill: s.color, class: "dot-ring" }, group);
      });
    }
    if (s.label) {
      const last = s.ys.findLastIndex((v) => v != null);
      if (last >= 0) ends.push({ s, x: sx(s.xs[last]), y: sy(s.ys[last]) });
    }
  }
  // Names at the line ends, moved apart where lines finish together, with a thin lead back to the line.
  const atEdge = ends.filter((e) => e.x > width - margin.right - 40);
  spreadLabels(atEdge, 13, margin.top + 4, margin.top + plotH);
  for (const e of ends) {
    const at = e.at ?? e.y;
    const x = e.at == null ? e.x + 4 : width - margin.right + 12;
    const g = svgEl("g", { class: "end-label" }, svg);
    if (e.at != null) svgEl("path", { d: `M${e.x + 2},${e.y}L${x - 3},${at}`, stroke: e.s.color, class: "lead" }, g);
    svgEl("text", { x, y: at + 4 }, g).textContent = e.s.label;
    marks.get(e.s).push(g);
  }

  let pinned = null;
  const pick = (s) => marks.forEach((nodes, key) => nodes.forEach((n) => n.classList.toggle("faded", Boolean(s) && key !== s)));
  if (options.legend && all.length > 1) {
    const legend = document.createElement("div");
    legend.className = "legend";
    for (const s of all) {
      const button = document.createElement("button");
      button.type = "button";
      button.innerHTML = `${swatch(s.color, s.dashed)}${esc(s.name)}`;
      button.title = "Show only this line";
      button.addEventListener("click", () => {
        pinned = pinned === s ? null : s;
        pick(pinned);
        legend.querySelectorAll("button").forEach((b) => b.classList.toggle("on", b === button && pinned === s));
      });
      button.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") pick(s); });
      button.addEventListener("pointerleave", () => pick(pinned));
      legend.appendChild(button);
    }
    container.appendChild(legend);
  }

  // Reading the chart
  const cross = svgEl("line", { y1: margin.top, y2: margin.top + plotH, class: "crosshair", visibility: "hidden" }, svg);
  const halo = svgEl("g", { "pointer-events": "none" }, svg);
  const overlay = svgEl("rect", { x: margin.left, y: margin.top, width: plotW, height: plotH, fill: "transparent", class: "reader" }, svg);
  const unique = [...new Set(xs)].sort((a, b) => a - b);
  const readable = all.filter((s) => !s.dim && !s.noTooltip).map((s) => ({ s, at: new Map(s.xs.map((x, i) => [x, i])) }));
  let current = null;
  const show = (x, event) => {
    current = x;
    cross.setAttribute("x1", sx(x));
    cross.setAttribute("x2", sx(x));
    cross.setAttribute("visibility", "visible");
    let rows = [];
    for (const { s, at } of readable) {
      const i = at.get(x);
      if (i == null || s.ys[i] == null || Number.isNaN(s.ys[i])) continue;
      rows.push({ s, y: s.ys[i], extra: s.extra?.[i] });
    }
    // On busy charts, the line nearest the pointer stands out from the rest.
    const box = svg.getBoundingClientRect();
    const py = ((event.clientY - box.top) / box.height) * height;
    const nearest = rows.reduce((best, r) => (!best || Math.abs(sy(r.y) - py) < Math.abs(sy(best.y) - py) ? r : best), null);
    if (!pinned && all.length > 5) pick(nearest && Math.abs(sy(nearest.y) - py) < 24 ? nearest.s : null);
    halo.innerHTML = "";
    for (const r of rows.length > 8 ? [nearest] : rows) svgEl("circle", { cx: sx(x), cy: sy(r.y), r: 4.5, fill: r.s.color, class: "dot-ring" }, halo);
    rows.sort((a, b) => (options.invertY ? a.y - b.y : b.y - a.y));
    const title = options.tooltipTitle ? options.tooltipTitle(x) : xFormat(x);
    const most = innerHeight < 700 ? 12 : 22;
    if (rows.length > most) {
      const i = rows.indexOf(nearest);
      const from = Math.max(0, Math.min(rows.length - most, i - (most >> 1)));
      rows = rows.slice(from, from + most);
    }
    showTooltip(event, `<div class="title">${esc(title)}</div>${rows.map((r) =>
      `<div class="row${r === nearest && rows.length > 2 ? " near" : ""}"><span>${swatch(r.s.color, r.s.dashed)}${esc(r.s.name)}</span><span>${esc((options.tooltipFormat || yFormat)(r.y))}${r.extra ? ` <em>${esc(r.extra)}</em>` : ""}</span></div>`).join("")}`);
    options.onHover?.(x);
  };
  const leave = () => {
    cross.setAttribute("visibility", "hidden");
    halo.innerHTML = "";
    pick(pinned);
    hideTooltip();
    options.onHover?.(null);
  };
  if (options.onClick) overlay.style.cursor = "pointer";
  track(overlay, {
    move: (event) => {
      if (!overlay.isConnected) return;
      const rect = svg.getBoundingClientRect();
      const px = ((event.clientX - rect.left) / rect.width) * width;
      const xValue = xMin + ((px - margin.left) / plotW) * (xMax - xMin);
      let lo = 0; let hi = unique.length - 1;
      while (lo < hi) { const mid = (lo + hi) >> 1; if (unique[mid] < xValue) lo = mid + 1; else hi = mid; }
      show(lo > 0 && Math.abs(unique[lo - 1] - xValue) < Math.abs(unique[lo] - xValue) ? unique[lo - 1] : unique[lo], event);
    },
    leave,
    step: (by) => {
      const at = current == null ? (by > 0 ? -1 : unique.length) : unique.indexOf(current);
      const stride = Math.max(1, Math.round(unique.length / 120));
      const x = unique[Math.max(0, Math.min(unique.length - 1, at + by * stride))];
      const rect = svg.getBoundingClientRect();
      show(x, { clientX: rect.left + (sx(x) / width) * rect.width, clientY: rect.top + rect.height / 3 });
    },
    click: options.onClick ? () => { if (current != null) options.onClick(current); } : null,
  });
  return { sx, sy, svg };
}

/**
 * Horizontal bar chart. items: [{ label, value, color, text, tip }]. Values below zero grow left from the zero line.
 */
export function barChart(container, items, options = {}) {
  container.innerHTML = "";
  container.classList.add("chart");
  const width = Math.max(container.clientWidth || 500, 260);
  const rowH = options.rowHeight || 22;
  const values = items.map((i) => i.value).filter((v) => v != null);
  if (!values.length) { container.innerHTML = '<div class="empty">Nothing to show for this choice.</div>'; return; }
  const min = options.min ?? Math.min(0, ...values);
  const max = options.max ?? Math.max(0, ...values);
  const text = (item) => String(item.text ?? item.value ?? "");
  const widest = (list) => Math.max(0, ...list.map((i) => textWidth(text(i), 12)));
  const margin = {
    top: 4, bottom: 4,
    left: Math.max(...items.map((i) => textWidth(i.label, 12))) + 12 + (min < 0 ? widest(items.filter((i) => i.value < 0)) + 8 : 0),
    right: widest(items.filter((i) => !(i.value < 0))) + 12,
  };
  const height = margin.top + margin.bottom + items.length * rowH;
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": options.title || "Bar chart" });
  container.appendChild(svg);
  const sx = (v) => margin.left + ((v - min) / (max - min || 1)) * (width - margin.left - margin.right);
  const base = sx(Math.max(min, Math.min(0, max)));
  if (min < 0) svgEl("line", { x1: base, x2: base, y1: 0, y2: height, class: "zero-line" }, svg);
  const labelX = Math.max(...items.map((i) => textWidth(i.label, 12))) + 2;
  items.forEach((item, i) => {
    const y = margin.top + i * rowH;
    const row = svgEl("g", { class: "bar-row" }, svg);
    svgEl("text", { x: labelX, y: y + rowH * 0.5 + 4, "text-anchor": "end", class: "bar-label" }, row).textContent = item.label;
    if (item.value == null) return;
    const to = sx(item.value);
    const h = Math.min(rowH - 8, 18);
    const w = Math.max(Math.abs(to - base), 2);
    svgEl("rect", { x: item.value < 0 ? base - w : base, y: y + (rowH - h) / 2, width: w, height: h, rx: Math.min(4, w / 2), fill: item.color }, row);
    svgEl("text", { x: item.value < 0 ? base - w - 6 : base + w + 6, y: y + rowH * 0.5 + 4, "text-anchor": item.value < 0 ? "end" : "start", class: "bar-value" }, row).textContent = text(item);
    if (item.tip) {
      const hit = svgEl("rect", { x: 0, y, width, height: rowH, fill: "transparent" }, row);
      track(hit, { move: (e) => showTooltip(e, item.tip), leave: hideTooltip });
    }
  });
}

/** Spread of lap times: a light bar for the usual range, a solid box for the middle half, a tick at the typical lap. */
export function boxChart(container, items, options = {}) {
  container.innerHTML = "";
  container.classList.add("chart");
  if (!items.length) { container.innerHTML = '<div class="empty">Not enough clean laps.</div>'; return; }
  const width = Math.max(container.clientWidth || 500, 260);
  const rowH = 26;
  const format = options.format || ((v) => v);
  const margin = { top: 4, bottom: 26, left: Math.max(...items.map((i) => textWidth(i.code, 12))) + 14, right: Math.max(...items.map((i) => textWidth(i.text, 12))) + 14 };
  const height = margin.top + margin.bottom + items.length * rowH;
  const min = Math.min(...items.map((i) => i.low)); const max = Math.max(...items.map((i) => i.high));
  const sx = (v) => margin.left + ((v - min) / (max - min || 1)) * (width - margin.left - margin.right);
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": options.title || "Spread of lap times" });
  container.appendChild(svg);
  const axis = svgEl("g", { class: "axis" }, svg);
  for (const tick of niceTicks(min, max, Math.max(2, Math.floor((width - margin.left - margin.right) / 90)))) {
    svgEl("line", { x1: sx(tick), x2: sx(tick), y1: margin.top, y2: height - margin.bottom, class: "grid-line" }, axis);
    svgEl("text", { x: sx(tick), y: height - 8, "text-anchor": "middle" }, axis).textContent = format(tick);
  }
  items.forEach((item, i) => {
    const mid = margin.top + i * rowH + rowH / 2;
    const row = svgEl("g", { class: "bar-row" }, svg);
    svgEl("text", { x: margin.left - 10, y: mid + 4, "text-anchor": "end", class: "bar-label" }, row).textContent = item.code;
    svgEl("rect", { x: sx(item.low), y: mid - 2, width: Math.max(1, sx(item.high) - sx(item.low)), height: 4, rx: 2, fill: item.color, opacity: 0.4 }, row);
    svgEl("rect", { x: sx(item.q1), y: mid - 7, width: Math.max(2, sx(item.q3) - sx(item.q1)), height: 14, rx: 4, fill: item.color }, row);
    svgEl("rect", { x: sx(item.median) - 1.5, y: mid - 10, width: 3, height: 20, rx: 1.5, class: "median" }, row);
    svgEl("text", { x: width - margin.right + 10, y: mid + 4, class: "bar-value" }, row).textContent = item.text;
    const hit = svgEl("rect", { x: 0, y: mid - rowH / 2, width, height: rowH, fill: "transparent" }, row);
    track(hit, { move: (e) => showTooltip(e, item.tip), leave: hideTooltip });
  });
}

/** Points on two measures. points: [{ name, x, y, color, tip, href }] */
export function scatterChart(container, points, options = {}) {
  container.innerHTML = "";
  container.classList.add("chart");
  if (!points.length) { container.innerHTML = '<div class="empty">Nothing to show for this choice.</div>'; return; }
  const width = Math.max(container.clientWidth || 600, 280);
  const height = options.height || 420;
  const margin = { top: 14, right: 18, bottom: 44, left: 50 };
  const max = options.max ?? Math.max(...points.flatMap((p) => [p.x, p.y])) * 1.08;
  const sx = (v) => margin.left + (v / max) * (width - margin.left - margin.right);
  const sy = (v) => margin.top + (v / max) * (height - margin.top - margin.bottom); // quickest at the top
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, height, role: "img", "aria-label": options.title || "Scatter chart" });
  container.appendChild(svg);
  const axis = svgEl("g", { class: "axis" }, svg);
  const format = options.format || ((v) => v);
  for (const tick of niceTicks(0, max, Math.max(3, Math.floor(width / 130)))) {
    svgEl("line", { x1: sx(tick), x2: sx(tick), y1: margin.top, y2: height - margin.bottom, class: "grid-line" }, axis);
    svgEl("text", { x: sx(tick), y: height - margin.bottom + 18, "text-anchor": "middle" }, axis).textContent = format(tick);
    svgEl("line", { x1: margin.left, x2: width - margin.right, y1: sy(tick), y2: sy(tick), class: "grid-line" }, axis);
    svgEl("text", { x: margin.left - 8, y: sy(tick) + 4, "text-anchor": "end" }, axis).textContent = format(tick);
  }
  svgEl("line", { x1: sx(0), y1: sy(0), x2: sx(max), y2: sy(max), class: "zero-line" }, axis);
  svgEl("text", { x: margin.left + (width - margin.left - margin.right) / 2, y: height - 6, "text-anchor": "middle" }, axis).textContent = options.xLabel || "";
  svgEl("text", { x: 12, y: height / 2, transform: `rotate(-90 12 ${height / 2})`, "text-anchor": "middle" }, axis).textContent = options.yLabel || "";
  const taken = points.map((p) => ({ x0: sx(p.x) - 7, x1: sx(p.x) + 7, y0: sy(p.y) - 7, y1: sy(p.y) + 7 }));
  for (const p of points) {
    const x = sx(p.x); const y = sy(p.y);
    const w = textWidth(p.name, 12);
    // Try each side of the dot until the name clears everything drawn so far.
    const spots = [[x + 11, y + 4], [x - 11 - w, y + 4], [x - w / 2, y - 12], [x - w / 2, y + 20], [x + 9, y - 8], [x + 9, y + 16], [x - 9 - w, y - 8], [x - 9 - w, y + 16], [x + 12, y - 18], [x - 12 - w, y + 26], [x - 12 - w, y - 18], [x + 12, y + 26]];
    const clear = ([lx, ly]) => lx > margin.left && lx + w < width && ly > 10 && ly < height - margin.bottom && !taken.some((b) => lx < b.x1 && lx + w > b.x0 && ly - 10 < b.y1 && ly + 2 > b.y0);
    let spot = spots.find(clear);
    // Crowded: put the name further out, with a thin line back to its dot.
    const far = !spot && [30, 46, 64].flatMap((r) => [[r, -r], [r, r], [-r - w, r], [-r - w, -r], [-w / 2, r + 12]].map(([dx, dy]) => [x + dx, y + dy])).find(clear);
    const g = svgEl("g", { class: "bar-row" }, svg);
    if (far) {
      spot = far;
      svgEl("path", { d: `M${x},${y}L${Math.max(far[0], Math.min(x, far[0] + w))},${far[1] < y ? far[1] + 4 : far[1] - 11}`, stroke: p.color, class: "lead" }, g);
    }
    svgEl("circle", { cx: x, cy: y, r: 6.5, fill: p.color, class: "dot-ring" }, g);
    if (spot) {
      taken.push({ x0: spot[0] - 7, x1: spot[0] + w + 7, y0: spot[1] - 10, y1: spot[1] + 2 });
      svgEl("text", { x: spot[0], y: spot[1], class: "bar-value" }, g).textContent = p.name;
    }
    const hit = svgEl("circle", { cx: x, cy: y, r: 16, fill: "transparent" }, g);
    track(hit, { move: (e) => showTooltip(e, p.tip), leave: hideTooltip });
    if (p.href) { hit.style.cursor = "pointer"; hit.addEventListener("click", (e) => { if (e.pointerType !== "touch") location.hash = p.href; }); }
  }
}
