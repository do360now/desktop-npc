const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('npc', {
  // overlay -> main
  setClickThrough: (on) => ipcRenderer.send('npc:click-through', on),
  setKeyboard: (on) => ipcRenderer.send('npc:keyboard', on),
  gone: () => ipcRenderer.send('npc:gone'),
  steppedOut: () => ipcRenderer.send('npc:stepped-out'), // S19: walked off for a screen move or a full-screen app
  cameraFailed: () => ipcRenderer.send('npc:camera-failed'),
  chat: (event, body, requestId) => ipcRenderer.invoke('npc:chat', event, body, requestId),
  cancel: (requestId) => ipcRenderer.send('npc:cancel', requestId),
  brainState: (state) => ipcRenderer.send('npc:brain-state', state),
  lookOnce: () => ipcRenderer.invoke('npc:look-once'),
  readClipboard: () => ipcRenderer.invoke('npc:clipboard'),
  replied: () => ipcRenderer.send('npc:replied'), // S15: a reply finished: wake mode's follow-up window
  speech: (info) => ipcRenderer.send('npc:speech', info), // S20: { id, started | ended, engine } for the bus
  turnTimed: (sample) => ipcRenderer.send('npc:turn-timed', sample), // N3: how long one turn took, only while switched on; enums and numbers
  reminderAct: (id, what) => ipcRenderer.invoke('reminder:act', id, what), // S18 chips: 'snooze' | 'done'
  hubDone: () => ipcRenderer.send('npc:hub-done'), // S21: a hub notice was told (or dropped)
  hubAct: (what, room) => ipcRenderer.invoke('hub:act', what, room), // S22 chips: 'open' | 'mute'
  hubPropose: (text) => ipcRenderer.invoke('hub:propose', text), // S22: /reply or @room -> an offer to confirm
  hubPost: (id) => ipcRenderer.invoke('hub:post', id), // S22: the user said yes
  hubCancel: (id) => ipcRenderer.invoke('hub:cancel', id),
  quietAsk: (event) => ipcRenderer.invoke('quiet:ask', event), // S28: "quiet for an hour" typed or said -> { matched }
  deskPropose: (event) => ipcRenderer.invoke('desk:propose', event), // S26: "open notes" typed or said -> an offer, or null
  deskOpen: (id) => ipcRenderer.invoke('desk:open', id), // S26: the user said yes; an offer id, never a path
  deskList: (event) => ipcRenderer.invoke('desk:list', event), // S32: "what's in notes" -> { say, aloud? }, or null
  deskFront: (event) => ipcRenderer.invoke('desk:front', event), // S32: "bring notes to the front" -> an offer, { say }, or null
  deskCancel: (id) => ipcRenderer.invoke('desk:cancel', id),
  screenPreview: (event) => ipcRenderer.invoke('screen:preview', event), // S30: "/screen" typed or said -> a picture to show, { say } or null
  screenSend: (id, boxed) => ipcRenderer.invoke('screen:send', id, boxed), // S30: the user said yes; an offer id only, and whether a box is on it (C3)
  screenPlace: (id, x, y) => ipcRenderer.invoke('screen:place', id, x, y), // S31: fractions of that picture -> a place on the overlay, or { say }; draws a mark, never a click
  screenCancel: (id) => ipcRenderer.invoke('screen:cancel', id),
  clickGo: (id) => ipcRenderer.invoke('click:go', id), // S33: the user said "click it"; an offer id only
  clickCancel: (id) => ipcRenderer.invoke('click:cancel', id),
  contactsPropose: (event) => ipcRenderer.invoke('contacts:propose', event), // E1: "add Test, test@example.com" -> an echo, { error } or null
  contactsAnswer: (id) => ipcRenderer.invoke('contacts:answer', id), // E1: the user said yes; an offer id only
  contactsCancel: (id) => ipcRenderer.invoke('contacts:cancel', id),
  privateKeep: (id) => ipcRenderer.invoke('private:keep', id), // rsi-ai01: yes to a private-looking note or reminder; an offer id only
  privateDrop: (id) => ipcRenderer.invoke('private:drop', id),
  emailPropose: (event) => ipcRenderer.invoke('email:propose', event), // E3: "email Ann that ..." -> { say }, { writing } or null; the draft comes as 'email-card'
  emailSend: (approval) => ipcRenderer.invoke('email:send', approval), // E4: { draftId, revision } only, never the text
  emailDrop: (id) => ipcRenderer.invoke('email:drop', id),
  emailEdit: (change) => ipcRenderer.invoke('email:edit', change), // E4: { draftId, revision, instruction }
  // main -> overlay
  on: (channel, handler) => {
    if (!['summon', 'dismiss', 'talk', 'prefs', 'heard', 'note', 'controls', 'blur', 'reset', 'retry', 'presence', 'look', 'voice-progress', 'voice-status', 'cue', 'stop-talking', 'reminder', 'step-out', 'hub', 'quiet', 'offer-gone', 'hub-reset', 'email-card', 'email-gone'].includes(channel)) return;
    ipcRenderer.on(`npc:${channel}`, (_e, arg) => handler(arg));
  },
  // Brain settings window
  brainGet: () => ipcRenderer.invoke('brain:get'),
  brainModels: (form) => ipcRenderer.invoke('brain:models', form),
  brainTest: (form) => ipcRenderer.invoke('brain:test', form),
  brainSave: (form) => ipcRenderer.invoke('brain:save', form),
  brainSaveIdle: (form) => ipcRenderer.invoke('brain:save-idle', form),
  brainTestIdle: (form) => ipcRenderer.invoke('brain:test-idle', form),
  chatgptSignIn: (form) => ipcRenderer.invoke('chatgpt:sign-in', form),
  chatgptCancel: () => ipcRenderer.send('chatgpt:cancel'),
  chatgptSignOut: () => ipcRenderer.invoke('chatgpt:sign-out'),
  // Voice settings window
  voiceGet: () => ipcRenderer.invoke('voice:get'),
  voiceSave: (form) => ipcRenderer.invoke('voice:save', form),
  voiceRecognizers: () => ipcRenderer.invoke('voice:recognizers'), // S15: [culture names] for Listening language
  voiceStatus: () => ipcRenderer.invoke('voice:status'),
  voiceInstall: () => ipcRenderer.invoke('voice:install'),
  voiceInstallCancel: () => ipcRenderer.invoke('voice:install-cancel'),
  voiceRemove: () => ipcRenderer.invoke('voice:remove'),
  // Voice engines (S13), overlay and voice window: one sentence -> audio, made in main
  voiceSynth: (text, requestId, cfg) => ipcRenderer.invoke('voice:synth', text, requestId, cfg),
  voiceCancel: (requestId) => ipcRenderer.send('voice:cancel', requestId),
  // Memory window (S17)
  memoryGet: () => ipcRenderer.invoke('memory:get'),
  memoryDelete: (id) => ipcRenderer.invoke('memory:delete', id),
  memoryClear: () => ipcRenderer.invoke('memory:clear'),
  memoryEnable: (on) => ipcRenderer.invoke('memory:enable', on),
  onMemoryChanged: (handler) => ipcRenderer.on('memory:changed', () => handler()),
  // Reminders window (S18)
  // Hub window (S21)
  hubGet: () => ipcRenderer.invoke('hub:get'),
  hubRooms: (form) => ipcRenderer.invoke('hub:rooms', form),
  hubSave: (form) => ipcRenderer.invoke('hub:save', form),
  hubForget: () => ipcRenderer.invoke('hub:forget'),
  remindersGet: () => ipcRenderer.invoke('reminders:get'),
  remindersCancel: (id) => ipcRenderer.invoke('reminders:cancel', id),
  onRemindersChanged: (handler) => ipcRenderer.on('reminders:changed', () => handler()),
  // App context window (S19)
  appsGet: () => ipcRenderer.invoke('apps:get'),
  appsSave: (form) => ipcRenderer.invoke('apps:save', form),
  onAppsChanged: (handler) => ipcRenderer.on('apps:changed', () => handler()),
  // Desk window (S26): the path comes from the file dialog main opens, never from the page
  deskGet: () => ipcRenderer.invoke('desk:get'),
  deskAdd: (kind) => ipcRenderer.invoke('desk:add', kind),
  deskRename: (id, name) => ipcRenderer.invoke('desk:rename', id, name),
  deskRemove: (id) => ipcRenderer.invoke('desk:remove', id),
  deskTick: (id, on) => ipcRenderer.invoke('desk:tick', id, on),
  onDeskChanged: (handler) => ipcRenderer.on('desk:changed', () => handler()),
  // the Contacts window (E1)
  contactsGet: () => ipcRenderer.invoke('contacts:get'),
  contactsAdd: (name, address) => ipcRenderer.invoke('contacts:add', name, address),
  contactsRename: (id, name) => ipcRenderer.invoke('contacts:rename', id, name),
  contactsRemove: (id) => ipcRenderer.invoke('contacts:remove', id),
  onContactsChanged: (handler) => ipcRenderer.on('contacts:changed', () => handler()),
  // the Email settings window (E2): a password goes in, never comes back out
  mailGet: () => ipcRenderer.invoke('mail:get'),
  mailSave: (form) => ipcRenderer.invoke('mail:save', form),
  mailTestPropose: (contactId) => ipcRenderer.invoke('mail:test-propose', contactId),
  mailTestSend: (id) => ipcRenderer.invoke('mail:test-send', id),
  mailTestCancel: (id) => ipcRenderer.invoke('mail:test-cancel', id),
  onMailChanged: (handler) => ipcRenderer.on('mail:changed', () => handler()),
  // Activity window
  activityGet: () => ipcRenderer.invoke('activity:get'),
  activityTiming: (on) => ipcRenderer.invoke('activity:timing', on), // N3: measure turns, or stop and forget
  // Setup check window
  doctorRun: () => ipcRenderer.invoke('doctor:run'),
  openSetup: () => ipcRenderer.send('doctor:setup'),
  copy: (text) => ipcRenderer.send('app:copy', text),
  // First-run "Give Ai-01 a brain" window
  setupGet: () => ipcRenderer.invoke('setup:get'),
  setupCheck: () => ipcRenderer.invoke('setup:check'),
  setupOllamaSite: () => ipcRenderer.send('setup:ollama-site'),
  setupCloud: () => ipcRenderer.send('setup:cloud'),
  setupLater: () => ipcRenderer.send('setup:later'),
});
