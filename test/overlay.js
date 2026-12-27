// Runs the real functions out of src/renderer/npc.js (it has no exports), with the real turn
// manager, speech.js, engines.js and turn timeline, on a fake clock with a fake voice.
// Not a test itself: for lost-reply.test.js and turn-wiring.test.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const NpcSpeech = require('../src/core/speech.js');
const NpcEngines = require('../src/core/engines.js');
const NpcVoices = require('../src/core/voices.js');
const NpcTurns = require('../src/core/turns.js');
const NpcTurnTiming = require('../src/core/turn-timing.js');
const NpcChips = require('../src/core/chips.js');
const NpcCourier = require('../src/core/courier.js');
const NpcDesk = require('../src/core/desk.js');
const NpcClick = require('../src/core/click.js');
const NpcScreen = require('../src/core/screen.js');
const NpcPoint = require('../src/core/point.js');

const source = fs.readFileSync(path.join(__dirname, '../src/renderer/npc.js'), 'utf8').replace(/\r\n/g, '\n');
const real = (name) => {
  const m = source.match(new RegExp(`^(?:async )?function ${name}\\([\\s\\S]*?^}`, 'm'));
  assert.ok(m, `${name} is in npc.js`);
  return m[0];
};
const line = (start) => (source.match(new RegExp(`^${start}\\b.*$`, 'm')) || [''])[0];
const state = ['let unsaid', 'let offer', 'let answering', 'const offerShowing', 'const offerOpen', 'const screenShowing', 'const clickShowing',
  'const PART_HINT', 'const PART_NOCLICK', 'const BOX_FAIL', 'const BOX_SMALL', 'const BOX_YES'].map(line).join('\n');
const block = (start, end) => { // a const of more than one line
  const from = source.indexOf(`\n${start}`);
  assert.ok(from >= 0, `${start} is in npc.js`);
  return source.slice(from, source.indexOf(end, from) + end.length);
};
const OFFERS = ['dropOffer', 'cancelOffer', 'showOffer', 'showPostOffer', 'showPrivateOffer', 'showClickOffer', 'answerOffer', 'answersOffer', 'showChip'];
// C3: the box the user drags on a screen offer's picture, run as the real functions.
const BOX = ['showScreenOffer', 'putShot', 'boxText', 'boxFraction', 'boxStart', 'boxMove', 'boxEnd', 'drawBoxFrame', 'removeBoxFrame', 'dropBoxDrag', 'cutBox', 'boxMade', 'boxToWhole', 'dropShot', 'answerScreen', 'ownHeld', 'enterOwn', 'leaveOwn', 'enterShot', 'leaveShot', 'setChips', 'chipsShowing', 'syncChips'];
const maybe = (name) => (source.includes(`function ${name}(`) ? real(name) : '');

