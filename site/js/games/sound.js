// Race sounds made in the browser with Web Audio, so there are no audio files to load.
// An engine whose pitch follows the revs, a gearshift cut, tyre squeal, wind at speed,
// kerb rumble, a passing-car whoosh and the start-light beeps.

const MUTE_KEY = "f1iq-sound";

export const soundOn = () => localStorage.getItem(MUTE_KEY) !== "off";
export const setSoundOn = (on) => localStorage.setItem(MUTE_KEY, on ? "on" : "off");

function noiseBuffer(ctx, seconds = 2) {
  const buf = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  return buf;
}

function loopNoise(ctx, buffer) {
  const src = ctx.createBufferSource();
  src.buffer = buffer; src.loop = true; src.start();
  return src;
}

/** A soft-clip curve that gives the engine its rasp. */
function rasp(amount) {
  const n = 1024; const curve = new Float32Array(n);
  for (let i = 0; i < n; i += 1) { const x = (i / (n - 1)) * 2 - 1; curve[i] = Math.tanh(x * amount) / Math.tanh(amount); }
  return curve;
}

export function createRaceAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  let ctx = null; let nodes = null; let muted = !soundOn();
  let lastGear = 0; let shiftCut = 0;

  const build = () => {
    ctx = new Ctx();
    const master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    const noise = noiseBuffer(ctx);

    // Engine: a V6 turbo hybrid. Firing note plus a harmonic, run through a rasp and a filter.
    const engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const shaper = ctx.createWaveShaper(); shaper.curve = rasp(2.6);
    const tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.Q.value = 2;
    const body = ctx.createBiquadFilter(); body.type = "peaking"; body.frequency.value = 420; body.gain.value = 6;
    const osc1 = ctx.createOscillator(); osc1.type = "sawtooth";
    const osc2 = ctx.createOscillator(); osc2.type = "square";
    const osc3 = ctx.createOscillator(); osc3.type = "sawtooth";
    const g1 = ctx.createGain(); g1.gain.value = 0.5;
    const g2 = ctx.createGain(); g2.gain.value = 0.18;
    const g3 = ctx.createGain(); g3.gain.value = 0.22;
    osc1.connect(g1); osc2.connect(g2); osc3.connect(g3);
    [g1, g2, g3].forEach((g) => g.connect(shaper));
    shaper.connect(tone); tone.connect(body); body.connect(engineGain); engineGain.connect(master);
    [osc1, osc2, osc3].forEach((o) => o.start());
    // Turbo whistle
    const turbo = ctx.createOscillator(); turbo.type = "sine";
    const turboGain = ctx.createGain(); turboGain.gain.value = 0;
    turbo.connect(turboGain); turboGain.connect(master); turbo.start();

    // Tyre squeal: narrow band of noise
    const squealSrc = loopNoise(ctx, noise);
    const squealBand = ctx.createBiquadFilter(); squealBand.type = "bandpass"; squealBand.frequency.value = 1500; squealBand.Q.value = 9;
    const squealGain = ctx.createGain(); squealGain.gain.value = 0;
    squealSrc.connect(squealBand); squealBand.connect(squealGain); squealGain.connect(master);

    // Wind and road
    const windSrc = loopNoise(ctx, noise);
    const windLow = ctx.createBiquadFilter(); windLow.type = "lowpass"; windLow.frequency.value = 600;
    const windGain = ctx.createGain(); windGain.gain.value = 0;
    windSrc.connect(windLow); windLow.connect(windGain); windGain.connect(master);

    // Kerb and grass rumble: low noise, chopped
    const rumbleSrc = loopNoise(ctx, noise);
    const rumbleLow = ctx.createBiquadFilter(); rumbleLow.type = "lowpass"; rumbleLow.frequency.value = 160;
    const rumbleGain = ctx.createGain(); rumbleGain.gain.value = 0;
    rumbleSrc.connect(rumbleLow); rumbleLow.connect(rumbleGain); rumbleGain.connect(master);

    // Other cars: one engine voice for the nearest rival, louder as it gets closer
    const rivalOsc = ctx.createOscillator(); rivalOsc.type = "sawtooth";
    const rivalTone = ctx.createBiquadFilter(); rivalTone.type = "lowpass"; rivalTone.frequency.value = 900;
    const rivalGain = ctx.createGain(); rivalGain.gain.value = 0;
    const rivalPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    rivalOsc.connect(rivalTone); rivalTone.connect(rivalGain);
    if (rivalPan) { rivalGain.connect(rivalPan); rivalPan.connect(master); } else rivalGain.connect(master);
    rivalOsc.start();

    nodes = { master, engineGain, tone, osc1, osc2, osc3, turbo, turboGain, squealGain, squealBand, windGain, windLow, rumbleGain, rivalOsc, rivalGain, rivalPan, noise };
  };

  const set = (param, value, time = 0.05) => param.setTargetAtTime(value, ctx.currentTime, time);

  return {
    /** Call from a tap or key press: browsers only allow sound after one. */
    unlock() {
      if (!ctx) build();
      if (ctx.state === "suspended") ctx.resume();
    },
    get muted() { return muted; },
    toggle() {
      muted = !muted; setSoundOn(!muted);
      if (!ctx && !muted) build();
      if (ctx) { set(nodes.master.gain, muted ? 0 : 0.55, 0.05); if (!muted && ctx.state === "suspended") ctx.resume(); }
      return !muted;
    },
    /**
     * state: { rpm, gear, throttle (0-1), speed (m/s), slip (0-1), surface, running,
     *          rival: { dist (m), pan (-1..1), speed } | null }
     */
    update(s) {
      if (!ctx || muted || ctx.state !== "running") return;
      const n = nodes;
      if (s.gear !== lastGear && s.gear > lastGear && lastGear > 0) shiftCut = 0.07;
      lastGear = s.gear;
      shiftCut = Math.max(0, shiftCut - 1 / 60);
      const rpm = s.running ? s.rpm : 4200 + s.throttle * 6000;
      const f = (rpm / 60) * 3; // a V6 fires 3 times per revolution
      set(n.osc1.frequency, f, 0.02);
      set(n.osc2.frequency, f * 0.5, 0.02);
      set(n.osc3.frequency, f * 2.01, 0.02);
      set(n.tone.frequency, 700 + s.throttle * 2600 + rpm * 0.12, 0.04);
      const load = shiftCut > 0 ? 0.12 : 0.22 + s.throttle * 0.55;
      set(n.engineGain.gain, load, shiftCut > 0 ? 0.005 : 0.03);
      set(n.turbo.frequency, 2200 + rpm * 0.35, 0.1);
      set(n.turboGain.gain, s.throttle * 0.018 * Math.min(1, rpm / 11000), 0.15);
      set(n.squealGain.gain, s.slip > 0.15 && s.speed > 6 ? Math.min(0.22, s.slip * 0.3) : 0, 0.05);
      set(n.squealBand.frequency, 1300 + s.slip * 700, 0.1);
      const v = Math.min(1, s.speed / 90);
      set(n.windGain.gain, v * v * 0.28, 0.2);
      set(n.windLow.frequency, 300 + v * 1500, 0.2);
      const rough = s.surface === "grass" ? 0.6 : s.surface === "kerb" ? 0.45 : 0;
      set(n.rumbleGain.gain, s.speed > 3 ? rough * Math.min(1, s.speed / 30) : 0, 0.03);
      if (s.rival) {
        const near = Math.max(0, 1 - s.rival.dist / 60);
        set(n.rivalGain.gain, near * near * 0.16, 0.08);
        set(n.rivalOsc.frequency, ((9000 + s.rival.speed * 40) / 60) * 3, 0.1);
        if (n.rivalPan) set(n.rivalPan.pan, Math.max(-1, Math.min(1, s.rival.pan)), 0.08);
      } else set(n.rivalGain.gain, 0, 0.2);
    },
    /** Short beep: a start light coming on (high = lights out). */
    beep(high = false) {
      if (!ctx || muted) return;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = "square"; o.frequency.value = high ? 1320 : 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + (high ? 0.35 : 0.18));
      o.connect(g); g.connect(nodes.master); o.start(); o.stop(ctx.currentTime + 0.4);
    },
    /** A thud for hitting a wall or another car. */
    thud(strength = 1) {
      if (!ctx || muted) return;
      const src = ctx.createBufferSource(); src.buffer = nodes.noise;
      const low = ctx.createBiquadFilter(); low.type = "lowpass"; low.frequency.value = 300;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.5 * strength, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
      src.connect(low); low.connect(g); g.connect(nodes.master); src.start(); src.stop(ctx.currentTime + 0.4);
    },
    /** The crowd cheering, for the finish. */
    cheer() {
      if (!ctx || muted) return;
      const src = ctx.createBufferSource(); src.buffer = nodes.noise; src.loop = true;
      const band = ctx.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = 900; band.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.6);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 4);
      src.connect(band); band.connect(g); g.connect(nodes.master); src.start(); src.stop(ctx.currentTime + 4.2);
    },
    /** Quiet everything (menu, leaving the page). */
    idle() {
      if (!ctx || !nodes) return;
      [nodes.engineGain, nodes.turboGain, nodes.squealGain, nodes.windGain, nodes.rumbleGain, nodes.rivalGain].forEach((p) => set(p.gain, 0, 0.1));
    },
    close() { if (ctx) ctx.close(); ctx = null; },
  };
}
