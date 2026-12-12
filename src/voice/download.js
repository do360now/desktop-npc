// Downloads with a checksum, progress and resume (S13). Used for Kokoro's model, voices
// and dictionaries, which are fetched on first use with the user's consent, never shipped
// in the installer. Node only (main process).
'use strict';

const crypto = require('crypto');
const fs = require('fs');

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    fs.createReadStream(file)
      .on('data', (d) => hash.update(d))
      .on('error', reject)
      .on('end', () => resolve(hash.digest('hex')));
  });
}

// True when the file is there and its SHA-256 matches.
async function verify(file, sha256) {
  try {
    return (await sha256File(file)) === String(sha256).toLowerCase();
  } catch {
    return false;
  }
}

// Fetch url into dest, resuming dest + '.part' if an earlier try stopped, and keep it only
// if its SHA-256 is right. onProgress(bytesSoFar, totalBytes). Throws on a wrong checksum
// (the partial file is deleted, so the next try starts clean).
async function downloadOnce(url, dest, sha256, { onProgress, signal, fetchImpl = fetch } = {}) {
  const part = `${dest}.part`;
  let have = 0;
  try { have = fs.statSync(part).size; } catch { /* nothing yet */ }
  const res = await fetchImpl(url, { headers: have ? { Range: `bytes=${have}-` } : {}, signal, redirect: 'follow' });
  if (res.status === 416) { // already complete
    have = fs.statSync(part).size;
  } else if (!res.ok) {
    throw new Error(`download failed: HTTP ${res.status}`);
  } else {
    if (have && res.status !== 206) have = 0; // server ignored Range: start over
    const total = Number(res.headers.get('content-length') || 0) + have;
    const out = fs.createWriteStream(part, { flags: have ? 'a' : 'w' });
    try {
      let done = have;
      for await (const chunk of res.body) {
        if (!out.write(chunk)) await new Promise((r) => out.once('drain', r));
        done += chunk.length;
        if (onProgress) onProgress(done, total);
      }
    } finally {
      await new Promise((r) => out.end(r));
    }
  }
  if (!(await verify(part, sha256))) {
    fs.rmSync(part, { force: true });
    throw new Error('download damaged: checksum does not match');
  }
  fs.renameSync(part, dest);
}

// downloadOnce with retries (network drops resume from where they stopped).
async function download(url, dest, sha256, opts = {}) {
  if (await verify(dest, sha256)) return;
  const tries = opts.tries || 3;
  for (let i = 1; ; i++) {
    try {
      return await downloadOnce(url, dest, sha256, opts);
    } catch (error) {
      if ((opts.signal && opts.signal.aborted) || i >= tries) throw error;
      await new Promise((r) => setTimeout(r, opts.retryDelayMs == null ? 1500 * i : opts.retryDelayMs));
    }
  }
}

module.exports = { download, downloadOnce, verify, sha256File };
