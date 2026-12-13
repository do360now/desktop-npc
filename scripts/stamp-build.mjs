#!/usr/bin/env node
// Writes build/build.json: the commit this build is made from. Run by `npm run dist`
// before electron-builder, which packs the file; the app shows it in Check my setup
// (src/core/buildid.js). build/ is not committed.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BuildId = createRequire(import.meta.url)('../src/core/buildid.js');
const git = (...args) => {
  try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; }
};

const info = BuildId.make(git('rev-parse', '--short', 'HEAD'), git('status', '--porcelain'));
mkdirSync(join(root, 'build'), { recursive: true });
writeFileSync(join(root, 'build', 'build.json'), `${JSON.stringify(info || { commit: null })}\n`);
console.log(info ? `build stamp: commit ${info.commit}${info.dirty ? ' with uncommitted changes' : ''}` : 'build stamp: no commit found (not a git checkout?)');
