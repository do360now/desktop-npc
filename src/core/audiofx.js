// The Web Audio layer (S14): the robot-character effect on neural and API voices, a mouth
// and lens driven by the real loudness, and small synthesised sound effects.
// The pure parts (parameters, mouth hysteresis, glow steps, effect recipes, when an effect
// may play) are tested in Node; the graph builders need a browser AudioContext and are
// checked by ear. Loads with require() and with a <script> tag.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcAudioFx = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const amount01 = (a) => (Number.isFinite(Number(a)) ? clamp(Number(a), 0, 1) : 0);

  // The robot character, 0 (plain voice) to 1. Every part grows a little with the amount;
  // at 0 the wet path is silent and the voice passes through untouched.
  // Tuned values are recorded in the S14 handoff.
  const BAND = Object.freeze({ low: 300, high: 3400 }); // a small-speaker colour
  function robotParams(amount) {
    const a = amount01(amount);
    return {
      dry: 1 - 0.75 * a,          // keep the words clear
      wet: 1.3 * a,               // the band-pass loses energy; make it up
      ring: 0.2 + 0.45 * a,       // share of the wet signal that is ring-modulated: lightly
      ringHz: 30 + 30 * a,        // 30-60 Hz
      delayMs: 15 + 15 * a,       // slap-back 15-30 ms
      feedback: 0.08 + 0.22 * a,  // low, so it never rings on
      slap: 0.25 + 0.35 * a,      // how much of the slap-back is heard
      low: BAND.low,
      high: BAND.high,
    };
  }

  // RMS of a block of samples (Float32Array from getFloatTimeDomainData), 0..1.
  function rms(samples) {
    if (!samples || !samples.length) return 0;
    let sum = 0;
    for (let i = 0; i < samples.length; i++) sum += samples[i] * samples[i];
    return Math.sqrt(sum / samples.length);
  }

  // Loudness -> mouth open/closed with hysteresis, so it doesn't flicker on a level
  // hovering at the threshold, and a short minimum open time so syllables read.
  const MOUTH = Object.freeze({ open: 0.035, close: 0.018, hold: 0.07 });
  function createMouth(opts = {}) {
    const o = { ...MOUTH, ...opts };
    let open = false;
    let openedAt = -Infinity;
    return {
      // level: RMS 0..1; t: seconds. Returns true while the mouth is open.
      update(level, t) {
        if (!open && level >= o.open) { open = true; openedAt = t; }
        else if (open && level < o.close && t - openedAt >= o.hold) open = false;
        return open;
      },
      reset() { open = false; openedAt = -Infinity; },
      get open() { return open; },
    };
  }

  // Loudness -> lens glow 0..1 in a few steps (the sprite redraws only when the pose changes).
  const GLOW_STEPS = 4;
  const GLOW_FULL = 0.16; // RMS at which the glow is full
  function glowFor(level, steps = GLOW_STEPS) {
    const g = clamp((level - MOUTH.close) / (GLOW_FULL - MOUTH.close), 0, 1);
    return Math.round(g * (steps - 1)) / (steps - 1);
  }

  // A level follower: rises at once, falls smoothly (release in seconds).
  function follow(prev, level, dt, release = 0.12) {
    if (level >= prev) return level;
    return prev + (level - prev) * clamp(dt / release, 0, 1);
  }

  // Sound effects: notes of [startHz, endHz, seconds, wave]; a note with startHz 0 is a rest.
  const EFFECTS = Object.freeze({
    arrive: [[520, 780, 0.07, 'square'], [0, 0, 0.03], [780, 1180, 0.09, 'square']],
    wave: [[880, 1320, 0.06, 'triangle'], [1320, 990, 0.08, 'triangle']],
    jump: [[300, 900, 0.12, 'square']],
    blip: [[1250, 1250, 0.045, 'sine']],
    offline: [[220, 150, 0.35, 'triangle']],
    listen: [[660, 990, 0.06, 'sine'], [0, 0, 0.02], [990, 990, 0.05, 'sine']], // S15: the microphone just opened
  });
  const effectLength = (name) => (EFFECTS[name] || []).reduce((s, n) => s + n[2], 0);

  // Effects play only when switched on, never while the user may be talking (the
  // microphone is listening) and never on top of each other too often. A cue (S15: the
  // push-to-talk "I'm listening" chirp) is the one effect meant for an open microphone.
  const MIN_GAP = 0.25; // seconds between two effects
  function effectAllowed({ enabled, listening, userSpeaking, now, lastAt, cue = false }) {
    if (!enabled || userSpeaking || (listening && !cue)) return false;
    return !(Number.isFinite(lastAt) && now - lastAt < MIN_GAP);
  }

  // ---------- browser only ----------

  // The voice chain:
  //   input → dry ─────────────────────────────────────┐
  //         → band-pass → (ring-mod + plain) → slap-back → wet ┴→ mix → analyser → volume → out
  // Sources connect to chain.input. level() is the loudness before the volume, so the
  // mouth moves the same at any volume.
  function createVoiceChain(ctx, out) {
    const node = (gain) => { const g = ctx.createGain(); g.gain.value = gain; return g; };
    const input = node(1), dry = node(1), wet = node(0), mix = node(1), volume = node(1);
    const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.Q.value = 0.7;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
    const ringGain = node(0); // gain 0 + an oscillator on the gain = signal × sine
    const ringOut = node(0), plainOut = node(1);
    const osc = ctx.createOscillator(); osc.type = 'sine';
    osc.connect(ringGain.gain);
    osc.start();
    const wetSum = node(1);
    const delay = ctx.createDelay(0.1), fb = node(0), slap = node(0);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0;

    input.connect(dry); dry.connect(mix);
    input.connect(hp); hp.connect(lp);
    lp.connect(ringGain); ringGain.connect(ringOut); ringOut.connect(wetSum);
    lp.connect(plainOut); plainOut.connect(wetSum);
    wetSum.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(slap); slap.connect(wet);
    wetSum.connect(wet);
    wet.connect(mix);
    mix.connect(analyser); analyser.connect(volume); volume.connect(out || ctx.destination);

    const buf = new Float32Array(analyser.fftSize);
    let robot = -1;
    return {
      input,
      setRobot(amount) {
        const a = amount01(amount);
        if (a === robot) return;
        robot = a;
        const p = robotParams(a);
        const t = ctx.currentTime;
        const set = (param, v) => param.setTargetAtTime(v, t, 0.02);
        set(dry.gain, p.dry); set(wet.gain, p.wet);
        set(ringOut.gain, p.ring); set(plainOut.gain, 1 - p.ring);
        set(osc.frequency, p.ringHz);
        set(hp.frequency, p.low); set(lp.frequency, p.high);
        set(delay.delayTime, p.delayMs / 1000); set(fb.gain, p.feedback); set(slap.gain, p.slap);
      },
      setVolume(v) { volume.gain.setTargetAtTime(clamp(Number(v) || 0, 0, 1), ctx.currentTime, 0.02); },
      level() { analyser.getFloatTimeDomainData(buf); return rms(buf); },
    };
  }

  // Play one effect at volume (0..1) into out. Returns its length in seconds.
  function playEffect(ctx, out, name, volume) {
    const notes = EFFECTS[name];
    if (!notes) return 0;
    let t = ctx.currentTime + 0.01;
    const peak = 0.25 * clamp(Number(volume) || 0, 0, 1); // effects stay quiet
    for (const [f0, f1, dur, wave] of notes) {
      if (f0 > 0 && peak > 0) {
        const osc = ctx.createOscillator();
        osc.type = wave || 'sine';
        osc.frequency.setValueAtTime(f0, t);
        osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
        const env = ctx.createGain();
        env.gain.setValueAtTime(0.0001, t);
        env.gain.exponentialRampToValueAtTime(peak, t + Math.min(0.01, dur / 4));
        env.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(env); env.connect(out || ctx.destination);
        osc.start(t); osc.stop(t + dur + 0.02);
      }
      t += dur;
    }
    return t - ctx.currentTime;
  }

  return {
    BAND, MOUTH, GLOW_STEPS, GLOW_FULL, EFFECTS, MIN_GAP,
    robotParams, rms, createMouth, glowFor, follow, effectLength, effectAllowed,
    createVoiceChain, playEffect,
  };
});
