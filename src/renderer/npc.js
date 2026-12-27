/* global NpcSprite, NpcPixels, NpcTurns, NpcSpeech, NpcBreaker, NpcFrames, NpcCommands, NpcStatus, NpcAudioFx, NpcChips, NpcCourier, NpcDesk, NpcScreen, NpcPoint, NpcClick, NpcContacts, NpcEmail, NpcDrafts, NpcQuiet */
// Ai-01's body: movement, depth, jumping, animation, speech, senses and controls.
// What it does with the body is decided by the model (see brain.js); this file only
// carries those decisions out. Depth z runs 0 (front, full size) to 1 (far
// inside the monitor); beyond 1 it fades out, which is how it arrives and leaves.
const S = NpcSprite;
const api = window.npc;
const turns = NpcTurns.create();
const breaker = NpcBreaker.create(); // how long to wait before asking a failing brain again
const frames = NpcFrames.create(); // does a camera picture go with this event?

const $ = (id) => document.getElementById(id);
const npcEl = $('npc'), canvas = $('sprite'), shadowEl = $('shadow'), talkEl = $('talk');
const bubbleEl = $('bubble'), askEl = $('ask'), inputEl = $('ask-input'), hintEl = $('hint');
const askNoteEl = $('ask-note'), statusEl = $('status'), chipsEl = $('chips'), noteEl = $('note'), markEl = $('mark');
const codeEl = $('code'); // code under the speech (cmc, 2026-12-16)
let codeSpeech = -1; // the speech the code belongs to
const cardEl = $('card'), cardEditEl = $('card-edit'), cardInputEl = $('card-edit-input'), cardSendEl = $('card-send'), cardStateEl = $('card-state');
const ctx = canvas.getContext('2d');

// Full size: about 1/8 of the monitor height. Sizes are worked out in device pixels
// (S16b), so at full size each art pixel is a whole number of them at every Windows scale.
// CHAR (CSS px) is the full-size height used for movement and physics.
// S20b: the pose is drawn into `art` (one pixel per art pixel), blown up onto the visible
// canvas by a whole number of device pixels per art pixel without smoothing, then shown at
// the exact size for its depth: crisp at full size, and no size jumps on the way in or out.
const P = NpcPixels;
let dpr = 1, PX_DEV = 2, CHAR = 0, GRAVITY = 0, JUMP_V = 0;
const art = document.createElement('canvas');
art.width = S.W;
art.height = S.H;
const artCtx = art.getContext('2d');
function measure() {
  dpr = window.devicePixelRatio || 1;
  PX_DEV = P.basePx(window.screen.height * dpr, S.CHAR_H);
  CHAR = (S.CHAR_H * PX_DEV) / dpr;
  GRAVITY = 7 * CHAR;
  JUMP_V = 3.55 * CHAR;
  drawnPx = 0; // resize the canvas on the next render
}
let drawnPx = 0; // device pixels per art pixel the visible canvas is drawn at now
measure(); // again from render() when devicePixelRatio changes (Windows scale, another monitor)
window.addEventListener('resize', () => { st.markUntil = 0; measure(); }); // the overlay moved to another screen (S19)

const FAR = 1.3; // depth at which Ai-01 has fully vanished

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const rand = (lo, hi) => lo + Math.random() * (hi - lo);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const st = {
  mode: 'hidden', // hidden | entering | active | leaving
  quiet: false, // S27: quiet mode, from main: seated, nothing started by itself, no sound
  x: window.innerWidth / 2, z: FAR, air: 0, vy: 0,
  dir: 'front', walking: false, walkPhase: 0, idleFor: 0,
  target: null, // { x, z, done }
  controlled: false, typing: false, held: false,
  alive: true, voice: true, camera: false, debugSpeech: false,
  nextTick: 5, lastThought: 0, // seconds until the next tick; Infinity while the breaker suspends ticks
  nextWander: 0, // while the brain is failing: seconds until the next stroll of its own
  markUntil: 0, // S31: the mark is up, and the body stays turned to it
  waveUntil: 0, spinUntil: 0, blinkAt: 2, mouthUntil: 0,
  hintUntil: 0, askNoteUntil: 0, noteUntil: 0, // noteUntil: a harness line under the bubble (S18)
  listen: false, looking: false, // the microphone is running; /look has the camera open
  statusUntil: 0, retryUntil: 0, // the hover status line; "trying again" after a click
  plan: 0, // bumped to cancel whatever sequence of actions is running
  greeted: false, mac: false,
  presence: 'here', // here | slow | away (from main; see src/core/presence.js)
  resting: false, // sitting down while nobody's there (S16)
  mood: 'neutral', moodUntil: 0, joltUntil: 0, // the brain's mood, kept MOOD_HOLD seconds (S16)
  look: 0, lookAt: 0, pointer: null, // cursor glance: -1 | 0 | 1, last change, { x, y, at }
  sway: 0, dragVx: 0, dropBounce: false, // dangling from the cursor, and the bounce on landing
  spokeAt: -Infinity, // last moment its voice or an effect was playing (S14)
  prop: null, // what it holds in its claw: null | 'clock' | 'envelope' (S18)
  reminder: null, // the reminder on show: { id, satDown }, while its chips are up (S18)
  hub: null, // the hub notice on show: { room, shown }, while Ai-01 holds the envelope (S22)
};
const MOOD_HOLD = 20; // seconds a mood shows before easing back to neutral
const GLANCE_EVERY = 0.3; // seconds between glance changes
const SELF_TAIL = 0.8; // seconds after it stops talking that the microphone still ignores
const keys = new Set();
let now = 0;

const scaleAt = (z) => (z <= 1 ? 1 - 0.65 * z : Math.max(0.12, 0.35 - (z - 1) * 0.6));
const groundAt = (z) => window.innerHeight - Math.min(z, FAR) * 0.3 * window.innerHeight;

// ---------- movement ----------
function moveTo(x, z) {
  if (st.target) st.target.done();
  return new Promise((done) => { st.target = { x, z, done }; });
}

function stopMoving() {
  if (st.target) { st.target.done(); st.target = null; }
}

function jump() {
  if (st.air === 0 && !st.held) { st.vy = JUMP_V; sfx('jump'); }
}

function landed() {
  return new Promise((resolve) => {
    const check = () => (st.air === 0 && st.vy === 0 ? resolve() : requestAnimationFrame(check));
    requestAnimationFrame(check);
  });
}

function update(dt) {
  if (st.mode === 'hidden') return;
  const scale = scaleAt(st.z);
  const speedX = 1.75 * CHAR * scale; // in body heights, so the stride matches the art (look #7710)
  const speedZ = 0.5;
  let dx = 0, dz = 0, dir = null;

  if (st.controlled && !st.typing && st.mode === 'active') {
    const kx = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    const kz = (keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0);
    dx = kx * speedX * dt;
    dz = kz * speedZ * dt;
    if (kx) dir = kx > 0 ? 'right' : 'left';
    else if (kz) dir = kz > 0 ? 'back' : 'front';
  } else if (st.target && !st.held) {
    const rx = st.target.x - st.x, rz = st.target.z - st.z;
    dx = clamp(rx, -speedX * dt, speedX * dt);
    dz = clamp(rz, -speedZ * dt, speedZ * dt);
    // face along whichever leg of the trip takes longer
    if (Math.abs(rz) / speedZ > Math.abs(rx) / speedX) dir = rz > 0 ? 'back' : 'front';
    else if (rx) dir = rx > 0 ? 'right' : 'left';
    if (Math.abs(rx) < 0.5 && Math.abs(rz) < 0.002) {
      const { done } = st.target;
      st.target = null;
      dx = rx; dz = rz;
      done();
    }
  }

  st.x = clamp(st.x + dx, CHAR * 0.4, window.innerWidth - CHAR * 0.4);
  st.z = st.mode === 'active' ? clamp(st.z + dz, 0, 1) : clamp(st.z + dz, 0, FAR);
  st.walking = Boolean(dir) && (dx !== 0 || dz !== 0);
  if (st.walking) {
    st.dir = dir;
    st.walkPhase = (st.walkPhase + dt * 2.2) % 1;
    st.idleFor = 0;
  } else {
    st.idleFor += dt;
    if (st.idleFor > 1.2 && now > st.spinUntil && now > st.markUntil) st.dir = 'front';
  }

  if (!st.held && (st.air > 0 || st.vy !== 0)) {
    st.vy -= GRAVITY * dt;
    st.air += st.vy * dt;
    if (st.air <= 0) {
      st.air = 0; st.vy = 0;
      if (st.dropBounce) { st.dropBounce = false; st.vy = 0.3 * JUMP_V; st.air = 0.01; } // a little bounce after a drop
    }
  }

  if (st.mode === 'entering' && !st.target) {
    st.mode = 'active';
    // a failing brain keeps its backoff (or stays suspended); otherwise a first thought soon
    st.nextTick = breaker.state().ok ? rand(8, 14) : Math.max(st.nextTick, rand(8, 14));
    st.lastThought = now;
    if (!st.greeted) {
      st.greeted = true;
      say(`Ai-01 online. Click me to take the controls, or press ${st.mac ? 'Control+Option+T' : 'Ctrl+Alt+T'} to talk to me.`);
    }
  } else if (st.mode === 'leaving' && !st.target) {
    st.mode = 'hidden';
    hideBubble();
    closeCard('Not sent (I went away)'); // E4: hiding drops the draft; main drops it too
    if (audioCtx && audioCtx.state === 'running') audioCtx.suspend(); // let the output device sleep while Ai-01 is away
    if (stepping) { stepping = false; api.steppedOut(); } else api.gone();
  }

  // Its own life: when a tick comes due, ask the model what it does next. While
  // the brain is failing it ambles about on its own, and the breaker decides when
  // to ask the brain again (never, for a bad key or model, until Retry).
  // Nobody there (away), or quiet mode (S27): no ticks and no strolls. Idle a while (slow): ticks 3x slower.
  if (st.mode === 'active' && st.alive && st.presence !== 'away' && !st.quiet && !st.controlled && !st.typing && !turns.busy() && !st.target && !st.held) {
    st.nextTick -= st.presence === 'slow' ? dt / 3 : dt;
    if (!breaker.state().ok) {
      st.nextWander -= dt;
      if (st.nextWander <= 0) {
        st.nextWander = rand(5, 12);
        const roll = Math.random();
        if (roll < 0.15) jump();
        else if (roll < 0.25) { st.waveUntil = now + 1.4; sfx('wave'); }
        else moveTo(rand(0.08, 0.92) * window.innerWidth, Math.random() < 0.6 ? rand(0, 0.25) : rand(0.25, 0.9));
      }
    }
    if (st.nextTick <= 0) {
      st.nextTick = rand(5, 12); // until the answer sets the real time
      const start = turns.tick({ kind: 'tick', text: String(Math.round(now - st.lastThought)) });
      timing.tick(start);
      if (start) ask(start);
    }
  }
}

// ---------- drawing ----------
// What the body shows (S10): the scope light while the microphone or a camera is live,
// the lens colour for brain health, a scan line while a user turn is out to the model.
// t is quantised to Sprite.STEPS so the sprite redraws a few times a second, not every frame.
const cameraLive = () => Boolean(cameraStream) || st.looking;
function thinking() {
  const turn = turns.inflight;
  return Boolean(turn) && turn.kind !== 'tick' && turn.kind !== 'back' && turn.kind !== 'hub';
}
// Something the user asked is out to the model, or waits to go.
function userTurnOpen() {
  return thinking() || Boolean(turns.pending);
}
function bodyStatus() {
  const sensing = st.listen || cameraLive();
  const busy = thinking();
  return {
    sensing,
    health: NpcStatus.health(breaker.state()),
    thinking: busy,
    t: sensing || busy ? Math.floor(now / 0.3) % S.STEPS : 0,
  };
}

// The brain's mood (S16): shown for MOOD_HOLD seconds or until the next reply.
function setMood(mood) {
  const m = NpcSprite.MOODS.includes(mood) ? mood : 'neutral';
  if (m === 'surprised' && st.mood !== 'surprised') st.joltUntil = now + 0.25;
  st.mood = m;
  st.moodUntil = m === 'neutral' ? 0 : now + MOOD_HOLD;
}

// Cursor glance (S16): no model call. The overlay gets mouse moves even while it
// lets clicks through, so when the pointer is near and Ai-01 is idle, the lens looks at it.
function glance() {
  if (now - st.lookAt < GLANCE_EVERY) return;
  let look = 0;
  const p = st.pointer;
  const idle = st.mode === 'active' && !st.walking && !st.held && !st.resting && st.air === 0 && now >= st.spinUntil;
  if (idle && p && now - p.at < 6) {
    const scale = scaleAt(st.z);
    const dx = p.x - st.x;
    const dy = p.y - (groundAt(st.z) - CHAR * scale * 0.85); // from the head
    const reach = 2 * CHAR * 0.62 * scale + CHAR * 0.3 * scale; // about two body-widths
    if (Math.hypot(dx, dy) < reach && Math.abs(dx) > CHAR * 0.12 * scale) look = dx > 0 ? 1 : -1;
  }
  if (look !== st.look) { st.look = look; st.lookAt = now; }
}

