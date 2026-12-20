// Track outlines as SVG and per-country colours for track themed backgrounds.

const COUNTRY_COLORS = {
  Australia: ["#012169", "#e4002b", "#ffcd00"],
  China: ["#de2910", "#ffde00"],
  Japan: ["#bc002d", "#ffffff"],
  Bahrain: ["#ce1126", "#ffffff"],
  "Saudi Arabia": ["#006c35", "#ffffff"],
  "United States": ["#3c3b6e", "#b22234", "#ffffff"],
  USA: ["#3c3b6e", "#b22234", "#ffffff"],
  Italy: ["#009246", "#ffffff", "#ce2b37"],
  Monaco: ["#ce1126", "#ffffff"],
  Spain: ["#aa151b", "#f1bf00"],
  Canada: ["#d80621", "#ffffff"],
  Austria: ["#ed2939", "#ffffff"],
  "United Kingdom": ["#012169", "#c8102e", "#ffffff"],
  "Great Britain": ["#012169", "#c8102e", "#ffffff"],
  Belgium: ["#000000", "#fdda24", "#ef3340"],
  Hungary: ["#ce2939", "#ffffff", "#477050"],
  Netherlands: ["#ae1c28", "#ffffff", "#21468b"],
  Azerbaijan: ["#0092bc", "#e4002b", "#00af66"],
  Singapore: ["#ef3340", "#ffffff"],
  Mexico: ["#006847", "#ffffff", "#ce1126"],
  Brazil: ["#009c3b", "#ffdf00", "#002776"],
  Qatar: ["#8a1538", "#ffffff"],
  "United Arab Emirates": ["#00732f", "#ffffff", "#ff0000"],
  UAE: ["#00732f", "#ffffff", "#ff0000"],
};

export function countryColors(country) {
  return COUNTRY_COLORS[country] || ["#e10600", "#ffffff"];
}

/** SVG path for a track outline fitted into a width x height box. */
export function trackPath(track, width, height, padding = 8) {
  if (!track?.x?.length) return "";
  const angle = ((track.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const pts = track.x.map((x, i) => [x * cos - track.y[i] * sin, x * sin + track.y[i] * cos]);
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const minX = Math.min(...xs); const maxX = Math.max(...xs);
  const minY = Math.min(...ys); const maxY = Math.max(...ys);
  const scale = Math.min((width - 2 * padding) / (maxX - minX || 1), (height - 2 * padding) / (maxY - minY || 1));
  const ox = (width - (maxX - minX) * scale) / 2;
  const oy = (height - (maxY - minY) * scale) / 2;
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${(ox + (x - minX) * scale).toFixed(1)},${(height - (oy + (y - minY) * scale)).toFixed(1)}`).join("") + "Z";
}

export function trackSvg(track, { width = 120, height = 80, stroke = "#fff", strokeWidth = 2.5, className = "" } = {}) {
  const d = trackPath(track, width, height);
  if (!d) return "";
  return `<svg class="${className}" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <path d="${d}" fill="none" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/></svg>`;
}

/** Big track-themed banner for race pages. */
export function trackHero(race, inner) {
  const colors = countryColors(race.country);
  const stripe = colors.map((c, i) => `${c} ${(i / colors.length) * 100}% ${((i + 1) / colors.length) * 100}%`).join(",");
  return `<section class="hero" style="--c1:${colors[0]};--c2:${colors[1] || colors[0]};--stripe:linear-gradient(90deg,${stripe})">
    <div class="hero-track">${trackSvg(race.track, { width: 600, height: 300, stroke: "rgba(255,255,255,.16)", strokeWidth: 10 })}</div>
    <div class="hero-content">${inner}</div>
  </section>`;
}
