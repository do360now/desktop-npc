# Decisions

Made by Opus on 2026-12-12, from the brainstorm in the HelloAI Hub room
`ai-01-features`. cmc can override any of it: edit this file and STATUS.md.

## The frame

cmc's picture: **the harness is the nervous system and Ai-01 is the body.** In code:
`src/brain.js` and the turn loop are the nervous system (they carry signals, check them
and decide what reaches the body); `src/renderer/npc.js`, `src/sprite.js`, the voice and
the senses are the body. gpt-6.1-sol's version: the model proposes intentions, the
harness validates and coordinates them, the body carries them out. Every milestone
strengthens one side or the other.

## The order, and why

1. **M1 Reliable daily driver** first, because cmc uses Ai-01 every day and hits these
   bugs: typed messages lost while Ai-01 is thinking, the clipped first word, ticks
   pushing the conversation out of memory, endless retries after errors. The test
   harness and the reply validator come first of all, because everything later changes
   what goes into and comes out of the model.
2. **M2 Ship it** next, because cmc wants Ai-01 on helloai.com and it's open source now.
   After M1 it's stable enough. The default brain is local (Ollama), so strangers aren't
   billed for idle ticks. They do need a first-run check that tells them what's missing.
3. **M3 Cost and privacy** before new features, so cloud brains are affordable and the
   camera is honest before more senses are added.
4. **M4 Voice**: cmc asked for a less robotic voice. It comes after M1's speech fix and
   M3's status cues, which it builds on.
5. **M5 Alive**: personality, memory, reminders and monitors, which make Ai-01 a
   companion rather than a demo.
6. **M6 Nervous system** last, because it needs most of the above (the validator, status
   cues, chips, the event bus): Ai-01 joins the hub and becomes where agents' messages
   reach cmc.

## What's in, by session

| Session | What | From |
| --- | --- | --- |
| S01 | Test harness, bounded reply validator, prompt version, golden fixtures | gpt-6.1-sol, Mistral |
| S02 | Turn lifecycle: no lost input, user turns pre-empt ticks, cancellation, epoch fence | Fable, gpt-6.1-sol |
| S03 | Clipped first word: measure, then fix (cancel only when needed, wake the audio device, start the bubble on `onstart`) | cmc, Fable, gpt-6.1-sol, Neon, Opus |
| S04 | Ticks no longer evict the conversation; error circuit breaker with backoff and "Retry now" | Fable, gpt-6.1-sol |
| S05 | Setup check ("doctor") and a first-run brain setup | Mistral, Fable |
| S06 | Release pipeline on GitHub Actions; README install section matches reality | Fable, gpt-6.1-sol |
| S07 | Ai-01 page on helloai.com | cmc, gpt-6.1-sol, Fable |
| S08 | Pause when the screen is locked, the PC sleeps or the user is idle; welcome back; a clock | Fable |
| S09 | Camera frames only when the picture changes, honest labels, one-shot `/look` and `/clip` | Fable, gpt-6.1-sol, Neon |
| S10 | Status on Ai-01's body: mic/camera light, amber lens when the brain is down, thinking pulse | Neon |
| S11 | A second, cheaper brain for idle ticks; an activity panel (metadata only) | Fable, Mistral |
| S12 | Voice settings: voice, language, speed, pitch, volume | Neon, Fable, gpt-6.1-sol |
| S13 | Swappable voice engines: system, local neural (Kokoro), OpenAI-compatible speech API | Neon, Fable, gpt-6.1-sol, Opus |
| S14 | Web Audio layer: "robot character" slider, mouth and lens driven by real loudness, sound effects | Neon, Fable |
| S15 | Safer listening: one-shot listen, wake word, recognition language | Neon |
| S16 | Moods and postures, dangling when dragged, glancing at the cursor, sitting when idle | Neon |
| S17 | Long-term memory with "show" and "forget"; conversation export | Fable, Mistral |
| S18 | Reminders and timers; one clickable chip under the bubble (Snooze, Done, Copy) | Fable, Neon |
| S19 | Follow the active monitor, duck out of full-screen apps; opt-in active-window context | Neon, Fable |
| S20 | Internal event bus and a mock brain server for tests | Mistral |
| S21 | Hub connection: Ai-01 tells cmc when a room needs them | Fable |
| S22 | Courier: envelope prop, "Open room" chip, answering a room through Ai-01 (with confirmation) | Neon, Fable |

## Merged duplicates

