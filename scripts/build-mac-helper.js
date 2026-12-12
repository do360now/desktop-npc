// Compiles the macOS helpers: listening (mac/listen.swift -> build/ai01-listen) and
// the window helper (mac/window.swift -> build/ai01-window, S19).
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
// [source, output, what is missing without it]
const helpers = [
  ['listen.swift', 'ai01-listen', 'Listen (microphone)'],
  ['window.swift', 'ai01-window', 'app context, and following across screens by window (S19)'],
];
for (const [src, name, without] of helpers) {
  const out = path.join(root, 'build', name);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.rmSync(out, { force: true });
  const result = spawnSync('swiftc', ['-O', path.join(root, 'mac', src), '-o', out], { stdio: 'inherit' });
  if (result.status === 0) console.log('Built', out);
  else console.warn(`\nWARNING: could not build ${name}. The app will be packaged without ${without}.\n`);
}
