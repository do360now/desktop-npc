// A small JSON file in userData that survives a crash mid-write: written to a .tmp
// file, then renamed over the old one. Main process only (Node fs, no Electron), so
// tests can point it at a temp folder. S17 keeps memory.json with it; S18 can keep
// reminders the same way.
const fs = require('fs');

// Throws when it can't be written; the old file is then still whole, except when the swap was
// refused too (Windows, while another program has it open) and writing in place fails (S46).
function writeJson(file, value, disk = fs) {
  const tmp = `${file}.tmp`;
  const text = JSON.stringify(value, null, 2);
  try {
    disk.writeFileSync(tmp, text);
    try { disk.renameSync(tmp, file); return; } catch { disk.writeFileSync(file, text); }
  } catch (error) {
    try { disk.rmSync(tmp, { force: true }); } catch { /* the next save writes over it */ }
    throw error;
  }
  try { disk.rmSync(tmp, { force: true }); } catch { /* the same */ }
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
      try {
        writeJson(file, value);
        return true;
      } catch (error) {
        console.error('[store]', file, error.message);
        return false;
      }
    },
  };
}

module.exports = { jsonStore, writeJson };
