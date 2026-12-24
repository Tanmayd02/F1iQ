// The numbers behind the analysis pages. Pure functions: data in, plain values out (see tests/site/analysis.test.mjs).

const isNum = (v) => v != null && !Number.isNaN(v);

export function quantile(values, q) {
  const v = values.filter(isNum).sort((a, b) => a - b);
  if (!v.length) return null;
  const at = (v.length - 1) * q;
  const lo = Math.floor(at);
  return v[lo] + ((v[lo + 1] ?? v[lo]) - v[lo]) * (at - lo);
}

/**
 * Qualifying gap between two drivers in the last part of qualifying that both set a time in, so a Q1 lap
 * on a green track is never measured against a Q3 lap. Positive: a was faster.
 */
export function qualiGap(a, b) {
  for (const part of ["q3_s", "q2_s", "q1_s"]) {
    if (a?.[part] && b?.[part]) return { gap: b[part] - a[part], part: part.slice(0, 2).toUpperCase() };
  }
  if (!("q1_s" in (a || {})) && a?.quali_s && b?.quali_s) return { gap: b.quali_s - a.quali_s, part: "best lap" };
  return null;
}

/** Fill gaps of up to `most` missing values with a straight line. Longer holes stay empty. */
export function fillShort(values, most = 3) {
  const out = [...values];
  let last = -1;
  for (let i = 0; i < out.length; i += 1) {
    if (!isNum(out[i])) continue;
    if (last >= 0 && i - last > 1 && i - last - 1 <= most) {
      for (let k = last + 1; k < i; k += 1) out[k] = out[last] + ((out[i] - out[last]) * (k - last)) / (i - last);
    }
    last = i;
  }
  return out;
}

/** Gap to the leader for each lap, with single missed readings filled in. Null once a car is lapped. */
export function leaderGaps(d) {
  const raw = d.gap.map((g, i) => (d.down?.[i] ? null : d.pos?.[i] === 1 ? 0 : g));
  return fillShort(raw).map((g, i) => (d.down?.[i] ? null : g));
}

/** Any per-lap reading with single misses filled in, apart from laps in the pits or a lap down. */
export const steady = (d, key) => fillShort(d[key], 2);

/** Every driver's gap to one chosen driver, lap by lap. Above zero: ahead of them on the road. */
export function raceTrace(laps, against) {
  const base = laps[against];
  if (!base) return {};
  const baseGap = new Map(base.lap.map((lap, i) => [lap, leaderGaps(base)[i]]));
  return Object.fromEntries(Object.entries(laps).map(([code, d]) => {
    const own = leaderGaps(d);
    return [code, { xs: d.lap, ys: d.lap.map((lap, i) => (isNum(own[i]) && isNum(baseGap.get(lap)) ? baseGap.get(lap) - own[i] : null)) }];
  }));
}

/** Spread of each driver's clean laps, fastest typical lap first. */
export function paceSpread(laps, fewest = 5) {
  return Object.entries(laps).map(([code, d]) => {
    const times = d.time.filter((t, i) => d.clean[i] && isNum(t));
    return times.length < fewest ? null : {
      code, times, median: quantile(times, 0.5), q1: quantile(times, 0.25), q3: quantile(times, 0.75),
      low: quantile(times, 0.05), high: quantile(times, 0.95),
    };
  }).filter(Boolean).sort((a, b) => a.median - b.median);
}

/**
 * How each compound fades: lap time against tyre age, fuel removed, measured from each stint's own early pace.
 * Returns { SOFT: { xs, ys, counts } } using ages where at least `fewest` cars ran.
 */
export function tyreCurves(session, fuelPerLap = 0.03, fewest = 4) {
  const byCompound = {};
  for (const stint of session.stints) {
    const d = session.laps[stint.driver_code];
    if (!d || stint.laps < 8) continue;
    const points = [];
    d.lap.forEach((lap, i) => {
      if (lap >= stint.lap_start && lap <= stint.lap_end && d.clean[i] && isNum(d.time[i])) points.push([d.age[i], d.time[i] + fuelPerLap * lap]);
    });
    if (points.length < 6) continue;
    const start = quantile(points.slice(0, 4).map((p) => p[1]), 0.5);
    for (const [age, time] of points) ((byCompound[stint.compound] ||= {})[age] ||= []).push(time - start);
  }
  const out = {};
  for (const [compound, ages] of Object.entries(byCompound)) {
    const xs = Object.keys(ages).map(Number).sort((a, b) => a - b).filter((age) => ages[age].length >= fewest);
    // Each point pools the laps one either side, so one car in traffic doesn't make a spike.
    const pooled = (age) => quantile([age - 1, age, age + 1].flatMap((a) => ages[a] || []), 0.5);
    if (xs.length >= 5) out[compound] = { xs, ys: xs.map(pooled), counts: xs.map((age) => ages[age].length) };
  }
  return out;
}

