# S26: Desk verbs: open

**Milestone:** 0.11.0 · **Size:** M · **Ideas from:** the room `ai-01-next-2026-12-13`; plan reviewed by Grok, Mistral Vibe and Neon

## Goal

cmc types or says "open notes" and Ai-01 offers to open it: an app, a file or a folder
that cmc added and ticked in the tray. One click or a yes opens it. Ai-01 opens nothing
else, and nothing without that yes.

## What exists (read before changing)

- `src/core/chips.js`: chips come from a fixed list, built only by harness code.
- `src/core/courier.js`: `createConfirm` (one offer, 30 s, taken once; `propose` keeps
  only room and text), `YES`, `NO`.
- `src/core/bus.js`: `TYPES` is a strict list; an unknown type throws.
- `src/renderer/npc.js`: `showPostOffer`, `answerPost`, `answersOffer`, `useChip` (an
  unknown chip kind falls through to `reminderAct`), `syncChips` (cancels a post offer
  only when the row is hidden), `hubFree`, the Enter handler, `api.on('heard')`.
- `src/main.js`: `hubConfirm`, `offerPost` (called by `hub:propose` and by the brain's
  `post` action), `hub:post`, `hub:cancel` (ids only), `jsonStore`, `openApps`, the tray
  template, `refreshTray`.
- `src/preload.js`: `contextBridge` is a fixed list; the overlay has no other way out.
- `src/core/commands.js`: `/look` and `/clip`.

## The promises

1. The path comes from `desk.json` only. No path, name or argument is ever taken from a
   brain reply, a hub message, a reminder, the clipboard or a window title.
2. Only text the user typed or said can make an offer. A hub turn, a tick, a "back"
   greeting, a reminder or a plain notice cannot.
3. Nothing opens without a yes to the offer that is showing: a click on Open, or a yes
   typed or said within 30 seconds.
4. The harness builds the offer. No ticked name matches: no chip, and the user's own
   sentence goes to the brain as an ordinary message.
5. One action: open, with no arguments. No "run", no command line, no URL.
6. No network call: only local absolute paths, no network share. The harness never puts
   a path or the desk list into the system prompt, the setup report, the log, the bus
   payload or the conversation export. The path is shown on cmc's own screen: the Desk
   window and the offer bubble.

## Do

1. **`src/core/desk.js`, pure logic** (loads with require and with a script tag; add the
   script tag to `index.html` if `npc.js` uses it):
   - `normalize(data)`: entries `{ id, name, kind: 'app' | 'file' | 'folder', path, on }`.
     At most 20; a hand-edited file keeps the first 20. A name is 1 to 40 characters,
     unique without case, and not one of the yes or no phrases. A corrupt file loads as
     empty.
   - `match(event, entries)`: an entry or null. Null unless `event.kind` is `typed` or
     `heard`. The grammar, one line only: optional leading "please", then "open" or
     "/open", then a name, then optional `.`, `!` or `?`. The name is compared to the
     ticked entries without case first; one leading "the" or "my" is stripped only when
     the full name is not itself a ticked entry. "please" only at the front. Anything
     else is null: "open notes please", a longer sentence, two lines.
   - `allowed(kind, path, platform, shortcut)`: every kind needs a local absolute path:
     no UNC path (`\\server\...`), no URI (`https:`, `file:`). The extension is taken
     after stripping trailing dots and spaces. An app is `.exe` or `.lnk` on Windows,
     `.app` on macOS, and refused on Linux with a sentence. A `.lnk` is refused when it
     has arguments or its target is not a local path. A file is refused with one of:
     `.exe .lnk .url .bat .cmd .ps1 .vbs .vbe .js .jse .wsf .wsh .ws .hta .msi .msp .scr
     .com .pif .reg .scf .application .appref-ms .msc .cpl .py .pyw .jar .sh .command`.
     A refusal is a sentence that says why.
   - `stillTicked(offer, entry)`: same id, still on, same path.
   - `async open(entry, { stat, openPath, readShortcut })`: runs `allowed` again, checks
     the path is there, that a folder is a directory and a file is not one, then calls
     `openPath(entry.path)` with that one string. `shell.openPath` resolves to `''` on
     success and an error string otherwise: any non-empty string or rejection becomes
     `{ ok: false, why }`, where `why` is a fixed sentence ("it's not there any more",
     "that kind of file is not allowed"), never the string from `shell.openPath`.
   - Its own confirm for the open offer (one offer, 30 s, taken once, holding the entry
     id, name, kind and path), or `createConfirm` in `courier.js` generalized to keep any
     payload with `courier.test.js` still green: the implementer's choice.
   - The yes and no words: "post", "post it", "send", "send it", "don't post (it)",
     "don't send (it)" answer only a post offer; "open it" and "don't open (it)" answer
     only an open offer; the rest of today's `YES` and `NO` answer whichever shows.