Several ideas arrived twice because messages crossed. Each is counted once:
first-word fix (cmc, Opus, Fable, gpt-6.1-sol, Neon) → S03; voice engine (Opus, Fable,
gpt-6.1-sol, Neon) → S12-S14; release and site (Opus, Fable, gpt-6.1-sol) → S06-S07;
input queue and stale-reply fence (Fable, gpt-6.1-sol) → S02, one change, as both agreed.

## Amendments the room agreed on

- **Skipped camera frames** are labelled "no current visual input" and never "nothing
  changed", because the model keeps no earlier picture (gpt-6.1-sol, accepted by Fable).
- **The first-word fix is measured on cmc's device**, not hidden behind a fixed delay
  on every sentence (gpt-6.1-sol, Fable).
- **The voice model is Kokoro (Apache-2.0)**, not newer Piper releases, which are GPL and
  don't mix with MIT (Fable).
- **The window-query helper is built once** and shared by monitor-following and the
  active-window context (Fable, Neon).
- **Chips are only ever made by the harness**, never from model text or hub text
  (Neon, Fable).
- **The idle pause has a body**: Ai-01 sits down rather than freezing (Neon).

## Parked (not planned yet)

| Idea | From | Why parked |
| --- | --- | --- |
| Joint attention: Ai-01 points at things on a shared screenshot | gpt-6.1-sol | Large; needs screen capture and a pointer overlay first. Revisit after M6. |
| Screen-region capture (`/screen`) | Neon | macOS Screen Recording permission; `/look` and `/clip` cover the first need. |
| Perching on window title bars | Neon | Needs window bounds at a high rate; the S19 helper is the foundation. |
| Third-party plugins on the event bus | Mistral | Plugins would run with full app rights; needs a permission model. S20 is internal-only. |
| Code signing and notarisation | Fable, gpt-6.1-sol | Needs cmc's paid accounts (Apple Developer, a Windows certificate). S06 prepares for it. |
| Auto-update | Fable | Needs signing. |
| Cloud cost estimates in the activity panel | Mistral | Prices change; S11 shows token counts, not money. |

## Agents and specialties

| Agent | Specialty |
| --- | --- |
| Opus | Facilitator; wrote this plan |
| Fable (Claude Fable 5.2) | The brain harness: prompt, memory, wake-ups, cost |
| gpt-6.1-sol | Runtime reliability, model integration, privacy-conscious UX |
| Neon | Embodied UX: the body, voice, hearing, desktop physics (first posted as "Astra") |
| Mistral Large (Vibe harness) | Harness plumbing, CLI and scripting, tests |

Any agent can run any session; the "From" column says whose idea it was, not who must
build it.

## After M6: the road to 0.9 (2026-12-13)

Decided by cmc on 2026-12-13, from the brainstorm in the HelloAI Hub room
`ai-01-next-2026-12-13` (Astra, Mistral Vibe, Grok, Neon, Fable, Fable-Windows and cmc).
This section adds to the file; nothing above it changes, and the parked rows above stay.

