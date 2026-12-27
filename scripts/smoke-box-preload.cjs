// A test preload in place of src/preload.js. No main.js and no brain: it hands the renderer
// one fixed picture for /screen, records what is sent, and answers nothing. Only for
// scripts/smoke-box.cjs, never shipped.
const { contextBridge, ipcRenderer } = require('electron');

// The picture: 1280x720, green everywhere, a blue square top-left and a red stripe down the
// left, each only outside the box the test drags (the lower-right part of the picture).
const shot = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#00a000';
  ctx.fillRect(0, 0, 1280, 720);
  ctx.fillStyle = '#0000c0';
  ctx.fillRect(0, 0, 160, 160);
  ctx.fillStyle = '#c00000';
  ctx.fillRect(0, 0, 260, 720);
  return canvas.toDataURL('image/jpeg', 0.92);
})();

const noop = () => {};
const nothing = () => Promise.resolve(null);
const CHANNELS = ['summon', 'dismiss', 'talk', 'prefs', 'heard', 'note', 'controls', 'blur', 'reset', 'retry', 'presence', 'look', 'voice-progress', 'voice-status', 'cue', 'stop-talking', 'reminder', 'step-out', 'hub', 'quiet', 'offer-gone', 'hub-reset', 'email-card', 'email-gone'];

contextBridge.exposeInMainWorld('npc', {
  // overlay -> main
  setClickThrough: noop,
  setKeyboard: noop,
  gone: noop,
  steppedOut: noop,
  cameraFailed: noop,
  chat: (event) => { ipcRenderer.send('smoke:chat', event); return new Promise(() => {}); }, // never answered
  cancel: noop,
  brainState: noop,
  lookOnce: nothing,
  readClipboard: () => Promise.resolve(''),
  replied: noop,
  speech: noop,
  turnTimed: noop,
  reminderAct: nothing,
  hubDone: noop,
  hubAct: nothing,
  hubPropose: nothing,
  hubPost: nothing,
  hubCancel: nothing,
  quietAsk: nothing,
  deskPropose: nothing,
  deskOpen: nothing,
  deskList: nothing,
  deskFront: nothing,
  deskCancel: nothing,
  screenPreview: () => Promise.resolve({ id: 's1', app: 'Test', image: shot, question: 'what is this', until: Date.now() + 30000 }),
  screenSend: (id, boxed) => { ipcRenderer.send('smoke:send', { id, boxed }); return Promise.resolve({ ok: true }); },
  screenPlace: nothing,
  screenCancel: noop,
  clickGo: nothing,
  clickCancel: noop,
  contactsPropose: nothing,
  contactsAnswer: nothing,
  contactsCancel: nothing,
  privateKeep: nothing,
  privateDrop: noop,
  emailPropose: nothing,
  emailSend: nothing,
  emailDrop: noop,
  emailEdit: nothing,
  voiceSynth: nothing,
  voiceCancel: noop,
  copy: noop,
  // main -> overlay
  on: (channel, handler) => {
    if (!CHANNELS.includes(channel)) return;
    ipcRenderer.on(`npc:${channel}`, (_e, arg) => handler(arg));
  },
});
