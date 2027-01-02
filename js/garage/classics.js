// The cars from 1950 on, from the generated Wikipedia list, with helpers to group them. No page access.
import { CAR_LIST } from "../blueprint/carlist.js";
import { CHAMPION_CARS } from "../blueprint/champions.js";
import { eraOf } from "../blueprint/eras.js";

export const CLASSICS = CAR_LIST;
export const classic = (title) => CLASSICS.find((c) => c.title === title) || null;
export const cleanTitle = (title) => title.replace(/ \(.*\)$/, "");
export const classicHref = (c) => `#/garage/classic/${encodeURIComponent(c.title)}`;
export const titlesOf = (title) => Object.keys(CHAMPION_CARS).filter((y) => CHAMPION_CARS[y] === title).map(Number);
export const spanOf = (years) => years.reduce((runs, y) => { const last = runs.at(-1); if (last && last[1] === y - 1) last[1] = y; else runs.push([y, y]); return runs; }, []).map(([a, b]) => (a === b ? a : `${a}–${b}`)).join(", ");

const MAKERS = [["Cosworth", /cosworth|\bDFV\b|\bDFZ\b|\bDFR\b|\bDFY\b|ford/i], ["Ferrari", /ferrari/i], ["Mercedes", /mercedes|ilmor/i], ["Renault", /renault|mecachrome|supertec|playlife|megatron.*renault|tag heuer/i], ["Honda", /honda|mugen/i], ["BMW", /bmw|megatron/i], ["Coventry Climax", /climax/i], ["BRM", /\bBRM\b|british racing motors/i], ["Alfa Romeo", /alfa/i], ["Maserati", /maserati/i], ["TAG-Porsche", /porsche|\btag\b/i], ["Repco", /repco/i], ["Matra", /matra/i], ["Toyota", /toyota/i], ["Peugeot", /peugeot/i], ["Judd", /judd/i], ["Hart", /\bhart\b/i], ["Yamaha", /yamaha/i], ["Lamborghini", /lamborghini/i], ["Vanwall", /vanwall/i], ["Lancia", /lancia/i], ["Bristol", /bristol/i], ["Offenhauser", /offenhauser|offy/i]];
/** The company behind an engine, or null when the list doesn't make it clear. */
export const makerOf = (engine) => (engine ? MAKERS.find(([, test]) => test.test(engine))?.[0] || null : null);

/** Its engine's maker. Ferrari and Mercedes have always built their own, which covers cars whose page lists no engine. */
export const makerFor = (c) => makerOf(c.engine) || (/ferrari/i.test(c.team || c.title) ? "Ferrari" : /^Mercedes/.test(c.title) ? "Mercedes" : null);

/** Champions whose page lists no engine, or more than one. */
const TITLE_ENGINE = { 1962: "BRM", 2021: "Honda", 2022: "Honda", 2025: "Mercedes", 2026: "Mercedes" };

/** Engine makers by the drivers' titles their engines won. Wins aren't summed: the list misses some cars. */
export function engineMakers() {
  const all = {};
  for (const c of CLASSICS) { const m = makerFor(c); if (!m) continue; const e = all[m] || (all[m] = { name: m, cars: 0, titles: [], from: 9999, to: 0 }); e.cars += 1; e.titles.push(...titlesOf(c.title).filter((y) => !TITLE_ENGINE[y])); e.from = Math.min(e.from, ...c.years); e.to = Math.max(e.to, ...c.years); }
  for (const [y, m] of Object.entries(TITLE_ENGINE)) if (all[m]) { all[m].titles.push(Number(y)); all[m].to = Math.max(all[m].to, Number(y)); }
  return Object.values(all).map((e) => ({ ...e, titles: e.titles.sort((a, b) => a - b) })).sort((a, b) => b.titles.length - a.titles.length || b.cars - a.cars);
}
/** The same team's cars just before and after this one. */
export function family(c) {
  const line = CLASSICS.filter((x) => x.team && x.team === c.team).sort((a, b) => a.years[0] - b.years[0] || a.title.localeCompare(b.title)); const i = line.indexOf(c);
  return line.slice(Math.max(0, i - 4), i + 5);
}
export const eraFor = (c) => eraOf(c.years[0]);
