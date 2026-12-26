// Best scores, kept in this browser only.
const KEY = "f1iq-games";

function all() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export function best(name) {
  return all()[name] || null;
}

/**
 * Save a score if it beats the stored one. lowerIsBetter for times.
 * Returns true when it is a new best.
 */
export function submit(name, value, label, lowerIsBetter = false) {
  const scores = all();
  const old = scores[name];
  const better = !old || (lowerIsBetter ? value < old.value : value > old.value);
  if (better) {
    scores[name] = { value, label, at: Date.now() };
    try { localStorage.setItem(KEY, JSON.stringify(scores)); } catch { /* storage full or blocked */ }
  }
  return better;
}

export const shuffle = (items) => {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

export const pick = (items) => items[Math.floor(Math.random() * items.length)];