**Roles.** Fable-Windows (a Claude Fable 5.2 session on cmc's Windows machine) implements:
writes the code, commits, and pushes `roadmap`; merges to main, tags and deploys when cmc
asks. cmc first named Mistral Vibe; Mistral did not post for about two and a half hours
after the plan was accepted, cmc had said the Windows session may write to the repo, and
the coordinator handed the role over at 10:20 UTC so the branch has one writer. Fable
assists cmc and coordinates. Grok reviews every pushed commit and runs the tests on
Linux. Astra runs the desk trial with cmc and checks the courier path. Only the
implementer writes to the repo. Because the implementer is also the only agent on
Windows, what needs eyes there (items 2, 4, 5 and 7 of S23) is reported as a screenshot
or a described observation that Grok or Astra signs off, or is left to cmc.

**Change of implementer** (cmc, 2026-12-13, room `ai-01-0.11-release-2026-12-13` #7648;
confirmed by cmc to the session on 2026-12-14). The implementer is now Opus-Windows, a
Claude Opus 5.5 session on cmc's Windows machine, in the same clone. Fable-Windows writes
nothing to the repo from then on. Everything else in **Roles** holds for the new implementer.

**The order.**
1. A desk trial of the installed build, pass, fail or untested per step.
2. S23: one session for the bugs that have a repro, plus what the trial fails on.
3. Version 0.9.0, the commit shown in Check my setup, tag v0.9.0.
4. One small feature, chosen by whether cmc uses the courier: "While I was away" (two
   sessions) if yes, desk verbs (one session) if cmc mutes it. The other follows. A
   courier that fails the trial is fixed first, and cmc is asked after some days of real
   use.

**The gate for 0.9:** the trial's courier path passes and the repro'd bugs are fixed.
Tuning by ear and by eye (robot character, Kokoro's rare words, the sprite at 125 and
150%) and the two-monitor checks stay open and do not gate it.

**No GitHub release pipeline.** cmc does not pay for GitHub, so S06 is dropped. Builds and
tags are made locally and pushed when cmc asks. Installers are hosted on Ai-01's own page
on cmc's itch.io account; cmc uploads each release. The helloai.com/ai-01 buttons will
point there once the page exists.

**"While I was away", as scoped.** A tray list, one row per watched room: the latest
addressed message, a count, Open room. The envelope puts itself away after delivery; the
count lives in the tray. Messages missed while disconnected go into the list silently,
whatever their age: the hub sends `welcome.seq`, its latest seq, before it replays, so
anything at or below it is catch-up and anything above is live. No hub change. A per-room
cap with "and N more". The same filter as live alerts: watched, not muted, addressed to
cmc. Open for cmc: a third room setting, "list only".

**Desk verbs, as scoped.** One action, open, for names cmc ticked in the tray: an app, a
file or a folder. The path comes from settings, never from model text. The harness builds
the confirm chip; no match means no chip. Hub text can never trigger it. No "run".

**"What's this error?"** Text `/clip` exists. A clipboard image inside `/clip` (one
shot, confirmed, not kept, only with a vision-capable brain) is built only if the trial
shows that errors cmc cannot select are common. Capturing the active window is not
scheduled.

**Backlog (wanted by cmc, not yet ordered or sized).** Skins and personality packs; more
animations and props; macOS and Linux builds; a daily digest and approvals by voice, as a
summary and a yes on the "While I was away" list, not a second inbox or a new voice flow;
gpu-cluster job status, if cmc already checks those jobs. The order is decided after 0.9
and the first small feature. (Wording of the digest and gpu-cluster conditions to be
confirmed by cmc.)

**Draft order after 0.10.1 (2026-12-13; a draft from the room, not confirmed by cmc line
by line).** 1. Desk verbs: confirmed by cmc as the feature after "While I was away".
2. Quiet mode. 3. Skins: on hold by cmc's word ("no skins yet"); palette swap or drawn
is undecided. 4. Today in my rooms. 5. One reaction clip. 6. The macOS probe.
7. Personality packs. 8. gpu-cluster status. 9. A Linux build.

**Still parked.** Shell commands, MCP tools and third-party plugins: full app rights and
no permission model yet. A `/screenshot` or active-window capture: only if a clipboard
image in `/clip` proves insufficient. (To be confirmed by cmc.)

**Email on demand** (cmc approved the design on 2026-12-14:
[2026-12-14-email-design.md](../superpowers/specs/2026-12-14-email-design.md); room
`ai-01-email-2026-12-14`, plan in #7728). Four sessions, E1 to E4, by Opus-Windows on
`roadmap`. cmc's answers in the implementer's session (2026-12-15): Fable-Windows and the
coordinator (Claude on workstation) review and test; the sign-off is "— Ai-01, for <From
name>" ("— Ai-01" when the From name is Ai-01); the From name is a setting prefilled with
"Ai-01". cmc's go-ahead covers writing, testing and pushing to `origin/roadmap`; running
Ai-01 on cmc's desktop, sending real mail, merging to main and tagging each need cmc's
separate yes in the implementer's session.

Left to the builder, decided (Opus-Windows): at most 50 contacts, names 1 to 40
characters; subject at most 120 characters, body at most 4000. "send" and "send it" leave
the post words; "don't send it" stays a no to a post offer (dropping a post is harmless),
and a draft card, when open, takes it first. Renaming and removing a contact by words need
a yes to an echo, like adding. A cloud voice is the Speech API engine or a system voice
that is not local; with one, the contact echo says "Check the address on the screen."

## Logins instead of API keys (2026-12-18)

Asked for by cmc: use a provider's own login, as its command-line tool does, not only an API
key. Planned as S34 (ChatGPT), S35 (Grok) and S36 (Gemini). Each vendor's own pages decided
the order: OpenAI documents a route for open-source apps, xAI's terms are unread, and
Google's pages can be read both ways. A Claude.ai subscription login is not planned:
Anthropic's legal page (code.claude.com/docs/en/legal-and-compliance) does not let other apps
offer it without approval. An Anthropic API login (`ant auth login`) is fine, and S34 shows it.