/** Who led when: [{ code, from, to }]. */
export function leadStints(laps) {
  const leader = {};
  for (const [code, d] of Object.entries(laps)) d.pos.forEach((p, i) => { if (p === 1) leader[d.lap[i]] = code; });
  const out = [];
  for (const lap of Object.keys(leader).map(Number).sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last?.code === leader[lap]) last.to = lap; else out.push({ code: leader[lap], from: lap, to: lap });
  }
  return out;
}

/** Runs of laps under safety car, virtual safety car or red flag. */
export function neutralised(status) {
  const out = [];
  for (const lap of Object.keys(status || {}).map(Number).sort((a, b) => a - b)) {
    const last = out[out.length - 1];
    if (last && last.kind === status[lap] && last.to === lap - 1) last.to = lap; else out.push({ kind: status[lap], from: lap, to: lap });
  }
  return out;
}

const laps = (from, to) => (from === to ? `lap ${from}` : `laps ${from} to ${to}`);
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const NEUTRAL = { SC: "Safety car", VSC: "Virtual safety car", RED: "Red flag" };

/** The race in a few plain sentences, each worked out from the lap data. [{ kind, title, text, lap }] */
export function raceStory(race) {
  const session = race.sessions?.race;
  const results = race.results?.race || [];
  if (!session || !results.length) return [];
  const name = (code) => (race.drivers[code]?.name || code).split(" ").slice(-1)[0];
  const winner = results[0].driver_code;
  const out = [];

  const leads = leadStints(session.laps);
  const led = {};
  leads.forEach((s) => { led[s.code] = (led[s.code] || 0) + s.to - s.from + 1; });
  const final = leads[leads.length - 1];
  if (leads.length === 1 && final.code === winner) {
    out.push({ kind: "win", title: "Lights to flag", text: `${name(winner)} led every lap.`, lap: 1 });
  } else if (final?.code === winner) {
    const from = leads[leads.length - 2];
    out.push({ kind: "win", title: `Won from lap ${final.from}`, text: `${name(winner)} took the lead from ${name(from.code)} on lap ${final.from} and kept it. ${name(winner)} led ${plural(led[winner], "lap")} in all.`, lap: final.from });
  }
  const leaders = Object.keys(led);
  if (leaders.length > 1) {
    const most = leaders.sort((a, b) => led[b] - led[a])[0];
    out.push({ kind: "lead", title: `${plural(leaders.length, "driver")} led`, text: `The lead changed hands ${plural(leads.length - 1, "time")}, pit stops included. ${name(most)} led the most: ${plural(led[most], "lap")}.` });
  }

  const quiet = neutralised(session.status);
  if (quiet.length) {
    const cheap = session.pits.filter((p) => quiet.some((q) => q.kind !== "RED" && p.lap_number >= q.from && p.lap_number <= q.to)).length;
    out.push({ kind: "flag", title: quiet.length === 1 ? NEUTRAL[quiet[0].kind] || quiet[0].kind : `${quiet.length} interruptions`,
      text: `${quiet.map((q) => `${NEUTRAL[q.kind] || q.kind} on ${laps(q.from, q.to)}`).join("; ")}.${cheap ? ` ${plural(cheap, "stop")} ${cheap === 1 ? "was" : "were"} made while the field was slowed.` : ""}`, lap: quiet[0].from });
  }

  const finished = results.filter((r) => r.result_group === "finished");
  const climb = finished.filter((r) => r.grid_position > 0).map((r) => ({ r, up: r.grid_position - r.finish_position })).sort((a, b) => b.up - a.up)[0];
  if (climb?.up >= 3) out.push({ kind: "climb", title: `${name(climb.r.driver_code)} up ${climb.up}`, text: `From P${climb.r.grid_position} on the grid to P${climb.r.finish_position}, the biggest climb of the race.` });

  const pace = paceSpread(session.laps, 15);
  if (pace.length) {
    const distance = results[0].laps || 0;
    // Only cars that were still running at the end: a late retirement says nothing about pace.
    const place = Object.fromEntries(finished.filter((r) => r.laps >= distance - 2).map((r) => [r.driver_code, r.finish_position]));
    const best = pace[0];
    if (best.code !== winner && place[best.code]) {
      const w = pace.find((p) => p.code === winner);
      out.push({ kind: "pace", title: `${name(best.code)} was quickest`, text: `Best typical clean lap of the race${w ? `, ${(w.median - best.median).toFixed(2)} s faster than the winner` : ""}, but finished P${place[best.code]}.` });
    }
    const missed = pace.map((p, i) => ({ code: p.code, rank: i + 1, lost: (place[p.code] || 0) - (i + 1) })).filter((p) => place[p.code] && p.code !== best.code).sort((a, b) => b.lost - a.lost)[0];
    if (missed?.lost >= 4) out.push({ kind: "missed", title: `${name(missed.code)} had more`, text: `P${missed.rank} on race pace but P${place[missed.code]} at the flag.` });
  }

  const stop = session.pits.filter((p) => p.stop_duration > 1.5).sort((a, b) => a.stop_duration - b.stop_duration)[0];
  if (stop) out.push({ kind: "pit", title: `${stop.stop_duration.toFixed(1)} s stop`, text: `${race.drivers[stop.driver_code]?.team || ""} turned ${name(stop.driver_code)} round fastest, on lap ${stop.lap_number}.`, lap: stop.lap_number });
  return out;
}