let lastPose = '';
function render() {
  if ((window.devicePixelRatio || 1) !== dpr) measure();
  const visible = st.mode !== 'hidden';
  const scale = scaleAt(st.z);
  const ground = groundAt(st.z);
  const opacity = !visible ? 0 : st.z > 1 ? clamp(1 - (st.z - 1) / (FAR - 1), 0, 1) : 1;

  if (now > st.blinkAt + 0.12) st.blinkAt = now + rand(2, 5);
  let dir = st.dir;
  if (now < st.spinUntil) dir = ['front', 'right', 'back', 'left'][Math.floor(now * 10) % 4];
  const waving = now < st.waveUntil;
  const voiced = audioMouth(); // a neural or API voice: mouth and lens follow its loudness
  if (st.mood !== 'neutral' && now >= st.moodUntil) { st.mood = 'neutral'; st.blinkAt = now; } // ease back with a blink
  if (st.held && st.pointer && now - st.pointer.at > 0.15) { st.sway = 0; st.dragVx = 0; } // held still: hang straight
  const seated = st.resting && !st.held && !st.walking && st.air === 0;
  glance();
  const pose = {
    dir,
    walking: st.walking && st.air === 0,
    jumping: st.air > 0 && !st.held,
    waving,
    frame: st.walking ? Math.floor(st.walkPhase * 4) : waving ? Math.floor(now * 6) % 2 : 0,
    blink: now >= st.blinkAt,
    mouth: voiced ? voiced.mouth : now < st.mouthUntil && Math.floor(now * 9) % 2 === 0,
    ...(voiced ? { lensGlow: voiced.lensGlow } : {}),
    breathe: !st.walking && Math.floor(now / (seated || st.mood === 'sleepy' ? 1.6 : 0.7)) % 2 === 1,
    status: bodyStatus(),
    mood: st.held ? 'surprised' : seated ? 'neutral' : st.mood,
    look: st.look,
    jolt: now < st.joltUntil,
    dim: seated,
    held: st.held,
    sway: st.held ? st.sway : 0,
    seated,
    prop: st.prop,
  };
  const key = JSON.stringify(pose);
  const k = P.drawPx(scale, PX_DEV); // whole device pixels per art pixel on the visible canvas
  if (key !== lastPose || k !== drawnPx) {
    if (key !== lastPose) artCtx.putImageData(new ImageData(S.draw(pose), S.W, S.H), 0, 0);
    lastPose = key;
    if (k !== drawnPx) { drawnPx = k; canvas.width = S.W * k; canvas.height = S.H * k; }
    ctx.imageSmoothingEnabled = false; // resizing the canvas resets it
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(art, 0, 0, canvas.width, canvas.height);
  }

  npcEl.style.opacity = opacity;
  // Shown size: exact for the depth. While it walks in or out the browser shrinks the
  // canvas a little (smoothly); at full size k = PX_DEV and nothing is resampled.
  // Position on the device-pixel grid.
  const px = scale * PX_DEV;
  const drawnW = (S.W * px) / dpr, drawnH = (S.H * px) / dpr;
  canvas.style.width = `${drawnW}px`;
  canvas.style.height = `${drawnH}px`;
  const left = P.snap(st.x - drawnW / 2, dpr);
  const topY = P.snap(ground - st.air * scale, dpr) - drawnH;
  npcEl.style.transform = `translate(${left}px, ${topY}px)`;
  npcEl.style.filter = `brightness(${1 - 0.28 * Math.min(st.z, 1)}) saturate(${1 - 0.3 * Math.min(st.z, 1)})`;

  const squash = clamp(1 - st.air / (2.5 * CHAR), 0.35, 1);
  const sw = CHAR * 0.62 * scale * squash;
  shadowEl.style.width = `${sw}px`;
  shadowEl.style.height = `${sw * 0.22}px`;
  shadowEl.style.opacity = opacity * squash;
  shadowEl.style.transform = `translate(${st.x - sw / 2}px, ${ground - sw * 0.14}px)`;

  const top = ground - st.air * scale - (S.CHAR_H * px) / dpr - 12; // above the drawn head
  const w = talkEl.offsetWidth, h = talkEl.offsetHeight;
  const talkLeft = clamp(st.x - w / 2, 8, Math.max(8, window.innerWidth - w - 8));
  talkEl.style.transform = `translate(${talkLeft}px, ${Math.max(8, top - h)}px)`;
  if (card) placeCard(ground, top);
  syncChips();
  hintEl.hidden = now > st.hintUntil;
  askNoteEl.hidden = now > st.askNoteUntil;
  noteEl.hidden = now > st.noteUntil;
  if (!markEl.hidden && (now > st.markUntil || st.mode !== 'active')) markEl.hidden = true;
  statusEl.hidden = now > st.statusUntil;
  if (!statusEl.hidden) {
    const line = NpcStatus.describe({ listen: st.listen, camera: cameraLive(), thinking: thinking(),
      health: NpcStatus.health(breaker.state()), code: breaker.state().code, retrying: now < st.retryUntil });
    if (statusEl.textContent !== line) statusEl.textContent = line;
  }
  talkEl.style.opacity = visible ? 1 : 0;
}

let last = performance.now();
function tick(t) {
  const dt = Math.min(0.05, (t - last) / 1000);
  last = t;
  now = t / 1000;
  if (isSpeaking() || now < sfxUntil) st.spokeAt = now; // for the microphone's tail (heard)
  update(dt);
  render();
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);

// ---------- speech ----------
let speech = 0;
let speechDone = Promise.resolve();
let unsaid = -1; // the bubble (its speech number) whose words are still to come, see quiet() (S47)

// Speech debug log: localStorage.ai01DebugSpeech = '1', or AI01_DEBUG_SPEECH=1 (via prefs).
function slog(what, extra = {}) {
  if (!st.debugSpeech && localStorage.getItem('ai01DebugSpeech') !== '1') return;
  console.log('[speech]', JSON.stringify({ t: Math.round(performance.now()), what, ...extra }));
}

// The one helper for "is the voice busy": speaking, queued, or a neural voice (S13)
// making or playing its sentences.
let speakCtl = null; // AbortController of the reply being spoken by any engine
let playing = null;  // the AudioBufferSourceNode of a Kokoro / speech-API sentence
const isSpeaking = () => window.speechSynthesis.speaking || window.speechSynthesis.pending || Boolean(speakCtl) || Boolean(playing);

// One AudioContext for the page. A sleeping output device (USB and Bluetooth
// especially) eats the first word(s) of whatever plays next, and on cmc's machine
// it dozes after a few seconds. A 200 ms silent buffer is not enough to wake it
// (the wake itself eats the buffer), so instead a zero-gain loop keeps the device
// awake while Ai-01 is on screen; the device may sleep again once it is hidden.
// Power cost: the output device stays on while Ai-01 is visible.
// S14: the same context carries the voice chain (robot character, loudness for the
// mouth, volume) that Kokoro and speech-API sentences play through, and the effects.
let audioCtx = null;
let keepAwake = null; // { source, gain } once the loop runs
let voiceChain = null; // NpcAudioFx.createVoiceChain
let sfxOut = null; // effects bypass the chain: no robot, no mouth
async function wakeAudio() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.onstatechange = () => slog('ctxstate', { state: audioCtx.state, t2: Math.round(audioCtx.currentTime * 1000) });
    voiceChain = NpcAudioFx.createVoiceChain(audioCtx, audioCtx.destination);
    sfxOut = audioCtx.createGain();
    sfxOut.connect(audioCtx.destination);
  }
  if (audioCtx.state === 'suspended') await audioCtx.resume();
  if (!keepAwake) {
    const gain = audioCtx.createGain();
    gain.gain.value = 0; // silence: only the device staying awake
    const source = audioCtx.createBufferSource();
    source.buffer = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate); // 1 s of silence
    source.loop = true;
    source.connect(gain);
    gain.connect(audioCtx.destination);
    source.start();
    keepAwake = { source, gain };
    slog('keepawake', { state: audioCtx.state });
  }
}

// getVoices() can come back empty until voiceschanged fires; wait for it (at most 1 s).
let voicesReadyP = null;
function voicesReady() {
  if (!voicesReadyP) {
    voicesReadyP = new Promise((resolve) => {
      if (window.speechSynthesis.getVoices().length > 0) return resolve();
      const timeout = setTimeout(resolve, 1000);
      window.speechSynthesis.addEventListener('voiceschanged', () => { clearTimeout(timeout); resolve(); }, { once: true });
    });
  }
  return voicesReadyP;
}

// The voice from Voice settings (S12), or the automatic pick: see src/core/voices.js.
const pickVoice = () => NpcVoices.pickVoice(window.speechSynthesis.getVoices(), st.voiceCfg, st.systemLang || navigator.language);

// The system voice (installed voices, browser speech): resolves when the sentence ends,
// fails or is cancelled.
function speakSystem(text, cfg0, signal, hooks = {}) {
  return new Promise(async (resolve) => {
    await voicesReady();
    if ((hooks.isCurrent && !hooks.isCurrent()) || (signal && signal.aborted)) return resolve(); // replaced while waiting: never start late
    const synth = window.speechSynthesis;
    const utterance = new SpeechSynthesisUtterance(text);
    const voice = pickVoice();
    if (voice) utterance.voice = voice;
    const cfg = NpcVoices.normalize(cfg0);
    utterance.rate = cfg.rate;
    utterance.pitch = cfg.pitch;
    utterance.volume = cfg.volume;
    const called = performance.now();
    const head = /@|, at, /.test(text) ? '(an address)' : text.slice(0, 24); // E1: a contact echo's spell-out stays out of the log
    const done = () => { if (signal) signal.removeEventListener('abort', done); resolve(); };
    if (signal) signal.addEventListener('abort', done, { once: true });
    utterance.onstart = () => { slog('onstart', { head, latency: Math.round(performance.now() - called) }); if (hooks.onstart) hooks.onstart(); };
    utterance.onend = () => { slog('onend', { head }); done(); };
    utterance.onerror = (e) => { slog('onerror', { head, error: e.error }); done(); };
    slog('speak', { head, voices: synth.getVoices().length, voice: voice ? voice.name : null, audio: audioCtx ? `${audioCtx.state}@${Math.round(audioCtx.currentTime * 1000)}` : 'none' });
    synth.speak(utterance);
  });
}

// Kokoro and the speech API make audio in the main process (S13); it comes back here.
let voiceReq = 0;
const remoteEngine = {
  synth: async (text, cfg, signal) => {
    const id = `v${++voiceReq}`;
    const onAbort = () => window.npc.voiceCancel(id);
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      const r = await window.npc.voiceSynth(text, id);
      if (r.ok) return r.audio;
      throw new Error(r.aborted ? 'aborted' : r.error);
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  },
};

