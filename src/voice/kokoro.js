// Kokoro, the local neural voice (S13): what to download, the download itself, and the
// utilityProcess that synthesizes. Main process only.
//
// Everything is fetched once, on first use, after the user agrees, and saved under
// userData/voices/kokoro-v1.0. Each file is pinned to a revision and checked against the
// SHA-256 written here. After that nothing leaves the computer.
//   Model and voices: Kokoro-82M v1.0 ONNX (Apache-2.0), Hugging Face onnx-community.
//   Dictionaries: misaki us_gold / us_silver (Apache-2.0), github.com/hexgrad/misaki.
'use strict';

const fs = require('fs');
const path = require('path');
const { download, verify } = require('./download.js');

const HF = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/1939ad2a8e416c0acfeecc08a694d14ef25f2231';
const MISAKI = 'https://raw.githubusercontent.com/hexgrad/misaki/fba1236595f2d2bf21d414ba6e57d25256afada3/misaki/data';
const VOICE_SHA = {
  am_michael: '1d1f21dd8da39c30705cd4c75d039d265e9bc4a2a93ed09bc9e1b1225eb95ba1',
  am_adam: '162b035ed91cfc48b6046982184c645f72edcdd1b82843347f605d7bf7b15716',
  am_echo: '3968b92c3c4cd1c4416dbded36c13eaa388a90d5788d02a13e4d781f5f8cf3c3',
  am_eric: 'e8b5be17edd1e3636901ce7598baafe2dc8dd8ff707a0c23bf9e461add7e2832',
  am_fenrir: 'c27989f741f7ee34d273a39d8a595cc0837d35f5ced9a29b7cc162614616df43',
  am_liam: '52403be32fd047c6a44517cb0bcd6b134f2a18baa73e70ef41651e0eab921ade',
  am_onyx: 'da5d135b424164916d75a68ffb4c2abce3d7d5ccc82dd1ee6cf447ce286145e6',
  am_puck: 'fcf73c989033e9233e0b98713eca600c8c74dcc1614b37009d5450ff4a2274a0',
  af_heart: 'd583ccff3cdca2f7fae535cb998ac07e9fcb90f09737b9a41fa2734ec44a8f0b',
  af_bella: 'f69d836209b78eb8c66e75e3cda491e26ea838a3674257e9d4e5703cbaf55c8b',
  af_nicole: 'cd2191ab31b914ed7b318416b0e4440fdf392ddad9106a060819aa600a64f59a',
  af_sarah: '4409fbc125afabacc615d94db5398d847006a737b0247d6892b7a9a0007a2f0a',
  af_sky: '4435255c9744f3f31659e0d714ab7689bf65d9e77ec1cce060f083912614f0b9',
};
const VOICE_BYTES = 522240;

// [file under the voice folder, url, sha256, approximate bytes]
const FILES = [
  ['model.onnx', `${HF}/onnx/model.onnx`, '8fbea51ea711f2af382e88c833d9e288c6dc82ce5e98421ea61c058ce21a34cb', 325532232],
  ['us_gold.json', `${MISAKI}/us_gold.json`, 'dc414872a49a28ae6c141463d502fd945f3b2fde040484fdc47d00cc4612686f', 3000000],
  ['us_silver.json', `${MISAKI}/us_silver.json`, 'de8f67be911bb6c659187b4a65fd966b6a30e56350e0f790d763210b053ac475', 3100000],
  ...Object.entries(VOICE_SHA).map(([id, sha]) => [`voices/${id}.bin`, `${HF}/voices/${id}.bin`, sha, VOICE_BYTES]),
];
const TOTAL_BYTES = FILES.reduce((n, f) => n + f[3], 0);
const TOTAL_MB = Math.round(TOTAL_BYTES / 1e6);
const IDLE_MS = 5 * 60 * 1000; // the model takes ~400 MB of memory: let it go when quiet