// ------------------------------------------------------------------ season

const PARTS = ["q3_s", "q2_s", "q1_s"];

/**
 * Pace of every driver or team at every round, as a % off the fastest.
 * Qualifying compares lap times from the same part of qualifying. Races compare typical clean laps.
 * Returns { name: [{ round, quali, race }] }.
 */
export function pacePercent(season, by = "team") {
  const rows = {};
  for (const [code, rounds] of Object.entries(season.driver_rounds)) for (const r of rounds) (rows[r.round] ||= []).push({ ...r, code });
  const out = {};
  for (const [round, list] of Object.entries(rows)) {
    const best = {};
    for (const part of [...PARTS, "quali_s", "pace_s"]) best[part] = Math.min(...list.map((r) => r[part] || Infinity));
    for (const r of list) {
      const part = PARTS.find((p) => r[p]) || (r.quali_s && !("q1_s" in r) ? "quali_s" : null);
      const quali = part ? (r[part] / best[part] - 1) * 100 : null;
      const race = r.pace_s ? (r.pace_s / best.pace_s - 1) * 100 : null;
      const key = by === "team" ? r.team : r.code;
      const mine = (out[key] ||= []);
      let row = mine.find((x) => x.round === Number(round));
      if (!row) { row = { round: Number(round), quali: null, race: null }; mine.push(row); }
      if (quali != null) row.quali = Math.min(row.quali ?? Infinity, quali);
      if (race != null) row.race = Math.min(row.race ?? Infinity, race);
    }
  }
  Object.values(out).forEach((list) => list.sort((a, b) => a.round - b.round));
  return out;
}

/** Middle value of the last `span` rounds at each round, so one odd weekend doesn't swing the line. */
export function rolling(values, span = 3) {
  return values.map((v, i) => quantile(values.slice(Math.max(0, i - span + 1), i + 1), 0.5));
}

/** Average places won or lost between the grid and the flag, over races finished. */
export function placesGained(season, fewest = 5) {
  return Object.entries(season.driver_rounds).map(([code, rounds]) => {
    const moves = rounds.filter((r) => r.result === "finished" && r.grid > 0 && r.finish).map((r) => r.grid - r.finish);
    return { code, races: moves.length, average: moves.reduce((a, b) => a + b, 0) / (moves.length || 1), best: Math.max(...moves) };
  }).filter((r) => r.races >= fewest).sort((a, b) => b.average - a.average);
}