// Play one sentence of audio ({ pcm, sampleRate } or encoded { bytes }) with Web Audio.
async function playAudio(audio, signal, hooks = {}) {
  await wakeAudio();
  if (signal.aborted) return;
  let buffer;
  if (audio.pcm) {
    buffer = audioCtx.createBuffer(1, Math.max(1, audio.pcm.length), audio.sampleRate);
    buffer.copyToChannel(audio.pcm, 0);
  } else {
    const b = audio.bytes;
    buffer = await audioCtx.decodeAudioData(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
  }
  if (signal.aborted) return; // replaced while decoding: never plays late
  await new Promise((resolve) => {
    const source = audioCtx.createBufferSource();
    source.buffer = buffer;
    const cfg = NpcVoices.normalize(st.voiceCfg);
    voiceChain.setRobot(cfg.robot);
    voiceChain.setVolume(cfg.volume);
    source.connect(voiceChain.input);
    const stop = () => { try { source.stop(); } catch { /* not started */ } };
    source.onended = () => {
      signal.removeEventListener('abort', stop);
      if (playing === source) playing = null;
      resolve();
    };
    signal.addEventListener('abort', stop, { once: true });
    playing = source;
    source.start();
    slog('play', { seconds: Math.round(buffer.duration * 10) / 10 });
    if (hooks.onstart) hooks.onstart();
  });
}

// One speak() for every engine, with fallback to the system voice: src/core/engines.js.
const voiceEngines = NpcEngines.create({
  engines: { system: { speak: speakSystem }, kokoro: remoteEngine, 'speech-api': remoteEngine },
  play: playAudio,
  log: slog,
  onError: (engine) => (engine === 'speech-api'
    ? "My voice service isn't answering, so I'll use my own voice."
    : "My new voice isn't working, so I'll use my old one."),
});

function stopVoice() {
  window.speechSynthesis.cancel();
  if (speakCtl) { speakCtl.abort(); speakCtl = null; }
  if (playing) { try { playing.stop(); } catch { /* ended */ } playing = null; }
}

// The mouth and lens with a neural or API voice (S14): open with hysteresis on the real
// loudness, the lens glowing in a few steps. null while the system voice speaks (it can't
// be measured) or nothing does: the bubble's typing drives the mouth then.
const mouth = NpcAudioFx.createMouth();
let voiceLevel = 0, levelAt = 0;
function audioMouth() {
  const viaGraph = voiceChain && speakCtl && !window.speechSynthesis.speaking && NpcVoices.normalize(st.voiceCfg).engine !== 'system';
  if (!viaGraph) { mouth.reset(); voiceLevel = 0; return null; }
  const raw = playing ? voiceChain.level() : 0;
  voiceLevel = NpcAudioFx.follow(voiceLevel, raw, now - levelAt);
  levelAt = now;
  const open = mouth.update(raw, now);
  return { mouth: open, lensGlow: open ? Math.max(1 / 3, NpcAudioFx.glowFor(voiceLevel)) : 0 };
}

// Sound effects (S14): tray > Sound effects, off by default, at their own low volume.
// Never while the microphone is listening, so they can't be mistaken for the user.
let lastSfxAt = -Infinity, sfxUntil = 0;
// cue: the push-to-talk chirp (S15), the one effect meant for an open microphone.
function sfx(name, { cue = false } = {}) {
  const cfg = NpcVoices.normalize(st.voiceCfg);
  if (st.mode === 'hidden') return;
  if (st.quiet && !cue) return; // S27: no sound while quiet; the chirp answers the user's own key press
  if (!NpcAudioFx.effectAllowed({ enabled: cfg.sfx, listening: st.listen, userSpeaking: false, now, lastAt: lastSfxAt, cue })) return;
  lastSfxAt = now;
  sfxUntil = now + 0.5;
  wakeAudio().then(() => { sfxUntil = now + NpcAudioFx.playEffect(audioCtx, sfxOut, name, cfg.sfxVolume) + 0.2; });
}

// Decides when a sentence may actually be spoken (cancel only when needed, a beat
// after a real cancel, wake the device after a long silence): see src/core/speech.js.
let spoken = 0; // ids for the speech events (S20)
const speaker = NpcSpeech.create({
  now: () => performance.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h),
  isBusy: isSpeaking,
  cancel: stopVoice,
  wake: wakeAudio,
  onEvent: slog,
  speak: async (text, hooks) => {
    const ctl = new AbortController();
    speakCtl = ctl;
    // S20: started/ended on main's bus (metadata only, never the text)
    const id = ++spoken;
    const engine = NpcVoices.normalize(st.voiceCfg).engine;
    let started = false;
    const onstart = () => {
      if (!started) { started = true; api.speech({ id, started: true, engine }); }
      if (hooks && hooks.onstart) hooks.onstart();
    };
    try {
      await voiceEngines.speak(text, st.voiceCfg, ctl.signal, { ...hooks, onstart });
    } finally {
      if (speakCtl === ctl) speakCtl = null;
      if (started) api.speech({ id, ended: true, engine });
    }
  },
});

function hideBubble() {
  speech++;
  bubbleEl.hidden = true;
  slog('hide', { speaking: window.speechSynthesis.speaking });
  speaker.stop();
}

// N2: the turn timeline (src/core/turn-timing.js): how long a turn waited, and how long until its
// reply showed and sounded. It only watches. Off until it is switched on in
// the Activity window (N3); then main gets each finished turn as a few words and numbers.
// A reply's turn number is passed along as an argument, null for anything else that is said.
const timing = NpcTurnTiming.create({ enabled: false, onSample: (sample) => api.turnTimed(sample) });

// A reply on its way to the bubble and the voice: its turn is done when both are over, that is
// started, or never going to. Call each as often as you like.
function watchReply(turn) {
  const open = new Set(['display', 'voice']);
  const over = (part) => () => { if (open.delete(part) && !open.size) timing.done(turn, 'suppressed'); };
  return { displayOver: over('display'), voiceOver: over('voice') };
}

// hold: how long the finished bubble stays up (ms); by default long enough to read it.
// code: shown under the bubble, never spoken; it goes with the bubble.
// turn: the turn this is the reply to, for the timeline.
function say(text, { hold, code } = {}, turn = null) {
  const id = ++speech;
  const { displayOver, voiceOver } = watchReply(turn);
  unsaid = id; // until it starts typing: speechDone is still the bubble before it
  bubbleEl.hidden = false;
  bubbleEl.textContent = '';
  if (code) {
    codeEl.textContent = code;
    codeEl.scrollTop = 0;
    codeSpeech = id;
    hold = hold ?? 45000; // time to read it and press Copy
  }
  let typing = false;
  const startTyping = () => { // the bubble types along once the voice actually starts
    if (typing) return;
    if (id !== speech) { displayOver(); return; }
    typing = true;
    speechDone = (async () => {
      const first = text.search(/\S/) + 1;
      for (let i = 1; i <= text.length && id === speech; i++) {
        bubbleEl.textContent = text.slice(0, i);
        if (i === first) { timing.shown(turn); displayOver(); }
        st.mouthUntil = now + 0.15;
        await sleep(28);
      }
      displayOver(); // replaced before its first character
      return id;
    })();
    unsaid = -1;
    speechDone.then(async () => {
      await sleep(hold ?? Math.max(3500, text.length * 70));
      while (overChips && id === speech) await sleep(500); // not from under the pointer
      if (id === speech) bubbleEl.hidden = true;
    });
  };
  if (st.voice && !st.quiet) { // S27: quiet mode speaks nothing, the bubble shows it all
    speaker.say(text, { onstart: startTyping, onvoice: () => timing.voiced(turn), onsettled: voiceOver });
    setTimeout(startTyping, 800); // in case onstart never fires
  } else {
    speaker.stop(); // speech just off: anything still playing stops now
    voiceOver();
    startTyping(); // no voice: the bubble types at once
  }
}

async function showThinking() {
  const id = ++speech;
  bubbleEl.hidden = false;
  for (let i = 0; id === speech; i++) {
    bubbleEl.textContent = '.'.repeat(1 + (i % 3));
    await sleep(300);
  }
}

// ---------- AI ----------
async function play(actions) {
  const plan = ++st.plan;
  for (const a of actions) {
    if (plan !== st.plan || st.mode !== 'active') return;
    if (a.type === 'move') {
      await moveTo(clamp(Number(a.x) || 0, 0.04, 0.96) * window.innerWidth, clamp(Number(a.depth) || 0, 0, 1));
    } else if (a.type === 'jump') {
      jump();
      await landed();
    } else if (a.type === 'wave') {
      st.waveUntil = now + 1.6;
      sfx('wave');
      await sleep(1600);
    } else if (a.type === 'spin') {
      st.spinUntil = now + 0.8;
      await sleep(800);
    } else if (a.type === 'leave') {
      await quiet(); // let a goodbye finish being said before walking off
      await sleep(1200);
      if (plan === st.plan && !userTurnOpen()) leave(); // S48: leaving would drop a message that still waits
    }
  }
}

// Wait until Ai-01 has finished saying its last reply (bubble typed out, voice quiet).
async function quiet() {
  // S47: a reply that hasn't started yet isn't finished. Over when that bubble is replaced or hidden.
  for (let waited = 0; unsaid === speech && waited < 30000; waited += 20) await sleep(20);
  await speechDone;
  for (let waited = 0; isSpeaking() && waited < 30000; waited += 150) await sleep(150);
}

// A queued turn waits here: until the reply before it has been heard, and (S48) while an offer
// is on show or being carried out, then for what came of it. False: cleared meanwhile.
async function clearToSend(gen) {
  let told = false;
  for (let waited = 0; ;) {
    const bubble = speech;
    await quiet();
    if (gen !== generation) return false;
    const open = offerOpen();
    if (!open && !(answering && waited < 30000)) {
      if (bubble === speech) return true;
      continue; // something else was said meanwhile: hear that too
    }
    if (open && !told) {
      told = true;
      showNote('Your message is next, after this', 8);
    }
    if (!open) waited += 100; // an offer ends by itself; main's answer might never come
    await sleep(100);
  }
}

let generation = 0; // bumped whenever the turn manager is cleared (reset, leaving)

// One round trip to the model, for a request the turn manager started.
// start: { id, event: { kind: 'typed' | 'heard' | 'tick', text }, after }
async function ask({ id, event, after }) {
  const gen = generation;
  if (after && !(await clearToSend(gen))) return; // a queued turn: let what is before it be heard first
  const tick = event.kind === 'tick' || event.kind === 'back'; // Ai-01's own turns: no thinking dots, quiet failures
  const hub = event.kind === 'hub'; // a hub notice (S21): no thinking dots, a plain line if the brain fails
  const epoch = hubEpoch; // a Hub switch while the brain writes the summary: not told (#7697)
  if (!tick && !hub) {
    st.plan++;
    stopMoving();
    showThinking();
  }
  let result;
  timing.dispatched(id);
  try {
    result = await api.chat({ ...event, ...cameraFor(event) }, { x: st.x / window.innerWidth, depth: clamp(st.z, 0, 1) }, id);
  } catch {
    result = { ok: false, say: 'Something went wrong inside me. Try again?', actions: [] };
  }
  const decision = turns.settle(id, result);
  const turn = timing.settled(id, result, decision); // null: no valid reply to time
  const { play, start } = decision;
  if (hub) {
    // moved: the Hub or account changed meanwhile, not told on the new one (S27a); cut short:
    // a plain note, but none while quiet, the notice is in the away list (FND-010); stale: the
    // Hub changed after main handed the notice over, so main could not say 'moved' (#7697)
    const outcome = NpcCourier.hubOutcome({ result, play, active: st.mode === 'active', quiet: st.quiet, stale: epoch !== hubEpoch });
    if (outcome === 'present') presentHub(event, result, turn);
    else {
      if (outcome === 'note') showNote(event.fallback);
      timing.done(turn, 'suppressed');
    }
    if (!st.hub?.shown) endHub(); // nothing on show: put the envelope away
    api.hubDone();
  } else if (play) present(tick, result, event, turn);
  if (start) ask(start);
}

// Tell main (and so the tray) when the brain starts or stops failing.
let sentBrainState = 'ok';
let lastHealth = 'ok';
function syncBrainState() {
  const { ok, code } = breaker.state();
  const health = NpcStatus.health(breaker.state());
  // the same trouble can go from backing off to offline (suspended): tell main then too
  const key = ok ? 'ok' : `${code}/${health}`;
  if (health === 'offline' && lastHealth !== 'offline') sfx('offline');
  lastHealth = health;
  if (key === sentBrainState) return;
  sentBrainState = key;
  api.brainState({ ok, code, health });
}

// Forget the backoff and ask the brain again soon (now, if asked to).
function resetBreaker(now) {
  breaker.reset();
  syncBrainState();
  st.nextWander = 0;
  st.nextTick = now ? 0 : rand(8, 14);
}

function present(tick, result, event, turn) {
  st.retryUntil = 0;
  if (event?.shot && !result?.point) delete sentBoxes[event.shot]; // C3: the box's numbers go once the reply is handled
  const health = breaker.report(result);
  syncBrainState();
  st.lastThought = now;
  st.nextTick = result.ok ? clamp(result.next, 15, 180) : health.wait ?? rand(15, 60);
  const skip = st.mode !== 'active'
    || (tick && (!result.ok || st.controlled)) // stay quiet about failed ticks; never fight the user for the controls
    || (tick && (st.reminder || offer)); // a reminder or an offer is on show: don't talk or wander over it
  if (skip) { if (event?.shot) delete sentBoxes[event.shot]; timing.done(turn, 'suppressed'); return; }
  if (result.ok) setMood(result.mood);
  if (!tick && result.ok) sfx('blip');
  // S33: asked for a click and given a spot: the words wait a moment for main's card or its no
  const clickAsk = !tick && result.ok && result.point && event.shot && !result.postOffer && !result.privateOffer && NpcPoint.wantsClick(event.text);
  if (clickAsk) { /* pointAt says them */ }
  else if (!tick && result.postOffer) showPostOffer(result.postOffer, turn); // S22: "tell the room ...": the exact text, to confirm
  else if (!tick && result.privateOffer) showPrivateOffer(result.privateOffer, result.say, turn); // rsi-ai01: private-looking, ask first
  else if (result.say) say(result.say, { code: tick ? '' : result.code }, turn);
  else {
    if (!tick) hideBubble();
    timing.done(turn); // a silent reply
  }
  if (!tick && result.ok && result.say && !clickAsk && !result.postOffer && !result.privateOffer) {
    setChips(result.code ? NpcChips.forCode(result.code) : NpcChips.forReply(result.say)); // code or a long answer: Copy
  }
  // the time the harness set, whatever the reply says, so a wrong one shows (S18)
  if (result.reminderAt) showNote(`Reminder set for ${dueLabel(result.reminderAt)}`);
  else if (result.reminderAt === 0) showNote("I couldn't set that reminder (too many waiting)");
  if (result.point && event.shot) pointAt(event.shot, result.point, result.actions || [], clickAsk ? { say: result.say, image: event.image } : null, turn);
  else { if (event?.shot) delete sentBoxes[event.shot]; play(result.actions || []); }
  // wake mode listens without the wake word a while (S15); after pointAt, whose words are still to come (S47)
  if (!tick) quiet().then(() => api.replied());
}

