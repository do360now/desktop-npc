// One encrypted file of secrets (S41): keys.bin or mail.bin. Electron's safeStorage comes in
// from main.js and is async, so the secrets are read into memory once and value() gives them
// from there. Loading and saving run one at a time, in the order they were asked for.
'use strict';

// storage: Electron's safeStorage. empty: the value when nothing is saved.
// encode/decode: the value to text and back; decode throws when the text is no good.
function createVault({ file, storage, fs, empty, encode = (v) => v, decode = (t) => t, log = () => {} }) {
  let value = empty;
  let available = false;
  let last = Promise.resolve();
  const inTurn = (job) => {
    const run = last.then(job);
    last = run.catch(() => {});
    return run;
  };

  const write = async (v) => fs.writeFileSync(file(), await storage.encryptStringAsync(encode(v)));

  // A file that can't be read leaves the value as it was: what was read earlier is still right.
  async function read() {
    try { available = Boolean(await storage.isAsyncEncryptionAvailable()); } catch { available = false; }
    if (!available) { value = empty; return; }
    try {
      if (!fs.existsSync(file())) { value = empty; return; }
      const { result, shouldReEncrypt } = await storage.decryptStringAsync(fs.readFileSync(file()));
      value = decode(result);
      if (shouldReEncrypt) await write(value).catch(() => log('could not re-encrypt')); // the old key still reads it
    } catch {
      log('could not read the saved secrets'); // never what was in them
    }
  }

  return {
    value: () => value,
    available: () => available,
    // Read the file again. Never throws.
    refresh: () => inTurn(read),
    // change(value) gives the new value, or null to delete the file. The file is read first:
    // `npm run doctor` shares it. Throws, with nothing changed, when it can't be saved.
    update: (change) => inTurn(async () => {
      await read();
      const next = change(value);
      if (next === null) {
        fs.rmSync(file(), { force: true });
        value = empty;
        return;
      }
      if (!available) throw new Error('Credential encryption is unavailable on this computer.');
      await write(next);
      value = next;
    }),
  };
}

module.exports = { createVault };
