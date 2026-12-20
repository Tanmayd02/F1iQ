// Team colour schemes for the 3D cars. These are styled on each team's colours,
// not copies of real livery artwork, sponsor logos or trademarks.

const SCHEMES = [
  [/mclaren/i, { base: "#ff8000", second: "#1b1b1f", accent: "#47c7fc" }],
  [/ferrari/i, { base: "#d40000", second: "#151515", accent: "#ffffff" }],
  [/racing bulls|rb f1|alphatauri|toro rosso|visa/i, { base: "#f2f2f2", second: "#1634cb", accent: "#e30613" }],
  [/red bull/i, { base: "#1e2a4a", second: "#db0a40", accent: "#ffc906" }],
  [/mercedes/i, { base: "#c7ccd1", second: "#111111", accent: "#00d2be" }],
  [/williams/i, { base: "#041e42", second: "#00a3e0", accent: "#ffffff" }],
  [/aston martin|racing point|force india/i, { base: "#00594f", second: "#0b2a25", accent: "#cedc00" }],
  [/haas/i, { base: "#f4f4f4", second: "#1a1a1a", accent: "#e6002b" }],
  [/audi/i, { base: "#a6aab0", second: "#111111", accent: "#f50537" }],
  [/sauber|alfa romeo/i, { base: "#1a1a1a", second: "#52e252", accent: "#ffffff" }],
  [/alpine|renault/i, { base: "#0a2f6e", second: "#0078c1", accent: "#fd4bc7" }],
  [/cadillac/i, { base: "#111111", second: "#e8e8e8", accent: "#c9a227" }],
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
