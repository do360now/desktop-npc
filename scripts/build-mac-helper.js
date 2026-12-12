// Compiles the macOS listening helper (mac/listen.swift -> build/ai01-listen).
// Needs Apple's command line tools (xcode-select --install). If it can't be
// built the app still packages; Listen is then unavailable in that build.
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

if (process.platform !== 'darwin') {
  console.log('Skipping the listening helper: it can only be built on macOS.');
  process.exit(0);
}
const root = path.join(__dirname, '..');
const out = path.join(root, 'build', 'ai01-listen');
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.rmSync(out, { force: true });
const result = spawnSync('swiftc', ['-O', path.join(root, 'mac', 'listen.swift'), '-o', out], { stdio: 'inherit' });
if (result.status === 0) console.log('Built', out);
else console.warn('\nWARNING: could not build the listening helper. The app will be packaged without Listen (microphone).\n');
