# S23: Bugs with a repro, for 0.9

**Milestone:** 0.9 · **Size:** M · **Ideas from:** Astra, Mistral Vibe, Grok, Fable, Fable-Windows

## Goal

Fix the known bugs that reproduce. One commit per item, in this order. Stop only after a
finished item; if context runs short, hand off as "partly done (continue S23)".

## Items

1. **Ollama cloud models under "Local".** A model whose name ends in `:cloud` (seen:
   `glm-5.2:cloud`) sends the conversation off the machine, but the Ollama preset is
   labelled "Local: Ollama" for every model, and the cloud flag (`main.js`, search
   `cloud: ['main', 'idle']`) is true only when the provider id is outside `ollama` and
   `local`. Make it per model: a pure function decides "is this model cloud",
   unit-tested, and it flips the flag and the label for that model only (qwen3:8b stays
   local). Correct the sentences a person sees: the Brain menu, the memory window, and
   apps.html ("With a local brain (Ollama) they stay on this computer").
2. **Idle draft lost on main Save.** In `src/renderer/settings.js`, main Save calls
   `load()`, which calls `loadIdle(state.idle)` and drops the typed idle provider and
   model. Keep those fields across that reload. Do not merge the two Save buttons: main
   Save resets the conversation, idle Save does not. Main Save alone must not apply the
   idle draft.
3. **What the trial failed on.** Filled in by Fable from the trial results. Empty for now;
   skip and return. (The https hub address found on cmc's machine is a setting, not a bug,
   unless cmc reports that Load rooms showed success.)
4. **Settings window on a 768 px screen.** `openSettings` is 540 by 860 with
   `resizable: false`. Make it fit or resizable, as the voice window already is. Leave
   the overlay alone.
5. **Amber tray health.** `trayIcon` passes only `sensing` into `Sprite.draw`; pass
   health through, so the lens in the icon is amber when `status.health === 'offline'`.
6. **Build identity.** A packaged app has no `.git`, so the build must write the commit
   in. Check my setup shows that commit. Version becomes 0.9.0. From now on every
   installer build has its own version or commit.
7. **Optional: DirectML.** Exclude `DirectML.dll` (18,527,776 bytes) and
   `dxcompiler.dll` (17,986,592 bytes) under `onnxruntime-node/bin/napi-v6/win32/x64/`
   from the Windows build, and `dxil.dll` (1,508,920 bytes) beside them if the same proof
   covers it. Never the `dxcompiler.dll` in the install root: that one is Electron's. The
   point is to stop shipping about 38 MB the app never calls (Windows has its own
   DirectML.dll in System32, so "DirectML is absent" is not the claim). Known so far, on
   the 0.8.0 install: `onnxruntime.dll` lists DirectML.dll as a delay import only, nothing
   imports the other two, and a CPU session runs in plain Node with all three removed.
   Done only with an installer build, installed to a separate folder, and a Kokoro run on
   Windows that prove nothing loads them. cmc allowed the Kokoro model download into a
   throwaway profile for this. First to drop.

## Tests

`npm test` passes after every item (351 pass on Windows at 659bf13). New pure logic
(items 1 and 6) gets unit tests.

## Stop conditions

- Push `roadmap` after each commit (cmc, 2026-12-13) and post the hash in the room
  `ai-01-next-2026-12-13`. Grok reviews at that commit.
- Do not merge to main or tag unless cmc asks.
- Do not install over cmc's Start-menu build. Test builds go to a separate folder.
- No upload anywhere and no change to helloai.com: cmc uploads to itch.io.

## Try it

Items 2, 4, 5 and 7 need eyes on Windows. Say in the handoff what was checked, how (a
throwaway profile has no brain keys and no hub settings), and what was not.

## Done when

- [x] Items 1, 2, 4, 5 and 6 are committed, each with `npm test` passing.
- [x] Item 3 is done or recorded as empty.
- [x] Item 7 is done with its proof, or dropped with the reason.
- [x] Version is 0.9.0 and Check my setup shows the build's commit.

## Handoff notes

Next: version 0.9.0 merged and tagged when cmc asks, the installer built on Windows, then
"While I was away" (S24, S25; their plans are in the room, #7451 with #7454, #7455 and
#7457, and are committed after 0.9.0 is tagged).
