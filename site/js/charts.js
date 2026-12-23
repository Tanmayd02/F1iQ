// Small dependency-free SVG charts with a hover crosshair and tooltip.
import { esc } from "./data.js";

const NS = "http://www.w3.org/2000/svg";
const tooltip = () => document.getElementById("tooltip");

export function showTooltip(event, html) {
  const tip = tooltip();
  tip.innerHTML = html;
  tip.hidden = false;
  const { innerWidth } = window;
  const x = event.clientX + 16;
  const width = tip.offsetWidth;
  tip.style.left = `${x + width > innerWidth - 8 ? event.clientX - width - 16 : x}px`;
  tip.style.top = `${event.clientY + 12}px`;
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
 * series: [{ name, color, dashed, width, xs: [], ys: [], dim }]
 * options: { height, xLabel, yLabel, invertY, yMin, yMax, xFormat, yFormat, bands: [{x0,x1,color,label}],
 *            xMarkers: [{x,label}], step: true, tooltipTitle: (x) => string, onHover }
 */
export function lineChart(container, series, options = {}) {
  container.innerHTML = "";
  container.classList.add("chart");
  const width = Math.max(container.clientWidth || 600, 300);
  const height = options.height || 320;
  const margin = { top: 12, right: 40, bottom: 34, left: options.yLabel ? 78 : 58 };
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, height });
  container.appendChild(svg);

  const all = series.filter((s) => s.xs.length);
  const xs = all.flatMap((s) => s.xs.filter((v, i) => v != null && s.ys[i] != null));
  const ys = all.flatMap((s) => s.ys.filter((v) => v != null && !Number.isNaN(v)));
  if (!xs.length) {
    container.innerHTML = '<div class="empty">No data</div>';
    return;
  }
  const xMin = options.xMin ?? Math.min(...xs);
  const xMax = options.xMax ?? Math.max(...xs);
  let yMin = options.yMin ?? Math.min(...ys);
  let yMax = options.yMax ?? Math.max(...ys);
  if (yMin === yMax) { yMin -= 1; yMax += 1; }
  const padY = options.yMin != null ? 0 : (yMax - yMin) * 0.04;
  yMin -= padY; yMax += options.yMax != null ? 0 : padY;

  const plotW = width - margin.left - margin.right;
  const plotH = height - margin.top - margin.bottom;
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
  for (const tick of options.yTicks || niceTicks(yMin, yMax, Math.max(3, Math.floor(plotH / 45)))) {
    svgEl("line", { x1: margin.left, x2: width - margin.right, y1: sy(tick), y2: sy(tick), class: "grid-line" }, axis);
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
  for (const marker of options.xMarkers || []) {
    if (marker.x < xMin || marker.x > xMax) continue;
    svgEl("line", { x1: sx(marker.x), x2: sx(marker.x), y1: margin.top, y2: margin.top + plotH, class: "grid-line" }, axis);
    svgEl("text", { x: sx(marker.x), y: margin.top + 10, "text-anchor": "middle" }, axis).textContent = marker.label;
  }
  if (options.xLabel) svgEl("text", { x: margin.left + plotW / 2, y: height - 2, "text-anchor": "middle" }, axis).textContent = options.xLabel;
  if (options.yLabel) {
    svgEl("text", { x: 10, y: margin.top + plotH / 2, transform: `rotate(-90 10 ${margin.top + plotH / 2})`, "text-anchor": "middle" }, axis).textContent = options.yLabel;
  }

  const clipId = `clip${Math.random().toString(36).slice(2)}`;
  const defs = svgEl("defs", {}, svg);
  const clip = svgEl("clipPath", { id: clipId }, defs);
  svgEl("rect", { x: margin.left, y: margin.top - 4, width: plotW, height: plotH + 8 }, clip);
  const plot = svgEl("g", { "clip-path": `url(#${clipId})` }, svg);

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
    const path = svgEl("path", { d, class: `series${s.dim ? " dim" : ""}`, stroke: s.color }, plot);
    if (s.dashed) path.setAttribute("stroke-dasharray", "5 3");
    if (s.width) path.setAttribute("stroke-width", s.width);
    if (s.dots) {
      s.xs.forEach((x, i) => {
        const y = s.ys[i];
        if (x == null || y == null || Number.isNaN(y)) return;
        svgEl("circle", { cx: sx(x), cy: sy(y), r: s.dots === true ? 3.5 : s.dots, fill: s.color, stroke: "rgba(8,14,32,.9)", "stroke-width": 1.5 }, plot);
      });
    }
    if (s.label) {
      const last = s.ys.findLastIndex((v) => v != null);
      if (last >= 0) {
        svgEl("text", { x: sx(s.xs[last]) + 4, y: sy(s.ys[last]) + 4, fill: s.color, "font-size": 10 }, svg).textContent = s.label;
      }
    }
  }

  if (options.legend) {
    const legend = document.createElement("div");
    legend.className = "legend";
    legend.innerHTML = all.map((s) => `<span style="--c:${s.color}">${esc(s.name)}</span>`).join("");
    container.appendChild(legend);
  }

  // Hover
  const cross = svgEl("line", { y1: margin.top, y2: margin.top + plotH, class: "crosshair", visibility: "hidden" }, svg);
  const overlay = svgEl("rect", { x: margin.left, y: margin.top, width: plotW, height: plotH, fill: "transparent" }, svg);
  const unique = [...new Set(xs)].sort((a, b) => a - b);
  overlay.addEventListener("mousemove", (event) => {
    const rect = svg.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * width;
    const xValue = xMin + ((px - margin.left) / plotW) * (xMax - xMin);
    let nearest = unique[0];
    let lo = 0; let hi = unique.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (unique[mid] < xValue) lo = mid + 1; else hi = mid; }
    nearest = unique[lo];
    if (lo > 0 && Math.abs(unique[lo - 1] - xValue) < Math.abs(nearest - xValue)) nearest = unique[lo - 1];
    cross.setAttribute("x1", sx(nearest));
    cross.setAttribute("x2", sx(nearest));
    cross.setAttribute("visibility", "visible");
    const rows = [];
    for (const s of all) {
      if (s.dim || s.noTooltip) continue;
      const i = s.xs.indexOf(nearest);
      if (i < 0 || s.ys[i] == null) continue;
      rows.push({ name: s.name, color: s.color, y: s.ys[i], extra: s.extra?.[i] });
    }
    rows.sort((a, b) => (options.invertY ? a.y - b.y : b.y - a.y));
    const title = options.tooltipTitle ? options.tooltipTitle(nearest) : xFormat(nearest);
    const body = rows.slice(0, 22).map((r) =>
      `<div class="row"><span style="color:${r.color}">${esc(r.name)}</span><span>${esc((options.tooltipFormat || yFormat)(r.y))}${r.extra ? ` ${esc(r.extra)}` : ""}</span></div>`).join("");
    showTooltip(event, `<div class="title">${esc(title)}</div>${body}`);
    options.onHover?.(nearest);
    lastNearest = nearest;
  });
  let lastNearest = null;
  if (options.onClick) {
    overlay.style.cursor = "pointer";
    overlay.addEventListener("click", () => { if (lastNearest != null) options.onClick(lastNearest); });
  }
  overlay.addEventListener("mouseleave", () => {
    cross.setAttribute("visibility", "hidden");
    hideTooltip();
    options.onHover?.(null);
  });
  return { sx, sy, svg };
}