// S31: the reply points at a spot in the picture the user showed. Main says where that is on
// this overlay, or that the window moved. The mark is drawn for MARK_SECONDS, and Ai-01 turns
// to it and raises its arm once, from where it stands. The reply's other actions come after;
// its wave is this one.
const MARK_SECONDS = 4;
async function pointAt(id, spot, actions, ask = null, turn = null) {
  const plan = ++st.plan;
  const bubble = speech;
  if (ask) unsaid = bubble; // S47: the words come once main has answered
  const box = sentBoxes[id]; // B9: a spot on a boxed picture maps back to the whole picture, once
  delete sentBoxes[id];
  const point = box ? NpcPoint.fromBox(spot, box.box, box.size) : spot; // an unboxed reply goes untouched
  let r;
  try { r = point ? await api.screenPlace(id, point.x, point.y) : null; } catch { r = null; }
  if (ask && bubble === speech && st.mode === 'active' && !(r?.click && st.quiet)) { // S33: the card, or the words and why there is none
    if (r?.click) showClickOffer(r.click, ask, spot, turn);
    else if (r?.refused) say(`${ask.say} ${r.refused}`.trim(), {}, turn);
    else if (ask.say) say(ask.say, {}, turn);
    else { hideBubble(); timing.done(turn); }
  } else {
    if (r?.click) api.clickCancel(r.click.id); // the user went on meanwhile
    if (ask) timing.done(turn, 'suppressed');
  }
  if (unsaid === bubble) unsaid = -1; // nothing to say after all
  if (plan !== st.plan || st.mode !== 'active') return;
  if (r?.ok) {
    if (r.inside) {
      markEl.style.transform = `translate(${r.x}px, ${r.y}px)`;
      markEl.hidden = false;
    }
    st.dir = r.x < st.x ? 'left' : 'right';
    st.idleFor = 0;
    st.markUntil = now + MARK_SECONDS;
    st.waveUntil = now + 1.6;
    await sleep(MARK_SECONDS * 1000);
    if (plan !== st.plan) return;
  } else if (r?.say) showNote(r.say);
  play(r?.ok ? actions.filter((a) => a.type !== 'wave') : actions);
}

// A hub notice answered (S21): the summary in the bubble, the room under it. The brain's
// actions were already cut to walk-to-the-front, wave and hop (reply.js). A failed brain,
// or a summary of "", gives the plain line main sent.
function presentHub(event, result, turn) {
  if (result.error?.code !== 'gone') { // 'gone': main no longer held the notice, not the brain failing
    breaker.report(result);
    syncBrainState();
  }
  if (st.mode !== 'active') { timing.done(turn, 'suppressed'); return; }
  if (result.ok) setMood(result.mood);
  // S22: the room already passed hubpolicy, so it always arrives: an empty summary ("not
  // worth telling") gives main's plain line, with the envelope and chips all the same
  const own = result.ok && result.say;
  const text = own || event.fallback;
  showNote(`From the hub: ${event.room}`, 10);
  sfx('blip');
  say(text, { hold: 20000 }, own ? turn : null); // main's line is not the brain's reply
  if (!own) timing.done(turn);
  // S22: the courier's chips, made here from the room name main sent: Open room, Mute, Reply
  setChips(NpcChips.forHub(event.room));
  st.hub = { room: event.room, shown: true };
  play(result.ok ? result.actions || [] : [{ type: 'wave' }]);
}

// S25: the line about what was caught up on while the user was away. It comes from main
// as it is to be said (a count and a room name); the brain isn't asked, so nothing a room
// wrote is involved. The envelope and the room's chips, as for any notice.
function presentPlainHub(n) {
  showNote('While you were away', 10);
  sfx('blip');
  say(n.fallback, { hold: 20000 });
  setChips(NpcChips.forHub(n.room));
  st.hub = { room: n.room, shown: true };
}

function endHub() {
  st.hub = null;
  if (st.prop === 'envelope') st.prop = null;
}

// ---------- the one showing offer: answering a room (S22), or opening something (S26) ----------
// S32: { front: true } on an open offer asks to bring an app to the front; the yes opens it.
// main made the offer and holds what it is about; here it is shown and answered by id.
// A post: { id, room, text, until } with the text exactly as it will be posted, or
// { error }. An open: { id, name, kind, path, until } for a name ticked under Desk.
// Nothing is posted or opened until its button is clicked, or "yes" typed or said in time.
// A new offer takes the place of the one showing; main has cancelled that one already.
// E1: a contact: { id, op, name, address, to, until }, saved, renamed or removed only on a yes.
// rsi-ai01: a private-looking note or reminder: { id, what, label, text, at?, until }, kept only on a yes.
// S30: a picture of the front window: { id, app, image, question, until }, sent only on a yes.
let offer = null; // { kind: 'post' | 'open' | 'front' | 'contact' | 'private' | 'screen' | 'click', id, until (ms), room | name | what, speech }

// Is the offer still the bubble on show? Another bubble (a reply, a notice), Esc or a
// reset ends it: a yes after that answers nothing.
const offerShowing = () => Boolean(offer) && offer.speech === speech && !bubbleEl.hidden && st.mode !== 'hidden' && Date.now() <= offer.until;

// S48: the same without the clock: at the end of its time the offer's own timer closes it, with a note.
const offerOpen = () => Boolean(offer) && offer.speech === speech && !bubbleEl.hidden && st.mode !== 'hidden';
let answering = 0; // answers being carried out: their outcome is still to be said (S48)

// The offer went off the screen unanswered: main forgets it too.
function dropOffer() {
  if (!offer) return;
  cancelOffer(offer);
  offer = null;
}
function cancelOffer(o) {
  if (o.kind === 'open' || o.kind === 'front') api.deskCancel(o.id);
  else if (o.kind === 'contact') api.contactsCancel(o.id);
  else if (o.kind === 'private') api.privateDrop(o.id);
  else if (o.kind === 'screen') api.screenCancel(o.id);
  else if (o.kind === 'click') api.clickCancel(o.id);
  else api.hubCancel(o.id);
}

// words: the bubble, shown at once; aloud: the short question, if the voice is on.
// turn: the turn whose reply made the offer; the question on show is then its reply (N2).
function showOffer(next, words, aloud, chipRow, expired, turn = null) {
  const { displayOver, voiceOver } = watchReply(turn);
  dropOffer(); // one at a time
  speech++; // the confirmation replaces whatever was in the bubble, and isn't spoken word for word
  offer = { ...next, speech };
  speaker.stop();
  if (st.voice && !st.quiet) speaker.say(aloud, { onvoice: () => timing.voiced(turn), onsettled: voiceOver });
  else voiceOver();
  bubbleEl.hidden = false;
  bubbleEl.textContent = words;
  timing.shown(turn);
  displayOver();
  setChips(chipRow);
  const id = speech;
  sleep(Math.max(0, next.until - Date.now())).then(() => {
    if (offer?.id !== next.id) return;
    offer = null;
    if (id === speech) { bubbleEl.hidden = true; showNote(expired); }
  });
}

function showPostOffer(o, turn = null) {
  if (!o) return;
  if (o.error) { say(o.error, {}, turn); return; }
  const warning = o.warning ? `${o.warning} ` : ''; // rsi-ai01: the text looks private
  showOffer({ kind: 'post', id: o.id, room: o.room, until: o.until }, `${warning}Post this to ${o.room}? "${o.text}"`,
    `${warning}Post this to ${o.room}?`, NpcChips.forPost(o.id), 'Not posted (no answer in 30 seconds)', turn);
}

// rsi-ai01: a note or reminder that looked private was not kept. The reply stays on show,
// with the question under it; aloud only the question, never the private text.
function showPrivateOffer(o, said, turn = null) {
  const reminder = o.what === 'reminder';
  const ask = reminder
    ? `Not set yet: it has ${o.label} in it. Set a reminder for ${dueLabel(o.at)}: "${o.text}"?`
    : `That sounded private (${o.label}), so I didn't save it. Remember it? "${o.text}"`;
  const aloud = reminder ? 'That has something private in it. Should I set the reminder?' : 'That sounded private. Should I remember it?';
  showOffer({ kind: 'private', id: o.id, what: o.what, until: o.until }, said ? `${said}\n\n${ask}` : ask,
    said ? `${said} ${aloud}` : aloud, NpcChips.forPrivate(o.id, o.what), reminder ? 'Reminder not set (no answer in a minute)' : 'Not remembered (no answer in a minute)', turn);
}

// S26: the bubble shows what would open, with its path; only the name is said aloud.
// S32: a front offer has a kind of its own, so "open it" doesn't answer it.
function showOpenOffer(o) {
  showOffer({ kind: o.front ? 'front' : 'open', id: o.id, name: o.name, until: o.until }, NpcDesk.offerText(o),
    NpcDesk.offerSpoken(o), o.front ? NpcChips.forFront(o.id) : NpcChips.forDesk(o.id),
    `${o.front ? 'Not brought to the front' : 'Not opened'} (no answer in 30 seconds)`);
}

// S32: the names in a folder, on the screen only: aloud is the short line, never a name.
function showList(o) {
  dropOffer();
  const id = ++speech;
  speaker.stop();
  if (st.voice && !st.quiet) speaker.say(o.aloud);
  bubbleEl.hidden = false;
  bubbleEl.textContent = o.say;
  sleep(clamp(o.say.length * 70, 10000, 45000)).then(() => { if (id === speech) bubbleEl.hidden = true; });
}

// E1: the echo of a contact line. The bubble shows the address; aloud it is spelled out only
// with a voice on this computer (a cloud voice would send it away), else "check the screen".
function cloudVoice() {
  const engine = st.voiceCfg?.engine;
  if (engine === 'speech-api') return true;
  if (engine === 'kokoro') return false;
  const v = window.speechSynthesis ? pickVoice() : null;
  return !v || v.localService === false; // a system voice that is not known to be local counts as cloud
}
function showContactOffer(o) {
  if (!o) return;
  if (o.error) { say(o.error); return; }
  showOffer({ kind: 'contact', id: o.id, name: o.name, until: o.until }, NpcContacts.offerText(o),
    NpcContacts.offerSpoken(o, { cloud: cloudVoice() }), NpcChips.forContact(o.id), 'Nothing changed (no answer in 30 seconds)');
}

// S30: the picture as it would be sent, under the app's name. The yes starts one user turn
// with it; until then no brain is asked. It lives in the offer and the bubble, nowhere else.
let shotImg = null;
// C3: the box the user may drag on the picture. boxDrag is the drag in progress; boxFrameEl
// the frame it draws; sentBoxes keeps a sent box's numbers (box and size, no pixels) by shot
// id until its reply is handled. The whole picture stays only on the offer, as now.
let boxDrag = null;
let boxFrameEl = null;
const sentBoxes = {};
const PART_HINT = 'Drag a box on it to send only that part.';
const PART_NOCLICK = "I can't click from a part.";
const BOX_FAIL = "That box didn't work. The whole picture is still selected.";
const BOX_SMALL = 'That box is too small. The whole picture is still selected.';
const BOX_YES = 'Let go of the mouse first.';
// The boxed offer's words: send only the part, and no click from one.
function boxText(o) {
  return `${o.app}. Send only this part? Enter sends, Esc cancels.${NpcPoint.wantsClick(o.question) ? ` ${PART_NOCLICK}` : ''}`;
}
function showScreenOffer(o, event) {
  dropClipOffer(); // an unanswered /clip must not take the Enter
  showOffer({ kind: 'screen', id: o.id, until: o.until, app: o.app, image: o.image, whole: o.image, box: null, size: null, asked: event.kind, question: o.question },
    `${NpcScreen.offerText(o.app)}\n\n${PART_HINT}`, NpcScreen.OFFER_SPOKEN, NpcChips.forScreen(o.id), 'Not sent (no answer in 30 seconds)');
  putShot(o.image);
}
// The picture in the bubble. An unboxed one takes the mouse (B11): the overlay keeps it while
// a box drag leaves the picture, and gives it back when the drag ends or the picture goes.
function putShot(src) {
  shotImg = document.createElement('img');
  shotImg.alt = '';
  shotImg.src = src;
  shotImg.className = 'screen-shot'; // C3: only an unboxed picture takes the mouse
  shotImg.addEventListener('mousedown', (e) => boxStart(e)); // a box starts on a left press
  shotImg.addEventListener('mouseenter', enterShot);
  shotImg.addEventListener('mouseleave', leaveShot);
  bubbleEl.append(shotImg);
}
// S33: the same picture with the spot marked, and the question. Only the Click button or
// "click it" clicks there, once; main holds the place.
function showClickOffer(o, ask, spot, turn = null) {
  showOffer({ kind: 'click', id: o.id, name: o.name, until: o.until }, `${ask.say ? `${ask.say}\n\n` : ''}${NpcClick.offerText(o.name)}`,
    `${ask.say} ${NpcClick.offerSpoken(o.name)}`.trim(), NpcChips.forClick(o.id), 'Not clicked (no answer in 30 seconds)', turn);
  shotImg = document.createElement('div');
  shotImg.className = 'shot';
  const img = document.createElement('img');
  img.alt = '';
  img.src = `data:image/jpeg;base64,${ask.image}`;
  const mark = document.createElement('span');
  mark.style.left = `${spot.x * 100}%`;
  mark.style.top = `${spot.y * 100}%`;
  shotImg.append(img, mark);
  bubbleEl.append(shotImg);
}
// Every frame (syncChips): the picture goes when its offer does.
function dropShot() {
  if (!shotImg) return;
  if (boxDrag && boxDrag.img !== shotImg) { // C3: a new offer replaced the picture under the drag
    dropBoxDrag();
    if (!ownHeld()) api.setClickThrough(true);
  }
  if ((offer?.kind === 'screen' || offer?.kind === 'click') && offerOpen()) return; // keep the picture only while its offer is still open (finding 2: same frame)
  dropBoxDrag();
  shotImg.remove();
  shotImg.removeAttribute('src');
  shotImg = null;
  if (!drag && !ownHeld()) api.setClickThrough(true); // it went away under the pointer: no mouseleave comes
}