function createKokoro({ userData, utilityProcess, workerPath, log = () => {} }) {
  const dir = path.join(userData, 'voices', 'kokoro-v1.0');
  const marker = path.join(dir, 'complete.json'); // written once every file checked out
  let downloading = null; // { controller, done, total }
  let lastError = '';
  let worker = null;
  let ready = null; // Promise, resolves once the model is loaded
  let idleTimer = null;
  let nextId = 0;
  const pending = new Map(); // id -> { resolve, reject }

  const installed = () => {
    try {
      const m = JSON.parse(fs.readFileSync(marker, 'utf8'));
      return m.files === FILES.length && FILES.every(([f]) => fs.existsSync(path.join(dir, f)));
    } catch {
      return false;
    }
  };

  function status() {
    return {
      installed: installed(),
      downloading: Boolean(downloading),
      done: downloading ? downloading.done : 0,
      total: TOTAL_BYTES,
      totalMB: TOTAL_MB,
      lastError,
    };
  }

  // onProgress(status) while it runs. Resolves when every file is there and checked.
  async function install(onProgress = () => {}) {
    if (downloading) throw new Error('already downloading');
    const controller = new AbortController();
    downloading = { controller, done: 0 };
    lastError = '';
    fs.mkdirSync(path.join(dir, 'voices'), { recursive: true });
    try {
      let before = 0;
      for (const [file, url, sha, bytes] of FILES) {
        const dest = path.join(dir, file);
        await download(url, dest, sha, {
          signal: controller.signal,
          onProgress: (got) => {
            downloading.done = before + Math.min(got, bytes);
            onProgress(status());
          },
        });
        before += bytes;
        downloading.done = before;
        onProgress(status());
      }
      fs.writeFileSync(marker, JSON.stringify({ files: FILES.length, at: new Date().toISOString() }));
      log('kokoro installed', { dir });
    } catch (error) {
      lastError = controller.signal.aborted ? 'Download stopped. It picks up where it left off next time.' : error.message;
      throw error;
    } finally {
      downloading = null;
      onProgress(status());
    }
  }

  function cancelInstall() {
    if (downloading) downloading.controller.abort();
  }

  // Delete the model and voices (about 340 MB).
  function remove() {
    stopWorker();
    fs.rmSync(dir, { recursive: true, force: true });
  }

  function stopWorker() {
    clearTimeout(idleTimer);
    if (worker) { try { worker.kill(); } catch { /* gone */ } }
    worker = null;
    ready = null;
    for (const p of pending.values()) p.reject(new Error('voice stopped'));
    pending.clear();
  }

  function startWorker() {
    if (ready) return ready;
    worker = utilityProcess.fork(workerPath, [], { serviceName: 'Ai-01 voice' });
    ready = new Promise((resolve, reject) => {
      worker.on('message', (msg) => {
        if (msg.type === 'ready') return resolve();
        if (msg.id == null && msg.type === 'error') { lastError = msg.message; return reject(new Error(msg.message)); }
        const p = pending.get(msg.id);
        if (!p) return;
        pending.delete(msg.id);
        if (msg.type === 'audio') p.resolve({ pcm: msg.pcm, sampleRate: msg.sampleRate, ms: msg.ms });
        else p.reject(new Error(msg.message));
      });
      worker.on('exit', (code) => {
        const w = worker;
        if (!w) return;
        worker = null;
        ready = null;
        reject(new Error(`voice process ended (${code})`));
        for (const p of pending.values()) p.reject(new Error(`voice process ended (${code})`));
        pending.clear();
      });
    });
    ready.catch(() => {});
    worker.postMessage({ type: 'load', dir });
    return ready;
  }

  // text -> { pcm: Float32Array, sampleRate }. signal aborts it (a queued request is
  // dropped; one being made is thrown away when it's done).
  async function synth(text, voiceId, speed, signal) {
    if (!installed()) throw new Error('the Kokoro voice is not downloaded');
    if (!VOICE_SHA[voiceId]) voiceId = 'am_michael';
    clearTimeout(idleTimer);
    await startWorker();
    if (signal && signal.aborted) throw abortError();
    const id = ++nextId;
    const result = new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      if (signal) {
        signal.addEventListener('abort', () => {
          if (!pending.has(id)) return;
          pending.delete(id);
          if (worker) worker.postMessage({ type: 'cancel', id });
          reject(abortError());
        }, { once: true });
      }
    });
    worker.postMessage({ type: 'synth', id, text: String(text).slice(0, 2000), voice: voiceId, speed });
    try {
      return await result;
    } finally {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => { if (!pending.size) stopWorker(); }, IDLE_MS);
    }
  }

  return { status, install, cancelInstall, remove, synth, stop: stopWorker, dir };
}

function abortError() {
  const e = new Error('aborted');
  e.name = 'AbortError';
  return e;
}

module.exports = { createKokoro, FILES, TOTAL_BYTES, TOTAL_MB, VOICE_SHA, verify };