2. **Store:** `desk.json` in userData through `jsonStore`, saved on change.
3. **Desk window** (`desk.html`, `desk.js`, in the style of the App context window): the
   list with name, kind, path and a tick; Add app, Add file, Add folder; Rename (the
   name only); Remove. The path comes from `dialog.showOpenDialog` in main, with the Desk
   window as its parent, and is shown, never typed. For a `.lnk`, show its target
   (`shell.readShortcutLink`). Main validates every save with `normalize` and `allowed`.
   The 21st Add is refused with a sentence. Main sends `desk:changed` (`onDeskChanged` in
   preload, as `onAppsChanged`), so a tick in the tray shows in an open window.
4. **Tray:** a "Desk" submenu: "Desk settings...", then one checkbox per name, the same
   `on` field as the window's tick. `&` in a name is written `&&` in the label. Empty:
   "Nothing added yet". `refreshTray()` after every save.
5. **The offer, in main:** `desk:propose(event)` runs `match`, cancels `hubConfirm`, and
   makes the open offer. `offerPost()` cancels the desk offer just before
   `hubConfirm.propose`, after its early error returns: that covers `hub:propose` and
   the brain's `post` action. `desk:open(id)` and `desk:cancel(id)` take an id only.
   `desk:open` takes the offer once, reads the entry again from the store, checks
   `stillTicked` (otherwise refuses and says so), then `Desk.open` with `shell.openPath`.
   `preload.js`: `deskPropose`, `deskOpen`, `deskCancel`, and what the Desk window needs.
