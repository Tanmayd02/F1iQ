// Loads the Garage's own data files, and answers questions about upgrades. Fetching aside, no page access.
const cache = new Map();
const get = (name) => {
  if (!cache.has(name)) cache.set(name, fetch(`garage/${name}.json`).then((r) => { if (!r.ok) throw new Error(`${name} ${r.status}`); return r.json(); }).catch((e) => { cache.delete(name); throw e; }));
  return cache.get(name);
};

/** Every declared upgrade of a season as a flat list: { round, url, team, component, part, reasons, change, why, page, circuit }. */
export const flatten = (data) => data.rounds.flatMap((r) => r.items.map((i) => ({ ...i, round: r.round, season: data.season, url: `${r.url}#page=${i.page}` })));
export const loadUpdates = async (season) => flatten(await get(`updates-${season}`));
export const loadPhotos = () => get("photos").catch(() => ({}));

export const updatesOf = (list, car) => list.filter((u) => u.team === car.id);
export const countBy = (list, key) => list.reduce((n, u) => { for (const k of [].concat(typeof key === "function" ? key(u) : u[key])) n[k] = (n[k] || 0) + 1; return n; }, {});

/** The same part's last change before this one, so an upgrade can show what it replaced. */
export function before(list, u) {
  const older = list.filter((x) => x.team === u.team && x.part === u.part && x.round < u.round);
  const same = older.filter((x) => x.component.toLowerCase() === u.component.toLowerCase());
  return (same.length ? same : older).at(-1) || null;
}

/** Splits a season into the phases of the timeline. */
export const PHASES = [["Launch", "The car as it arrived at the first race"], ["Early season", "The first answers to what the team learned"], ["Mid-season", "Where the big packages usually land"], ["Late season", "Smaller steps, as work moves to the next car"], ["Final specification", "The last changes the team declared"]];
export function phases(list, rounds) {
  const last = Math.max(0, ...list.map((u) => u.round)); const third = rounds / 3;
  const at = (r) => (r === 1 ? 0 : r === last ? 4 : r <= third ? 1 : r <= 2 * third ? 2 : 3);
  return PHASES.map(([name, text], i) => ({ name, text, items: list.filter((u) => at(u.round) === i) })).filter((p) => p.items.length);
}

/** Gallery photos: { file, round, artist, license, licenseUrl, page }. */
export const galleryOf = (all, car) => (all[`${car.season}/${car.id}`] || []).map((p) => ({ file: p.f, round: p.r, artist: p.a, license: p.l, licenseUrl: p.u, page: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(p.f.slice(3))}` }));
