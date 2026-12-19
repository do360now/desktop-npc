// Alternate Electron entry point only. No smoke flags or test IPC in the shipped app.
const { app, BrowserWindow, Menu, globalShortcut, session } = require('electron');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { setTimeout: sleep } = require('node:timers/promises');
const Mail = require('../src/mail.js');
const { NO } = require('../src/core/drafts.js');
const { draft: expectedDraft } = require('./smoke-email-fixture.cjs');

const profile = process.env.AI01_PROFILE;
const baseUrl = process.env.AI01_MOCK;
const password = process.env.AI01_FAKE_PASSWORD;
const attempts = [];
let tray, releaseSend, blocked = false;

function setup() {
  assert(profile && path.isAbsolute(profile) && path.basename(profile).startsWith('ai01-email-'));
  assert.equal(app.commandLine.getSwitchValue('user-data-dir'), profile);
  assert.match(baseUrl, /^http:\/\/127\.0\.0\.1:\d+\/v1$/);
  assert(password && process.env.AI01_FAKE_LOGIN && !app.isPackaged);
  app.setPath('userData', profile);
  app.setPath('sessionData', profile);
  const write = (name, data) => fs.writeFileSync(path.join(profile, name + '.json'), JSON.stringify(data), { flag: 'wx' });
  // Startup also refreshes the Ollama model list. Keep that probe on the mock.
  write('brain', { active: 'local', providers: { local: { baseUrl, model: 'mock' }, ollama: { baseUrl } } });
  write('screens', { follow: false, duck: false });
  write('voice', { sfx: false });
  write('hub', { enabled: false });
  write('contacts', { contacts: [{ id: 'c1', name: 'Ann', address: 'first@example.invalid' }] });
  const mail = Mail.normalizeSettings({ host: 'smtp.invalid', login: process.env.AI01_FAKE_LOGIN, from: 'sender@example.invalid', stamp: 'fake' });
  write('mail', { ...mail, verified: Mail.fingerprint(mail) });

  // No keyring, SMTP or global keyboard hooks. Keep the real sender and IPC guards.
  require('../src/core/vault.js').createVault = ({ empty }) => ({
    refresh() {}, available: () => true, known: () => true, value: () => empty === '' ? password : empty,
  });
  Mail.passwordStorable = () => true;
  require('nodemailer').createTransport = (options) => ({
    async sendMail(message) {
      attempts.push(message);
      assert.equal(options.auth.pass, password);
      assert.equal(options.auth.user, mail.login);
      if (attempts.length === 1) return new Promise((resolve) => { releaseSend = resolve; });
      throw Object.assign(new Error(password + ' ' + message.to[0].address), { code: 'EAUTH' });
    },
  });
  globalShortcut.register = () => true;
  const build = Menu.buildFromTemplate;
  Menu.buildFromTemplate = (items) => {
    if (items.some((item) => item.label === 'Type to Ai-01')) {
      // Invoke the app's callbacks below, without exposing other integrations in the tray.
      tray = items;
      for (const item of items) {
        if (item.checked && /^(Speak aloud|Alive )/.test(item.label)) item.click({ checked: false });
      }
      return build.call(Menu, []);
    }
    return build.call(Menu, items);
  };
  const fetch = globalThis.fetch;
  globalThis.fetch = (url, init) => {
    if (![baseUrl + '/chat/completions', baseUrl + '/api/tags'].includes(url)) {
      blocked = true;
      throw new Error('unexpected endpoint');
    }
    return fetch(url, { ...init, redirect: 'error' });
  };
  app.on('web-contents-created', (_, contents) => {
    contents.on('console-message', (event) => console.log(event.message));
  });
  app.whenReady().then(() => {
    session.defaultSession.webRequest.onBeforeRequest(({ url }, done) => {
      const cancel = !/^(file|data|blob|devtools):/.test(url);
      if (cancel) blocked = true;
      done({ cancel });
    });
  });
}

async function until(check) {
  const end = Date.now() + 10000;
  while (Date.now() < end) {
    const result = await check();
    if (result) return result;
    await sleep(50);
  }
  throw new Error('UI timeout');
}

const page = (file) => until(() => BrowserWindow.getAllWindows().find((win) =>
  win.webContents.getURL().endsWith('/' + file) && !win.webContents.isLoading() && win.isVisible()));