// ---- C3: the box the user drags on the picture ----
// Fractions are of the picture's own area, inside its 2 px border, read again at each mouse
// event because the bubble can move.
function boxFraction(e) {
  const r = shotImg.getBoundingClientRect();
  const w = r.width - 4, h = r.height - 4;
  if (w <= 0 || h <= 0) return { x: 0, y: 0 };
  const x = (e.clientX - r.left - 2) / w, y = (e.clientY - r.top - 2) / h;
  return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
}
// Left press on a whole picture (no box yet) starts a box drag. Nothing on a boxed or a click
// picture. preventDefault keeps the focus and stops a native image drag.
function boxStart(e) {
  if (e.button !== 0 || !offer || offer.kind !== 'screen' || offer.box) return;
  if (!shotImg || shotImg.tagName !== 'IMG' || !offerOpen()) return;
  e.preventDefault();
  boxDrag = { sx: e.clientX, sy: e.clientY, moved: false, from: boxFraction(e), to: boxFraction(e), img: shotImg };
  api.setClickThrough(false);
  boxFrameEl = document.createElement('div');
  boxFrameEl.className = 'box-frame';
  bubbleEl.append(boxFrameEl);
}
// The far corner follows the pointer; the frame is redrawn each move.
function boxMove(e) {
  if (!boxDrag) return;
  if (!boxDrag.moved && Math.hypot(e.clientX - boxDrag.sx, e.clientY - boxDrag.sy) > 5) boxDrag.moved = true;
  boxDrag.to = boxFraction(e);
  drawBoxFrame();
}
// Let go: make the box, or note it is too small after a real drag. A plain press does nothing.
// The mouse is given back unless the pointer is still on the (whole) picture.
function boxEnd(e) {
  if (!boxDrag) return;
  const d = boxDrag;
  boxDrag = null;
  removeBoxFrame();
  if (!screenShowing() || d.img !== shotImg) { if (!ownHeld()) api.setClickThrough(true); return; } // the offer or picture went meanwhile
  const size = shotImg?.naturalWidth ? { width: shotImg.naturalWidth, height: shotImg.naturalHeight } : null;
  const made = size && d ? NpcScreen.box(d.from, d.to, size) : null;
  if (made) { boxMade(made, size, e); return; } // boxMade gives the mouse back
  if (d.moved) showNote(BOX_SMALL);
  if (!(e?.target === shotImg) && !ownHeld()) api.setClickThrough(true);
}
function drawBoxFrame() {
  if (!boxDrag || !boxFrameEl) return;
  const r = shotImg.getBoundingClientRect();
  const p = bubbleEl.getBoundingClientRect();
  const x0 = Math.min(boxDrag.from.x, boxDrag.to.x), x1 = Math.max(boxDrag.from.x, boxDrag.to.x);
  const y0 = Math.min(boxDrag.from.y, boxDrag.to.y), y1 = Math.max(boxDrag.from.y, boxDrag.to.y);
  const left = r.left - p.left + 2, top = r.top - p.top + 2, w = r.width - 4, h = r.height - 4;
  boxFrameEl.style.left = `${left + x0 * w}px`;
  boxFrameEl.style.top = `${top + y0 * h}px`;
  boxFrameEl.style.width = `${(x1 - x0) * w}px`;
  boxFrameEl.style.height = `${(y1 - y0) * h}px`;
  boxFrameEl.hidden = false;
}
function removeBoxFrame() {
  if (boxFrameEl) { boxFrameEl.remove(); boxFrameEl = null; }
}
function dropBoxDrag() {
  if (!boxDrag) return;
  boxDrag = null;
  removeBoxFrame();
}
// B3: a canvas of exactly the box's size takes those pixels 1:1 and gives a jpeg. null on any
// failure, or anything but a data:image/jpeg;base64, string with content.
function cutBox(box) {
  let cut;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = box.width;
    canvas.height = box.height;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(shotImg, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
    cut = canvas.toDataURL('image/jpeg', 0.92);
  } catch { cut = null; }
  return /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(cut) ? cut : null;
}
// The box is made: the bubble shows the cut, and the offer's picture is the same string, so
// what is shown is what is sent. On a failed cut the whole picture stays, with a note.
function boxMade(box, size, e) {
  const cut = cutBox(box);
  if (!cut) { showNote(BOX_FAIL); if (!(e?.target === shotImg) && !ownHeld()) api.setClickThrough(true); return; }
  offer.box = box;
  offer.size = size;
  offer.image = cut;
  shotImg.src = cut;
  shotImg.className = ''; // a boxed picture does not take the mouse
  bubbleEl.textContent = boxText(offer);
  bubbleEl.append(shotImg); // setting the text removed the picture: put it back
  setChips(NpcChips.forScreenBox(offer.id));
  if (!ownHeld()) api.setClickThrough(true); // a boxed picture does not take the mouse
}
// B6: Whole picture brings back the first picture, text and buttons; a new box can be drawn.
function boxToWhole() {
  if (!offer || offer.kind !== 'screen' || !offer.box) return;
  offer.box = null;
  offer.size = null;
  offer.image = offer.whole;
  shotImg.src = offer.whole;
  shotImg.className = 'screen-shot'; // a whole picture takes the mouse again
  bubbleEl.textContent = `${NpcScreen.offerText(offer.app)}\n\n${PART_HINT}`;
  bubbleEl.append(shotImg);
  setChips(NpcChips.forScreen(offer.id));
}
// Quiet, a lock or leaving during the preview: not sent, and not clicked.
function dropScreenOffer(why) {
  if (offer?.kind !== 'screen' && offer?.kind !== 'click') return;
  const note = offer.kind === 'click' ? why.replace('Not sent', 'Not clicked') : why;
  const showing = offerShowing();
  dropOffer();
  if (showing) { hideBubble(); showNote(note); }
}
const screenShowing = () => offer?.kind === 'screen' && offerShowing();
const clickShowing = () => offer?.kind === 'click' && offerShowing();

async function answerScreen(o, yes) {
  if (yes && st.quiet) { api.screenCancel(o.id); hideBubble(); showNote("Not sent: I'm being quiet"); return; }
  if (!yes) { api.screenCancel(o.id); hideBubble(); showNote('Not sent'); return; }
  const boxed = Boolean(o.box); // C3: a box was on the picture
  let r;
  try { r = await api.screenSend(o.id, boxed); } catch { r = null; }
  if (st.mode !== 'active') return;
  if (!r?.ok) { say(r?.say || 'Something went wrong, so nothing was sent.'); return; }
  hideBubble();
  const decision = userTurn({
    kind: o.asked, text: o.question || NpcScreen.DEFAULT_QUESTION, shared: 'screen', app: o.app, shot: o.id,
    image: o.image.slice(o.image.indexOf(',') + 1), // base64, as a /look picture
  });
  if (!decision.accepted) { showNote(`Not sent. ${decision.note || ''}`.trim()); return; }
  if (boxed) sentBoxes[o.id] = { box: o.box, size: o.size }; // B9: the box's numbers, until its reply
}

async function answerOffer(yes) {
  if (yes && boxDrag) { showNote(BOX_YES); return false; } // C3: a yes mid-drag sends nothing
  answering++;
  try { return await settleOffer(yes); } finally { answering--; }
}
async function settleOffer(yes) {
  const o = offer;
  if (!o) return false;
  if (!offerShowing()) { dropOffer(); return false; }
  offer = null;
  chips = [];
  if (o.kind === 'screen') { await answerScreen(o, yes); return true; }
  if (o.kind === 'click') {
    if (!yes) { api.clickCancel(o.id); hideBubble(); showNote('Not clicked'); return true; }
    showChip(`Clicking in ${o.name}...`);
    let r;
    try { r = await api.clickGo(o.id); } catch { r = null; }
    say(r?.say || NpcClick.WHY.unknown); // the answer was lost: the click may have happened
    return true;
  }
  if (o.kind === 'private') {
    const reminder = o.what === 'reminder';
    if (!yes) { api.privateDrop(o.id); hideBubble(); showNote(reminder ? 'Reminder not set' : 'Not remembered'); return true; }
    const r = await api.privateKeep(o.id);
    hideBubble();
    if (r?.reminderAt) showNote(`Reminder set for ${dueLabel(r.reminderAt)}`);
    else if (r?.ok) { showNote('Remembered'); setMood('happy'); }
    else say(r?.say || (reminder ? "I couldn't set that reminder (too many waiting)." : "I couldn't keep that."));
    return true;
  }
  if (o.kind === 'contact') {
    if (!yes) { api.contactsCancel(o.id); hideBubble(); showNote('Nothing changed'); return true; }
    const r = await api.contactsAnswer(o.id);
    say(r?.say || 'Something went wrong, so nothing changed.');
    return true;
  }
  const front = o.kind === 'front';
  const open = o.kind === 'open' || front;
  if (!yes) {
    if (open) api.deskCancel(o.id);
    else api.hubCancel(o.id);
    hideBubble();
    showNote(front ? 'Not brought to the front' : open ? 'Not opened' : 'Not posted');
    return true;
  }
  showChip(front ? `Bringing ${o.name}...` : open ? `Opening ${o.name}...` : 'Posting...');
  const r = open ? await api.deskOpen(o.id) : await api.hubPost(o.id);
  say(r?.say || (open ? 'Something went wrong, so nothing was opened.' : 'Something went wrong, so nothing was posted.'));
  if (r?.ok && !open) setMood('happy');
  // S27b (FND-011): delivery unknown: the room to look at, never a resend
  if (!open && r?.unknown && typeof r.room === 'string') setChips(NpcChips.row([['open', r.room]]));
  return true;
}

// A "yes" or "no" typed or said while an offer shows answers that offer ("post it" only a
// post, "open it" only an open, "bring it" only a front offer); anything else goes on.
function answersOffer(text) {
  if (!offerShowing()) return false;
  // E1: "send it" is an email's word now; said to a post offer it posts nothing, and the offer stays
  if (offer.kind === 'post' && NpcCourier.isSendWord(text)) { showNote(NpcCourier.SEND_HINT, 6); return true; }
  const a = offer.kind === 'click' ? NpcClick.answer(text) : NpcDesk.answer(text, offer.kind);
  if (a === 'hint') { showNote(NpcClick.HINT, 6); return true; } // S33: a plain yes doesn't click
  if (!a) return false;
  answerOffer(a === 'yes');
  return true;
}

// S26: "open notes", typed or said by the user: main looks the name up among the ticked
// entries. An offer: show it and start no brain turn. null: an ordinary sentence, which
// goes on to otherwise(). Only the Enter handler and 'heard' call this.
let proposing = false;
// S32: "what's in notes" and "bring notes to the front" go the same way, each to its own call.
function deskCall(text) {
  if (NpcDesk.asks(text) !== null) return api.deskPropose;
  if (NpcDesk.listAsks(text) !== null) return api.deskList;
  if (NpcDesk.frontAsks(text) !== null) return api.deskFront;
  return null;
}
async function proposeDesk(event, otherwise) {
  const call = deskCall(event.text);
  if (!call) { otherwise(); return; } // none of the three: main isn't asked
  proposing = true;
  let o = null;
  try { o = await call({ kind: event.kind, text: event.text }); } catch { o = null; }
  proposing = false;
  if (!o) { otherwise(); return; }
  if (st.mode !== 'active') { if (o.id) api.deskCancel(o.id); return; } // Ai-01 left meanwhile: nothing to show it on
  if (event.kind === 'typed') inputEl.value = '';
  if (o.id) showOpenOffer(o);
  else if (o.aloud) showList(o);
  else say(o.say); // a refusal
}

// S30: "/screen" or "look at this", typed or said: main checks the window in front, takes one
// picture and makes the offer; no brain turn starts. null: an ordinary sentence, which goes
// on to otherwise(). Only the Enter handler and 'heard' call this.
async function proposeScreen(event, otherwise) {
  if (!NpcScreen.asks(event)) { otherwise(); return; }
  if (proposing) return;
  proposing = true; // a second Enter, or a hub notice, waits
  let o;
  try { o = await api.screenPreview({ kind: event.kind, text: event.text }); } catch { o = { say: NpcScreen.WHY.failed }; }
  proposing = false;
  if (!o) { otherwise(); return; }
  if (event.kind === 'typed' && inputEl.value.trim() === event.text) inputEl.value = '';
  if (!o.id) { if (o.say && st.mode === 'active') say(o.say); return; }
  if (st.mode !== 'active' || st.quiet) { api.screenCancel(o.id); return; } // left, or quiet started, meanwhile
  showScreenOffer(o, event);
}

