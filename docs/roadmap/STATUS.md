# Status

**0.18.0** (2026-12-27, on cmc's word): send only a part of the `/screen` picture (C3) and an honest answer after a click (C1). `main` and tag `v0.18.0` at `c321afc` (fast-forward, no merge commit), pushed. Installer of record `Ai-01-Setup-0.18.0.exe`, built by cmc on Windows in `C:\git\helloai-dojo\desktop-npc-0.18.0\dist`, sha256 `459c72cb26304a322c230c70eb34a123f200a8475672d5c673976c8a3f73e42c` (build stamp `c321afc`, clean). Tests on Windows: 958/958. cmc installed it and reported that the version, a normal message without typing a key again, and a boxed `/screen` all work. The itch.io upload is cmc's; [release notes](../release-notes/v0.18.0.md). Handoff: [0.18.0 release](handoffs/post-C3-0.18.0-release.md).

**C3, Send only a part of the picture, merged into `roadmap`** (2026-12-27, on cmc's word; fast-forward, code at `0ed05e7`; released in 0.18.0): on the `/screen` preview you can drag a box, and only that part is shown and sent. Without a box only a hint line is new. A boxed picture never leads to a click, and no larger picture is kept. Written by DeepSeek, reviewed and tested by two separate Vibe sessions, led by Claude. Tests on Linux: 956 of 958 passed, 0 failed, 2 Windows-only skips, and the drag passed in a real window on a virtual screen; cmc tried it on Windows: "it all works". Latest handoff: [C3](handoffs/C3-final.md).

**C2, Click only the control that was offered, parked** (2026-12-27, cmc skipped the measurements): the measuring script is on the branch `c2-target-probe`, not merged. Until then a dialog or tab that replaces the control in the same window while the click card is open can still get the click.

**C1, An honest answer after a click, merged into `roadmap`** (2026-12-27, on cmc's word; fast-forward to `8a1a0c4`, code at `8204a9d`; released in 0.18.0): when the helper hangs or ends without an answer after the click order, Ai-01 no longer says it couldn't click. It says "I couldn't confirm the click. Check the app before trying again." Written by DeepSeek, reviewed by Grok, tested by Vibe, led by Claude. Tests on Linux: 947 of 949 passed, 0 failed, 2 Windows-only skips; cmc reported the tests passed on Windows. cmc then reported that a real click worked (2026-12-27). Handoff: [C1](handoffs/C1-final.md).

**Autonomy charter in force** (2026-12-27, on cmc's word): for a task cmc has approved, a lead runs the phases with separate writer, reviewer and qualifier. Merges, pushes, tags and releases still need cmc each time. It replaces the single named implementer. [Charter](AUTONOMY-CHARTER.md).

**0.17.0** (2026-12-19, on cmc's word): reply times in the Activity window (N1 to N3), waiting messages that no longer wipe a reply or an offer (S47, S48), and the right outcome after sending an email. `main` and tag `v0.17.0` at `6848b28` (merge of the version commit `17e6eb9`), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.17.0-6848b28\Ai-01-Setup-0.17.0.exe`, sha256 `b3a00238c55c50e1b8ec375619d194aa03bc6387b1d5017b8d43b00374384021` (build stamp clean). Tests: 933/933. Installing and the itch.io upload are cmc's; [release notes](../release-notes/v0.17.0.md). Handoff: [0.17.0 release](handoffs/post-N3-0.17.0-release.md).

**N2 and N3 merged to `main`, released in 0.17.0** (2026-12-19, on cmc's word): with the fixes from their review, at `9ca52ac`, pushed; `roadmap` fast-forwarded to it. Tests on the merge, on Windows: 933/933.

**N3, Explain delays and show local summaries, done** (2026-12-19, `9bee86a` on `roadmap`, fixes from its review `7628a29`, released in 0.17.0): the Activity window can measure how long replies take: opt-in, in memory only, off after every start. Replies, requests and the Activity list are unchanged. Tests passed 928/928, and the numbers were right in the running app with a mock brain and a fake voice. A fresh read-only agent on the implementer's machine reviewed N2 and N3: no defects, five remarks on counts and labels, all settled (tests 933/933). This finishes the [inference optimisation plan](sessions/2026-12-19-inference-optimisation.md). Handoff: [N3](handoffs/N3-local-summaries.md).

**N2, Connect the timeline to display and speech, done** (2026-12-19, `a7a4293` on `roadmap`, reviewed with N3, released in 0.17.0): the overlay now measures each turn until its reply shows and sounds, in memory only. Behaviour is unchanged. Tests passed 898/898, and the timings were right in the running app with a mock brain and a fake voice. Handoff: [N2](handoffs/N2-display-and-speech.md).

**Release workflow removed, merged to `main`** (2026-12-19, on cmc's word): `release.yml` is gone (`cfd3bbb`), with `REVIEW.md` and `docs/signing.md` updated to match. `main` at `7940e6d`, pushed; `roadmap` fast-forwarded to it. No version change and no tag. Releases are built, tagged and published by hand: run `npm test` before packaging each build, as no workflow does it now. Tags from before the removal still contain the workflow, so don't push them again. `ci.yml` stays and only runs tests. Tests at `cfd3bbb`, whose files are identical to the merge: 865 of 867 passed, 0 failed or cancelled, 2 skipped.

**Merged to `main`, released in 0.17.0** (2026-12-19, on cmc's word): `roadmap` with agent verification, N1, S47 and S48, at `cb351ec`, pushed; `roadmap` fast-forwarded to it. Agent verification was checked again at `fd5fd93`: the doctor test, its negative control and the Xvfb email smoke passed, and three injected leaks were rejected. Tests on the merge: 865 of 867 passed, 0 failed or cancelled, 2 skipped. GitHub Actions is still locked on billing, so merging, tagging, building and releasing are all done locally (cmc, 2026-12-19); a failed Actions run says nothing about the code.

**S48, A queued message waits for an open offer, done** (2026-12-19, `c6f65b3` on `roadmap`, fixes from its review `07d90e2`, released in 0.17.0): chosen by cmc after the S47 review. Opus-Linux reviewed it: one regression (a goodbye dropped the queued message) and one gap, both fixed. Seen broken on the old code and right on the new in the running app. Tests passed 867/867. Handoff: [S48](handoffs/S48-offers-hold-messages.md).

**S47, A queued message must not wipe the reply before it, done** (2026-12-19, `4af8cb9` on `roadmap`, a fix from its review `e7d94e4`, released in 0.17.0): found by Opus-Linux in the N1 review, who also reviewed the fix: nothing blocking. Seen broken on the old code and right on the new in the running app. Tests passed 853/853. Handoff: [S47](handoffs/S47-lost-reply.md).

**N1, A reliable timeline for each accepted turn, done** (2026-12-19, `5964f43` on `roadmap`, fixes from its review `850f496`, released in 0.17.0): `src/core/turn-timing.js`, tested beside the turn manager and not wired in yet. Opus-Linux reviewed it: no blocking finding, four low ones, all settled. Tests passed 843/843. Handoff: [N1](handoffs/N1-turn-timeline.md).

**Agent verification, done** (2026-12-19, `84f8862` on local `roadmap`). Independent review through `b0d447a` confirmed the Node and desktop checks. The follow-up closes the diagnostic coverage gap for draft text. Node passed 812 of 814 with two Windows-only skips and no cancellations. The Xvfb smoke passed and all nine injected leaks were rejected. Handoff [Diagnostic privacy](handoffs/agent-verification-2.md). Checked again on Windows at `80e7292` (2026-12-19, Node 24.19.0), with N2 and N3 in: `npm run smoke:email` passed all four flows and left no profile, and `npm test` passed 928/928.

**0.16.3** (2026-12-19, on cmc's word): sturdier saving of keys and settings (S45, S46). A fresh agent reviewed S46 first: no serious finding, three minor ones, two fixed before the release (`8257e53`). `main` and tag `v0.16.3` at `8d0bf48` (merge of the version commit `be70d0e`), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.16.3-8d0bf48\Ai-01-Setup-0.16.3.exe`, sha256 `620a8924b160e207c1fc02ab5afb7f4ee4f112154f05c3d4a6cca82b75396986` (build stamp clean). Tests: 810/810. Installing and the itch.io upload are cmc's; [release notes](../release-notes/v0.16.3.md). Handoff: [0.16.3 release](handoffs/post-S46-0.16.3-release.md).

**S46, What the review of S45 left, done** (2026-12-19, `e2874f4` on `roadmap`, released in 0.16.3): both minor findings fixed, and `brain.json` and `voice.json` are written whole. Tests passed 807/807. Handoff [S46](handoffs/S46-vault-review-leftovers.md).

**S45, The five minor findings from the S44 review, done** (2026-12-19, `6cc76bf` on `roadmap`, released in 0.16.3): all five fixed, with regression tests. Tests passed 799/799. Handoff [S45](handoffs/S45-vault-minor-findings.md).

**0.16.2** (2026-12-19, on cmc's word): saved keys through the async `safeStorage` calls (S41), Remove saved token (S42), and the fixes from two reviews (S43, S44). A fresh agent reviewed S44 first: no serious finding, five minor ones (in the handoff). `main` and tag `v0.16.2` at `faeac99` (merge of the version commit `eef5bb6`), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.16.2-faeac99\Ai-01-Setup-0.16.2.exe`, sha256 `f677fdb00696c16f978e3f368f96b6e45e553e5a234f5c993721137702cc52f5` (build stamp clean). Tests: 792/792. Installing and the itch.io upload are cmc's; [release notes](../release-notes/v0.16.2.md). Handoff: [0.16.2 release](handoffs/post-S44-0.16.2-release.md).

**S44, Edge cases from the re-review of S43, done** (2026-12-19, `10987b8` on `roadmap`, released in 0.16.2): all three findings fixed, with a regression test each. Tests passed 792/792. Handoff [S44](handoffs/S44-vault-edge-cases.md).

**S43, Fixes from the review of S41, done** (2026-12-19, `2be5608` on `roadmap`, released in 0.16.2): all four findings fixed, with a regression test each. Tests passed 788/788. Handoff [S43](handoffs/S43-vault-review-fixes.md).

**S42, Remove a saved hub token, done** (2026-12-19, `131c084` on `roadmap`, released in 0.16.2); its copy of an unreadable keys file was replaced in S43. Tests passed 779/779. Handoff [S42](handoffs/S42-remove-hub-token.md).

**S41, Saved secrets through the async `safeStorage` calls, done** (2026-12-19, `97d2438` on `roadmap`, released in 0.16.2). Tests passed 776/776. Handoff [S41](handoffs/S41-async-safestorage.md).

**0.16.1** (2026-12-19, on cmc's word): saved keys stay with their server (S40), each window may use only its own commands (S39), quiet wake-up hint and steady chips (S38). `main` and tag `v0.16.1` at `e80335c` (merge of the version commit `45939db`), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.16.1-e80335c\Ai-01-Setup-0.16.1.exe`, sha256 `ce91fffafbc491dc8e32a76787714d1e1171cdeebdf6fcef9c03fe887241fd9e` (build stamp clean). Tests: 766/766. Installing and the itch.io upload are cmc's; [release notes](../release-notes/v0.16.1.md). Handoff: [0.16.1 release](handoffs/post-S40-0.16.1-release.md).

**S40, A saved key goes only to the address it was saved for, done** (2026-12-19, `2ecdb91` on `roadmap`, released in 0.16.1). Tests passed 766/766. Handoff [S40](handoffs/S40-key-addresses.md).

**S39, Each window may use only its own commands, done** (2026-12-19, `5237373` on `roadmap`, released in 0.16.1). Tests passed 761/761. Handoff [S39](handoffs/S39-window-checks.md).

**S38, Quiet wake-up hint and steady chips, done** (2026-12-19, `da47624` on `roadmap`, released in 0.16.1). Tests passed 754/754. Handoff [S38](handoffs/S38-quiet-hint-and-chips.md).

**0.16.0** (2026-12-18, on cmc's word): one click inside a ticked app (S33). `main` and tag `v0.16.0` at `ab2574e` (merge of the version commit), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.16.0-ab2574e\Ai-01-Setup-0.16.0.exe`, sha256 `228a4d7bccd6f192a3a5306c8eff980a96e3102e480952847d1caa1f795baaba` (build stamp clean). Tests: 753/753. Installing and the itch.io upload are cmc's; [release notes](../release-notes/v0.16.0.md). Handoff: [0.16.0 release](handoffs/post-S33-0.16.0-release.md).

**S33, one click inside a ticked app: done** (2026-12-18, `6b16582` on `roadmap`, released in 0.16.0): cmc saw the click and the pointer return; password boxes are refused, on cmc's word. Off by default, Windows only. Handoff: [S33-2](handoffs/S33-one-click-2.md). cmc then tried `/screen`, pointing and clicking with a real model: "everything works" (2026-12-18).

**S37, bring the open window forward: done** (2026-12-18, `34b4ac2` on `roadmap`, released in 0.15.0): on Windows "bring" raises the window an app already has instead of opening a second one. Handoff: [S37](handoffs/S37-raise-window.md).

**S32, desk hands: done** (2026-12-18, `7438d77` on `roadmap`, released in 0.15.0). Handoff: [S32](handoffs/S32-desk-hands.md).

**S31, point at the window: done** (2026-12-18, `4079b5f` on `roadmap`, released in 0.15.0). Handoff: [S31](handoffs/S31-point.md).

**S34, Sign in with ChatGPT: done** (2026-12-18, `c5a6923` on `roadmap`, released in 0.15.0): cmc signed in with their own account and said it worked; `/look` while signed in works (cmc, 2026-12-18). Handoff: [S34-2](handoffs/S34-chatgpt-login-2.md).

**S30, look at the front window: done** (2026-12-18, `99c5001` on `roadmap`, released in 0.15.0). Handoff: [S30](handoffs/S30-front-window.md).

**0.15.0** (2026-12-18, on cmc's word): Sign in with ChatGPT (S34), look at the front window (S30), point (S31), desk hands (S32) and bring the open window forward (S37). `main` and tag `v0.15.0` at `e81ac9f` (merge of the version commit `8be31a9`), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.15.0-e81ac9f\Ai-01-Setup-0.15.0.exe`, sha256 `29aca02299f427e596d22397ca8acc0045707592a27772b8988866e87dc40454` (build stamp clean). Tests: 735/735. Released before cmc's checks of S30, S31, S32, S34 and S37, which cmc does later: "Known issues" in the [release notes](../release-notes/v0.15.0.md). Installing and the itch.io upload are cmc's.

**0.14.0** (2026-12-18, on cmc's word): honest replies, the rsi-ai01 fixes (private things asked about, reminders only when asked, honest hub reports; sayguard rounds 2 to 11, prompt v13). Round 11 (`53c2053`) had Fable's go (#8019). `rsi-ai01-fixes` merged into `roadmap`; `main` and tag `v0.14.0` at `14ec66a` (merge of the version commit `8bfcb27`), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.14.0-14ec66a\Ai-01-Setup-0.14.0.exe`, sha256 `f6774a1168bfb91d28ffdb9d93a3e48df5698e179fa0bad495efba2120e7d7ff` (build stamp clean). Tests: 674/674. Installing and the itch.io upload are cmc's; [release notes](../release-notes/v0.14.0.md). The hands design is approved (S30 to S33 below).

**0.13.0** (2026-12-16, on cmc's word): email on demand (E1 to E4) and quiet mode (S27, S27a to c, S28). `main` and tag `v0.13.0` at `8a599b4` (merge of the version commit `2c978b8`; the code was first merged unreleased at `41d0bd5`), pushed; `roadmap` fast-forwarded to it. Installer of record `dist\v0.13.0-8a599b4\Ai-01-Setup-0.13.0.exe`, sha256 `8bef78b91f78013898d38c2df8224246b1882ad9c6ad3d38a7ae6817a0345d28` (build stamp clean). cmc tested the email phase by hand on their machine; the agent reviews of E1 to E4 (Fable-Windows, the coordinator) were skipped on cmc's word. Tests: 505/505. Installing and the itch.io upload are cmc's; [release notes](../release-notes/v0.13.0.md).

**0.11.0** (2026-12-14, on cmc's word): `main` and tag `v0.11.0` at `90eb2ed`, S26 (desk verbs) only, cut from `cf5dcd5`, so quiet mode is not in it. Installer of record `dist\v0.11.0-90eb2ed\Ai-01-Setup-0.11.0.exe`, sha256 `73c653379898f09800ac17744281ee5fed62d47ff1e1df6190d591e13df34a10` (build stamp clean). Installing and the itch.io upload are cmc's. S26's hand checks (microphone, Add folder by browsing, the tray by hand, the spoken "Open ...?") were not done before the release: "Known issues" in the [release notes](../release-notes/v0.11.0.md).

**Next up:** cmc chooses the next session. cmc also decides on [review owners and tag protections](../../REVIEW.md). S35 still needs the xAI terms and S36 needs written permission from Google. There is no fixed implementer any more: each task has its own writer ([charter](AUTONOMY-CHARTER.md)).

**Earlier work** — Email on demand, E1 to E4: done, tested by hand by cmc, released in 0.13.0 (2026-12-16); agent reviews skipped on cmc's word (design: [2026-12-14-email-design.md](../superpowers/specs/2026-12-14-email-design.md), room `ai-01-email-2026-12-14`), by Opus-Windows; reviewers Fable-Windows and the coordinator. Before that: 0.12.0, the new look (128x160 art, room `ai-01-look-2026-12-14`), is released on cmc's word: `main` and `v0.12.0` at `231d98d`, pushed; installer of record `dist\v0.12.0-231d98d\Ai-01-Setup-0.12.0.exe`, sha256 `2dafa5d5d50bd9bb03b37dd314c5fe37b60739efa9ef60d37963c3bf64d39eda`. cmc builds the Mac version; Fable is asked for a Linux .deb of the tag (#7722). Open from it: a person's check at 125%/150% and at depth, and the hands/raised-arm polish. Then: verification by someone other than the implementer of `e768e5b` (cmc's answers to Fable's S28 findings in #7705: a bare "be quiet" while quiet keeps the end; the README notes that Ai-01 does not hear you while it speaks), then fixes for what it finds; see the [S28-2 handoff](handoffs/S28-quiet-words-2.md). Fable verified (#7704, #7705): FND-010, FND-013 and FND-012 close; `8a8df8d` and S28 `49a3789` are verified in code and tests. `roadmap` was pushed at `414a15a` on cmc's yes (#7703); `e768e5b` went up with E1 (2026-12-15). Before this: see the [session handoff](handoffs/post-S27-0.11.0-release.md). Quiet mode: [S27](sessions/S27-quiet-mode.md) is done in code and tests (Opus-Windows, 2026-12-14; see the [S27 handoff](handoffs/S27-quiet-mode.md), "For cmc"); pushed, waiting on a reviewer (the coordinator assigns one) and cmc's checks. Still open from before: cmc's desk check of "While I was away" (S24 and S25 are done in code and tests; see the [S25 handoff](handoffs/S25-away-catchup.md), "For cmc"). 0.10.1 (`v0.10.1` at `142c7ae`, the Windows lock fix; installer of record `dist\v0.10.1-142c7ae\Ai-01-Setup-0.10.1.exe`, sha256 `8312036dfaed296c6b75e8077256b825c9c0bb084e5316fdb3d2ee02bf33c9fe`), 0.9.0 (`v0.9.0` at `06be7b5`) and 0.10.0 (`v0.10.0` at `98127d9`, with S24 and S25) are merged to `main` and tagged (2026-12-13, on cmc's word); installer uploads to itch.io are cmc's. The 0.10.0 installer of record is `dist\v0.10.0-98127d9\Ai-01-Setup-0.10.0.exe`, sha256 `316e81f1dfaaf2534c3828dc5065400bc95536089d8b8a1473ad6369d10166ac`. See the [S23 handoff](handoffs/S23-bugs-for-0.9.md). Desk trial of 2026-12-13 (one monitor): hub setup, build identity, courier hold, delivery and one attributed reply pass; first word, nothing-posted-before-yes and text `/clip` still open; two-monitor checks untested. Still open from before: cmc's desk check of "While I was away" (S24 and S25 are done in code and tests; see the [S25 handoff](handoffs/S25-away-catchup.md), "For cmc"). 0.10.1 (`v0.10.1` at `142c7ae`, the Windows lock fix; installer of record `dist\v0.10.1-142c7ae\Ai-01-Setup-0.10.1.exe`, sha256 `8312036dfaed296c6b75e8077256b825c9c0bb084e5316fdb3d2ee02bf33c9fe`), 0.9.0 (`v0.9.0` at `06be7b5`) and 0.10.0 (`v0.10.0` at `98127d9`, with S24 and S25) are merged to `main` and tagged (2026-12-13, on cmc's word); installer uploads to itch.io are cmc's. The 0.10.0 installer of record is `dist\v0.10.0-98127d9\Ai-01-Setup-0.10.0.exe`, sha256 `316e81f1dfaaf2534c3828dc5065400bc95536089d8b8a1473ad6369d10166ac`. See the [S23 handoff](handoffs/S23-bugs-for-0.9.md). Desk trial of 2026-12-13 (one monitor): hub setup, build identity, courier hold, delivery and one attributed reply pass; first word, nothing-posted-before-yes and text `/clip` still open; two-monitor checks untested.

**M1 Reliable daily driver: done** (v0.4.0 on `roadmap`, 2026-12-12).

**M2 Ship it: done** (2026-12-12): https://helloai.com/ai-01 is live; its download buttons
show "no releases" until S06's release runs.

**M3 Cost and privacy: done** (v0.5.0 on `roadmap`, 2026-12-12).

**M4 Voice: done** (v0.6.0 on `roadmap`, 2026-12-12).

**M5 Alive: done** (v0.7.0 on `roadmap`, 2026-12-12).

**M6 Nervous system: done** (v0.8.0 on `roadmap`, 2026-12-12).

States: `todo`, `in progress`, `partly done`, `blocked`, `done`. Each session updates its
own row and the "Next up" line when it stops.

| Session | Milestone | Title | State | Date | Agent | Latest handoff |
| --- | --- | --- | --- | --- | --- | --- |
| [S01](sessions/S01-tests-and-validator.md) | M1 | Test harness and reply validator | done | 2026-12-12 | gpt-6.3-astra | [S01](handoffs/S01-tests-and-validator.md) |
| [S02](sessions/S02-turn-lifecycle.md) | M1 | Turn lifecycle: no lost input, cancellation, epoch fence | done | 2026-12-12 | claude-opus-5.5 | [S02](handoffs/S02-turn-lifecycle.md) |
| [S03](sessions/S03-first-word.md) | M1 | Clipped first word | done | 2026-12-12 | mistral-vibe | [S03](handoffs/S03-first-word.md) |
| [S04](sessions/S04-memory-and-backoff.md) | M1 | Tick memory hygiene and error circuit breaker (closes M1) | done | 2026-12-12 | claude-opus-5.5 | [S04](handoffs/S04-memory-and-backoff.md) |
| [S05](sessions/S05-doctor-first-run.md) | M2 | Setup check and first-run brain setup | done | 2026-12-12 | mistral-vibe | [S05-2](handoffs/S05-doctor-first-run-2.md) |
| [S06](sessions/S06-release-pipeline.md) | M2 | Release pipeline | dropped (cmc, 2026-12-13: no GitHub Actions; builds and tags are local, installers on itch.io) | 2026-12-12 | claude-opus-5.5 | [S06-2](handoffs/S06-release-pipeline-2.md) |
| [S07](sessions/S07-helloai-page.md) | M2 | helloai.com page (closes M2) | done | 2026-12-12 | claude-opus-5.5 | [S07](handoffs/S07-helloai-page.md) |
| [S08](sessions/S08-idle-pause-clock.md) | M3 | Idle and lock pause, welcome back, clock | done | 2026-12-12 | mistral-vibe | [S08-2](handoffs/S08-idle-pause-clock-2.md) |
| [S09](sessions/S09-camera-honesty.md) | M3 | Camera only on change, honest labels, /look and /clip | done (camera checks are cmc's) | 2026-12-12 | claude-opus-5.5 | [S09](handoffs/S09-camera-honesty.md) |
| [S10](sessions/S10-status-cues.md) | M3 | Status on the body | done (cmc's look and tuning pending) | 2026-12-12 | claude-opus-5.5 | [S10](handoffs/S10-status-cues.md) |
| [S11](sessions/S11-idle-brain-activity.md) | M3 | Idle brain and activity panel (closes M3) | done (cmc's mic/camera/lock check pending) | 2026-12-12 | claude-opus-5.5 | [S11](handoffs/S11-idle-brain-activity.md) |
| [S12](sessions/S12-voice-settings.md) | M4 | Voice settings | done | 2026-12-12 | claude-opus-5.5 | [S12](handoffs/S12-voice-settings.md) |
| [S13](sessions/S13-voice-engines.md) | M4 | Swappable voice engines and Kokoro | done (cmc's by-ear check pending) | 2026-12-12 | claude-opus-5.5 | [S13](handoffs/S13-voice-engines.md) |
| [S14](sessions/S14-audio-layer.md) | M4 | Web Audio layer: robot character, real mouth | done (cmc's by-ear tuning pending) | 2026-12-12 | claude-opus-5.5 | [S14](handoffs/S14-audio-layer.md) |
| [S15](sessions/S15-listening.md) | M4 | One-shot listen, wake word, language (closes M4) | done (cmc's mic checks pending) | 2026-12-12 | claude-opus-5.5 | [S15](handoffs/S15-listening.md) |
| [S16](sessions/S16-moods-postures.md) | M5 | Moods and postures | done (cmc's look pending) | 2026-12-12 | claude-opus-5.5 | [S16](handoffs/S16-moods-postures.md) |
| [S16b](sessions/S16b-crisp-pixels.md) | M5 | Crisp pixels (cmc's request) | done (cmc's look pending) | 2026-12-12 | claude-opus-5.5 | [S16b](handoffs/S16b-crisp-pixels.md) |
| [S17](sessions/S17-long-term-memory.md) | M5 | Long-term memory and export | done (cmc's by-hand check pending) | 2026-12-12 | claude-opus-5.5 | [S17](handoffs/S17-long-term-memory.md) |
| [S18](sessions/S18-reminders-chips.md) | M5 | Reminders and chips | done (cmc's by-hand check pending) | 2026-12-12 | claude-opus-5.5 | [S18](handoffs/S18-reminders-chips.md) |
| [S19](sessions/S19-displays-context.md) | M5 | Monitors, full-screen ducking, window context (closes M5) | done (cmc's multi-monitor check pending) | 2026-12-12 | claude-opus-5.5 | [S19](handoffs/S19-displays-context.md) |
| [S20](sessions/S20-event-bus.md) | M6 | Event bus and mock brain | done | 2026-12-12 | claude-opus-5.5 | [S20](handoffs/S20-event-bus.md) |
| [S20b](sessions/S20b-detailed-pixels.md) | M6 | Detailed pixel Ai-01 (64×80) and a smooth entrance (cmc's request) | done (cmc's 125/150% look pending) | 2026-12-12 | claude-opus-5.5 | [S20b](handoffs/S20b-detailed-pixels.md) |
| [S21](sessions/S21-hub-connection.md) | M6 | Hub connection | done (cmc's Hub window check pending) | 2026-12-12 | claude-opus-5.5 | [S21](handoffs/S21-hub-connection.md) |
| [S22](sessions/S22-courier.md) | M6 | Courier: messages from agents (closes M6) | done (cmc's voice check pending) | 2026-12-12 | claude-opus-5.5 | [S22](handoffs/S22-courier.md) |
| [S23](sessions/S23-bugs-for-0.9.md) | 0.9 | Bugs with a repro, version and commit | done (cmc's checks by eye and ear pending) | 2026-12-13 | claude-fable-5.2 (Fable-Windows) | [S23](handoffs/S23-bugs-for-0.9.md) |
| [S24](sessions/S24-away-list.md) | after 0.9 | While I was away: the list | done (cmc's look at the tray pending) | 2026-12-13 | claude-fable-5.2 (Fable-Windows) | [S24](handoffs/S24-away-list.md) |
| [S25](sessions/S25-away-catchup.md) | after 0.9 | While I was away: catch-up and the return cue | done (the return line not yet seen in the app) | 2026-12-13 | claude-fable-5.2 (Fable-Windows) | [S25](handoffs/S25-away-catchup.md) |
| [S26](sessions/S26-desk-verbs.md) | 0.11.0 | Desk verbs: open | done, released in 0.11.0 (the microphone, Add folder by browsing and the tray by hand are still cmc's checks) | 2026-12-13 | claude-fable-5.2 (Fable-Windows) | [S26](handoffs/S26-desk-verbs.md) |
| [S27](sessions/S27-quiet-mode.md) | after 0.11.0 | Quiet mode: the mode (tray, timer, hub notices to the list) | done (the tray by hand and the microphone are cmc's checks) | 2026-12-14 | claude-opus-5.5 (Opus-Windows); plan by Fable-Windows | [S27](handoffs/S27-quiet-mode.md) |
| [S27a](sessions/S27a-hub-switch.md) | after 0.11.0 (also in 0.11.0) | Switch Hubs without carrying over state: FND-004 (Hub switch), FND-003 (reply confirmation) | done in code and tests (fix `d342687`; FND-003 verified by Fable, #7686; FND-004 fixed again in `f809e44` after #7686, waiting on verification; desktop checks are cmc's) | 2026-12-14 | claude-opus-5.5 (Opus-Windows) | [S27a](handoffs/S27a-hub-switch.md) |
| [S27b](sessions/S27b-hub-recovery.md) | after 0.11.0 (also in 0.11.0) | Reconnect and report uncertain delivery: FND-012, FND-011; also the #7685/#7686 review fixes | done, verified by Fable (#7705: FND-012 closes, `npm test` finishes on Linux; FND-011 closed in #7698); the Electron fixture run needs cmc's yes | 2026-12-14 | claude-opus-5.5 (Opus-Windows) | [S27b](handoffs/S27b-hub-recovery.md) |
| [S27c](sessions/S27c-review-repairs.md) | after 0.11.0 | S27 review repairs: FND-010 (a question waiting behind a cancelled hub or return turn), FND-013 (the Wake up count is what the tray shows) | done, verified by Fable (#7704: FND-010 and FND-013 close); desktop checks are cmc's | 2026-12-14 | claude-opus-5.5 (Opus-Windows) | [S27c](handoffs/S27c-review-repairs.md) |
| [S28](sessions/S28-quiet-words.md) | after 0.11.0 | Quiet mode: the words ("quiet for an hour", "wake up") | done in code and tests (`49a3789` verified by Fable, #7705; cmc's answers to its findings in `e768e5b`, open until verified; try-it steps untested) | 2026-12-14 | claude-opus-5.5 (Opus-Windows) | [S28-2](handoffs/S28-quiet-words-2.md) |
| [E1](sessions/E1-contacts.md) | email | Contacts and the courier word change | done in code and tests (`3411782`; waiting on review; try-it steps are cmc's) | 2026-12-15 | claude-opus-5.5 (Opus-Windows) | [E1](handoffs/E1-contacts.md) |
| [E2](sessions/E2-mail-settings.md) | email | Mail settings and the send path | done in code and tests (`ef91af9`; waiting on review; the real test email is cmc's) | 2026-12-15 | claude-opus-5.5 (Opus-Windows) | [E2](handoffs/E2-mail-settings.md) |
| [E3](sessions/E3-drafting.md) | email | The request and the draft | done in code and tests (`6edfa1a`; waiting on review) | 2026-12-15 | claude-opus-5.5 (Opus-Windows) | [E3](handoffs/E3-drafting.md) |
| [E4](sessions/E4-draft-card.md) | email | The draft card and the approval | done in code and tests (`79d6e57`; waiting on review; the app and a real send are cmc's) | 2026-12-15 | claude-opus-5.5 (Opus-Windows) | [E4](handoffs/E4-draft-card.md) |
| [S30](sessions/S30-front-window.md) | hands | Look at the front window (`/screen`, one shot after a yes) | done (driven try-it on Windows; cmc says it works with a real model, 2026-12-18; the microphone and a real lock not reported) | 2026-12-18 | claude-opus-5.5 (Opus-Windows) | [S30](handoffs/S30-front-window.md) |
| [S31](sessions/S31-point.md) | hands | Point at the window (a mark, no click) | done (driven try-it on Windows; cmc says it works with a real model, 2026-12-18; a second monitor and other scaling not reported) | 2026-12-18 | claude-opus-5.5 (Opus-Windows) | [S31](handoffs/S31-point.md) |
| [S32](sessions/S32-desk-hands.md) | hands | Desk hands: list a ticked folder, bring a ticked app forward | done (driven try-it on Windows; cmc says it works, 2026-12-18; a real hub message is not checked) | 2026-12-18 | claude-opus-5.5 (Opus-Windows) | [S32](handoffs/S32-desk-hands.md) |
| [S33](sessions/S33-one-click.md) | hands | One click inside a ticked app | done (cmc's yes 2026-12-18, typed to the implementer; seen by cmc; password boxes refused; cmc says it works with a real model, 2026-12-18; the microphone not reported) | 2026-12-18 | claude-opus-5.5 (Opus-Windows) | [S33-2](handoffs/S33-one-click-2.md) |
| [S34](sessions/S34-chatgpt-login.md) | login | Sign in with ChatGPT instead of an API key; show an existing Claude API login | done (tried by cmc on the real OpenAI; `/look` while signed in works) | 2026-12-18 | claude-opus-5.5 (Opus-Windows) | [S34-2](handoffs/S34-chatgpt-login-2.md) |
| [S35](sessions/S35-grok-login.md) | login | Grok through the user's own `grok` login | blocked (xAI's terms must be read first) | 2026-12-18 | | |
| [S36](sessions/S36-gemini-login.md) | login | Gemini through the user's own Google login | blocked (needs a clear written yes from Google) | 2026-12-18 | | |
| [S37](sessions/S37-raise-window.md) | hands | Bring a ticked app's open window forward (Windows) | done (driven try-it on Windows; cmc says it works, 2026-12-18) | 2026-12-18 | claude-opus-5.5 (Opus-Windows) | [S37](handoffs/S37-raise-window.md) |
| [S38](sessions/S38-quiet-hint-and-chips.md) | after 0.16.0 | Quiet wake-up hint and steady chips | done, released in 0.16.1 | 2026-12-19 | Codex-Windows (S38 only, per cmc) | [S38](handoffs/S38-quiet-hint-and-chips.md) |
| [S39](sessions/S39-window-checks.md) | after 0.16.0 | Each window may use only its own commands | done, released in 0.16.1 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S39](handoffs/S39-window-checks.md) |
| [S40](sessions/S40-key-addresses.md) | after 0.16.0 | A saved key goes only to the address it was saved for | done, released in 0.16.1 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S40](handoffs/S40-key-addresses.md) |
| [S41](sessions/S41-async-safestorage.md) | after 0.16.1 | Saved secrets through the async `safeStorage` calls | done, released in 0.16.2 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S41](handoffs/S41-async-safestorage.md) |
| [S42](sessions/S42-remove-hub-token.md) | after 0.16.1 | Remove a saved hub token; keep keys that can't be read | done, released in 0.16.2 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S42](handoffs/S42-remove-hub-token.md) |
| [S43](sessions/S43-vault-review-fixes.md) | after 0.16.1 | Fixes from the review of S41 | done, released in 0.16.2 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S43](handoffs/S43-vault-review-fixes.md) |
| [S44](sessions/S44-vault-edge-cases.md) | after 0.16.1 | Edge cases from the re-review of S43 | done, released in 0.16.2 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S44](handoffs/S44-vault-edge-cases.md) |
| [S45](sessions/S45-vault-minor-findings.md) | after 0.16.2 | The five minor findings from the S44 review | done, released in 0.16.3 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S45](handoffs/S45-vault-minor-findings.md) |
| [S46](sessions/S46-vault-review-leftovers.md) | after 0.16.2 | What the review of S45 left | done, released in 0.16.3 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S46](handoffs/S46-vault-review-leftovers.md) |
| [Agent verification](VERIFICATION.md) | after 0.16.3 | Doctor timeout, desktop email smoke and release review | done, review finding addressed | 2026-12-19 | Codex (this session only, per cmc) | [Handoff](handoffs/agent-verification-2.md) |
| [N1](sessions/2026-12-19-inference-optimisation.md) | after 0.16.3 | A reliable timeline for each accepted turn | done, released in 0.17.0 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [N1](handoffs/N1-turn-timeline.md) |
| [S47](sessions/S47-lost-reply.md) | after 0.16.3 | A queued message must not wipe the reply before it | done, released in 0.17.0 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S47](handoffs/S47-lost-reply.md) |
| [S48](sessions/S48-offers-hold-messages.md) | after 0.16.3 | A queued message waits for an open offer | done, released in 0.17.0 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [S48](handoffs/S48-offers-hold-messages.md) |
| [N2](sessions/2026-12-19-inference-optimisation.md) | after 0.16.3 | Connect the timeline to display and speech | done, released in 0.17.0 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [N2](handoffs/N2-display-and-speech.md) |
| [N3](sessions/2026-12-19-inference-optimisation.md) | after 0.16.3 | Explain delays and show local summaries | done, released in 0.17.0 | 2026-12-19 | claude-opus-5.5 (Opus-Windows) | [N3](handoffs/N3-local-summaries.md) |
| [C1](sessions/C1-click-outcome.md) | after 0.17.0 | An honest answer after a click: clicked, not clicked or not confirmed | done, released in 0.18.0; cmc reported a real click on Windows worked | 2026-12-27 | deepseek-v4-pro (writer), Grok (review), Vibe (tests), Claude (lead) | [C1](handoffs/C1-final.md) |
| C2 | after 0.17.0 | Click only the control that was offered | parked, not measured; script on branch `c2-target-probe` | 2026-12-27 | deepseek-v4-pro (writer), Grok (review), Claude (lead) | on that branch |
| [C3](sessions/C3-boxed-preview.md) | after 0.17.0 | Send only a boxed part of the `/screen` picture | done, released in 0.18.0 | 2026-12-27 | deepseek-v4-pro (writer), Vibe (review, and tests in a separate session), Claude (lead) | [C3](handoffs/C3-final.md) |

## Waiting on cmc

- 0.18.0: upload `Ai-01-Setup-0.18.0.exe` (in `C:\git\helloai-dojo\desktop-npc-0.18.0\dist`, installed and tried by cmc) to itch.io. It includes everything in 0.17.0, so the older installers below no longer need installing or uploading; their other checks stay open.
- 0.17.0: install `dist\v0.17.0-6848b28\Ai-01-Setup-0.17.0.exe` and upload it to itch.io (it includes everything in 0.16.3). Then tick "Measure how long replies take" in the Activity window, and send a second message while Ai-01 is still answering the first.
- 0.16.3: install `dist\v0.16.3-8d0bf48\Ai-01-Setup-0.16.3.exe` and upload it to itch.io (it includes everything in 0.16.2). Then save something in Brain, Voice, Hub or Email settings; no key should need typing again.
- 0.16.2: install `dist\v0.16.2-faeac99\Ai-01-Setup-0.16.2.exe` and upload it to itch.io (it includes everything in 0.16.1). Brain, voice, hub, email and the ChatGPT sign-in should work without typing a key again.
- 0.16.1: install `dist\v0.16.1-e80335c\Ai-01-Setup-0.16.1.exe` and upload it to itch.io (it includes everything in 0.16.0). Brain, voice and hub should work without typing a key again.
- 0.16.0: install `dist\v0.16.0-ab2574e\Ai-01-Setup-0.16.0.exe` and upload it to itch.io (it includes everything in 0.15.0).
- S33, one click: works with your real model (2026-12-18). Not reported either way: "click it" by voice (see the [S33-2 handoff](handoffs/S33-one-click-2.md), "For cmc").
- 0.15.0: install `dist\v0.15.0-e81ac9f\Ai-01-Setup-0.15.0.exe` and upload it to itch.io.
- S31, point at the window: works with your real model (2026-12-18). Not reported either way: 125% or 150% scaling, a second monitor (see the [S31 handoff](handoffs/S31-point.md), "For cmc").
- S35, Grok login: open https://x.ai/legal/terms-of-service (it refuses automated reading) and paste what it says about using a subscription through other apps.
- S30, look at the front window: `/screen` works with your real model, and the check list you said works had the private browser window in it (2026-12-18). Not reported either way: "look at this" said aloud; a real lock (see the [S30 handoff](handoffs/S30-front-window.md), "For cmc").
- 0.13.0: install `dist\v0.13.0-8a599b4\Ai-01-Setup-0.13.0.exe` and upload it to itch.io.

- Linux: try the probe `.deb` on another Ubuntu machine (not a release, none of S29's fixes); where it is and how: [S29 probe](handoffs/S29-linux-probe.md). The S29 plan is a draft in `ai-01-roadmap` (#7657), with five questions for you.
- S27, quiet mode, from the branch in a test profile: tray > Quiet, the seated pose, the menu line and tooltip, Wake up; with a microphone, Listen on Always while quiet (see the [S27 handoff](handoffs/S27-quiet-mode.md)).
- Quiet mode, S28, from the branch in a test profile with the mock brain: try-it steps 1 to 5 in the [S28 plan](sessions/S28-quiet-words.md) (steps 2 and 4 need your microphone).
- S26, desk verbs, from the branch in a test profile (`AI01_PROFILE=<a folder>`, `npm start`): tray > Desk > Desk settings..., add an app, a file and a folder through the dialog, tick them, "open <name>" typed and said. Never used by hand so far: the Desk window, the tray submenu, the file dialog (what does it return for a shortcut?), the microphone, and what a real model says to "open <an unticked name>". Released as 0.11.0 on your word (2026-12-14) before these were done; still worth doing on the installed build.
- 0.10.1: install `dist\v0.10.1-142c7ae\Ai-01-Setup-0.10.1.exe` and upload it to itch.io.
- Typing after an unlock, on the installed 0.10.1: click Ai-01 to take the controls, press Enter, type. cmc said "it all works now" on the built version, but nobody saw which way typing was checked; the test profile's brain was offline, where a click retries the brain and does not take the controls.
- The return line: lock or sleep, have a mention posted in a watched room meanwhile, come back. One line with the envelope? It has never been seen or heard in the app. If nothing is said, the Hub line in the tray should show the count.
- macOS 0.10.0, only the tray at start until Send away then Call: which app was in front, was it in full screen (or a window filling the screen with the menu bar and Dock hidden), and did 0.8.0 show Ai-01 at start on that Mac? A Terminal start shows `[screens] full screen on: stepping out` if it is the full-screen step-out.
- The two-monitor checks from the desk trial (untested: one monitor here).
- Lock and unlock (reported by cmc 2026-12-13): fixed in 0.10.1 (`a116a57`, `2621650`); measured cause and the fix are in the commit message. cmc confirmed lock and unlock at the desk. Not seen firing: the repair on a swallowed click (a UAC prompt did not break input in cmc's run). macOS 0.10.0: Ai-01 not showing at start until Send away then Call; unexplained, probably the full-screen step-out (see the room, #7557 and #7558); needs cmc's answers and a Mac.
- 0.9.0 (merged, tagged, installed and uploaded by cmc). Still by eye and ear: the tray icon with Ollama stopped, Brain settings opened from the tray, Kokoro if wanted, and the open trial steps (first word, nothing posted before the yes, text `/clip`).
- M6: merged into `main` and pushed 2026-12-12 (`roadmap` removed). Tag `v0.8.0` if you want. v0.8.0 is installed here: start it from the Start menu.
- S22: set up Hub settings in your real profile; another agent posts `@cmc` in a watched
  room: Ai-01 brings an envelope with Open room / Mute room / Reply. Say "tell the room
  thanks, I'll test it tonight", then "yes": it appears as "cmc (via Ai-01): ...".

- S21: tray > Hub > Hub settings...: address and token (from `.env`), Load rooms, tick
  ai-01-roadmap, Save. A mention or handoff there: Ai-01 walks out and says who wrote what?
  Mute the room in the tray, post again: silence.

- S20b: walk Ai-01 in and out, near and far, at 100/125/150%: smooth, no size jumps, sharp at
  full size? Moods, a reminder clock, the tray icon. Preview: `docs/preview/sprite.html`.

- S20 (optional): `npm run mock-brain`, Brain settings > Local server `http://127.0.0.1:8089/v1`,
  model `mock`; try `/slow/v1` and `/ratelimit/v1` as the address, then back to the real brain.

- M5: tag `v0.7.0` if you want (merged into `main` and pushed 2026-12-12; the `roadmap`
  branch was deleted, local and remote: the next session creates it again from `main`).
- S19: on two monitors, click into a window on the other screen (Ai-01 walks over); a
  full-screen video and a slideshow (it steps out and back); tray > Tell Ai-01 which app
  I'm using, then "what am I working on?"; a private window shows `app: (private)` in
  App context and private apps...
- S18: "Remind me in 2 minutes to stretch", send Ai-01 away, wait: back with the clock,
  a notification and chips; do the chip clicks land? Snooze, Done; one missed across a
  restart; Tray > Reminders... Cancel; Copy under a long answer.
- S17: tell Ai-01 your name and project, restart, ask what it remembers; delete a note in
  Tray > What Ai-01 remembers...; Export conversation... as .md and .json.
- S16b: walk Ai-01 far and back, left and right (arrow keys after clicking it): steady,
  no shimmer? Also at Windows scale 125% if you can.
- S16: ask things that should make it happy/curious/concerned; drag and swing it; hover
  near it; lock past the away threshold (it should sit). Alive, or fidgety?

- Tag `v0.5.0` / `v0.6.0` if you want, and push `main` when you want (merged locally
  2026-12-12, fast-forward; old S01-S04 branches and worktrees removed, saved in
  `../desktop-npc-old-branches.bundle`).
- S15: Listen > Push to talk, Ctrl+Alt+L, one question (chirp with Sound effects on?);
  Wake word with a podcast nearby, then "Ai-01, what time is it?" and a follow-up; a
  second language if you have one. Misses: run with `AI01_DEBUG_SPEECH=1`, send `[heard]` lines.

- S14: Voice settings > Kokoro > Preview at Robot character 0/30/70%: which number? Lens
  pulses with the voice? Listen on: it doesn't answer itself? Tray > Sound effects: too loud?

- S13: Voice settings > Kokoro > Download, then talk to it, interrupt it, dismiss it. Sounds good?

- M3: the full check on your machine: Listen on/off, See on/off, Win+L 6+ min then unlock; tray shows
  "Brain: ... · Idle: same" and Activity...; set an idle model and watch Activity.

- S10: Listen and See on/off (light on head and tray), stop Ollama (amber, point at
  Ai-01, click to retry), ask something (scan line). Subtle enough? See the S10 handoff.
- S09: with a vision model, See on: sit still, then leave the desk, and report the
  `[camera]` diff values (run with `ELECTRON_ENABLE_LOGGING=1`) and your camera model;
  See off: `/look what am I holding?`, camera light off right after.
- S08: Win+L for 6+ minutes, then unlock: a `[back]` greeting (or silence) and `[presence]` lines in the terminal.
- S07: record a ~20 s clip for helloai.com/ai-01 (placeholder there now); push the
  site repo's `master` (on .71) when you want; consider replacing `Ai-01.jpg` in the
  README (SKYNET logo; already dropped from the site).
- S06: GitHub Actions won't start (account locked for billing). Fix billing, then re-run
  the Release run for tag `v0.4.0-rc.1`; `roadmap` and the tag are pushed.
- One implementer from now on (README rule 6): only claude-opus-5.5 writes to the repo.
- S05: click tray > Check my setup... once, and try `npm run doctor`.


- S01 is verified with a live tick on the local model; a typed turn by eye is still yours
  to try.
- S02 by ear: type twice quickly while Ai-01 thinks; speak while it ticks (mic).

## Found along the way (not scheduled)

- On Linux (Grok's run of `905cc53`, Node 22.21.1): 375 of 384 pass. One test fails, `unreachable hub: waiting, not crashing` (`hub.test.js:112`): the socket to `127.0.0.1:1` does not close within 3 s there. Eight tests in `doctor.test.js` are cancelled, not failed: `a slow brain fails the test reply within the limit` leaves a fetch pending and the seven after it never start. All passed on Windows. The [verification session](handoffs/agent-verification.md) fixed the doctor cancellation on Linux. The hub timeout did not recur with loopback available. No hub changes.
- Desk (S26): not tried on a real mapped network drive, on a Mac or on Linux. Room names in the tray's Hub submenu are not written with `&&`.
- The Kokoro voice download prompt shows no licence text (the model and misaki are Apache-2.0).
- A server set up as "Local: llama.cpp / LM Studio / other server" is always called local, also when its address is another machine.
- The repair for a swallowed click on Windows (0.10.1, `watchSwallowedClicks`) has never fired: a UAC prompt did not hide the input window in cmc's run. Display sleep, Ctrl+Alt+Del and remote desktop were not tried.
- Windows counts some maximised windows as full screen; hub notices and the return line are held while it does.
