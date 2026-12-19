// The speech sequencer: decides when a sentence may actually be spoken, so its
// first word is not clipped. Pure logic, no effects: npc.js injects the real
// speechSynthesis / AudioContext calls. Loads with a <script> tag and with require().
//
// Why it exists: Chromium can swallow the start of an utterance queued in the same
// instant as a cancel(), and a sleeping output device (USB and Bluetooth especially)
// eats the first word of whatever plays next. So: cancel only when something is
// really speaking or queued, wait a short beat after a real cancel before speaking,
// and wake the device with a silent buffer after a long silence. Every say()/stop()
// bumps a token, so a timer or wake-up that was superseded can never start a stale
// sentence late.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcSpeech = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const CANCEL_DELAY_MS = 150; // beat after a real cancel() before speak()
  const SILENCE_MS = 20000;    // after this much quiet, make sure the device is awake

  // deps: {
  //   now() -> ms timestamp,
  //   setTimeout(fn, ms) -> handle, clearTimeout(handle),
  //   isBusy() -> something is speaking or queued right now,
  //   cancel() -> drop whatever is speaking or queued,
  //   wake() -> Promise, wake the output device (silent buffer),
  //   speak(text, hooks) -> Promise, say the sentence; hooks.isCurrent() turns false
  //     once the sentence was replaced; hooks.onstart is forwarded; hooks.onvoice() is to
  //     be called when the sentence itself starts sounding (engines.js),
  //   onEvent?(what, extra) -> debug log,
  // }
  function create(deps) {
    let token = 0; // bumped by every say() and stop(): only the newest may speak
    let timer = null;
    let settle = () => {}; // the newest sentence's, see say()
    let lastSpeakAt = -Infinity; // the first sentence ever counts as after a long silence

    const log = (what, extra) => { if (deps.onEvent) deps.onEvent(what, extra); };
    const alive = (id) => id === token;

    async function run(id, text, hooks) {
      timer = null;
      if (!alive(id)) return;
      const silence = deps.now() - lastSpeakAt;
      if (silence > SILENCE_MS) {
        log('wake', { silence: Math.round(silence) });
        await deps.wake();
        if (!alive(id)) return; // replaced while waking: never start late
      }
      lastSpeakAt = deps.now();
      await deps.speak(text, hooks);
    }

    return {
      // Queue a sentence, returns its id. hooks: { onstart, onvoice, onsettled }.
      // For the turn timeline (N2): onvoice, the engine really started on this sentence and it
      // wasn't replaced; onsettled, once per say(): it started, or it never will (ended, failed,
      // replaced, stopped). Both only watch: one that throws is ignored.
      say(text, hooks = {}) {
        const id = ++token;
        settle(); // the sentence before this one
        const tell = (hook) => { try { if (hook) hook(); } catch { /* ignored */ } };
        let settled = false;
        const mine = settle = () => {
          if (settled) return;
          settled = true;
          tell(hooks.onsettled);
        };
        const onvoice = () => {
          if (settled) return; // also when it was replaced or stopped
          tell(hooks.onvoice);
          mine();
        };
        if (timer) { deps.clearTimeout(timer); timer = null; }
        const wasBusy = deps.isBusy();
        if (wasBusy) {
          deps.cancel();
          log('cancel', { id, speaking: true });
        }
        log('speak', { id, text: String(text).slice(0, 60), wasBusy });
        const fire = async () => {
          try { await run(id, text, { ...hooks, onvoice, isCurrent: () => alive(id) }); } finally { mine(); }
        };
        if (wasBusy) timer = deps.setTimeout(fire, CANCEL_DELAY_MS);
        else fire();
        return id;
      },

      // Stop now, and make sure nothing already queued starts later (mute, dismiss, hide).
      stop() {
        token++;
        settle();
        if (timer) { deps.clearTimeout(timer); timer = null; }
        if (deps.isBusy()) {
          deps.cancel();
          log('cancel', { stop: true, speaking: true });
        }
      },
    };
  }

  return { create, CANCEL_DELAY_MS, SILENCE_MS };
});