// E1: "add Test, test@example.com", "rename Test to Tess", "remove Test from contacts",
// typed or said: main makes the echo, and no brain turn starts (the address never reaches
// the brain). null: an ordinary sentence, which goes on to otherwise().
async function proposeContact(event, otherwise) {
  if (!NpcContacts.parse(event)) { otherwise(); return; }
  proposing = true;
  let o = null;
  try { o = await api.contactsPropose({ kind: event.kind, text: event.text }); } catch { o = null; }
  proposing = false;
  if (!o) { otherwise(); return; }
  if (event.kind === 'typed') inputEl.value = '';
  if (st.mode !== 'active') { if (o.id) api.contactsCancel(o.id); return; }
  showContactOffer(o);
}

// E3: "email Ann that the build is up", typed or said: main finds Ann among the contacts and
// has the brain write the draft; no brain turn starts, and nothing of it enters the
// conversation. null from main: an ordinary sentence after all, which goes on to otherwise().
async function proposeEmail(event, otherwise) {
  if (!NpcEmail.asks(event.text)) { otherwise(); return; }
  proposing = true; // only while main looks the name up; the writing itself holds nothing back
  let r = null;
  try { r = await api.emailPropose({ kind: event.kind, text: event.text }); } catch { r = { say: 'Something went wrong, so there is no draft.' }; }
  proposing = false;
  if (!r) { otherwise(); return; }
  if (event.kind === 'typed') inputEl.value = '';
  if (r.writing) {
    closeCard(); // a new request replaces the card; main has dropped that draft already
    emailNote(`Writing the email to ${r.name}...`);
  } else if (r.say) say(r.say);
}

// ---------- E4: the email draft card ----------
// main holds the draft; the card shows it. Send passes { draftId, revision } and nothing
// else. The card lives beside the bubble: replies, notices and offers come and go without
// closing it, and it holds nothing back (hubFree does not look at it).
let card = null; // { draftId, revision, name, address, subject, body, state, until }
let cardBusy = false; // a send or a rewrite is under way: the buttons wait
let cardTimer = 0;

// A line about the email: in the bubble, or as a note when an offer is showing (a new
// bubble would end it).
function emailNote(text) {
  if (!text) return;
  if (offerShowing()) showNote(text, 8);
  else say(text);
}

function showCard(next) {
  if (!next) { closeCard(); return; }
  card = next;
  $('card-name').textContent = next.name;
  $('card-address').textContent = `<${next.address}>`;
  $('card-subject').textContent = next.subject;
  $('card-body').textContent = next.body;
  cardEl.hidden = st.mode !== 'active';
  refreshCard();
  clearTimeout(cardTimer);
  const id = next.draftId;
  cardTimer = setTimeout(() => {
    if (card?.draftId !== id) return;
    closeCard();
    showNote('Not sent (no answer in 5 minutes)', 10);
  }, Math.max(0, next.until - Date.now()));
}

function refreshCard() {
  if (!card) return;
  const writing = card.state === 'writing';
  cardSendEl.disabled = writing || cardBusy || card.state !== 'open';
  $('card-drop').disabled = cardBusy && !writing;
  $('card-edit-btn').disabled = writing || cardBusy;
  cardStateEl.textContent = writing ? 'Rewriting...' : cardBusy ? 'Sending...' : '';
}

// The card goes: main is told to drop the draft (unless it is gone already), and a note
// says why when there is one.
function closeCard(why, { tellMain = true } = {}) {
  if (!card) return;
  const id = card.draftId;
  card = null;
  cardBusy = false;
  clearTimeout(cardTimer);
  cardEl.hidden = true;
  cardEditEl.hidden = true;
  cardInputEl.value = '';
  if (document.activeElement === cardInputEl) cardInputEl.blur();
  if (tellMain) api.emailDrop(id);
  if (why) showNote(why, 8);
}

// Beside Ai-01: to its right when there is room, else to its left; never off the screen.
function placeCard(ground, top) {
  const w = cardEl.offsetWidth || 320, h = cardEl.offsetHeight || 200;
  const half = CHAR * scaleAt(st.z) * 0.4 + 16; // about half the drawn width, and a gap
  let x = st.x + half;
  if (x + w > window.innerWidth - 8) x = st.x - half - w;
  x = clamp(x, 8, Math.max(8, window.innerWidth - w - 8));
  const y = clamp(Math.min(ground - h, top), 8, Math.max(8, window.innerHeight - h - 8));
  cardEl.style.transform = `translate(${x}px, ${y}px)`;
  cardEl.hidden = st.mode !== 'active';
}

async function sendCard() {
  if (!card || cardBusy || card.state !== 'open') return;
  const { draftId, revision } = card;
  cardBusy = true;
  refreshCard();
  let r;
  try { r = await api.emailSend({ draftId, revision }); } catch { r = { ok: false, say: 'Something went wrong, so nothing was sent.', gone: true }; }
  if (card?.draftId !== draftId) return; // replaced meanwhile
  cardBusy = false;
  if (r?.gone) closeCard('', { tellMain: false });
  else if (r?.card) showCard(r.card);
  else refreshCard();
  emailNote(r?.say || 'Something went wrong, so nothing was sent.');
  if (r?.ok) setMood('happy');
}

function dropCard() {
  if (!card) return;
  closeCard('Not sent');
}

async function editCard(instruction) {
  if (!card || cardBusy || card.state !== 'open') return;
  const { draftId, revision } = card;
  let r;
  try { r = await api.emailEdit({ draftId, revision, instruction }); } catch { r = { ok: false }; }
  if (card?.draftId !== draftId) return;
  if (r?.ok && r.card) { showCard(r.card); return; } // 'Rewriting...' until the new draft comes
  if (r?.say) emailNote(r.say);
}

// "send it", "send the email", "don't send it" or an edit phrase, typed or said while the
// card is open. A bare "yes" is not among them: it never sends an email.
function cardAnswers(text) {
  if (!card) return false;
  const w = NpcDrafts.cardWord(text);
  if (!w) return false;
  if (w === 'send') sendCard();
  else if (w === 'drop') dropCard();
  else if (w === 'edit') editCard(text);
  else showNote(NpcDrafts.SEND_HINT, 6);
  return true;
}

cardSendEl.addEventListener('click', sendCard);
$('card-drop').addEventListener('click', dropCard);
$('card-edit-btn').addEventListener('click', () => {
  if (!card || cardBusy || card.state !== 'open') return;
  cardEditEl.hidden = false;
  api.setKeyboard(true);
  cardInputEl.focus();
});
cardInputEl.addEventListener('keydown', (e) => {
  e.stopPropagation(); // the card's own box: no walking, no chat
  if (e.key === 'Enter') {
    const text = cardInputEl.value.trim();
    if (!text) return;
    cardInputEl.value = '';
    cardEditEl.hidden = true;
    cardInputEl.blur();
    editCard(text);
  } else if (e.key === 'Escape') {
    cardInputEl.value = '';
    cardEditEl.hidden = true;
    cardInputEl.blur();
  }
});
cardInputEl.addEventListener('blur', () => { if (!st.controlled) api.setKeyboard(false); });
cardEl.addEventListener('mouseenter', () => enterOwn(cardEl, false));
cardEl.addEventListener('mouseleave', () => leaveOwn(false));

api.on('email-card', (r) => {
  if (r?.card) {
    if (st.mode !== 'active') { api.emailDrop(r.card.draftId); return; } // went away meanwhile
    showCard(r.card);
  } else if (r && card && !r.card) refreshCard();
  emailNote(r?.say || '');
});
api.on('email-gone', () => closeCard('', { tellMain: false }));

// S28: "quiet for an hour", "wake up", typed or said: main starts or ends quiet mode, and no
// brain turn starts. Anything else (or main saying no, say quiet ended meanwhile) goes on
// to otherwise(). Only the Enter handler and 'heard' call this.
async function quietWords(event, otherwise) {
  if (!NpcQuiet.parse(event, { quiet: st.quiet })) { otherwise(); return; }
  let r = null;
  proposing = true; // a second Enter meanwhile does nothing, as for "open <name>"
  try { r = await api.quietAsk({ kind: event.kind, text: event.text }); } catch { r = null; }
  proposing = false;
  if (!r?.matched) { otherwise(); return; }
  if (event.kind === 'typed') inputEl.value = ''; // the bubble is S27's started or ended line
}

// Something the user typed or said. Returns the turn manager's decision.
function userTurn(event) {
  const decision = turns.user(event);
  timing.user(event, decision);
  if (decision.cancel) api.cancel(decision.cancel);
  if (decision.start) ask(decision.start);
  return decision;
}

// Drop whatever is asked or waiting. Returns true if a request was in flight.
function clearTurns() {
  const { cancel } = turns.clear();
  timing.cleared();
  generation++;
  for (const id of Object.keys(sentBoxes)) delete sentBoxes[id]; // C3: the box's numbers go with a cleared turn
  if (cancel) api.cancel(cancel);
  return Boolean(cancel);
}

// ---------- chips (S18) ----------
// The row under the bubble belongs to one speech: it shows while that bubble does and
// goes with it. Chips come only from NpcChips (fixed kinds), never from a reply.
let chips = [], chipSpeech = -1, overChips = false, overOwn = null; // overOwn: the own part under the pointer (Ai-01, the text box, the chips, the code or the card); null when on none

// B11: the pointer is on an own part only while that part is still shown, itself and up its
// chain. Keeping the element (not a flag) means a part that vanishes under the pointer stops
// counting at once, with no other bookkeeping (finding 1).
function ownHeld() {
  for (let el = overOwn; el; el = el.parentElement) if (el.hidden) return false;
  return Boolean(overOwn);
}
// The listeners call these; the tests run them as the real handlers. `row` is the bubble's own
// parts (the chips, the code), whose leave is also a leave of that row.
function enterOwn(el, row) {
  overOwn = el;
  if (row) overChips = true;
  api.setClickThrough(false);
}
function leaveOwn(row) {
  overOwn = null;
  if (row) overChips = false;
  if (!drag && !boxDrag) api.setClickThrough(true);
}
function enterShot() {
  if (offer?.kind === 'screen' && !offer.box) api.setClickThrough(false);
}
function leaveShot() {
  if (!drag && !boxDrag) api.setClickThrough(true);
}

function setChips(list) {
  chips = list || [];
  chipSpeech = speech;
  chipsEl.replaceChildren(...chips.map((chip) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = chip.label;
    b.addEventListener('click', () => useChip(chip, b));
    return b;
  }));
}

function chipsShowing() {
  return chips.length > 0 && chipSpeech === speech && !bubbleEl.hidden && st.mode !== 'hidden';
}

// Every frame: show or hide the row with its bubble; when a reminder's row goes, so does the clock.
function syncChips() {
  const codeShow = codeSpeech === speech && !bubbleEl.hidden && st.mode !== 'hidden';
  if (codeEl.hidden === codeShow) {
    codeEl.hidden = !codeShow;
    if (!codeShow) {
      codeEl.textContent = '';
      codeSpeech = -1;
    }
  }
  dropShot();
  const show = chipsShowing();
  if (!show && st.reminder?.shown) endReminder();
  if (!show && st.hub?.shown) endHub();
  if (offer && !offerShowing() && Date.now() <= offer.until) dropOffer(); // hidden (Esc, a reset, another bubble): it's off; the 30 s end has its own note
  if (chipsEl.hidden === !show) return;
  chipsEl.hidden = !show;
  if (show) return;
  chips = [];
  chipsEl.replaceChildren();
  if (overChips) { // it vanished under the pointer: mouseleave won't come
    overChips = false;
    if (!drag && !boxDrag) api.setClickThrough(true);
  }
}

async function useChip(chip, button) {
  if (chip.kind === 'copy') {
    api.copy(chip.arg);
    button.textContent = 'Copied';
    button.disabled = true;
    return;
  }
  if (chip.kind === 'whole') { // C3: send the whole picture after all, and a new box can be drawn
    if (offer?.id === chip.arg && offer.kind === 'screen') boxToWhole();
    return;
  }
  if (['post', 'launch', 'bring', 'confirm', 'keep', 'setit', 'shot', 'click', 'cancel'].includes(chip.kind)) {
    // only for the offer that is showing, and only its own button: never on to reminderAct
    const own = { open: 'launch', front: 'bring', contact: 'confirm', screen: 'shot', click: 'click', private: offer?.what === 'reminder' ? 'setit' : 'keep' }[offer?.kind] || 'post';
    if (offer?.id === chip.arg && (chip.kind === 'cancel' || chip.kind === own)) answerOffer(chip.kind !== 'cancel');
    return;
  }
  if (chip.kind === 'open' || chip.kind === 'mute') {
    const r = await api.hubAct(chip.kind, chip.arg); // main checks the room and builds the address
    button.disabled = true;
    if (chip.kind === 'mute') button.textContent = r?.ok ? 'Muted' : 'Not muted';
    else showNote(r?.ok ? `Opening ${chip.arg} in your browser` : "I couldn't open the hub page");
    return;
  }
  if (chip.kind === 'reply') {
    hideBubble();
    openInput();
    if (st.typing) { inputEl.value = `@${chip.arg} `; inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length); }
    return;
  }
  const id = chip.arg;
  chips = []; // the reminder's row is used up
  const ok = await api.reminderAct(id, chip.kind);
  if (chip.kind === 'snooze') say(ok ? "Okay, I'll remind you again in 10 minutes." : "Sorry, I couldn't snooze that one.");
  else { hideBubble(); setMood('happy'); }
}

