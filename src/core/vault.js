// One encrypted file of secrets (S41): keys.bin or mail.bin. Electron's safeStorage comes in
// from main.js and is async, so the secrets are read into memory once and value() gives them
// from there. Loading and saving run one at a time, in the order they were asked for.
// `npm run doctor` shares the file: only one process changes it at a time, so neither writes
// over what the other just saved (S43).
'use strict';

const path = require('path');
const crypto = require('crypto');

const RETRY = new Set(['EPERM', 'EACCES', 'EBUSY']); // Windows: someone still has it open
const claims = new Set(); // the claim files of this process that are in use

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

  // Windows may refuse for a moment while another program has the file open.
  async function persist(step) {
    for (let tries = 0; ; tries++) {
      try { return step(); } catch (error) {
        if (!RETRY.has(error.code) || tries >= 10) throw error;
      }
      await sleep(25);
    }
  }

  // The lock (S44): every change makes its own claim file, then looks for others. It goes
  // ahead only when no running process has one; otherwise it takes its claim back and tries
  // again a little later. Of two that claim at once, the later one always sees the earlier.
  // A name is never used twice, so clearing what a stopped process left can't hit a new claim.
  function othersClaim(mine) {
    const prefix = `${path.basename(file())}.lock-`;
    let held = false;
    for (const name of fs.readdirSync(path.dirname(file()))) {
      if (!name.startsWith(prefix) || name === mine) continue;
      const owner = Number.parseInt(name.slice(prefix.length), 10);
      if (!owner) continue;
      if (owner === pid ? claims.has(name) : running(owner)) held = true;
      else try { fs.rmSync(path.join(path.dirname(file()), name), { force: true }); } catch { /* it counts for nothing anyway */ }
    }
    return held;
  }

  async function locked(job) {
    const name = `${path.basename(file())}.lock-${pid}-${crypto.randomBytes(8).toString('hex')}`;
    const claim = path.join(path.dirname(file()), name);
    const letGo = async () => {
      try { await persist(() => fs.rmSync(claim, { force: true })); } catch { /* cleared later */ }
      claims.delete(name);
    };
    for (let waited = 0; ;) {
      claims.add(name);
      try {
        fs.writeFileSync(claim, '');
        if (!othersClaim(name)) break;
      } catch (error) {
        await letGo();
        throw error;
      }
      await letGo();
      if (waited >= waitMs) throw new Error('Another Ai-01 is using the saved secrets. Try again.');
      const pause = 10 + Math.floor(Math.random() * 40); // not in step with the other one
      waited += pause;
      await sleep(pause);
    }
    try { return await job(); } finally { await letGo(); }
  }

  // Replaced in one step: a reader sees the old file or the new one, never half of it.
  async function write(v) {
    const data = await storage.encryptStringAsync(encode(v));
    const next = `${file()}.tmp`;
    fs.writeFileSync(next, data);
    await persist(() => fs.renameSync(next, file()));
  }

  // A file that can't be read leaves the value as it was: what was read earlier is still
  // right. Only ENOENT means there is no file (S44): existsSync also says no when the disk or
  // its permissions fail. Gives true when the system wants it encrypted again.
  async function read() {
    try { available = Boolean(await storage.isAsyncEncryptionAvailable()); } catch { available = false; }
    known = false;
    try {
      let data;
      try { data = fs.readFileSync(file()); } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        value = empty;
        known = true;
        return false;
      }
      if (!available) return false;
      const { result, shouldReEncrypt } = await storage.decryptStringAsync(data);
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
