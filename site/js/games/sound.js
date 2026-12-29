// Race sounds made in the browser with Web Audio, so there are no audio files to load.
// A layered engine (exhaust, combustion grit, intake, gearbox whine, overrun pops), a gearshift cut, tyre squeal, wind at speed,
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
  let lastGear = 0; let shiftCut = 0; let lastThrottle = 0; let pops = 0;

  const build = () => {
    ctx = new Ctx();
    const master = ctx.createGain(); master.gain.value = muted ? 0 : 0.55;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    const noise = noiseBuffer(ctx);

    // Engine: a V6 turbo hybrid built from several layers, like a real car's sound is.
    //  - exhaust: a pulse train with a rich, slightly uneven spectrum (half orders from
    //    the uneven firing), so it barks and rasps rather than buzzing
    //  - combustion grit: noise switched on and off by each firing pulse
    //  - two fixed exhaust-pipe resonances, so the tone changes colour with the revs
    //    instead of just sliding up in pitch
    //  - intake roar with the throttle, and a high gearbox whine
    const engineGain = ctx.createGain(); engineGain.gain.value = 0;
    const shaper = ctx.createWaveShaper(); shaper.curve = rasp(1.8);
    const tone = ctx.createBiquadFilter(); tone.type = "lowpass"; tone.Q.value = 0.9;
    const pipe1 = ctx.createBiquadFilter(); pipe1.type = "peaking"; pipe1.frequency.value = 380; pipe1.Q.value = 1.4; pipe1.gain.value = 7;
    const pipe2 = ctx.createBiquadFilter(); pipe2.type = "peaking"; pipe2.frequency.value = 1650; pipe2.Q.value = 2; pipe2.gain.value = 5;
    const exhaustWave = (() => {
      const N = 48; const re = new Float32Array(N); const im = new Float32Array(N);
      for (let k = 1; k < N; k += 1) {
        // Firing harmonics (every 2nd here, as the fundamental is half the firing rate)
        // are strongest; half orders between them give the uneven V6 bark.
        const firing = k % 2 === 0;
        const amp = (firing ? 1 : 0.38) / Math.pow(k, firing ? 0.75 : 0.95) * (1 + 0.25 * Math.sin(k * 1.7));
        const ph = (k * k * 0.37) % (Math.PI * 2);
        re[k] = amp * Math.cos(ph); im[k] = amp * Math.sin(ph);
      }
      return ctx.createPeriodicWave(re, im);
    })();
    const exhaust = ctx.createOscillator(); exhaust.setPeriodicWave(exhaustWave);
    // The second bank runs at the same pitch, one octave down and quieter: it thickens the note
    // without the beating "two engines at once" sound a detuned copy made
    const exhaust2 = ctx.createOscillator(); exhaust2.setPeriodicWave(exhaustWave);
    const g1 = ctx.createGain(); g1.gain.value = 0.5;
    const g2 = ctx.createGain(); g2.gain.value = 0.16;
    exhaust.connect(g1); exhaust2.connect(g2);
    // Combustion grit: noise gated by a pulse at the firing rate
    const gritSrc = loopNoise(ctx, noise);
    const gritBand = ctx.createBiquadFilter(); gritBand.type = "bandpass"; gritBand.frequency.value = 2200; gritBand.Q.value = 0.6;
    const gritGate = ctx.createGain(); gritGate.gain.value = 0;
    const pulse = ctx.createOscillator(); pulse.type = "square";
    const pulseDepth = ctx.createGain(); pulseDepth.gain.value = 0.12;
    pulse.connect(pulseDepth); pulseDepth.connect(gritGate.gain);
    gritSrc.connect(gritBand); gritBand.connect(gritGate);
    const gritGain = ctx.createGain(); gritGain.gain.value = 0;
    gritGate.connect(gritGain);
    [g1, g2].forEach((g) => g.connect(shaper));
    shaper.connect(tone); tone.connect(pipe1); pipe1.connect(pipe2); pipe2.connect(engineGain);
    gritGain.connect(engineGain);
    engineGain.connect(master);
    // Small, fast wobble in the revs: real engines are never perfectly steady
    const wobble = ctx.createOscillator(); wobble.frequency.value = 7.3;
    const wobbleDepth = ctx.createGain(); wobbleDepth.gain.value = 2.5; // cents
    wobble.connect(wobbleDepth); wobbleDepth.connect(exhaust.detune); wobbleDepth.connect(exhaust2.detune);
    // Intake roar
    const intakeSrc = loopNoise(ctx, noise);
    const intakeBand = ctx.createBiquadFilter(); intakeBand.type = "bandpass"; intakeBand.Q.value = 1.2;
    const intakeGain = ctx.createGain(); intakeGain.gain.value = 0;
    intakeSrc.connect(intakeBand); intakeBand.connect(intakeGain); intakeGain.connect(master);
    // Gearbox whine
    const whine = ctx.createOscillator(); whine.type = "sine";
    const whineGain = ctx.createGain(); whineGain.gain.value = 0;
    whine.connect(whineGain); whineGain.connect(master);
    [exhaust, exhaust2, pulse, wobble, whine].forEach((o) => o.start());
    const osc1 = exhaust; const osc2 = exhaust2; const osc3 = pulse;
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
    const rivalOsc = ctx.createOscillator(); rivalOsc.setPeriodicWave(exhaustWave);
    const rivalTone = ctx.createBiquadFilter(); rivalTone.type = "lowpass"; rivalTone.frequency.value = 650;
    const rivalGain = ctx.createGain(); rivalGain.gain.value = 0;
    const rivalPan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    rivalOsc.connect(rivalTone); rivalTone.connect(rivalGain);
    if (rivalPan) { rivalGain.connect(rivalPan); rivalPan.connect(master); } else rivalGain.connect(master);
    rivalOsc.start();

    nodes = { master, engineGain, tone, osc1, osc2, osc3, gritGain, intakeGain, intakeBand, whine, whineGain, turbo, turboGain, squealGain, squealBand, windGain, windLow, rumbleGain, rivalOsc, rivalGain, rivalPan, noise };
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
      const firing = (rpm / 60) * 3; // a V6 fires 3 times per revolution
      set(n.osc1.frequency, firing / 2, 0.02); // the exhaust wave's fundamental is half the firing rate
      set(n.osc2.frequency, firing / 4, 0.02);
      set(n.osc3.frequency, firing, 0.02); // pulses that gate the combustion grit
      const on = shiftCut > 0 ? 0 : s.throttle;
      // Open throttle: bright and loud. Off throttle: darker, quieter, a burble.
      set(n.tone.frequency, 900 + on * 3800 + rpm * 0.15, 0.04);
      const load = shiftCut > 0 ? 0.1 : 0.2 + on * 0.5;
      set(n.engineGain.gain, load, shiftCut > 0 ? 0.004 : 0.03);
      set(n.gritGain.gain, 0.025 + on * 0.14, 0.05);
      set(n.intakeGain.gain, on * 0.05 * Math.min(1, rpm / 9000), 0.06);
      set(n.intakeBand.frequency, 500 + rpm * 0.09, 0.05);
      set(n.whine.frequency, rpm * 0.42, 0.03);
      set(n.whineGain.gain, Math.min(1, s.speed / 80) * 0.006, 0.1);
      // Lifting off at high revs: the odd pop from the exhaust
      if (s.running && s.throttle < 0.1 && lastThrottle > 0.6 && rpm > 9000) pops = 4 + Math.floor(Math.random() * 4);
      lastThrottle = s.throttle;
      if (pops > 0 && Math.random() < 0.35) { pops -= 1; this.pop(); }
      set(n.turbo.frequency, 2200 + rpm * 0.35, 0.1);
      set(n.turboGain.gain, s.throttle * 0.008 * Math.min(1, rpm / 11000), 0.15);
      set(n.squealGain.gain, s.slip > 0.15 && s.speed > 6 ? Math.min(0.22, s.slip * 0.3) : 0, 0.05);
      set(n.squealBand.frequency, 1300 + s.slip * 700, 0.1);
      const v = Math.min(1, s.speed / 90);
      set(n.windGain.gain, v * v * 0.28, 0.2);
      set(n.windLow.frequency, 300 + v * 1500, 0.2);
      const rough = s.surface === "grass" ? 0.6 : s.surface === "kerb" ? 0.45 : 0;
      set(n.rumbleGain.gain, s.speed > 3 ? rough * Math.min(1, s.speed / 30) : 0, 0.03);
      if (s.rival) {
        const near = Math.max(0, 1 - s.rival.dist / 60);
        set(n.rivalGain.gain, near * near * 0.08, 0.12);
        set(n.rivalOsc.frequency, ((8800 + s.rival.speed * 38) / 60) * 1.5, 0.15);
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
    /** A short crackle from the exhaust on the overrun. */
    pop() {
      if (!ctx || muted) return;
      const src = ctx.createBufferSource(); src.buffer = nodes.noise;
      const band = ctx.createBiquadFilter(); band.type = "bandpass"; band.frequency.value = 600 + Math.random() * 900; band.Q.value = 1.5;
      const g = ctx.createGain(); const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.07);
      src.connect(band); band.connect(g); g.connect(nodes.master);
      src.start(t, Math.random()); src.stop(t + 0.09);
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
      [nodes.engineGain, nodes.gritGain, nodes.intakeGain, nodes.whineGain, nodes.turboGain, nodes.squealGain, nodes.windGain, nodes.rumbleGain, nodes.rivalGain].forEach((p) => set(p.gain, 0, 0.1));
    },
    close() { if (ctx) ctx.close(); ctx = null; },
  };
}
