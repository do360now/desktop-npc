// One encrypted file of secrets (S41): keys.bin or mail.bin. Electron's safeStorage comes in
// from main.js and is async, so the secrets are read into memory once and value() gives them
// from there. Loading and saving run one at a time, in the order they were asked for.
// `npm run doctor` shares the file: a change holds a lock file, so neither process writes
// over what the other just saved (S43).
'use strict';

const RETRY = new Set(['EEXIST', 'EPERM', 'EACCES', 'EBUSY']); // held, or Windows is still letting go of it
const NAMELESS_MS = 60 * 1000; // a lock without a process in it: its maker stopped halfway

function isRunning(pid) {
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}

// storage: Electron's safeStorage. empty: the value when nothing is saved.
// encode/decode: the value to text and back; decode throws when the text is no good.
// unreadable: what update says when the file is there but can't be read.
function createVault({
  file, storage, fs, empty, encode = (v) => v, decode = (t) => t, log = () => {},
  unreadable = 'The saved secrets could not be read, so nothing was changed.',
  pid = process.pid, running = isRunning, waitMs = 5000, sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
}) {
  let value = empty;
  let available = false;
  let known = false; // the last read worked: an empty value means nothing is saved
  let last = Promise.resolve();
  const inTurn = (job) => {
    const run = last.then(job);
    last = run.catch(() => {});
    return run;
  };
  const lockFile = () => `${file()}.lock`;

  // Left behind by a process that is gone, or by this one (it runs one change at a time).
  function abandoned() {
    try {
      const owner = Number(fs.readFileSync(lockFile(), 'utf8'));
      if (owner) return owner === pid || !running(owner);
      return Date.now() - fs.statSync(lockFile()).mtimeMs > NAMELESS_MS;
    } catch { return false; }
  }

  async function locked(job) {
    for (let waited = 0; ; waited += 25) {
      try {
        fs.writeFileSync(lockFile(), String(pid), { flag: 'wx' });
        break;
      } catch (error) {
        if (!RETRY.has(error.code)) throw error;
        if (waited >= waitMs) throw new Error('Another Ai-01 is using the saved secrets. Try again.');
      }
      if (abandoned()) {
        try { fs.rmSync(lockFile(), { force: true }); } catch { /* tried again below */ }
      }
      await sleep(25);
    }
    try { return await job(); } finally {
      try { fs.rmSync(lockFile(), { force: true }); } catch { /* abandoned() knows it as ours */ }
    }
  }

  // Replaced in one step: a reader sees the old file or the new one, never half of it.
  async function write(v) {
    const data = await storage.encryptStringAsync(encode(v));
    const next = `${file()}.tmp`;
    fs.writeFileSync(next, data);
    for (let tries = 0; ; tries++) {
      try { fs.renameSync(next, file()); return; } catch (error) {
        if (!RETRY.has(error.code) || tries >= 10) throw error;
      }
      await sleep(25);
    }
  }

  // A file that can't be read leaves the value as it was: what was read earlier is still
  // right. Gives true when the system wants it encrypted again.
  async function read() {
    try { available = Boolean(await storage.isAsyncEncryptionAvailable()); } catch { available = false; }
    known = false;
    try {
      if (!fs.existsSync(file())) { value = empty; known = true; return false; }
      if (!available) return false;
      const { result, shouldReEncrypt } = await storage.decryptStringAsync(fs.readFileSync(file()));
      value = decode(result);
      known = true;
      return Boolean(shouldReEncrypt);
    } catch {
      log('could not read the saved secrets'); // never what was in them
      return false;
    }
  }

  const needStorage = () => { if (!available) throw new Error('Credential encryption is unavailable on this computer.'); };

  return {
    value: () => value,
    available: () => available,
    // false: there is a file and it couldn't be read, so value() may be missing something.
    known: () => known,
    // Read the file again. Never throws.
    refresh: () => inTurn(async () => {
      if (!(await read())) return;
      try {
        await locked(async () => { if (await read()) await write(value); });
      } catch { log('could not re-encrypt'); } // the old key still reads it
    }),
    // change(value) gives the new value. The file is read first, inside the lock. Throws,
    // with nothing changed, when it can't be read or saved, or when change throws.
    update: (change) => inTurn(() => locked(async () => {
      await read();
      needStorage();
      if (!known) throw new Error(unreadable);
      const next = change(value);
      await write(next);
      value = next;
    })),
    // The whole value, whatever the file holds now; null deletes the file.
    replace: (next) => inTurn(() => locked(async () => {
      await read();
      if (next === null) fs.rmSync(file(), { force: true });
      else {
        needStorage();
        await write(next);
      }
      value = next === null ? empty : next;
      known = true;
    })),
  };
}

module.exports = { createVault };
