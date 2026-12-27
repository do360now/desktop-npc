// Node owns the profile, the display and the diagnostics even if the Electron process
// crashes. It runs the real overlay in a real window on a virtual screen and drags a box on
// the picture: CHROME_DEVEL_SANDBOX=/usr/share/code/chrome-sandbox xvfb-run -a node scripts/smoke-box.cjs
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');

async function run() {
  if (process.platform !== 'linux') throw new Error('UI UNVERIFIED: smoke-box runs only on Linux.');
  // Only xvfb-run's own display: it makes a temp folder named xvfb-run.XXXXXX and points
  // XAUTHORITY inside it. Merely having an XAUTHORITY is not enough (cmc's desktop has one too).
  if (!process.env.XAUTHORITY) throw new Error('UI UNVERIFIED: no XAUTHORITY. Run with xvfb-run -a.');
  if (!/xvfb-run\./.test(process.env.XAUTHORITY)) throw new Error('UI UNVERIFIED: XAUTHORITY is not xvfb-run\'s. Run with xvfb-run -a.');
  // Do not invoke electron's auto-downloader.
  const pkg = path.dirname(require.resolve('electron/package.json'));
  const binary = process.env.ELECTRON_OVERRIDE_DIST_PATH
    ? path.join(process.env.ELECTRON_OVERRIDE_DIST_PATH, 'electron')
    : path.join(pkg, 'dist', fs.readFileSync(path.join(pkg, 'path.txt'), 'utf8').trim());
  fs.accessSync(binary, fs.constants.X_OK);

  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-box-'));
  try {
    // No inherited keys, proxy settings, Node hooks, real home or app profile, and no
    // WAYLAND_DISPLAY: x11 only, with the sandbox on.
    const env = { HOME: profile, USERPROFILE: profile, APPDATA: profile, LOCALAPPDATA: profile, AI01_PROFILE: profile };
    for (const key of ['PATH', 'SystemRoot', 'LANG', 'DISPLAY', 'XAUTHORITY', 'XDG_RUNTIME_DIR', 'CHROME_DEVEL_SANDBOX']) {
      if (process.env[key]) env[key] = process.env[key];
    }
    const child = spawn(binary, [path.join(__dirname, 'smoke-box-app.cjs'), '--user-data-dir=' + profile,
      '--ozone-platform=x11', '--disable-background-networking', '--mute-audio', '--disable-gpu'], { env, stdio: ['ignore', 'pipe', 'pipe'] });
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
    const stages = diagnostics.stdout.match(/^SMOKE [a-z]+$/gm) || [];
    if (status !== 0 || !stages.includes('SMOKE complete')) {
      throw new Error('UI UNVERIFIED at ' + (stages.at(-1) || 'Electron startup') + '. Raw diagnostics withheld.');
    }
    console.log('One chat call. The picture sent is the box, at the size B2 gives, its colour only.');
    console.log('The outside colour is nowhere in it, and the text box kept the focus.');
  } finally {
    fs.rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}

run().catch((error) => {
  console.error(/^(UI UNVERIFIED|Privacy check)/.test(error.message) ? error.message :
    'UI UNVERIFIED. Check the Electron installation, display and loopback permissions.');
  process.exitCode = 1;
});
