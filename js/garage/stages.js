// The order the 3D car comes apart in, the way a crew would do it: wheels and wings, then the covers, then what is under them.

/** Parts of each stage, first to last. */
export const STAGES = [
  ["tyres", "front-wing", "rear-wing"],
  ["brake-ducts", "nose", "halo", "sidepods"],
  ["front-suspension", "rear-suspension", "rear-structure", "diffuser", "floor"],
  ["gearbox", "power-unit", "energy-store", "cockpit"],
];
const LENGTH = 0.52; // how much of the way one stage takes, so the next starts before the last has finished

/** How far a part has moved (0 to 1) when the car is k of the way apart. Every part is home at 0 and fully out at 1. */
export function share(id, k) {
  const stage = Math.max(0, STAGES.findIndex((s) => s.includes(id)));
  const t = Math.min(1, Math.max(0, (k - (stage * (1 - LENGTH)) / (STAGES.length - 1)) / LENGTH));
  return t * t * (3 - 2 * t);
}