/** Horizontal bar chart. items: [{label, value, color, text}] */
export function barChart(container, items, options = {}) {
  container.innerHTML = "";
  container.classList.add("chart");
  const width = Math.max(container.clientWidth || 500, 280);
  const rowH = options.rowHeight || 20;
  const margin = { top: 4, right: 70, bottom: 4, left: 54 };
  const height = margin.top + margin.bottom + items.length * rowH;
  const svg = svgEl("svg", { viewBox: `0 0 ${width} ${height}`, height });
  container.appendChild(svg);
  const values = items.map((i) => i.value).filter((v) => v != null);
  const min = options.min ?? Math.min(0, ...values);
  const max = options.max ?? Math.max(...values);
  const sx = (v) => margin.left + ((v - min) / (max - min || 1)) * (width - margin.left - margin.right);
  items.forEach((item, i) => {
    const y = margin.top + i * rowH;
    svgEl("text", { x: margin.left - 8, y: y + rowH * 0.7, "text-anchor": "end", fill: "#8d95a8", "font-size": 11 }, svg).textContent = item.label;
    if (item.value == null) return;
    svgEl("rect", { x: sx(min), y: y + 3, width: Math.max(sx(item.value) - sx(min), 1), height: rowH - 6, rx: 3, fill: item.color }, svg);
    svgEl("text", { x: sx(item.value) + 6, y: y + rowH * 0.7, fill: "#eef1f7", "font-size": 11 }, svg).textContent = item.text ?? item.value;
  });
}
