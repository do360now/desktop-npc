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
  later = (job, ms) => { setTimeout(job, ms).unref(); },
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
  // A name is never used twice, so clearing what a stopped process left can't hit a new claim,
  // and a name Windows still refuses, because a scanner has the deleted file open, is not
  // needed again (S45).
  // A claim that is let go but can't be deleted yet gets a marker beside it, so that another
  // process doesn't wait for it (S46). The marker only ever goes after its claim.
  const inFolder = (name) => path.join(path.dirname(file()), name);
  const CLAIM = () => `${path.basename(file())}.lock-`;
  const FREE = () => `${path.basename(file())}.free-`;
  const marker = (claim) => FREE() + claim.slice(CLAIM().length);
  // Not rmSync: when Windows refuses, that one holds up the whole app for about 100 ms.
  const drop = (name) => {
    try { fs.unlinkSync(inFolder(name)); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  };

  function othersClaim(mine) {
    const names = new Set(fs.readdirSync(path.dirname(file())));
    let held = false;
    for (const name of names) {
      if (name.startsWith(CLAIM()) && name !== mine) {
        const owner = Number.parseInt(name.slice(CLAIM().length), 10);
        if (!owner) continue;
        if (owner === pid ? claims.has(name) : running(owner) && !names.has(marker(name))) held = true;
        else try { drop(name); } catch { /* it counts for nothing anyway */ }
      } else if (name.startsWith(FREE()) && !names.has(CLAIM() + name.slice(FREE().length))) {
        try { drop(name); } catch { /* the same */ }
      }
    }
    return held;
  }

  // What couldn't be deleted is tried again until it is gone: one timer for all of it, which
  // slows down to once every 10 s.
  const litter = new Set();
  let pause = 250;
  let waiting = false;
  function sweep() {
    for (const claim of litter) {
      try { drop(claim); drop(marker(claim)); litter.delete(claim); } catch { /* next time */ }
    }
    if (!litter.size || waiting) return;
    waiting = true;
    later(() => { waiting = false; pause = Math.min(pause * 2, 10000); sweep(); }, pause);
  }

  function letGo(claim) {
    claims.delete(claim);
    try { drop(claim); } catch {
      try { fs.writeFileSync(inFolder(marker(claim)), ''); } catch { /* the others wait until it is deleted */ }
      litter.add(claim);
      pause = 250;
      sweep();
    }
  }

  async function locked(job) {
    let claim;
    for (let waited = 0; ;) {
      // Look first (S46): while another process has the lock, waiting for it makes no files.
      if (!othersClaim()) {
        claim = `${CLAIM()}${pid}-${crypto.randomBytes(8).toString('hex')}`;
        claims.add(claim);
        try {
          fs.writeFileSync(inFolder(claim), '');
          if (!othersClaim(claim)) break;
        } catch (error) {
          letGo(claim);
          throw error;
        }
        letGo(claim);
      }
      if (waited >= waitMs) throw new Error('Another Ai-01 is using the saved secrets. Try again.');
      const ms = 10 + Math.floor(Math.random() * 40); // not in step with the other one
      waited += ms;
      await sleep(ms);
    }
    try { return await job(); } finally { letGo(claim); }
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
    // value() gives the new one only when the save is over: the caller's next step is to use
    // the address that goes with it, and no request may come in between (S45).
    update: (change) => inTurn(async () => {
      value = await locked(async () => {
        await read();
        needStorage();
        if (!known) throw new Error(unreadable);
        const next = change(value);
        await write(next);
        return next;
      });
    }),
    // The whole value, whatever the file holds now; null deletes the file.
    replace: (next) => inTurn(async () => {
      await locked(async () => {
        await read();
        if (next === null) return persist(() => fs.rmSync(file(), { force: true }));
        needStorage();
        return write(next);
      });
      value = next === null ? empty : next;
      known = true;
    }),
  };
}

module.exports = { createVault };
