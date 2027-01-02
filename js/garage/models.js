// The detailed 3D car models: which file shows which car, and who made it. No three.js here, so any page can use it.
// The files are shared with the race game. assets/LICENSES.md lists what was changed in them.
const LOVE = { artist: "Dave Love", artistUrl: "https://sketchfab.com/Tyler_Dave" };
const SAIF = { artist: "Abu Saif", artistUrl: "https://sketchfab.com/abuhossain844" };
const CC = { license: "CC BY 4.0", licenseUrl: "https://creativecommons.org/licenses/by/4.0/" };
/** paint: the material that is body paint. trim: logos and numbers. textured: the real livery is in the model's own textures.
 * plain: the file has no textures, so tyres and dark parts are coloured here. */
export const MODELS = {
  sf26: { car: "ferrari", title: "2026 Ferrari SF-26", url: "https://sketchfab.com/3d-models/2026-ferrari-sf-26-e5ca6cecdc42449283f4bed27360f2a7", paint: /^sf25_paints$/, trim: /decals|numbers|_white/, textured: true, ...LOVE, ...CC },
  vf26: { car: "haas", title: "2026 Haas VF-26", url: "https://sketchfab.com/3d-models/2026-haas-vf-26-1f41e03886724bc6acd16c92402989bc", paint: /^(chasis|chassis2)$/, trim: /^decal$/, textured: true, ...LOVE, ...CC },
  mac26: { car: "cadillac", title: "2026 Cadillac MAC-26", url: "https://sketchfab.com/3d-models/2026-cadillac-mac-26-95bcd37aa7c649779efc33b90b6c023e", paint: /_paint$/, trim: /cadillac_(decals|number)/, textured: true, ...LOVE, ...CC },
  rb22: { car: "red-bull", title: "2026 Red Bull RB-22", url: "https://sketchfab.com/3d-models/2026-red-bull-rb-22-41d08dd88c41498082909e64f6267324", paint: /_paint$/, trim: /redbull_(decals|number)/, plain: true, ...SAIF, ...CC },
  amr26: { car: "aston-martin", title: "2026 Aston Martin AMR-26", url: "https://sketchfab.com/3d-models/2026-aston-martin-amr-26-08d942c6b3fd4c51bda243feda3678e2", paint: /_paint$/, trim: /force_india_(decals|number)/, plain: true, ...SAIF, ...CC },
  audi26: { car: "audi", title: "F1 2026 Audi", url: "https://sketchfab.com/3d-models/f1-2026-audi-fom-6a36c9e1790941fdaa9cb97173a06f90", paint: /^(livery_audi_01|boya)$/, dark: /^black|pedals/i, trim: /dummy_decal/, artist: "kevin", artistUrl: "https://sketchfab.com/sohyalebret", ...CC },
};
/** Teams with no model of their own use this one, painted in their colours. */
const SHARED = "audi26";

/** Which model shows this car: { file, own, title, artist, ... }. Null when there is none, as for 2025. */
export function modelFor(car) {
  if (car.season !== 2026) return null;
  const file = Object.keys(MODELS).find((k) => MODELS[k].car === car.id) || SHARED;
  return { file, own: MODELS[file].car === car.id, ...MODELS[file] };
}

// The twelve cars of 2010, by the title of their Wikipedia page.
const PACK = { title: "Free F1 2010 Pack", url: "https://sketchfab.com/3d-models/free-f1-2010-pack-6f8e799915ce4a4b8617c7ee67411603", textured: true, ...LOVE, ...CC };
const CARS_2010 = { "Virgin VR-01": "car01", "Toro Rosso STR5": "car02", "Sauber C29": "car03", "Renault R30": "car04", "Red Bull RB6": "car05", "Mercedes MGP W01": "car06", "McLaren MP4-25": "car07", "Hispania F110": "car08", "Force India VJM03": "car09", "Lotus T127": "car10", "Ferrari F10": "car11", "Williams FW32": "car12" };
export const classicTitles = Object.keys(CARS_2010);
/** The model of an older car, or null: { file, own, title, ... }. */
export const classicModel = (title) => (CARS_2010[title] ? { file: `2010/${CARS_2010[title]}`, own: true, note: title === "Mercedes MGP W01" ? "This model comes without its engine cover, so you can see the engine." : "", ...PACK } : null);

/** What a model's licence asks for: who made it, where, and that it was changed. what: "3D model" or "Drawn from the 3D model". */
export function modelCredit(m, what = "3D model") {
  if (!m) return "";
  const link = (url, text) => `<a href="${url}" target="_blank" rel="noopener">${text}</a>`;
  return `${what}: ${link(m.url, m.title)} by ${link(m.artistUrl, m.artist)}, ${link(m.licenseUrl, m.license)}, simplified${m.own ? !m.textured ? " and painted by F1iQ" : "" : " and repainted. This team has no model of its own yet, so its colours are on an Audi body"}.`;
}
