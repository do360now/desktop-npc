# Handoff: S13 Swappable voice engines and Kokoro (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done (cmc's by-ear check pending)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ d42d4a1 S13: swappable voice engines (system, Kokoro, speech API)

## Step 1 findings

- `kokoro-js` 1.2.1 is Apache-2.0, but its `phonemizer` dependency (labelled Apache-2.0)
  contains **eSpeak NG (GPL-3.0) compiled to WASM**. So we can't ship it. cmc chose
  **our own G2P, no eSpeak**. kokoro-js isn't used at all; we call ONNX Runtime directly.
- Weights: Kokoro-82M v1.0 ONNX (Apache-2.0), HF `onnx-community/Kokoro-82M-v1.0-ONNX`
  (pinned at rev 1939ad2a). fp32 is 326 MB, q8 92 MB, fp16 163 MB; a voice is 0.5 MB.
  Dictionaries: misaki `us_gold`/`us_silver` (Apache-2.0, 6 MB, pinned at commit fba12365).
- Speed on cmc's i5-14400F (CPU): **fp32** gives a 20-word reply in 1.5 s (0.2x real
  time) and a short sentence in 0.3 s; q8 is 3x slower (0.64x). We use fp32. In the app,
  first sound comes 0.6 s after say() when warm, 1.9 s from cold (worker and model load).
- Runtime: `onnxruntime-node` 1.31.1 (MIT; deps adm-zip MIT, global-agent BSD-3), in an
  Electron `utilityProcess`. The overlay CSP is unchanged. Adds about 66 MB of Windows x64 binaries.

## What I did

- `src/core/engines.js` (UMD `NpcEngines`): `splitSentences`, `create({engines, play, onError})`.
  speak() makes sentence n+1 while n plays, falls back to the system voice per sentence
  (one spoken note per run of failures), and aborts via the signal.
- `src/voice/g2p.js`: a port of misaki's lookup, stems and a/an/the/to rules; number
  normalization; acronyms spelled; letter-to-sound for unknown words; Kokoro vocab `toIds`.
- `src/voice/download.js` (Range resume, SHA-256, retries); `kokoro.js` (pinned file
  list with hashes; `userData/voices/kokoro-v1.0`; worker started lazily and stopped after
  5 min idle); `kokoro-worker.js`; `speech-api.js` (POST `{base}/audio/speech`, WAV).
- `main.js` IPC: `voice:synth|cancel|status|install|install-cancel|remove`. The key is saved via
  `saveKey('speech-api')`. `npc.js`: `speakSystem`, `remoteEngine`, `playAudio` (Web
  Audio), `stopVoice`; S03's sequencer is untouched and now wraps the engines.
- `core/voices.js`: `engine`, `kokoroVoice`, `api` fields; `KOKORO_VOICES` (13 American voices).
- Voice window: engine choice with a line on each, Kokoro voice, consent prompt, progress,
  stop and delete, speech-service fields with Test, privacy note, last error. README updated.
- package.json: `asarUnpack` onnxruntime-node; only the platform's own binaries are packaged.

## How I checked it

- `npm test`: 186/186 (new engines, g2p, download tests; voices updated).
- App (throwaway profile, CDP): real download (338 MB in 11 s, all hashes OK); stop at
  211 MB, then resume from there; consent prompt; Preview; Kokoro speaking in the overlay;
  interrupting with a new reply, where the rest of the old reply never plays; dismissing
  mid-sentence stops at once; a dead speech-API address gives one note, then the system voice;
  a mock speech server got the Bearer key (not in voice.json) and its WAV played.
  A packaged `win-unpacked` build speaks with Kokoro.
- Not checked: how good it sounds to cmc's ears; pulling the network cable for real; macOS.

## Decisions I made

- Pitch applies to system voices only (disabled for the others; S14's audio layer can add it).
- Kokoro is English only (US dictionary). Other languages: use system voices.
- The speech API asks for WAV; the overlay decodes whatever comes back with `decodeAudioData`.

## Found along the way

- Rare words go through crude letter-to-sound rules ("Kubernetes"); a custom word list
  could grow in `createG2P(..., extra)`.
- DirectML.dll and dxcompiler.dll (36 MB) are packaged but unused on CPU; we could try excluding them.

## For cmc

- Tray > Voice settings > Kokoro > Download, pick a voice (Michael is the default),
  Save. Then have a conversation, type while it talks, and send it away mid-sentence.
  Does it sound good? Is the first sound fast enough?
- Optional: a speech service (an OpenAI key, or a local Kokoro-FastAPI at `http://localhost:8880/v1`).
