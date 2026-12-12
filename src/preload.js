const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('npc', {
  // overlay -> main
  setClickThrough: (on) => ipcRenderer.send('npc:click-through', on),
  setKeyboard: (on) => ipcRenderer.send('npc:keyboard', on),
  gone: () => ipcRenderer.send('npc:gone'),
  cameraFailed: () => ipcRenderer.send('npc:camera-failed'),
  chat: (event, body, requestId) => ipcRenderer.invoke('npc:chat', event, body, requestId),
  cancel: (requestId) => ipcRenderer.send('npc:cancel', requestId),
  brainState: (state) => ipcRenderer.send('npc:brain-state', state),
  lookOnce: () => ipcRenderer.invoke('npc:look-once'),
  readClipboard: () => ipcRenderer.invoke('npc:clipboard'),
  // main -> overlay
  on: (channel, handler) => {
    if (!['summon', 'dismiss', 'talk', 'prefs', 'heard', 'note', 'controls', 'blur', 'reset', 'retry', 'presence', 'look'].includes(channel)) return;
    ipcRenderer.on(`npc:${channel}`, (_e, arg) => handler(arg));
  },
  // Brain settings window
  brainGet: () => ipcRenderer.invoke('brain:get'),
  brainModels: (form) => ipcRenderer.invoke('brain:models', form),
  brainTest: (form) => ipcRenderer.invoke('brain:test', form),
  brainSave: (form) => ipcRenderer.invoke('brain:save', form),
  brainSaveIdle: (form) => ipcRenderer.invoke('brain:save-idle', form),
  brainTestIdle: (form) => ipcRenderer.invoke('brain:test-idle', form),
  // Voice settings window
  voiceGet: () => ipcRenderer.invoke('voice:get'),
  voiceSave: (form) => ipcRenderer.invoke('voice:save', form),
  // Activity window
  activityGet: () => ipcRenderer.invoke('activity:get'),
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
