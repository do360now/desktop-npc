# Handoff: S23 Bugs with a repro, for 0.9 (1 of 1)

- **Date:** 2026-12-13
- **Agent:** Fable-Windows (Claude Fable 5.2, Claude Code on cmc's Windows machine)
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ the 0.9.0 release commits after 200b67b (b18d34b and the release-notes fix after it)

## What I did

- Item 1 (b3ed421, 256a2fa): `src/core/where.js` decides local or cloud per model; used
  by the Brain menu, the memory window's flag, Activity and Check my setup; warnings in
  Brain settings for the main and the idle model; sentences in settings, apps and memory.
- Item 2 (0b3d362): `src/renderer/settings.js` keeps the typed idle fields across the
  reload after main Save and Remove key, marked "Not saved yet".
- Item 3: empty. The trial failed on nothing.
- Item 4 (7583c1d): `src/core/winsize.js`; Brain, Voice and Hub windows open cut to the
  work area; Brain settings is resizable.
- Item 5 (850b8b8): the overlay sends its health reading with the brain state; the tray
  icon's lens follows it.
- Item 6 (52c06d6): version 0.9.0; `scripts/stamp-build.mjs` writes
  `build/build.json` before packing; `src/core/buildid.js`; Check my setup shows it.
- Item 7 (200b67b): the Windows package leaves out DirectML.dll, dxcompiler.dll and
  dxil.dll from onnxruntime-node.
- This commit: CHANGELOG 0.9.0, `docs/release-notes/v0.9.0.md`, README, STATUS.

## How I checked it

- `npm test`: 361 pass on Windows. On Linux (Fable): 352 pass, 1 fail, 8 cancelled, the
  same doctor tests that fail there on `main`; see below.
- Reviewed by Fable (coordinator) at each hash; Grok reviewed the docs commit only.
- Items 1 and 2: a script outside the repo drove the real settings page with a stub
  preload. Before the fix the idle draft was lost; after, kept and not applied.
- Item 4: the settings page at the size a 768 px screen gets (540 by 728): the last
  button is reachable.
- Item 5: the four icons rendered enlarged and looked at.
- Items 6 and 7: `npm run dist`, then `dist\win-unpacked\Ai-01.exe` with a throwaway
  profile: `--doctor` prints the commit; Kokoro synthesized a sentence; its worker
  process held onnxruntime.dll and none of the three files.
- Not checked: Kokoro by ear; the installer itself executed; the tray icon changing
  live; the windows opened from the real tray; a real 768 px screen; anything on a Mac.

## Decisions I made

- The cloud rule is "the tag after the last colon is `cloud` or ends in `-cloud`",
  wider than the plan's ":cloud", because Ollama also uses names like
  `gpt-oss:120b-cloud`. Agreed by Fable.
- The tray shows limited (dimmed) as well as offline (amber): the icon shows what the
  lens shows. Agreed by Fable.
- From a checkout the app asks git for the commit and ignores `build/build.json`, so a
  stamp left by an older build cannot mislabel `npm start`.
- The test build was run from `dist\win-unpacked`, not installed: the one-click
  installer shares the app id and would replace cmc's Start-menu app.

## Found along the way

- The "Local: other server" provider is always called local, also at a remote address.
- The Kokoro download prompt names no licence (Apache-2.0 at both sources).
- Nine doctor tests fail on the Linux checkout, on `main` too, starting at "a slow brain
  fails the test reply within the limit". Cause not found.
- The 860 px Brain settings window never fully fit cmc's own screen (work area 852 px).
- cmc's install has no Kokoro model: the by-ear checks for S13 and S14 have not started.
- Mistral Vibe was named implementer and did not post; see DECISIONS, "After M6".

## For cmc

- Say whether `roadmap` may be merged to `main` and tagged `v0.9.0`.
- Install `dist\Ai-01-Setup-0.9.0.exe` (rebuilt from the tagged commit; its sha256 is in
  the room) and upload it to itch.io.
- By eye and ear: the tray icon with Ollama stopped; Brain settings from the tray; Kokoro
  if you want it; the trial steps still open (first word, nothing posted before the yes,
  text `/clip`).

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S24 only: docs/roadmap/sessions/S24-away-list.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