// ---------- reminders (S18) ----------
function showNote(text, seconds = 8) {
  noteEl.textContent = text;
  st.noteUntil = now + seconds;
}

function dueLabel(ms) {
  const d = new Date(ms);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (d.toDateString() === new Date().toDateString()) return time;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  if (d.toDateString() === tomorrow.toDateString()) return `tomorrow, ${time}`;
  return `${d.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}, ${time}`;
}
// Main summons Ai-01 when one is due (even with Alive off) and sends it here. It walks to
// the front holding a clock and says the text itself, exactly, not through the model.
const reminderQueue = [];
let delivering = false;

function queueReminder(r) {
  if (!r || typeof r.id !== 'string' || typeof r.text !== 'string') return;
  reminderQueue.push(r);
  deliverReminders();
}

async function deliverReminders() {
  if (delivering) return;
  delivering = true;
  try {
    while (reminderQueue.length) {
      while (st.mode !== 'active') await sleep(250); // walking in (or sent away again: waits for the next visit)
      await deliver(reminderQueue.shift());
      while (st.reminder) await sleep(250); // one at a time
    }
  } finally {
    delivering = false;
  }
}

async function deliver(r) {
  const satDown = st.resting; // nobody there: stand up for it, sit again after
  if (satDown) setResting(false);
  const plan = ++st.plan;
  st.prop = 'clock';
  st.reminder = { id: r.id, satDown, shown: false };
  if (!st.controlled && !st.held) {
    await moveTo(clamp(st.x, 0.08 * window.innerWidth, 0.92 * window.innerWidth), 0);
    // sent away on the way: deliver it next time it's here (a reply's actions only cut the walk short)
    if (st.mode !== 'active') { reminderQueue.unshift(r); endReminder(); return; }
  }
  if (plan === st.plan) st.dir = 'front';
  sfx('blip');
  say(r.missed ? `Reminder: ${r.text} (while I was switched off)` : `Reminder: ${r.text}`, { hold: 60000 });
  setChips(NpcChips.forReminder(r.id));
  st.reminder.shown = true;
}

function endReminder() {
  if (!st.reminder) return;
  const { satDown } = st.reminder;
  st.reminder = null;
  st.prop = null;
  if (st.quiet || (satDown && st.presence === 'away')) setResting(true); // S27: quiet sits again too
}

// ---------- hub notices (S21) ----------
// Main sends { id, room, fallback } when a watched room needs the user (never the message
// text: main gives that to the brain itself). Ai-01 waits until it's free, walks to the
// front, and asks the brain for a one-sentence summary.
const hubQueue = [];
let hubbing = false;
// S27a (#7686, finding 2): bumped when main moves to another Hub or account. A notice from
// before is not told, not even as the plain fallback line, and its Reply chip goes.
let hubEpoch = 0;

function queueHub(n) {
  if (!n || typeof n.id !== 'string' || typeof n.room !== 'string' || typeof n.fallback !== 'string') return;
  hubQueue.push({ ...n, epoch: hubEpoch });
  if (hubQueue.length > 5) hubQueue.shift();
  deliverHub();
}

const hubFree = () => st.mode === 'active' && st.presence !== 'away' && !st.quiet && !turns.busy() && !st.reminder && !st.hub && !offer && !proposing
  && !st.typing && !st.held && !isSpeaking() && bubbleEl.hidden;

async function deliverHub() {
  if (hubbing) return;
  hubbing = true;
  try {
    while (hubQueue.length) {
      while (!hubFree()) await sleep(400);
      // the queue can be emptied while waiting (quiet started, or another Hub): nothing to tell (#7685, finding 1)
      const n = hubQueue.shift();
      if (!n || n.epoch !== hubEpoch) continue;
      const plan = ++st.plan;
      st.prop = 'envelope'; // S22: it comes holding the message
      st.hub = { room: n.room, shown: false };
      if (!st.controlled) {
        await moveTo(clamp(st.x, 0.08 * window.innerWidth, 0.92 * window.innerWidth), 0);
        // interrupted: try again when free; quiet started meanwhile: it is in the away list, not told later (S27)
        if (st.mode !== 'active' || plan !== st.plan) { endHub(); if (!st.quiet && n.epoch === hubEpoch) hubQueue.unshift(n); continue; }
        if (n.epoch !== hubEpoch) { endHub(); continue; } // another Hub while walking
      }
      st.dir = 'front';
      if (n.plain) { presentPlainHub(n); continue; } // S25: main's own line, no brain turn
      const start = turns.tick({ kind: 'hub', hub: n.id, room: n.room, fallback: n.fallback });
      timing.tick(start);
      if (!start) { endHub(); if (!st.quiet && n.epoch === hubEpoch) hubQueue.unshift(n); continue; }
      await ask(start);
    }
  } finally {
    hubbing = false;
  }
}

// ---------- senses ----------
const video = document.createElement('video');
const frameCanvas = document.createElement('canvas');
let cameraStream = null;

async function startCamera() {
  if (cameraStream) return;
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
    video.srcObject = cameraStream;
    video.muted = true;
    await video.play();
  } catch {
    cameraStream = null;
    st.camera = false;
    api.cameraFailed();
    say("I couldn't open the camera. Is it connected, and is camera access allowed in Windows privacy settings?");
  }
}

function stopCamera() {
  frames.reset();
  if (!cameraStream) return;
  cameraStream.getTracks().forEach((track) => track.stop());
  cameraStream = null;
  video.srcObject = null;
}

// what a video element shows right now, as a small base64 JPEG (or undefined)
function grabFrame(source = video) {
  if (!source.srcObject || !source.videoWidth) return undefined;
  frameCanvas.width = 480;
  frameCanvas.height = Math.round(480 * source.videoHeight / source.videoWidth);
  frameCanvas.getContext('2d').drawImage(source, 0, 0, frameCanvas.width, frameCanvas.height);
  return frameCanvas.toDataURL('image/jpeg', 0.7).split(',')[1];
}

// The camera's view as a 16x16 grayscale thumbnail, for change detection.
const thumbCanvas = document.createElement('canvas');
thumbCanvas.width = 64;
thumbCanvas.height = 48;
const thumbCtx = thumbCanvas.getContext('2d', { willReadFrequently: true });
function thumbNow() {
  thumbCtx.drawImage(video, 0, 0, thumbCanvas.width, thumbCanvas.height);
  return NpcFrames.thumb(thumbCtx.getImageData(0, 0, thumbCanvas.width, thumbCanvas.height));
}

// What the camera gives this event: { image, camera: 'fresh' } or { camera: 'none' | 'off' }.
// User turns always get a picture; ticks and [back] only when the scene changed (or
// the last picture sent is 5 minutes old). A /look event brings its own picture.
function cameraFor(event) {
  if (event.kind === 'hub') return {}; // a hub notice is about the room, not the desk (S21)
  if (event.image) return { camera: 'fresh' };
  if (!st.camera) return { camera: 'off' };
  if (!cameraStream || !video.videoWidth) return { camera: 'none' };
  const thumb = thumbNow();
  const { send, why, diff } = frames.decide(event.kind, thumb);
  console.log(`[camera] ${event.kind}: ${send ? 'frame sent' : 'frame skipped'} (${why}, diff ${Number.isFinite(diff) ? diff.toFixed(1) : '-'})`);
  if (!send) return { camera: 'none' };
  const image = grabFrame();
  if (!image) return { camera: 'none' };
  frames.sent(thumb);
  return { image, camera: 'fresh' };
}

// /look: one picture for one question, even while See is off; the camera closes again
// straight away. Returns the picture, or undefined after saying why not.
async function lookOnce() {
  const allowed = await api.lookOnce(); // checks the brain can see; lets the camera open once
  if (!allowed.ok) { say(allowed.say); return undefined; }
  if (cameraStream && video.videoWidth) return grabFrame(); // See is on: use what it sees
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 }, audio: false });
    st.looking = true;
    const once = document.createElement('video');
    once.srcObject = stream;
    once.muted = true;
    await once.play();
    await sleep(600); // let the webcam settle its exposure; first frames are often dark
    const image = grabFrame(once);
    once.srcObject = null;
    if (!image) throw new Error('no frame');
    return image;
  } catch {
    say("I couldn't open the camera. Is it connected, and is camera access allowed in Windows privacy settings?");
    return undefined;
  } finally {
    if (stream) stream.getTracks().forEach((track) => track.stop());
    st.looking = false;
  }
}

// ---------- presence: is anybody there? ----------
// Ai-01 sits down while the user is away (render() draws the seated pose, lens dimmed,
// slow breathing) and stands up when they're back, before any [back] greeting is asked for.
function setResting(on) {
  st.resting = on;
  if (on) {
    st.plan++; // drop whatever it was doing
    stopMoving();
    st.dir = 'front';
  }
}

// change: { state: 'here' | 'slow' | 'away', reason, awaySeconds, back } from main.
function onPresence(change) {
  const was = st.presence;
  st.presence = change.state;
  console.log('[presence]', JSON.stringify(change));
  if (change.state === 'away') {
    dropScreenOffer('Not sent (you were away)'); // S30: the lock screen too
    const decision = turns.cancelTick(); // a user turn keeps going; a tick has no one to talk to
    timing.interrupted(decision);
    const { cancel, start } = decision;
    if (cancel) api.cancel(cancel);
    setResting(true);
    if (start) ask({ ...start, after: true }); // FND-010: the question that waited behind it goes now, before any later one; S48: not over an open offer
    return;
  }
  if (was !== 'away') return;
  if (st.quiet) return; // S27: still seated, and no [back] turn
  setResting(false);
  // back after more than 5 minutes: tell the brain, so it may greet them
  if (change.back && st.alive && st.mode === 'active') {
    const start = turns.tick({ kind: 'back', text: String(Math.round(change.awaySeconds / 60)), reason: change.reason });
    timing.tick(start);
    if (start) { console.log('[presence] sending [back]'); ask(start); }
  }
}

// ---------- quiet mode (S27) ----------
// Main sends { on, until, text, startup } when quiet starts or ends, and once at start-up
// while it is on. text is main's own fixed sentence (quiet.js), never the model's.
// The start and end lines: in the bubble, or as a note when a reminder or an offer is in
// the bubble (a new bubble would end the offer the user is answering), or while the user's
// question is out (its thinking dots stay until the answer, FND-010).
function quietLine(text) {
  if (offerShowing() || st.reminder?.shown || turns.busy()) showNote(text, 10);
  else say(text);
}

async function onQuiet(q) {
  if (!q || typeof q.on !== 'boolean') return;
  const was = st.quiet;
  st.quiet = q.on;
  if (q.on) {
    dropScreenOffer("Not sent: I'm being quiet"); // S30
    const decision = turns.cancelTick(); // a tick, a hub summary or a [back]; never the user's turn
    timing.interrupted(decision);
    const { cancel, start } = decision;
    if (cancel) api.cancel(cancel);
    speaker.stop(); // a sentence being spoken stops; the bubble stays
    hubQueue.length = 0; // what waited is in the away list
    if (st.hub) endHub();
    if (!st.reminder) setResting(true); // a reminder showing: it sits when that ends
    if (start) ask({ ...start, after: true }); // FND-010: the user's question that waited behind it goes now; S48: not over an open offer
    if (typeof q.text !== 'string' || !q.text) return;
    if (q.startup) for (let i = 0; i < 60 && st.mode !== 'active' && st.quiet; i++) await sleep(250); // walking in
    if (st.mode === 'active' && st.quiet) quietLine(q.text);
    return;
  }
  if (!was) return;
  if (st.presence !== 'away' && !st.reminder) setResting(false);
  if (typeof q.text === 'string' && q.text && st.mode === 'active') quietLine(q.text); // the timer's end has none
}

// ---------- arriving and leaving ----------
function arrive() {
  if (st.mode === 'active' || st.mode === 'entering') return;
  stepping = false;
  measure(); // the overlay may have moved to another screen (S19)
  wakeAudio(); // start the keep-awake loop now, so the device is up before the greeting
  if (st.mode === 'hidden') { st.z = FAR; st.x = rand(0.3, 0.7) * window.innerWidth; }
  if (st.camera) startCamera();
  // start from a clean slate: nothing held, nothing pressed, not in anyone's hands
  drag = null;
  st.held = false;
  st.dropBounce = false;
  st.mood = 'neutral'; st.moodUntil = 0;
  st.controlled = false;
  st.typing = false;
  keys.clear();
  refreshPanel();
  st.mode = 'entering';
  sfx('arrive');
  moveTo(st.x, 0.05);
}

