// Team paint schemes for the 3D cars: each team's current colours, placed where
// the real car has them. Sponsor names (plain lettering) are added in scene3d/decals.js.

// Each scheme: base, second and accent colours, and optional paint rules
// ({ part: "body" | "pod", z: [from, to], y: [from, to], c: colour }) that place
// the colours the way the team's current car is painted. z runs from the rear
// (-2.3) to the nose tip (2.8), y from the floor (0.1) to the airbox (1.0).
const SCHEMES = [
  // 2026 MCL40: papaya with anthracite, more papaya on the engine cover and front wing, dark green airbox
  [/mclaren/i, { base: "#ff8000", second: "#1d1d21", accent: "#ff8000", extra: "#0f3b2e", parts: { frontWing: "#ff8000", rearWing: "#1d1d21" }, rules: [
    { part: "body", z: [-0.45, 0.35], y: [0.86, 1.2], c: "extra" },
    { part: "body", z: [2.35, 3], c: "second" },
    { part: "body", y: [0, 0.3], c: "second" },
    { part: "pod", y: [0, 0.36], c: "second" },
    { part: "pod", z: [-3, -0.7], y: [0, 0.45], c: "second" },
  ] }],
  [/ferrari/i, { base: "#e1000f", second: "#141414", accent: "#ffffff", rules: [
    { part: "body", y: [0, 0.24], c: "second" },
    { part: "body", z: [-1.4, 0.2], y: [0.62, 0.7], c: "accent" },
    { part: "pod", y: [0.38, 0.43], c: "accent" },
    { part: "pod", y: [0, 0.24], c: "second" },
    { part: "body", z: [2.5, 3], c: "accent" },
  ] }],
  // 2026 VCARB 03: white and Visa blue, with more bare carbon low down
  [/racing bulls|rb f1|alphatauri|toro rosso|visa/i, { base: "#f4f5f7", second: "#1634cb", accent: "#e30613", extra: "#1b1c20", parts: { frontWing: "#1634cb", rearWing: "#1b1c20" }, rules: [
    { part: "body", y: [0, 0.18], c: "extra" },
    { part: "pod", y: [0, 0.18], c: "extra" },
    { part: "pod", y: [0, 0.4], c: "second" },
    { part: "body", y: [0, 0.3], c: "second" },
    { part: "pod", y: [0.4, 0.44], c: "accent" },
    { part: "body", z: [2.4, 3], c: "second" },
  ] }],
  // 2026 RB22: glossy blue and black (no longer matte navy), red and yellow accents
  [/red bull/i, { base: "#1c2d6b", second: "#db0a40", accent: "#ffc906", extra: "#0b0d14", parts: { frontWing: "#0b0d14", rearWing: "#0b0d14", halo: "#0b0d14" }, rules: [
    { part: "body", z: [2.45, 3], c: "accent" },
    { part: "pod", z: [-0.2, 0.9], y: [0.28, 0.5], c: "second" },
    { part: "body", z: [-1.3, -0.3], y: [0.55, 0.8], c: "second" },
    { part: "body", y: [0, 0.26], c: "extra" },
    { part: "pod", y: [0, 0.26], c: "extra" },
  ] }],
  // 2026 W17: silver and black like the W16, Petronas teal
  [/mercedes/i, { base: "#c4c9cf", second: "#0e0e10", accent: "#00d7b6", parts: { rearWing: "#0e0e10" }, rules: [
    { part: "body", z: [0.42, 0.6], c: "accent" },
    { part: "body", z: [0.6, 3], c: "second" },
    { part: "pod", z: [0.25, 3], c: "second" },
    { part: "pod", z: [0.1, 0.25], c: "accent" },
    { part: "body", y: [0, 0.22], c: "second" },
    { part: "pod", y: [0, 0.22], c: "second" },
  ] }],
  // 2026 FW48: dark blue with Atlassian blue
  [/williams/i, { base: "#0a1e5c", second: "#00a0e9", accent: "#ffffff", parts: { rearWing: "#0a1e5c" }, rules: [
    { part: "pod", y: [0, 0.34], c: "second" },
    { part: "body", y: [0, 0.27], c: "second" },
    { part: "pod", y: [0.34, 0.37], c: "accent" },
    { part: "body", z: [2.4, 3], c: "second" },
  ] }],
  // 2026 AMR26: racing green with lime
  [/aston martin|racing point|force india/i, { base: "#00665e", second: "#0b2a25", accent: "#cedc00", parts: { rearWing: "#0b2a25" }, rules: [
    { part: "pod", y: [0.44, 0.49], c: "accent" },
    { part: "body", z: [-1.6, 0.3], y: [0.66, 0.72], c: "accent" },
    { part: "body", y: [0, 0.24], c: "second" },
    { part: "pod", y: [0, 0.24], c: "second" },
  ] }],
  [/haas/i, { base: "#f4f4f4", second: "#1a1a1a", accent: "#e6002b", rules: [
    { part: "pod", y: [0.33, 0.38], c: "accent" },
    { part: "body", y: [0.36, 0.41], c: "accent" },
    { part: "pod", y: [0, 0.33], c: "second" },
    { part: "body", y: [0, 0.36], c: "second" },
    { part: "body", z: [2.45, 3], c: "second" },
  ] }],
  [/audi/i, { base: "#b9bcc2", second: "#121212", accent: "#e1001a", rules: [
    { part: "body", z: [-3, -0.5], c: "second" },
    { part: "pod", z: [-3, -0.1], c: "second" },
    { part: "pod", z: [-0.1, 0.1], c: "accent" },
    { part: "body", z: [-0.5, -0.35], c: "accent" },
    { part: "body", y: [0, 0.22], c: "second" },
  ] }],
  [/sauber|alfa romeo/i, { base: "#141414", second: "#52e252", accent: "#ffffff", rules: [
    { part: "pod", y: [0.38, 1], z: [-0.3, 1], c: "second" },
    { part: "body", z: [2.3, 3], c: "second" },
    { part: "body", z: [-1.2, 0.2], y: [0.6, 0.66], c: "second" },
  ] }],
  // 2026 A526: blue and BWT pink, similar to 2025
  [/alpine|renault/i, { base: "#0b3b8f", second: "#071e4a", accent: "#ff7ad9", parts: { rearWing: "#071e4a" }, rules: [
    { part: "pod", y: [0.3, 1], c: "accent" },
    { part: "body", z: [-3, -0.6], y: [0.4, 1], c: "accent" },
    { part: "body", y: [0, 0.26], c: "second" },
    { part: "pod", y: [0, 0.3], c: "second" },
  ] }],
  [/cadillac/i, { base: "#101010", second: "#f2f2f2", accent: "#c9a227", rules: [
    { part: "pod", y: [0.38, 1], c: "second" },
    { part: "body", z: [-3, -0.4], y: [0.45, 1], c: "second" },
    { part: "pod", y: [0.34, 0.38], c: "accent" },
  ] }],
  [/lotus/i, { base: "#0b0b0b", second: "#c9a227", accent: "#c9a227" }],
  [/brabham/i, { base: "#f4f4f4", second: "#0b3d91", accent: "#0b3d91" }],
  [/tyrrell/i, { base: "#0b3d91", second: "#f4f4f4", accent: "#f4f4f4" }],
  [/jordan/i, { base: "#f6d200", second: "#111111", accent: "#111111" }],
  [/benetton/i, { base: "#0a8f3c", second: "#1d5cc4", accent: "#f6d200" }],
  [/maserati/i, { base: "#b00000", second: "#f4f4f4", accent: "#f4f4f4" }],
];

export function livery(teamName, fallbackColor = "#888888") {
  const match = SCHEMES.find(([pattern]) => pattern.test(teamName || ""));
  if (match) return match[1];
  return { base: fallbackColor, second: "#151515", accent: "#ffffff" };
}

/** A team colour that stands out on the dark page (some liveries are navy or black). */
export function chartColor(scheme) {
  const lum = (hex) => {
    const h = String(hex || "").replace("#", "");
    if (h.length < 6) return 0;
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  return [scheme.base, scheme.second, scheme.accent].find((c) => lum(c) > 0.22 && lum(c) < 0.92) || "#8ec5ff";
}
