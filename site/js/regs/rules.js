// Searching the rules, and working out points from them.
// No page access here, so it can be tested on its own.
import { plain } from "../cars/catalog.js";
import { RULES, TOPICS, DOCS, RACE_POINTS, SPRINT_POINTS } from "./regdata.js";

/** What a rule says in a season: { text, points, value, art }. Rules that didn't change keep one version for both. */
export const ruleIn = (rule, season) => ({ ...rule.both, ...rule[season] });
export const isChanged = (rule) => Boolean(rule.change);
export const hasRule = (rule, season) => Boolean(ruleIn(rule, season).text);

/** The official PDF a rule comes from, opened at its page where we know it. */
export function sourceOf(rule, season) {
  const { art, doc, page } = ruleIn(rule, season);
  const [name, url] = DOCS[season][doc];
  return { label: `${name}, article ${art}`, url: page ? `${url}#page=${page}` : url };
}

/** Every word must appear in the rule as it stands that season, or in its topic's name. */
export function matchesRule(rule, season, query) {
  const { text, points = [], value = "" } = ruleIn(rule, season);
  const about = plain([rule.title, rule.words || "", text, ...points, value, TOPICS[rule.topic][0]].join(" "));
  return plain(query).split(/\s+/).filter(Boolean).every((word) => about.includes(word));
}

export const findRules = (season, { topic = "", query = "" } = {}) => RULES.filter((rule) => hasRule(rule, season)
  && (!topic || rule.topic === topic) && matchesRule(rule, season, query));

/** Points for a finishing position. `column` is how much of the race was run: see RACE_POINTS. */
export const racePoints = (position, column) => RACE_POINTS[column].points[position - 1] || 0;
export const sprintPoints = (position) => SPRINT_POINTS[position - 1] || 0;
