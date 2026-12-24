// Data loading and formatting helpers.

const cache = new Map();

export async function load(path) {
  if (!cache.has(path)) {
    cache.set(
      path,
      fetch(`data/${path}`).then((response) => {
        if (!response.ok) throw new Error(`${path}: ${response.status}`);
        return response.json();
      }),
    );
  }
  try {
    return await cache.get(path);
  } catch (error) {
    cache.delete(path);
    throw error;
  }
}

export const pad2 = (n) => String(n).padStart(2, "0");

export function lapTime(seconds) {
  if (seconds == null || Number.isNaN(seconds)) return "–";
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return minutes ? `${minutes}:${rest.toFixed(3).padStart(6, "0")}` : rest.toFixed(3);
}

export function raceTime(seconds) {
  if (seconds == null) return "–";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h}:${pad2(m)}:${s.toFixed(3).padStart(6, "0")}`;
}

export function signed(seconds, digits = 3) {
  if (seconds == null || Number.isNaN(seconds)) return "–";
  const size = Math.abs(seconds).toFixed(digits);
  return `${seconds >= 0 || Number(size) === 0 ? "+" : "−"}${size}`;
}

export const num = (value, digits = 0) => (value == null || Number.isNaN(value) ? "–" : Number(value).toFixed(digits));

export const TYRE_COLORS = {
  SOFT: "#ff3b3b",
  MEDIUM: "#ffd23f",
  HARD: "#e8e8e8",
  INTERMEDIATE: "#3ccf4e",
  WET: "#2f8fff",
  S: "#ff3b3b",
  M: "#ffd23f",
  H: "#e8e8e8",
  I: "#3ccf4e",
  W: "#2f8fff",
};

export function tyreBadge(compound) {
  if (!compound) return "";
  const letter = compound[0];
  return `<span class="tyre ${letter}" title="${compound}">${letter}</span>`;
}

export function esc(text) {
  return String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function teamBar(color) {
  return `<span class="team-bar" style="background:${esc(color)}"></span>`;
}

// Make a readable second colour for teammates (same team colour).
export function teammateColors(drivers) {
  const seen = {};
  const out = {};
  for (const code of Object.keys(drivers).sort()) {
    const color = drivers[code].color || "#888";
    out[code] = { color, dashed: Boolean(seen[color]) };
    seen[color] = true;
  }
  return out;
}

export function el(html) {
  const template = document.createElement("template");
  template.innerHTML = html.trim();
  return template.content.firstElementChild;
}

export function median(values) {
  const v = values.filter((x) => x != null && !Number.isNaN(x)).sort((a, b) => a - b);
  if (!v.length) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? v[mid] : (v[mid - 1] + v[mid]) / 2;
}

/** 2026-12-06 -> 6 Dec 2026 */
export function niceDate(iso, year = true) {
  if (!iso) return "";
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(year ? { year: "numeric" } : {}), timeZone: "UTC" });
}

const SHORT_TEAMS = { "RB F1 Team": "Racing Bulls", "Alpine F1 Team": "Alpine", "Haas F1 Team": "Haas", "Cadillac F1 Team": "Cadillac", "Red Bull Racing": "Red Bull", "Kick Sauber": "Sauber", "Audi F1 Team": "Audi" };
/** Team names as people say them; the results feed uses entry-list names. */
export const teamName = (name) => SHORT_TEAMS[name] || name || "";
