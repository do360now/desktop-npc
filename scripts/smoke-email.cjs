// Node owns the profile, server and diagnostics even if the Electron process crashes.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

const secret = 'ai01-smoke-password';
const login = 'ai01-smoke-login';
const sensitive = (s) => /[\w.+%-]+@[\w.-]+\.[a-z]+/i.test(s) || s.includes(secret) || s.includes(login);

async function run() {
  if (process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY) {
    throw new Error('UI UNVERIFIED: no display. Try xvfb-run -a npm run smoke:email.');
  }
  // Do not invoke electron's auto-downloader.
  const pkg = path.dirname(require.resolve('electron/package.json'));
  const binary = process.env.ELECTRON_OVERRIDE_DIST_PATH
    ? path.join(process.env.ELECTRON_OVERRIDE_DIST_PATH, 'electron')
    : path.join(pkg, 'dist', fs.readFileSync(path.join(pkg, 'path.txt'), 'utf8').trim());
  fs.accessSync(binary, fs.constants.X_OK);

  const { start } = await import('./mock-brain.mjs');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-email-'));
  let mock, drafts = 0, leaked = false;
  try {
    mock = await start({ port: 0, reply(request, headers) {
      if (sensitive(JSON.stringify([request, headers])) || headers.authorization) leaked = true;
      const prompt = request.messages.at(-1).content;
      if (request.model !== 'mock' || !prompt.includes('Write an email to Ann.') || !prompt.includes('[address]')) {
        throw new Error('unexpected draft');
      }
      drafts++;
      return JSON.stringify({ subject: 'Build ' + drafts, body: 'Hello Ann,\nThe build is ready.' });
    } });

    // No inherited keys, proxy settings, Node hooks, real home or app profile.
    const env = { HOME: profile, USERPROFILE: profile, APPDATA: profile, LOCALAPPDATA: profile,
      AI01_PROFILE: profile, AI01_MOCK: mock.url, AI01_FAKE_PASSWORD: secret, AI01_FAKE_LOGIN: login, AI01_DEBUG_BUS: '1' };
    for (const key of ['PATH', 'SystemRoot', 'LANG', 'DISPLAY', 'WAYLAND_DISPLAY', 'XDG_RUNTIME_DIR', 'XAUTHORITY']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const child = spawn(binary, [path.join(__dirname, 'smoke-email-app.cjs'), '--user-data-dir=' + profile,
      '--disable-background-networking', '--mute-audio', '--disable-gpu'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
    const diagnostics = { stdout: '', stderr: '' };
    for (const name of Object.keys(diagnostics)) {
      const pipe = child[name];
      pipe.setEncoding('utf8');
      pipe.on('data', (chunk) => { diagnostics[name] += chunk; });
    }
    const stop = () => child.kill('SIGKILL');
    const timer = setTimeout(stop, 45000);
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    let status;
    try { [status] = await once(child, 'close'); }
    finally {
      clearTimeout(timer);
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
    }
    if (leaked || Object.values(diagnostics).some(sensitive)) throw new Error('Privacy check failed. Output withheld.');
    // The strict bus must report each outcome, with no draft or recipient fields.
    const outcomes = diagnostics.stdout.split(/\r?\n/).filter((line) => line.startsWith('[bus] email '));
    const stages = diagnostics.stdout.match(/^SMOKE [a-z -]+$/gm) || [];
    if (status !== 0 || !stages.includes('SMOKE complete') || drafts !== 4 || mock.requests.ok !== 4) {
      throw new Error('UI UNVERIFIED at ' + (stages.at(-1) || 'Electron startup') + '. Raw diagnostics withheld.');
    }
    if (outcomes.length !== 2 || outcomes[0] !== '[bus] email {"ok":true,"class":"sent"}' ||
        outcomes[1] !== '[bus] email {"ok":false,"class":"auth"}') {
      throw new Error('UI UNVERIFIED. Unexpected email outcome metadata.');
    }
    console.log('Cancel → “Not sent”. Changed address → refusal. No mail attempts.');
    console.log('Double approval → “Sending...” then “Sent to Ann.” One exact message.');
    console.log('Failed send → login refused. One attempt, draft closed, replay refused.');
    console.log('Four redacted draft requests. Diagnostics clean.');
  } finally {
    try { await mock?.close(); }
    finally { fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 }); }
  }
}

run().catch((error) => {
  console.error(/^(UI UNVERIFIED|Privacy check)/.test(error.message) ? error.message :
    'UI UNVERIFIED. Check the Electron installation, display and loopback permissions.');
  process.exitCode = 1;
});
