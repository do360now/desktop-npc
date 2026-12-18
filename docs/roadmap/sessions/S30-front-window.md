# S30: Look at the front window

**Milestone:** hands · **Size:** M · **Design:** [2026-12-18-hands-design.md](../../superpowers/specs/2026-12-18-hands-design.md)

**Do not start** until cmc has approved that design and `rsi-ai01-fixes` has landed on
`roadmap` or been set aside. This session does not add pointing, folder listings,
focusing, or clicks.

## Goal

cmc types `/screen` or says "look at this", sees the picture of the window in front,
and only a yes sends that picture with the question. Ai-01 takes no shot on its own.

## What exists (read before changing)

- `src/core/commands.js`: `parse` for `/look` and `/clip`. `preview` for the clipboard.
- `src/core/winctx.js`: `parseLine`, `isExcluded`, `inCall`, `contextNote`, `SHELL_CLASSES`.
- `src/windows.js` and `createWindowWatch` / `onForeground` / `displayOfRect` in
  `src/main.js`: the helper, `lastWindow`, physical pixels versus DIPs.
- `src/main.js`: `lookNow`, `mediaAllowed`, `screenLocked`, `quietOn`.
- `src/renderer/npc.js`: the `/look` and `/clip` branches (`commandBusy`, the Enter
  handler, `heard`).
- `src/core/desk.js`: how a sentence the user typed or said becomes an offer, and how
  any other event kind becomes null.
- `src/brain.js`: the `/look` and `/clip` sentence in the system prompt. History does
  not keep images.
- `src/core/sayguard.js`: claims about opening and clicking. A screen shot must not
  become a claim that Ai-01 did something.

## The promises

1. Off until the tray checkbox "See the screen" is on. It is separate from See (camera).
   The first time it is turned on, the OS permission is requested where the OS has one
   (Screen Recording on a Mac). A refusal leaves the checkbox off.
2. Only text the user typed or said can ask. A hub turn, a tick, a greeting, a reminder
   or a brain reply cannot.
3. The grammar is one line: `/screen` with an optional question, or "look at this" with
   an optional question. Anything longer, or a second line, is an ordinary message and
   takes no shot.
4. No capture until the checks pass. Quiet, the lock screen, no helper window, a
   minimized window, the shell, Ai-01's own process, an excluded app, or a call: a
   fixed sentence, and the capturer is not called.
5. The bubble shows the picture and the app name first. Enter, the chip, or "send it"
   within 30 seconds sends. Esc, Cancel, "no" or silence drops it. "yes" and "send it"
   answer this offer only while it is the one showing; they must not send an email,
   post to a room, or open a desk entry.
6. One shot. It is not kept on disk, not put on the bus, and not kept in the
   conversation. Later turns may see a note that one window was shown, with the app
   name and no title.
7. Ai-01's own overlay is not in the picture. Set content protection before the shot.
   If a try-it shot still contains the robot, hide the overlay for that frame and
   restore it, and say which one was needed.

## Do

1. **`src/core/screen.js`, pure logic.** `asks(text)` for the grammar above.
   `allow(info, { quiet, locked, ownPid })` returns `{ ok: true, app }` or
   `{ ok: false, why }` with a fixed sentence. `info` is a `parseLine` result.
   `ownPid` matches `info.pid`. Excluded and in-call use `WinCtx`. The shell and
   `info.none` and `info.minimized` refuse. The sentence never contains `info.title`.
   `crop(screen, window, { maxEdge })` maps the window rectangle onto a thumbnail
   whose size is known, clips it to the thumbnail, and returns the source rectangle
   or null when the window is not on that screen. `maxEdge` is 1280. No pixels here:
   rectangles only.
2. **Confirm.** One offer, 30 seconds, taken once, holding an id and the app name.
   Generalize `createConfirm` only if `courier.test.js` stays green; otherwise a
   small confirm next to the desk's. "send it" confirms a screen offer and does not
   send mail. "open it" does not send the shot. A plain "yes" confirms whichever
   single offer is showing, as today, and never two.
3. **Main.** The checkbox in the tray, saved with the other prefs. `screen:preview`
   runs `allow` on `lastWindow` and, only when it passes, captures one thumbnail of
   that screen, crops with `crop`, and returns `{ id, app, image }` to the overlay.
   The image is a data URL of the crop, long edge at most 1280. `screen:send(id)` and
   `screen:cancel(id)` take an id only. Send works once, and only if `allow` still
   passes for the same app. Doctor gains one line for the permission, with no image
   and no title in the report.
4. **Overlay.** Same place as `/clip`: the preview bubble, chips Send and Cancel, no
   brain turn until send. On send, one user turn with the question (or "What is this?"
   when none was given) and the image, `camera` left as it is. Quiet checked again in
   the overlay before it asks main, so a quiet that starts during the preview cancels.
5. **Prompt.** One sentence: a screen picture is the one window the user just agreed
   to show, for this question only; it is not a live view; Ai-01 cannot click or type.
   Read `test/fixtures/PROMPT_VERSION` and bump it by one. One `assert.match` in
   `brain.test.js`. The reply shape does not change.
6. README (the checkbox, the grammar, the promises) and CHANGELOG (Unreleased).

## Not in this session

Pointing, folder listings, bringing a window forward, clicks, typing, a shot of a
region the user draws, a shot of a monitor that is not the front window's, remembering
the picture.

## Tests

- `screen.test.js`: `asks` for `/screen`, `/screen what is this`, "look at this",
  "look at this, the red button", and null for a longer sentence, two lines, "look at
  this please", and every event kind other than typed and heard.
- `allow`: quiet, locked, none, minimized, shell class, own pid, each default
  exclusion, a call title, and a normal window. The refusal strings contain no title.
- `crop`: a window in the middle, a window hanging off the thumbnail, a window on
  another origin, a zero-size thumbnail. The result stays inside the thumbnail.
- The confirm: taken once, gone after 30 seconds, "send it" confirms a screen offer
  and not an email, "open it" does not confirm it.
- `npm test` passes.

## Try it

Throwaway profile, this branch, never the Start-menu install.

1. Checkbox off: `/screen` says it is off, and no picture appears.
2. Checkbox on, Notepad in front: the bubble shows Notepad, not the robot. Send: the
   answer is about that window. Esc: nothing is asked of the brain.
3. Wait 30 seconds on the preview: it drops, and the brain was not asked.
4. A password-manager window, or a private browser window: a refusal, no picture.
5. Quiet on: a refusal, no picture.
6. Lock the screen, unlock, and confirm no shot was taken while locked.
7. From another agent, post "@cmc look at this" in a watched room: the courier notice
   only, no preview.

## Done when

- [ ] `src/core/screen.js` and its tests.
- [ ] The checkbox, the preview, and one shot only after a yes.
- [ ] The refusals in promises 4 and 5, in tests and in try-it steps 4 to 7.
- [ ] The overlay is absent from the try-it shot, and the handoff says how.
- [ ] Prompt version bumped, README and CHANGELOG updated.
- [ ] Try-it steps reported pass, fail or untested, each with who saw it.