async function exercise() {
  console.log('SMOKE startup');
  const overlay = await page('index.html');
  assert.equal(app.getPath('userData'), profile);
  const ui = (js) => overlay.webContents.executeJavaScript(js);
  await ui(`window.npc.on('email-card', ({card}) => {
    if (card) window.approval = { draftId: card.draftId, revision: card.revision };
  })`);
  async function draft(number, address) {
    tray.find((item) => item.label === 'Type to Ai-01').click();
    await until(() => ui("document.querySelector('#ask-input').checkVisibility()"));
    await ui(`{
      const input = document.querySelector('#ask-input');
      input.value = 'email Ann that the build is ready, ask extra@example.invalid';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    }`);
    await until(() => ui("document.querySelector('#card-send').checkVisibility() && !document.querySelector('#card-send').disabled"));
    const shown = await ui(`['name', 'address', 'subject', 'body'].map(id => {
      const field = document.getElementById('card-' + id);
      return field.checkVisibility() && field.textContent;
    })`);
    const expected = expectedDraft(number);
    assert.deepEqual(shown, ['Ann', '<' + address + '>', expected.subject, expected.body + '\n\n— Ai-01']);
    return { to: [{ name: shown[0], address: shown[1].slice(1, -1) }], subject: shown[2], text: shown[3] };
  }
  const click = (id) => ui(`document.getElementById('${id}').click()`);
  const visible = (id, text) => until(() => ui(`{
    const el = document.getElementById('${id}');
    el.checkVisibility() && el.textContent === ${JSON.stringify(text)};
  }`));
  const closed = () => until(() => ui("document.getElementById('card').hidden"));
  const replay = () => ui('window.npc.emailSend(window.approval)');

  console.log('SMOKE cancel');
  await draft(1, 'first@example.invalid');
  await click('card-drop');
  await closed();
  await visible('note', 'Not sent');
  assert.equal((await replay()).say, NO.gone);
  assert.equal(attempts.length, 0);

  console.log('SMOKE change contact');
  await draft(2, 'first@example.invalid');
  tray.find((item) => item.label?.startsWith('Email:')).submenu.find((item) => item.label?.startsWith('Contacts...')).click();
  const contacts = await page('contacts.html');
  const edit = (js) => contacts.webContents.executeJavaScript(js);
  await until(() => edit("document.querySelector('#list .path')?.textContent === 'first@example.invalid'"));
  await edit("document.querySelector('#list button:last-child').click()");
  await until(() => edit("document.querySelector('#empty').checkVisibility()"));
  await edit(`
    document.querySelector('#new-name').value = 'Ann';
    document.querySelector('#new-address').value = 'new@example.invalid';
    document.querySelector('#add').requestSubmit();
  `);
  await until(() => edit("document.querySelector('#list .path')?.textContent === 'new@example.invalid'"));
  contacts.close();
  assert.equal(await ui("document.getElementById('card-address').textContent"), '<first@example.invalid>');
  await click('card-send');
  await visible('bubble', NO.contact('Ann'));
  assert.equal(attempts.length, 0);
  await click('card-drop');
  await closed();

  console.log('SMOKE double approval');
  const approved = await draft(3, 'new@example.invalid');
  assert.equal(attempts.length, 0);
  await click('card-send');
  await visible('card-state', 'Sending...');
  assert(await ui("document.getElementById('card-send').disabled"));
  await click('card-send');
  // Also race an approval through the real preload while the button is disabled.
  assert.equal((await replay()).say, NO.sending);
  assert.equal(attempts.length, 1);
  const [{ to, subject, text }] = attempts;
  assert.deepEqual({ to, subject, text }, approved);
  releaseSend();
  await closed();
  await visible('bubble', 'Sent to Ann.');

  console.log('SMOKE failed send');
  await draft(4, 'new@example.invalid');
  assert.equal(attempts.length, 1);
  await click('card-send');
  await closed();
  await visible('bubble', Mail.SAY.auth);
  assert.equal((await replay()).say, NO.gone);
  await sleep(500);
  assert.equal(attempts.length, 2);
  assert.equal(blocked, false);
  console.log('SMOKE complete');
}

async function main() {
  setup();
  require('../src/main.js');
  await app.whenReady();
  await exercise();
  app.quit();
}
// Exception messages can contain full card data. The parent reports the last stage.
main().catch(() => app.exit(1));
