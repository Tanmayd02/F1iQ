// What a Garage car is made of, close up: lacquered paint, woven carbon, rubber, bare metal and the lights on board.
// The race pages share the models and their materials, so nothing here changes them: every finish is a copy.
import * as THREE from "../../vendor/three.min.js";

/** Material names in the models, in the order they are tried. */
const KINDS = [
  ["light", /rear_?light|rtt_light|clea?r?led|clared|revs_type|indicator|_lcd|^kers_|^tag_|light_on/i],
  ["rubber", /tyre|tire|tread|sidewall/i],
  ["disc", /disc/i],
  ["metal", /chrome|metal|hub|steel|^rim$/i],
  ["carbon", /carbon|^black|^negro|^dark$/i],
];
/** What a material is, from its name: light, rubber, disc, metal, carbon, or "" to leave it as it came. */
export const kindOf = (name = "") => KINDS.find(([, test]) => test.test(name))?.[0] || "";

/** A light's colour, for models that don't have a picture of it. */
export const lampColour = (name = "") => (/rear|rtt|red/i.test(name) ? "#ff2418" : /green/i.test(name) ? "#36e07a" : /blue|lcd/i.test(name) ? "#4aa8ff" : /yellow|orange/i.test(name) ? "#ffb02e" : "#e9f0ff");

/** Adds code to a material's shader without losing what is already added. The parts are in metres, so patterns stay to scale. */
function extend(material, key, { head = "", colour = "", surface = "" }) {
  const before = material.onBeforeCompile; const was = material.customProgramCacheKey?.() || "";
  material.onBeforeCompile = (shader, renderer) => {
    before?.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nvarying vec3 vFace;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position; vFace = normal;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>\nvarying vec3 vSpot;\nvarying vec3 vFace;\n${head}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${colour}`).replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>\n${surface}`);
  };
  material.customProgramCacheKey = () => `${was}|${key}`;
  return material;
}

/** Twill weave: bundles of fibre 7 mm wide going over two and under two. Far away it fades to plain satin instead of flickering. */
const WEAVE = {
  head: `
    vec2 weaveAt(vec3 p, vec3 n) { vec3 a = abs(n); return a.y > a.x && a.y > a.z ? p.xz : a.x > a.z ? p.zy : p.xy; }
    float weaveOver(vec2 q) { return step(2.0, mod(floor(q.x) + floor(q.y), 4.0)); }`,
  colour: `
    vec2 tow = weaveAt(vSpot, vFace) / 0.007; float near = 1.0 - smoothstep(0.25, 0.7, max(fwidth(tow.x), fwidth(tow.y)));
    float over = weaveOver(tow); vec2 inTow = fract(tow) - 0.5; float across = over > 0.5 ? inTow.x : inTow.y;
    float dim = 1.0 - smoothstep(0.05, 0.3, max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b))); // letters printed on the carbon stay clean
    diffuseColor.rgb *= 1.0 + near * dim * (over * 0.5 - 0.2 - across * across * 1.4);
    roughnessFactor = mix(roughnessFactor, over > 0.5 ? 0.34 : 0.5, near * dim);`,
  surface: `
    vec3 side = abs(vFace.y) > max(abs(vFace.x), abs(vFace.z)) ? (over > 0.5 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 0.0, 1.0)) : over > 0.5 ? (abs(vFace.x) > abs(vFace.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0)) : vec3(0.0, 1.0, 0.0);
    normal = normalize(normal + mat3(viewMatrix) * side * across * 0.55 * near * dim);`,
};
/** Fine metal flakes under the lacquer. Only the colour coat sparkles; the lacquer on top stays smooth. */
const FLAKES = {
  head: "float flakeHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }",
  surface: `
    vec3 cell = floor(vSpot / 0.0016); float seen = 1.0 - smoothstep(0.4, 1.4, length(fwidth(vSpot)) / 0.0016);
    normal = normalize(normal + (vec3(flakeHash(cell), flakeHash(cell + 7.0), flakeHash(cell + 13.0)) - 0.5) * 0.16 * seen);`,
};
/** The faint grain of a scrubbed tyre. */
const GRAIN = {
  head: "float grainHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }",
  surface: `
    vec3 bit = floor(vSpot / 0.0028); float rough = 1.0 - smoothstep(0.4, 1.3, length(fwidth(vSpot)) / 0.0028);
    normal = normalize(normal + (vec3(grainHash(bit), grainHash(bit + 5.0), grainHash(bit + 11.0)) - 0.5) * 0.3 * rough);`,
};

