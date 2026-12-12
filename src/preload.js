const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('npc', {
  // overlay -> main
  setClickThrough: (on) => ipcRenderer.send('npc:click-through', on),
  setKeyboard: (on) => ipcRenderer.send('npc:keyboard', on),
  gone: () => ipcRenderer.send('npc:gone'),
  cameraFailed: () => ipcRenderer.send('npc:camera-failed'),
  chat: (event, body, requestId) => ipcRenderer.invoke('npc:chat', event, body, requestId),
  cancel: (requestId) => ipcRenderer.send('npc:cancel', requestId),
  // main -> overlay
  on: (channel, handler) => {
    if (!['summon', 'dismiss', 'talk', 'prefs', 'heard', 'note', 'controls', 'blur', 'reset'].includes(channel)) return;
    ipcRenderer.on(`npc:${channel}`, (_e, arg) => handler(arg));
  },
  // Brain settings window
  brainGet: () => ipcRenderer.invoke('brain:get'),
  brainModels: (form) => ipcRenderer.invoke('brain:models', form),
  brainTest: (form) => ipcRenderer.invoke('brain:test', form),
  brainSave: (form) => ipcRenderer.invoke('brain:save', form),
});
