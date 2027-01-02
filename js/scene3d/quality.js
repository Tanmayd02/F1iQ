// How much the 3D race view draws: three levels, picked for the device and changeable by hand,
// and a governor that eases off when frames come slowly. No three.js here, so it can be tested on its own.

export const LEVELS = {
  light: { label: "Light", sharpness: 2, softest: 1.25, shadow: 1024, trees: 350, detailed: 0, effects: false, occlusion: false, mirror: false, drops: 2500 },
  standard: { label: "Standard", sharpness: 1.5, softest: 1, shadow: 2048, trees: 1100, detailed: 8, effects: true, occlusion: false, mirror: false, drops: 9000 },
  high: { label: "High", sharpness: 2, softest: 1, shadow: 4096, trees: 1800, detailed: 12, effects: true, occlusion: true, mirror: true, drops: 25000 },
};

/** Graphics cards that can take the highest level without asking. */
const STRONG = /RTX|Radeon (RX|Pro)|Apple M\d+ (Pro|Max|Ultra)|GTX (10[78]0|16\d\d)|Arc/i;

/** The level for this device. choice: "auto" or a level the person picked. */
export function pickLevel({ mobile = false, saveData = false, gpu = "", choice = "auto" } = {}) {
  if (LEVELS[choice]) return choice;
  if (mobile || saveData) return "light";
  return STRONG.test(gpu) ? "high" : "standard";
}

/**
 * Keeps the picture smooth. Feed it the time of each frame in ms.
 * When frames are slow it first drops effects one at a time (dropEffect returns false when none are left), then sharpness.
 * Sharpness comes back after a long quick spell. Effects don't, so the picture never flickers between two looks.
 */
export function createGovernor({ sharpest, softest, dropEffect = () => false, setSharpness }) {
  let ratio = sharpest; let slow = 0; let quick = 0; let average = 16;
  return {
    get ratio() { return ratio; },
    get fps() { return 1000 / average; },
    sample(ms) {
      if (!(ms > 0) || ms > 200) return; // a one-off stall says nothing about the device
      average += (ms - average) * 0.05;
      slow = average > 22 ? slow + 1 : 0;
      quick = average < 17.5 ? quick + 1 : 0;
      if (slow > 45) {
        slow = 0; quick = 0;
        if (dropEffect()) return;
        if (ratio > softest) { ratio = Math.max(softest, ratio - 0.25); setSharpness(ratio); }
      } else if (quick > 900 && ratio < sharpest) {
        slow = 0; quick = 0;
        ratio = Math.min(sharpest, ratio + 0.25); setSharpness(ratio);
      }
    },
  };
}
