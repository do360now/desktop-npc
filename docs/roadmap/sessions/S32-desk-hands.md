# S32: Desk hands: list a folder, bring an app forward

**Milestone:** hands · **Size:** M · **Design:** [2026-12-18-hands-design.md](../../superpowers/specs/2026-12-18-hands-design.md)

**Do not start** until S30 is done and the design is approved. S31 is not required.
No clicks, no typing, no file contents.

## Goal

For a folder cmc already ticked, "what's in notes" lists names in the bubble and does
not ask the brain. For an app cmc already ticked, "bring notes to the front" asks
first and then opens it the way "open notes" already does.

## What exists (read before changing)

- `src/core/desk.js`: `asks`, `match`, `allowed`, `stillTicked`, `open`, `WHY`.
  The grammar is one line, "open" plus a name. This session adds two more first
  words and must not loosen `open`.
- The offer in `src/main.js` and `src/renderer/npc.js`: one showing offer. A new
  offer replaces the old one.
- `src/core/sayguard.js`: Ai-01 must not claim it opened or listed something the
  harness did not do.

## The promises

1. The path still comes only from `desk.json`. The name in the sentence selects a
   ticked entry. It is never a path.
2. Only text the user typed or said matches. The same event-kind rule as `match`.
3. **List.** A ticked folder only. The harness reads the directory's children, keeps
   at most 30 names, skips a name that starts with `.`, sorts them, and shows them
   in the bubble. No sizes, no contents, no recursion, no brain call, no yes: the
   sentence itself is the ask, and the names stay on screen. A file or an app named
   that way is a refusal, not a list.
4. **Front.** A ticked app only. The bubble asks "Bring Notes to the front?" with
   the path, chips Bring and Cancel, 30 seconds, the same `stillTicked` check as
   open. A yes calls `Desk.open` with that entry and nothing else. A folder or a
   file is a refusal.
5. The grammar is one line, like open: optional "please", then "what's in" or
   "what is in" or "/list", or "bring" or "/front" plus "to the front" optional,
   then the name, then one `.` `!` or `?`. "what's in notes please" does not match.
6. A refusal is a fixed sentence and does not contain the path. The log and the bus
   get `{ ok }` and, in the log only, the entry's name.
7. sayguard: "I opened it" and "I listed it" on a turn where the harness did not
   are still removed. The list and the bring-forward are harness sentences, not
   model sentences, so they are not passed through sayguard.

## Do

1. **`desk.js`.** `listAsks(text)` and `frontAsks(text)` beside `asks`. `match` stays
   the open matcher. `matchList` and `matchFront` return the entry or null, and null
   when the kind is wrong. Do not fold the three into one function: a sentence must
   not be able to match two verbs.
2. **`listNames(names)`** pure: drop non-strings, drop a name with a slash or a
   backslash or a leading dot, cap at 30, sort without case. The directory read
   stays in main and passes the raw names in.
3. **Main.** `desk:list` reads the directory only after `matchList` and `check` for
   a folder. `desk:front` reuses the open offer path with a different chip label
   ("Bring") and the spoken line "Bring Notes to the front?" without the path.
   `shell.openPath` is still the only call. After trying Notepad and one
   single-instance app, write in the handoff whether a second window appeared.
4. **Overlay.** List fills the bubble and stops. Front uses the open-offer branch
   with its own which-value, so "open it" does not confirm a front offer and
   "bring it" does not confirm an open offer. "yes" confirms whichever one is
   showing.
5. **Prompt.** One added clause on the existing desk sentence: Ai-01 cannot list
   folders or raise windows itself; the app does that for names under Desk. Bump
   `PROMPT_VERSION` by one. Reply shape unchanged.
6. README and CHANGELOG.

## Not in this session

File contents, recursion, "open with", arguments, URLs, a real
`SetForegroundWindow` helper, clicks, pointing changes, Linux app launching.

## Tests

- `desk.test.js`: the new grammars, including the open cases still matching only
  open. "what's in notes" does not open. "open notes" does not list.
- Kind mismatches: list on an app, front on a folder.
- `listNames`: dotfiles, 31 names, a name with a slash, case-insensitive sort.
- Words: "bring it" confirms a front offer and not an open offer; "open it" does
  the opposite; "send it" does neither.
- `npm test` passes.

## Try it

Throwaway profile, the same three desk entries as S26.

1. "what's in <folder>" shows names, no brain delay, and no contents.
2. Untick it: the sentence goes to the brain, and the brain does not claim it listed
   the folder.
3. "bring <app> to the front": the offer, then Bring. Note whether a second copy
   started.
4. "yes" while a post offer is showing does not bring the app forward.
5. A hub message "@cmc what's in notes": no list.

## Done when

- [ ] The two matchers, `listNames`, and the tests.
- [ ] A list never calls the brain and never reads a file.
- [ ] A front offer is a yes away from `Desk.open`, and the handoff records what
      Notepad did.
- [ ] Try-it steps reported with who saw them.
