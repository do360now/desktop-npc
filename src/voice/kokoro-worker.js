// Kokoro-82M synthesis in an Electron utilityProcess (S13): ONNX Runtime runs natively
// here, away from the overlay, whose CSP stays strict. One request at a time, in order.
//
// main -> worker: { type: 'load', dir } | { type: 'synth', id, text, voice, speed } | { type: 'cancel', id }
// worker -> main: { type: 'ready' } | { type: 'audio', id, pcm, sampleRate, ms } | { type: 'error', id?, message }
'use strict';

const fs = require('fs');
const path = require('path');
const { createG2P, toIds } = require('./g2p.js');

const SAMPLE_RATE = 24000;
const STYLE = 256;

let ort = null;
let session = null;
let g2p = null;
let dir = null;
const voices = new Map(); // id -> Float32Array [510 x 256]
const queue = [];
const cancelled = new Set();
let busy = false;
let currentId = null;

const port = process.parentPort;
const send = (msg) => port.postMessage(msg);

function voice(id) {
  if (!voices.has(id)) {
    if (!/^[a-z]{2}_[a-z]+$/.test(id)) throw new Error(`bad voice ${id}`);
    const buf = fs.readFileSync(path.join(dir, 'voices', `${id}.bin`));
    voices.set(id, new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length)));
  }
  return voices.get(id);
}

async function load(where) {
  dir = where;
  ort = require('onnxruntime-node');
  const json = (f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  g2p = createG2P(json('us_gold.json'), json('us_silver.json'));
  session = await ort.InferenceSession.create(path.join(dir, 'model.onnx'), { executionProviders: ['cpu'] });
}

async function synth({ text, voice: voiceId, speed }) {
  const ids = toIds(g2p.phonemize(text));
  const n = ids.length - 2;
  if (n <= 0) return new Float32Array(0);
  const table = voice(voiceId);
  const at = STYLE * Math.min(n, 509);
  const out = await session.run({
    input_ids: new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]),
    style: new ort.Tensor('float32', table.slice(at, at + STYLE), [1, STYLE]),
    speed: new ort.Tensor('float32', [Math.min(1.4, Math.max(0.7, Number(speed) || 1))], [1]),
  });
  return out.waveform.data;
}

async function pump() {
  if (busy) return;
  busy = true;
  while (queue.length) {
    const job = queue.shift();
    currentId = job.id;
    const t = Date.now();
    try {
      const pcm = await synth(job);
      if (cancelled.delete(job.id)) continue;
      send({ type: 'audio', id: job.id, pcm, sampleRate: SAMPLE_RATE, ms: Date.now() - t });
    } catch (error) {
      if (!cancelled.delete(job.id)) send({ type: 'error', id: job.id, message: error.message });
    }
  }
  currentId = null;
  busy = false;
}

port.on('message', async ({ data }) => {
  if (data.type === 'load') {
    try {
      await load(data.dir);
      send({ type: 'ready' });
    } catch (error) {
      send({ type: 'error', message: `couldn't load the voice: ${error.message}` });
    }
  } else if (data.type === 'synth') {
    queue.push(data);
    pump();
  } else if (data.type === 'cancel') {
    const i = queue.findIndex((j) => j.id === data.id);
    if (i >= 0) queue.splice(i, 1); // replaced before we got to it: never made late
    else if (currentId === data.id) cancelled.add(data.id); // being made: dropped when done
  }
});
