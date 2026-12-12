// A small JSON file in userData that survives a crash mid-write: written to a .tmp
// file, then renamed over the old one. Main process only (Node fs, no Electron), so
// tests can point it at a temp folder. S17 keeps memory.json with it; S18 can keep
// reminders the same way.
const fs = require('fs');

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
        fs.renameSync(tmp, file);
        return true;
      } catch (error) {
        console.error('[store]', file, error.message);
        return false;
      }
    },
  };
}

module.exports = { jsonStore };
