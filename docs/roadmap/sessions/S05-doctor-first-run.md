# S05: Setup check ("doctor") and first-run brain setup

**Milestone:** M2 Ship it · **Size:** S + S · **Ideas from:** Mistral Large (doctor),
Fable (first run)

## Goal

Before strangers install Ai-01 from helloai.com: when something's missing, Ai-01 says
exactly what and how to fix it. On a first run with no brain, it offers to set one up
instead of just saying "I can't reach my local model".

## Part 1: the doctor

New file `src/doctor.js` (main process) exporting `async runChecks(ctx)` → a list of
`{ id, label, status: 'ok' | 'warn' | 'fail' | 'skip', detail, fix }`. Checks:

| Check | How |
| --- | --- |
| Brain reachable | `brain.listModels(runtime())`; for Ollama, also `GET /api/tags` |
| Model installed | Ollama: `/api/show` (reuse `ollamaCapabilities`); compat: the model is in `listModels` |
| API key present | for cloud providers: `loadKeys()[id]` exists (never print the key) |
| A test reply | `brain.think(..., remember = false)` like the Brain settings Test button, with a 30 s limit |
| Vision | only if the camera is on: does the brain see images (Ollama capabilities, or the `vision` setting) |
| Voices | ask the overlay over IPC for `speechSynthesis.getVoices().length` |
| Speech recognition | Windows: spawn PowerShell to load `System.Speech` and check for a default audio input; Mac: the helper exists (`canListen()`) |
| Microphone and camera permission | `systemPreferences.getMediaAccessStatus('microphone' / 'camera')` (Windows and Mac) |
| Hotkeys | which of the three failed to register (keep the list `main.js` already builds) |

Every `fail` and `warn` has a plain `fix` ("Run: ollama pull qwen3:8b", "Turn on
Microphone access in Windows Settings > Privacy & security > Microphone").

**Ways to run it:**

- Tray: "Check my setup..." opens a small window (`src/renderer/doctor.html` and
  `doctor.js`, same preload pattern as settings) listing results with a "Copy report"
  button. The report is plain text and contains no keys, tokens or conversation.
- Command line: `electron . --doctor` (and `"doctor": "electron . --doctor"` in
  `package.json`) prints the report and exits with code 1 if anything failed.
- Nothing is sent anywhere. Say so at the top of the window.

## Part 2: first run

- A first run is: no `brain.json` in `userData`.
- On first run, after the overlay loads, run the brain checks. If the brain works, carry
  on as today. If not, open a "Give Ai-01 a brain" window with three choices:
  1. **Use Ollama on this computer**: a link to ollama.com (via `shell.openExternal`,
     fixed URL), the `ollama pull qwen3:8b` command with a copy button, and "Check
     again", which re-runs the checks and closes the window when the brain answers.
  2. **Use a cloud provider**: opens Brain settings.
  3. **Later**: closes it. Ai-01 then says once where to find the setup again.
- Save `brain.json` once a choice works, so first-run doesn't repeat.

## Tests

`test/doctor.test.js`: with stubbed `fetch` and a fake runtime, check that "Ollama down",
"model missing" and "key missing" produce `fail` results with a `fix`, and that the
report text never contains a key passed in the runtime.

## Try it

Rename your Ollama model or stop Ollama, then run `npm run doctor` and the tray item.
Simulate a first run with a throwaway profile: `AI01_SELFTEST` shows how `main.js` points
`userData` at a temp folder; do the same with a new variable, `AI01_PROFILE=<dir>`, which
is also useful later.

## Done when

- [ ] Tray item, window and `--doctor` work and agree.
- [ ] A first run with no working brain shows the setup window; with a working brain it
      doesn't.
- [ ] Reports never contain keys or conversation; tests prove it.
- [ ] README: a short "If something doesn't work" section pointing at "Check my setup".

## Handoff notes

Next session: **S06** (`sessions/S06-release-pipeline.md`).
