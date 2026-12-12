# S13: Swappable voice engines and a local neural voice

**Milestone:** M4 · **Size:** M (probably two sessions) · **Ideas from:** Neon (adapter
design), Fable (Kokoro, licences, download on first use), gpt-6.1-sol (disclosure,
cancellation, fallbacks), Opus

## Goal

Ai-01 can speak with a natural voice that runs on the user's own computer, or with a
speech API they choose, through one interface. The system voice stays the default and
the fallback.

## The interface

`speak(text, voiceCfg, signal) → Promise<void>` that resolves when speech ends (or is
aborted), plus `onstart`, so S03's bubble timing and S14's audio layer work the same for
every engine. Engines:

| Engine | Where it runs | Notes |
| --- | --- | --- |
| `system` | browser speech (today) | default; fallback for the others |
| `kokoro` | on this computer | Kokoro-82M, Apache-2.0; downloaded on first use |
| `speech-api` | an OpenAI-compatible `/v1/audio/speech` endpoint | a cloud provider or a local server; opt-in; key in `safeStorage` |

## Step 1: investigate (stop point if it doesn't fit)

Before writing the Kokoro engine, check and write down in the handoff:

- **The package**: `kokoro-js` (or the current equivalent) on npm: licence, size,
  dependencies (it uses ONNX Runtime and a tokenizer). Model weights: licence (Apache-2.0
  expected), download size per voice and quality level, and where they're hosted.
- **Where it runs best**: (a) a Web Worker in the overlay (needs the CSP in
  `src/renderer/index.html` to allow `'wasm-unsafe-eval'` and a worker script) or (b) an
  Electron `utilityProcess` in Node with `onnxruntime-node` (keeps the overlay's CSP
  strict and gets native speed). Prefer (b) unless it's much harder.
- **Speed on cmc's machine**: time to synthesise a typical 20-word reply on the CPU. It
  must be well under the reply length to feel live; split long replies into sentences
  and start playing the first while the rest is made.
- **Licences of everything bundled**: nothing GPL. Newer Piper releases are GPL, so
  Piper is out.

If Kokoro can't run fast enough on CPU, or the licences don't work, stop: write up the
findings and options in the handoff, mark the session **blocked on a decision**, and ask
cmc.

## Step 2: build

- `src/voice/` (main process) with one file per engine behind the interface; the overlay
  asks main to speak and gets PCM audio (`Float32Array` and sample rate) back over IPC
  for `kokoro` and `speech-api`, and plays it with Web Audio. `system` stays in the
  renderer.
- **Kokoro download**: on first selection, ask before downloading ("Download the voice,
  about N MB?"), show progress in the voice window, save under `userData/voices/`, check
  a SHA-256 written in the code, and resume or retry on failure. Never in the installer.
- **Speech API**: base URL, model, voice name and key in the voice window; a Test
  button; errors fall back to `system` with one spoken note.
- **Cancellation**: `signal` aborts synthesis and playback; S02's reset and dismiss stop
  speech at once; a replaced sentence never plays late.
- **Fallback**: any engine failure → `system` for that sentence, logged, and the voice
  window shows the last error.
- Voice window: "Voice engine" choice with a short line on each, and Preview.

## Privacy

`speech-api` sends every sentence Ai-01 says to that service, separately from the
brain. Say so in the voice window next to the choice and in the README's "Privacy and
cost" section. `kokoro` sends nothing anywhere (after the one-time download).

## Tests

The engine selection and fallback logic with fake engines (one that fails, one that's
slow and gets aborted), the checksum check, and sentence splitting.

## Try it

With cmc: download Kokoro, pick a voice, have a conversation; interrupt Ai-01 by typing
while it talks; send it away mid-sentence; pull the network cable during a speech-API
sentence (falls back).

## Done when

- [ ] The three engines work through one interface, with fallback and cancellation.
- [ ] Kokoro downloads on first use with consent, progress and a checksum.
- [ ] Privacy notes in the window and README.
- [ ] Findings from step 1 recorded.

## Handoff notes

This may take two sessions: if you stop after step 1 or partway through step 2, the next
prompt resumes S13. Next session after it's done: **S14** (`sessions/S14-audio-layer.md`).