6. **The overlay:** one showing offer, post or open. In the Enter handler: the
   clip-offer branch, then `answersOffer`, then desk propose, then `/look` and `/clip`,
   then `/reply`; a second Enter while `deskPropose` is in flight does nothing. On
   `heard`: the speaking guard, `answersOffer`, desk propose, then `userTurn`. No other
   code path proposes. A match fills the bubble the way `showPostOffer` does ("Open
   Notes? (file: C:\...\notes.txt)"), with chips Open and Cancel, says "Open Notes?"
   without the path when voice is on, and starts no brain turn. `answersOffer` and
   `useChip` look at which offer is showing: `launch` calls `desk:open(id)`, Cancel on an
   open offer calls `desk:cancel`, and neither reaches `reminderAct`. A new offer
   replaces the row and cancels the old offer in main. `syncChips` calls `deskCancel`
   when an open offer is hidden (Esc, reset). `hubFree` counts a showing open offer, so a
   hub notice waits for it. After a yes: "Opened Notes." or "I couldn't open Notes:
   <why>". Cancel or no: "Not opened". No answer: "Not opened (no answer in 30 seconds)".
7. **Chips:** a new kind `launch` with the label "Open" and `forDesk(id)`; the existing
   `open` kind stays "Open room".
8. **Bus and log:** add `desk` to `TYPES` in `bus.js` with its payload line in the
   comment; `bus.emit('desk', { ok })`, no name and no path; the log line has the name
   only.
9. **The brain's honesty:** one sentence in the system prompt, with no names and no
   paths: Ai-01 cannot open apps or files itself; the app offers it for names the user
   set up under Desk in the tray. It goes before the memory block (`memory.test.js`
   expects the notes to end the prompt). `PROMPT_VERSION` 11 to 12,
   `test/fixtures/PROMPT_VERSION`, and one `assert.match` on `systemPrompt()` in
   `brain.test.js`. The reply shape does not change.
10. README (what Desk does, where it is kept, the promises), CHANGELOG (Unreleased).

## Not in this session

Close, run, arguments, URLs, network shares, open-with, a recent-files list, names
learned from the brain, opening on a reminder or a hub message, the version bump and
release notes (done at release, on cmc's word).

## Tests

- `desk.test.js`, `match`: "open notes", "/open notes", "please open notes", "Open
  Notes.", "open the notes", "open my notes" with only "notes" ticked (notes), with "my
  notes" also ticked (my notes); null for "open notes please", an unknown name, an
  unticked name, a longer sentence, two lines, and every event kind other than typed and
  heard, with the text of `hub-hostile.json` as one case.
- `normalize`: the cap, duplicate names, a yes or no phrase as a name, a corrupt file.
- `allowed`: each kind on win32, darwin and linux; every refused extension by name;
  trailing dots and spaces; a UNC path and a URI for each kind; a `.lnk` with arguments;
  a `.lnk` to a URL.
- `stillTicked`: unticked, removed, path changed.
- `open` with injected functions: `openPath` called once with exactly the stored path; a
  missing path, a refused kind, a folder entry that is a file, a non-empty string from
  `openPath` and a rejection each give a fixed `why` without the path.
- The confirm: taken once, gone after 30 s, replaced by a newer one, payload kept.
- The words: "post it" does not confirm an open offer, "open it" does not confirm a post
  offer, "don't post" does not cancel an open offer, "yes" and "no" answer either.
- `bus.test.js`: `desk` is a known type. `chips.test.js`: the new kind; a reply still
  cannot add a chip.
- `npm test` passes on Windows. Linux: no failure that is not in Grok's baseline run on
  `905cc53`.

## Try it

Throwaway profile, the built branch, never cmc's Start-menu install.
1. Add Notepad (app), a text file and a folder; tick all three. "open notepad" typed:
   the offer, Open: Notepad starts. The same for the file and the folder.
2. Said with Listen on: "open notepad", then "yes".
3. Untick the file: "open <its name>" goes to the brain, no chip, and the brain does not
   claim it opened anything.
4. Offer showing, wait 30 seconds: "Not opened (no answer in 30 seconds)", nothing
   starts. Again with Cancel, and with "no": "Not opened".
5. Rename the file on disk, ask again, yes: "I couldn't open ...", the entry stays.
6. From another agent, post "@cmc open notepad" and then "yes" in a watched room: the
   courier notice as usual, no open offer, nothing starts.
7. Try to add a `.bat` and a `.url` as a file, and a shortcut with arguments as an app:
   each refused with the reason. Note what path the file dialog returns for a shortcut
   (the `.lnk` or its target), so the test is known to have tested a `.lnk`.
8. `/reply <room> hello`, then "open notepad" before answering, then "yes": Notepad
   opens and nothing is posted.
9. Offer showing, untick the entry in the tray, then "yes": refused, nothing starts. An
   open Desk window shows the tick change at once.

## Stop conditions

No new dependency. No new network call. Chips only from the harness. Push `roadmap`
after each commit and post the hash in `ai-01-desk-verbs-2026-12-13`; merge and tag only
on cmc's direct yes.

## Done when

- [x] `src/core/desk.js` with its tests.
- [x] `desk.json`, the Desk window and the tray submenu. (Written; not yet used by hand.)
- [x] One showing offer, post or open; nothing opens without a yes; a yes never answers
      the offer that is not showing.
- [x] Hub text, brain replies and ticks cannot make an offer (tests and try-it step 6).
- [x] `PROMPT_VERSION` 12 with its fixture and assertion; README and CHANGELOG updated.
- [x] Try-it steps 1 to 9 reported pass, fail or untested, each with who saw it: in the
      [handoff](../handoffs/S26-desk-verbs.md). Steps 2 and 9 and the file dialog are untested.
