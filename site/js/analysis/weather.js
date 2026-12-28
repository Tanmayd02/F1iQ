// What the weather was doing at any moment of a race, for the 3D race view.
import { realWetness } from "../games/rain.js";
import { wetAt } from "../games/tyres.js";

/**
 * Returns null for a race that stayed dry, or (lap, minute) => { wet, rain }.
 * rain, 0 to 1, comes from the circuit's rain sensor, which only says yes or no once a minute.
 * wet, 0 to 1, is an estimate: nobody publishes how wet a track is, so it is read from the tyres the field was on.
 */
export function raceWeather(race, laps) {
  const wetness = laps ? realWetness(race, laps) : [];
  const sensor = race.weather_series?.rain || []; const minutes = race.weather_series?.minute || [];
  if (!wetness.some((w) => w > 0.1) && !sensor.some((r) => r > 0)) return null;
  // Averaged over three minutes, so rain comes and goes instead of switching on and off
  const falling = (minute) => {
    if (!sensor.length) return 0;
    const at = Math.max(0, Math.min(sensor.length - 1, minute - (minutes[0] || 0)));
    let sum = 0; let weight = 0;
    for (let i = Math.max(0, Math.floor(at) - 1); i <= Math.min(sensor.length - 1, Math.ceil(at) + 1); i += 1) { const k = Math.max(0, 1.5 - Math.abs(i - at)); sum += (sensor[i] > 0 ? 1 : 0) * k; weight += k; }
    return weight ? sum / weight : 0;
  };
  return (lap, minute) => {
    const track = wetAt(wetness, Math.max(0, lap)); const shower = falling(minute);
    // Rain while everyone stays on dry tyres is a light shower
    return { wet: Math.max(track, shower * 0.12), rain: shower * Math.max(0.25, Math.min(1, track * 1.5)) };
  };
}

/** The words for it. Empty when dry. */
export function weatherWords({ wet, rain }) {
  const track = wet < 0.06 ? "" : wet < 0.25 ? "Damp track" : wet < 0.6 ? "Wet track" : "Very wet track";
  if (!track) return "";
  return rain > 0.12 ? `${track}, raining` : track;
}