// voice: speaks for `talk` ms, its start `lag` ms after being asked. wake: ms to wake the device.
// starts: how often the voice says it started. engine 'kokoro' with synth: a neural voice,
// whose sentences play like the system voice's. timing: options for the turn timeline (N2).
function app({ voice = true, lag = 20, talk = 1000, wake = 5, starts = 1, engine = 'system', synth = async (text) => text, timing = {} } = {}) {
  const clock = { now: 0, timers: [] };
  const later = (fn, ms = 0) => { const t = { fn, at: clock.now + ms }; clock.timers.push(t); return t; };
  const flush = () => new Promise((done) => setImmediate(done));
  const sleep = (ms) => new Promise((done) => later(done, ms));
  async function run(ms) {
    const end = clock.now + ms;
    await flush();
    for (;;) {
      const next = clock.timers.filter((t) => t.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      clock.timers.splice(clock.timers.indexOf(next), 1);
      clock.now = Math.max(clock.now, next.at);
      next.fn();
      await flush();
    }
    clock.now = end;
  }

  const log = []; // [ms, what, text]
  const note = (what, text) => log.push([clock.now, what, text]);
  let talking = null;
  const bubbleEl = {
    hidden: true, text: '', append() {},
    get textContent() { return this.text; },
    set textContent(t) { this.text = t; note('bubble', t); },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }),
  };
  const speak = async (text, hooks) => {
    const me = talking = {};
    await sleep(lag);
    if (talking !== me) return;
    note('voice', text);
    for (let i = 0; i < starts; i++) if (hooks.onstart) hooks.onstart();
    await sleep(talk);
    if (talking === me) { talking = null; note('voice end', text); }
  };
  const answers = []; // resolvers of api.chat, in order
  const chats = []; // what went to api.chat
  const cutResult = { data: 'data:image/jpeg;base64,AAAA' }; // what the fake canvas toDataURL gives (the box test changes it)
  const element = (tag = '') => (tag === 'canvas'
    ? { width: 0, height: 0, getContext: () => ({ imageSmoothingEnabled: false, drawImage() {} }), toDataURL: () => { if (cutResult.throw) throw new Error('cut'); return cutResult.data; } }
    : { style: {}, className: '', alt: '', src: '', hidden: false, tagName: String(tag).toUpperCase(), textContent: '', disabled: false,
      naturalWidth: 0, naturalHeight: 0, parentElement: null,
      append() {}, remove() {}, removeAttribute() {}, addEventListener() {}, setAttribute() {}, click() {}, replaceChildren() {},
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }) });
  const env = {
    sleep, setTimeout: later, bubbleEl, note, NpcChips, NpcCourier, NpcDesk, NpcClick, NpcScreen, NpcPointCore: NpcPoint, Date: { now: () => clock.now },
    screenSends: [], clickThrough: [], placeArgs: null, placeCalls: 0,
    codeEl: {}, chipsEl: element(), st: { voice, voiceCfg: { engine }, quiet: false, mode: 'active', x: 0, z: 0, plan: 0 },
    window: { innerWidth: 1000, speechSynthesis: { get speaking() { return Boolean(talking); }, pending: false, cancel() { talking = null; } } },
    document: { createElement: element }, markEl: element(),
    performance: { now: () => clock.now }, clearTimeout: (t) => { const i = clock.timers.indexOf(t); if (i >= 0) clock.timers.splice(i, 1); },
    NpcSpeech, NpcVoices, wakeAudio: () => sleep(wake),
    timing: NpcTurnTiming.create({ clock: () => clock.now, ...timing }),
    turns: NpcTurns.create(),
    voiceEngines: NpcEngines.create({
      engines: { system: { speak: (text, cfg, signal, hooks) => speak(text, hooks) }, kokoro: { synth } },
      play: (audio, signal, hooks) => speak(audio, hooks),
      onError: () => 'My new voice is not working.',
    }),
    api: {
      chat: (...args) => { chats.push(args); note('sent', args[0].text); return new Promise((done) => answers.push(done)); },
      screenPlace: (...args) => { env.placeArgs = args; env.placeCalls++; return new Promise((done) => { env.placed = done; }); },
      screenSend: (...args) => { env.screenSends.push(args); return Promise.resolve({ ok: true }); },
      screenCancel: (id) => note('screen cancel', id),
      setClickThrough: (on) => env.clickThrough.push(on),
      clickCancel() {},
      cancel: (id) => note('cancel', id),
      speech: (info) => note('speech', JSON.stringify(info)),
      privateDrop() {}, hubDone: () => note('hub done', ''), brainState() {},
      replied: () => note('replied', ''),
      hubPost: () => { note('post', ''); return new Promise((done) => { env.posted = done; }); },
      hubCancel: () => note('post cancelled', ''),
    },
  };
  const body = `
    let speech = 0, speechDone = Promise.resolve(), now = 0, overChips = false, overOwn = null, generation = 0, codeSpeech = -1, hubEpoch = 0;
    ${state}
    const slog = () => {}, stopMoving = () => {}, cameraFor = () => ({}), clamp = (v) => v, showNote = (t) => note('note', t);
    const dropClipOffer = () => {};
    const release = () => {}, stopCamera = () => {}, moveTo = async () => {}, hubQueue = [], FAR = 9, console = { log() {} };
    const syncBrainState = () => {}, setMood = () => {}, sfx = () => {}, rand = (a) => a;
    const breaker = { report: () => ({ wait: null }) };
    const endReminder = () => {};
    let chips = [], shotImg = null, speakCtl = null, playing = null, spoken = 0, proposing = false, hubbing = false;
    let boxDrag = null, boxFrameEl = null, drag = null;
    const sentBoxes = {};
    ${line('const isSpeaking')}
    ${block('const speaker = NpcSpeech.create({', '\n});')}
    ${block('const hubFree', ';\n')}
    let clickAsk = true;
    const NpcPoint = { wantsClick: () => clickAsk, fromBox: NpcPointCore.fromBox }; // asked only for a turn with a picture and a spot
    const MARK_SECONDS = 4;
    ${['say', 'hideBubble', 'showThinking', 'quiet', 'ask', 'present', 'pointAt', 'play', 'leave', 'clearTurns', 'thinking',
    'dropScreenOffer', 'setResting', 'quietLine', 'onPresence', 'onQuiet', 'stopVoice',
    'userTurn', 'presentHub', 'endHub', 'deliverHub', 'dueLabel', ...OFFERS, ...BOX].map(real).join('\n')}
    ${['clearToSend', 'settleOffer', 'userTurnOpen', 'watchReply'].map(maybe).join('\n')}
    return { say, hideBubble, quiet, ask, answersOffer, showPostOffer, onPresence, onQuiet, userTurn, speaker, clear: clearTurns, leave,
      showScreenOffer, boxText, boxFraction, boxStart, boxMove, boxEnd, boxMade, boxToWhole, dropShot, dropBoxDrag, answerOffer, showClickOffer, dropScreenOffer,
      ownHeld, enterOwn, leaveOwn, enterShot, leaveShot, setChips, chipsShowing, syncChips,
      getShot: () => shotImg, getOffer: () => offer, getBox: () => boxDrag, getFrame: () => boxFrameEl, getSentBoxes: () => sentBoxes,
      setOverOwn: (v) => { overOwn = v; },
      setDrag: (v) => { drag = v; },
      setClickAsk: (v) => { clickAsk = v; },
      hub: (n) => { hubQueue.push({ ...n, epoch: hubEpoch }); return deliverHub(); }, moveHub: () => { hubEpoch++; } };`;
  const fns = new Function(...Object.keys(env), body)(...Object.values(env));
  return Object.assign(env, fns, {
    log, run, chats, answers, cutResult,
    type: (text, more) => fns.userTurn({ kind: 'typed', text, ...more }),
    answer: (say, more) => answers.shift()({ ok: true, say, actions: [], ...more }),
    at: (what, text) => { const e = log.find((l) => l[1] === what && l[2] === text); return e ? e[0] : null; },
  });
}

module.exports = { app, source };
