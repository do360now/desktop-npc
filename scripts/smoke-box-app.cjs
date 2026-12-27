// Alternate Electron entry point only. No main.js and no brain: the real index.html, npc.js
// and style with the test preload (smoke-box-preload.cjs). Real mouse input drags a box on a
// fixed picture, then Enter sends it. Only for scripts/smoke-box.cjs.
const { app, BrowserWindow, ipcMain, nativeImage, session } = require('electron');
const assert = require('node:assert/strict');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const Screen = require('../src/core/screen.js');

const profile = process.env.AI01_PROFILE;
let blocked = false;
let chats = [];
let send = null;

// The box the test drags, as fractions of the 1280x720 picture, kept clear of the blue square
// and the red stripe (both on the left, at the top).
const FROM = { x: 0.35, y: 0.2 }, TO = { x: 1, y: 1 };

function setup() {
  assert.equal(process.platform, 'linux', 'smoke-box runs only on Linux');
  assert(profile && path.isAbsolute(profile) && path.basename(profile).startsWith('ai01-box-'));
  assert.equal(app.commandLine.getSwitchValue('user-data-dir'), profile);
  assert(process.env.XAUTHORITY, 'xvfb-run must set XAUTHORITY');
  assert(!process.env.WAYLAND_DISPLAY, 'no Wayland');
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
  app.whenReady().then(() => {
    session.defaultSession.webRequest.onBeforeRequest(({ url }, done) => {
      const cancel = !/^(file|data|blob|devtools):/.test(url);
      if (cancel) blocked = true;
      done({ cancel });
    });
  });
  ipcMain.on('smoke:chat', (_e, event) => chats.push(event));
  ipcMain.on('smoke:send', (_e, s) => { send = s; });
}

async function until(check) {
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await sleep(50);
  }
  throw new Error('UI timeout');
}

// The bubble glides in behind Ai-01 as it walks up, so the picture's place can still be moving
// when the first samples come in (T10 flake). Read it until it is the same in a few samples in
// a row, then drag at those coordinates.
async function settledRect(ui) {
  const read = () => ui(`(() => { const r = document.querySelector('#bubble img').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; })()`);
  let last = null, same = 0;
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    const r = await read();
    if (last && r.left === last.left && r.top === last.top && r.width === last.width && r.height === last.height) {
      if (++same >= 3) return r;
    } else {
      same = 0;
    }
    last = r;
    await sleep(50);
  }
  throw new Error('UI timeout: the picture never settled');
}

async function exercise() {
  const win = new BrowserWindow({
    width: 1280, height: 720, show: true,
    webPreferences: { preload: path.join(__dirname, 'smoke-box-preload.cjs'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  });
  await win.loadFile(path.join(__dirname, '../src/renderer/index.html'));
  const ui = (js) => win.webContents.executeJavaScript(js);

  console.log('SMOKE startup');
  win.webContents.send('npc:prefs', { alive: true, voice: false, mac: false, debugSpeech: false, listen: false, camera: false, voiceCfg: {}, systemLang: 'en-US', timing: false });
  win.webContents.send('npc:summon');
  await until(() => ui("document.querySelector('#bubble').textContent.includes('online')"));

  // Open the text box (the tray "Type to Ai-01"), then ask for the picture.
  win.webContents.send('npc:talk');
  await until(() => ui("document.querySelector('#ask-input').checkVisibility()"));
  await ui(`(() => {
    const input = document.querySelector('#ask-input');
    input.value = '/screen';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  })()`);
  await until(() => ui("document.querySelector('#bubble img') && true"));
  const input = () => ui("document.activeElement === document.querySelector('#ask-input')");

  // The picture as it is shown, once it has stopped moving, and the box the test will drag, in
  // its own area.
  const rect = await settledRect(ui);
  const px = (f) => rect.left + 2 + f * (rect.width - 4);
  const py = (f) => rect.top + 2 + f * (rect.height - 4);

  console.log('SMOKE drag');
  win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(px(FROM.x)), y: Math.round(py(FROM.y)), button: 'left', clickCount: 1 });
  win.webContents.sendInputEvent({ type: 'mouseMove', x: Math.round(px(TO.x)), y: Math.round(py(TO.y)) });
  win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(px(TO.x)), y: Math.round(py(TO.y)), button: 'left', clickCount: 1 });
  assert.equal(await input(), true, 'the text box keeps the focus after the drag');

  // The box is made a moment after the mouse-up: wait for it, and read the shown (cut) picture
  // before Enter, since the picture goes with the offer once the yes is sent.
  await until(() => ui("document.querySelector('#bubble').textContent.includes('Send only this part')"));
  const shown = await ui("document.querySelector('#bubble img').src");

  console.log('SMOKE send');
  await ui(`(() => {
    const input = document.querySelector('#ask-input');
    input.value = '';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  })()`);
  await until(() => chats.length === 1);

  // One chat, the boxed picture only, and main was told there is a box.
  assert.equal(chats.length, 1, 'exactly one chat call');
  assert.equal(send && send.boxed, true, 'screenSend got true for a box');
  assert.equal(chats[0].image, shown.slice(shown.indexOf(',') + 1), 'what is sent is what is shown');

  // The sent picture has the size B2 gives, and the box's colour only.
  const cut = nativeImage.createFromDataURL(`data:image/jpeg;base64,${chats[0].image}`);
  const expected = Screen.box(FROM, TO, { width: 1280, height: 720 });
  const size = cut.getSize();
  // the picture is shown scaled down, so the box's edges can land a pixel or two off B2's
  // exact result; the colours below pin the box far more tightly
  assert.ok(Math.abs(size.width - expected.width) <= 2 && Math.abs(size.height - expected.height) <= 2,
    `the size B2 gives (${size.width}x${size.height} vs ${expected.width}x${expected.height})`);
  const bmp = cut.toBitmap(); // BGRA, 4 bytes per pixel
  const { width, height } = size;
  const green = (r, g, b) => g > 100 && g > r + 60 && g > b + 60;
  for (let y = 20; y < height; y += 40) {
    for (let x = 20; x < width; x += 40) {
      const i = (y * width + x) * 4;
      assert.ok(green(bmp[i + 2], bmp[i + 1], bmp[i]), `a non-box colour at ${x},${y}`);
    }
  }

  assert.equal(blocked, false, 'no web request left the sandbox');
  console.log('SMOKE complete');
  app.quit();
}

async function main() {
  setup();
  await app.whenReady();
  await exercise();
}
main().catch((error) => {
  console.error(error.message);
  app.exit(1);
});