/** The thin fins of a radiator, with its tubes running across them. */
const FINS = {
  colour: `
    float fin = vSpot.z / 0.009; float fine = 1.0 - smoothstep(0.3, 0.8, fwidth(fin)); float tube = smoothstep(0.32, 0.38, abs(fract(vSpot.y / 0.042) - 0.5));
    diffuseColor.rgb *= mix(0.62, 0.3 + 0.7 * smoothstep(0.15, 0.4, abs(fract(fin) - 0.5)), fine) + tube * 0.5;`,
};

/** A lacquered copy of a plain material. */
function lacquered(from, more) {
  const m = new THREE.MeshPhysicalMaterial(); if (from.isMeshPhysicalMaterial) m.copy(from); else THREE.MeshStandardMaterial.prototype.copy.call(m, from);
  m.defines = { STANDARD: "", PHYSICAL: "" }; m.onBeforeCompile = from.onBeforeCompile; m.customProgramCacheKey = from.customProgramCacheKey;
  return Object.assign(m, more);
}
const copy = (from, more) => { const m = from.clone(); m.onBeforeCompile = from.onBeforeCompile; m.customProgramCacheKey = from.customProgramCacheKey; return Object.assign(m, more); };

const MAKE = {
  paint: (m) => extend(lacquered(m, { roughness: 0.42, metalness: 0.28, clearcoat: 1, clearcoatRoughness: 0.035 }), "flakes", FLAKES),
  carbon: (m) => extend(lacquered(m, { roughness: 0.44, metalness: 0.15, clearcoat: 0.55, clearcoatRoughness: 0.16 }), "weave", WEAVE),
  rubber: (m) => { const r = extend(copy(m, { roughness: 0.86, metalness: 0 }), "grain", GRAIN); if ("clearcoat" in r) r.clearcoat = 0; if ("specularIntensity" in r) r.specularIntensity = 0.6; return r; },
  metal: (m) => copy(m, { roughness: Math.min(0.34, Math.max(0.2, m.roughness)), metalness: 0.92 }),
  cast: (m) => extend(copy(m, { roughness: 0.46, metalness: Math.max(0.55, m.metalness) }), "grain", GRAIN),
  fins: (m) => extend(copy(m, { roughness: 0.45, metalness: 0.75 }), "fins", FINS),
  disc: (m) => copy(m, { roughness: 0.52, metalness: 0.25 }),
  light: (m) => { const lit = copy(m, { emissiveMap: m.map || null, emissive: new THREE.Color(m.map && !/rear|rtt/i.test(m.name) ? "#ffffff" : m.name ? lampColour(m.name) : "#ff2418") }); if (!m.map) lit.color.set("#1c1c20"); lit.userData = { ...lit.userData, lamp: m.map ? 0.75 : 1 }; lit.emissiveIntensity = lit.userData.lamp; return lit; },
};

/**
 * Gives every part of a car its finish. groups: { id: THREE.Group }. paint: tells whether a material is body paint.
 * Returns the materials it made, to dispose with the car, and lamps(k), which turns the lights on board up or down.
 */
export function finish(groups, paint = () => false) {
  const done = new Map();
  for (const g of Object.values(groups)) g.traverse((o) => {
    const m = o.material; if (!o.isMesh || !m?.isMeshStandardMaterial) return;
    if (!done.has(m)) { const kind = m.userData.finish || (paint(m) ? "paint" : kindOf(m.name)); done.set(m, kind ? MAKE[kind](m) : m); }
    o.material = done.get(m);
  });
  const made = [...done].filter(([from, to]) => from !== to).map(([, to]) => to);
  return { materials: made, lamps: (k) => { for (const m of made) if (m.userData.lamp) m.emissiveIntensity = m.userData.lamp * k; } };
}
