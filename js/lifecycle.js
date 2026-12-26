// Per-page cleanup: views register teardown work (listeners, animations) here.
export const cleanup = [];

export function onResize(fn) {
  window.addEventListener("f1iq:resize", fn);
  cleanup.push(() => window.removeEventListener("f1iq:resize", fn));
}

export function runCleanup() {
  while (cleanup.length) cleanup.pop()();
}