function leave() {
  if (st.mode === 'hidden' || st.mode === 'leaving') return;
  if (clearTurns()) hideBubble(); // the answer won't come; stop the thinking dots
  speaker.stop(); // sent away mid-sentence: stop at once, and nothing may start later
  release();
  stopCamera();
  st.plan++;
  st.mode = 'leaving';
  moveTo(st.x, FAR);
}

// S19: main moves Ai-01 to another screen, or hides it for a full-screen app. It walks
// off into the depth and tells main (steppedOut) instead of going away (gone): the
// microphone stays as it was, and main brings it back. wait: first finish what it's
// saying or doing (a screen move); otherwise go now (full screen). Main calls
// summon again for the walk back in.
let stepping = false, stepNow = false;
async function stepOut(opts) {
  if (!opts?.wait) stepNow = true;
  if (st.mode === 'hidden') { stepNow = false; api.steppedOut(); return; }
  if (stepping) return;
  stepping = true;
  while (!stepNow && st.mode === 'active' && (turns.busy() || isSpeaking() || st.reminder || st.typing || st.held || !bubbleEl.hidden)) await sleep(400);
  stepNow = false;
  if (!stepping) return; // it arrived again meanwhile
  if (st.mode === 'hidden') { stepping = false; api.steppedOut(); return; }
  if (st.mode === 'leaving') return; // sent away meanwhile: update() reports it
  leave();
}

// ---------- controls ----------
function refreshPanel() {
  askEl.hidden = !st.typing;
  if (st.typing || !st.controlled) st.hintUntil = 0;
}

function takeControl() {
  if (st.mode !== 'active') return;
  st.controlled = true;
  st.hintUntil = now + 4; // show the key list briefly, then get out of the way
  st.plan++;
  stopMoving();
  api.setKeyboard(true);
  refreshPanel();
}

function release() {
  dropClipOffer();
  if (!st.controlled && !st.typing) return;
  st.controlled = false;
  st.typing = false;
  keys.clear();
  inputEl.blur();
  refreshPanel();
  api.setKeyboard(false);
}

function openInput() {
  takeControl();
  if (!st.controlled) return;
  st.typing = true;
  keys.clear();
  refreshPanel();
  inputEl.focus();
}

function closeInput() {
  dropClipOffer();
  st.typing = false;
  inputEl.blur();
  refreshPanel();
}

const KEYMAP = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
};

// Send something typed (or a /look or /clip) as a user turn; the box empties if it went.
function sendTyped(event) {
  const decision = userTurn(event);
  if (decision.accepted) inputEl.value = '';
  else { // never discard it: keep the text in the box and say why
    askNoteEl.textContent = decision.note;
    askNoteEl.hidden = false;
    st.askNoteUntil = now + 2.5;
  }
}

// /clip waits for a second Enter: { question, clip, preview } while the preview shows.
let clipOffer = null;

function showChip(text) {
  speech++;
  speaker.stop();
  bubbleEl.hidden = false;
  bubbleEl.textContent = text;
}

function dropClipOffer() {
  if (!clipOffer) return;
  if (!bubbleEl.hidden && bubbleEl.textContent === clipOffer.preview) hideBubble();
  clipOffer = null;
}

let commandBusy = false; // a /look or /clip is fetching its picture or text
async function runCommand({ command, question }) {
  if (commandBusy) return;
  commandBusy = true;
  try {
    if (command === 'look') {
      const image = await lookOnce();
      if (image) sendTyped({ kind: 'typed', text: question || 'What do you see?', image, shared: 'picture' });
      return;
    }
    const clip = await api.readClipboard();
    const preview = NpcCommands.preview(clip);
    showChip(preview);
    if (clip.text.trim()) clipOffer = { question: question || 'Have a look at this.', clip: clip.text, preview };
  } finally {
    commandBusy = false;
  }
}

// /reply ... or @room ... (S22): main parses it against the watched rooms and makes the
// offer; an @ that names no watched room is an ordinary message after all.
async function proposeTyped(text) {
  const offer = await api.hubPropose(text);
  if (offer === null) { sendTyped({ kind: 'typed', text }); return; }
  inputEl.value = '';
  showPostOffer(offer);
}

inputEl.addEventListener('input', dropClipOffer); // the text changed: the offer is off

window.addEventListener('keydown', (e) => {
  if (e.target === inputEl) {
    if (e.key === 'Enter') {
      const text = inputEl.value.trim();
      if (proposing) return; // main is looking up "open <name>": a second Enter does nothing
      if (clipOffer) { // the second Enter: send it, if the preview is still showing
        const offer = clipOffer;
        if (bubbleEl.hidden || bubbleEl.textContent !== offer.preview) { showChip(offer.preview); return; }
        clipOffer = null;
        hideBubble();
        sendTyped({ kind: 'typed', text: offer.question, shared: 'clipboard', clip: offer.clip });
        return;
      }
      // S30: first, so "send it" and "yes" to a showing picture never reach an open email card
      if (screenShowing() && !e.repeat && (!text || NpcDesk.answer(text, 'screen'))) {
        inputEl.value = '';
        answerOffer(!text || NpcDesk.answer(text, 'screen') === 'yes'); // Enter on the empty box sends
        return;
      }
      if (text && cardAnswers(text)) { inputEl.value = ''; return; } // E4: "send it", "don't send it", an edit, while the card is open
      if (text && answersOffer(text)) { inputEl.value = ''; return; } // "yes" to the showing offer (S22, S26)
      if (!text) return;
      quietWords({ kind: 'typed', text }, () => proposeContact({ kind: 'typed', text }, () => proposeEmail({ kind: 'typed', text }, () => proposeDesk({ kind: 'typed', text }, () => proposeScreen({ kind: 'typed', text }, () => { // S28; E1 contacts; E3 email; S26: "open notes" for a ticked name; else as before
        const command = NpcCommands.parse(text);
        if (command) runCommand(command);
        else if (/^(\/reply\b|@\S)/i.test(text)) proposeTyped(text);
        else sendTyped({ kind: 'typed', text });
      })))));
    } else if (e.key === 'Escape') {
      if (screenShowing() || clickShowing()) answerOffer(false); // S30, S33: Esc drops the picture; the box stays open
      else if (clipOffer) dropClipOffer(); // Esc cancels the preview; the box stays open
      else closeInput();
    }
    return;
  }
  if (!st.controlled) return;
  if (KEYMAP[e.code]) keys.add(KEYMAP[e.code]);
  else if (e.code === 'Space') jump();
  else if (e.key === 'Enter') { e.preventDefault(); openInput(); }
  else if (e.key === 'Escape') { if (screenShowing() || clickShowing()) answerOffer(false); else release(); }
});
window.addEventListener('keyup', (e) => { if (KEYMAP[e.code]) keys.delete(KEYMAP[e.code]); });

// The window ignores the mouse except while the pointer is over Ai-01 or the text box.
let drag = null;
for (const el of [canvas, askEl, chipsEl, codeEl]) {
  const row = el === chipsEl || el === codeEl; // the bubble's own parts: it waits while the pointer is on them
  el.addEventListener('mouseenter', () => enterOwn(el, row));
  el.addEventListener('mouseleave', () => leaveOwn(row));
}
canvas.addEventListener('mouseenter', () => { if (st.mode === 'active') st.statusUntil = now + 4; });

// A click while the brain is failing asks it again (S04's reset) instead of taking the controls.
function retryBrain() {
  resetBreaker(true);
  st.retryUntil = now + 10; // until the next answer (or failure) comes back
  st.statusUntil = now + 6;
}

canvas.addEventListener('mousedown', (e) => {
  if (e.button !== 0 || st.mode !== 'active') return;
  drag = { x: e.clientX, y: e.clientY, moved: false };
});

window.addEventListener('mousemove', (e) => {
  st.pointer = { x: e.clientX, y: e.clientY, at: now };
  if (boxDrag) boxMove(e); // C3: the box's far corner follows the pointer, without `drag`
  if (!drag) return;
  if (!drag.moved && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
    drag.moved = true;
    st.held = true;
    st.plan++;
    stopMoving();
  }
  if (drag.moved) {
    const scale = scaleAt(st.z);
    // sway: the feet trail behind the drag (smoothed speed, px per second)
    const dt = Math.max(1 / 240, now - (drag.at || now - 1 / 60));
    st.dragVx = 0.7 * st.dragVx + 0.3 * ((e.clientX - st.x) / dt);
    drag.at = now;
    const fast = CHAR * 1.5;
    st.sway = st.dragVx > fast ? -1 : st.dragVx < -fast ? 1 : 0;
    st.x = e.clientX;
    st.air = Math.max(0, (groundAt(st.z) - e.clientY) / scale - CHAR * 0.5);
    st.vy = 0;
  }
});

window.addEventListener('mouseup', (e) => {
  if (boxDrag) boxEnd(e); // C3: letting go makes the box, also when it left the picture
  if (!drag) return;
  const { moved } = drag;
  drag = null;
  st.held = false;
  st.sway = 0; st.dragVx = 0;
  if (moved && st.air > 0) st.dropBounce = true; // bounce when it lands
  else if (moved) st.vy = 0.3 * JUMP_V; // dropped at ground level: bounce now
  if (!moved) {
    if (st.controlled) release();
    else if (NpcStatus.health(breaker.state()) !== 'ok') retryBrain();
    else takeControl();
  }
  if (e.target !== canvas) api.setClickThrough(true);
});

// ---------- messages from the main process ----------
api.on('summon', arrive);
api.on('dismiss', () => { stepping = false; leave(); });
api.on('step-out', stepOut);
api.on('talk', () => {
  // wait for the walk-in to finish before opening the text box
  const open = () => (st.mode === 'active' ? openInput() : st.mode === 'entering' ? setTimeout(open, 100) : null);
  open();
});
api.on('prefs', (prefs) => {
  st.alive = prefs.alive;
  st.mac = prefs.mac;
  st.voice = prefs.voice;
  st.debugSpeech = Boolean(prefs.debugSpeech);
  st.listen = Boolean(prefs.listen);
  st.voiceCfg = prefs.voiceCfg;
  st.systemLang = prefs.systemLang;
  timing.enable(prefs.timing);
  if (!prefs.voice) speaker.stop(); // muting mid-sentence stops at once
  if (prefs.camera !== st.camera) {
    st.camera = prefs.camera;
    if (!st.camera) stopCamera();
    else if (st.mode !== 'hidden') startCamera();
  }
});
api.on('heard', (text) => {
  // ignore the microphone while it is talking (any engine, or an effect) and for a moment
  // after: the recognizer hands over a phrase only once it has ended, so its own last
  // words can arrive just after it stopped
  if (st.mode !== 'active' || isSpeaking() || now - st.spokeAt < SELF_TAIL) return;
  if (screenShowing() && answersOffer(text)) return; // S30: before the email card, as when typed
  if (cardAnswers(text)) return; // E4: "send it" said while the card is open
  if (answersOffer(text)) return; // "yes" said to the showing offer (S22, S26)
  quietWords({ kind: 'heard', text }, () => proposeContact({ kind: 'heard', text }, () => proposeEmail({ kind: 'heard', text }, () => proposeDesk({ kind: 'heard', text }, () => proposeScreen({ kind: 'heard', text }, () => userTurn({ kind: 'heard', text })))))); // S28; E1 contacts; E3 email; S26: "open notes" said
});
// Push to talk (S15): the microphone is open now (chirp), and it stops talking when pressed.
api.on('cue', (name) => sfx(name, { cue: true }));
api.on('stop-talking', () => { if (isSpeaking()) hideBubble(); });
api.on('reset', () => {
  // a fresh conversation or another brain: nothing asked before may answer
  clearTurns();
  resetBreaker(false);
  st.plan++;
  stopMoving();
  st.markUntil = 0;
  hideBubble();
});
api.on('presence', onPresence);
api.on('reminder', queueReminder);
api.on('hub', queueHub);
api.on('quiet', onQuiet);
// S27a (FND-003): main cancelled the post offer because the Hub settings changed. Off the
// screen, with a note if it was showing; main would refuse a yes to it anyway.
// S27a (#7686, finding 2): main moved to another Hub or account. The notices still queued
// were about the old one: dropped. One on show loses its chips (a Reply would go to the new
// Hub's room of the same name); the words stay until they fade.
api.on('hub-reset', () => {
  hubEpoch++;
  hubQueue.length = 0;
  if (st.hub?.shown) {
    if (chipSpeech === speech) setChips([]);
    endHub();
  }
});
api.on('offer-gone', (gone) => {
  if (offer?.kind !== 'post' || offer.id !== gone?.id) return;
  const showing = offerShowing();
  offer = null;
  if (!showing) return;
  chips = [];
  hideBubble();
  showNote(gone.say || 'Not posted');
});
api.on('look', () => { // tray "Look now": the text box, with /look typed
  const open = () => {
    if (st.mode === 'entering') return setTimeout(open, 100);
    if (st.mode !== 'active') return;
    openInput();
    inputEl.value = '/look ';
    inputEl.setSelectionRange(inputEl.value.length, inputEl.value.length);
  };
  open();
});
api.on('retry', () => resetBreaker(true)); // tray "Retry now", or a new API key saved
api.on('note', (text) => { if (st.mode !== 'hidden') say(text); });
api.on('controls', () => { st.hintUntil = now + 8; });
api.on('blur', release);
