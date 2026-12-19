// A small JSON file in userData that survives a crash mid-write: written to a .tmp
// file, then renamed over the old one. Main process only (Node fs, no Electron), so
// tests can point it at a temp folder. S17 keeps memory.json with it; S18 can keep
// reminders the same way.
const fs = require('fs');

const HELD = new Set(['EPERM', 'EACCES', 'EBUSY']); // Windows: another program has it open

// For the settings a person has just saved: throws when they can't be written. When only
// another program is in the way, the file is written in place; on any other error, such as a
// full disk, the old file stays whole (S46). If writing in place fails, the .tmp is kept: it
// may be the only whole copy.
function writeJson(file, value, disk = fs) {
  const tmp = `${file}.tmp`;
  const text = JSON.stringify(value, null, 2);
  const clear = () => { try { disk.rmSync(tmp, { force: true }); } catch { /* the next save writes over it */ } };
  try {
    disk.writeFileSync(tmp, text);
    disk.renameSync(tmp, file);
    return;
  } catch (error) {
    if (!HELD.has(error.code)) { clear(); throw error; }
  }
  disk.writeFileSync(file, text);
  clear();
}

function jsonStore(file, fallback) {
  const copy = () => JSON.parse(JSON.stringify(fallback));
  return {
    file,
    // The stored value merged over fallback, or fallback when the file is missing or broken.
    load() {
      try {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        return data && typeof data === 'object' && !Array.isArray(data) ? { ...copy(), ...data } : copy();
      } catch {
        return copy();
      }
    },
    save(value) {
      const tmp = `${file}.tmp`;
      try {
        fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
        fs.renameSync(tmp, file); // never in place: what is in here can't be typed again
        return true;
      } catch (error) {
        console.error('[store]', file, error.message);
        return false;
      }
    },
  };
}

module.exports = { jsonStore, writeJson };
