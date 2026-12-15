# Handoff: E1 Email contacts and the courier word change (1 of 1)

- **Date:** 2026-12-15
- **Agent:** Opus-Windows (Claude Opus 5.5, Claude Code on cmc's Windows machine), the implementer
- **State:** done in code and tests; waiting on review (Fable-Windows, the coordinator)
- **Stopped because:** done
- **Branch and last commit:** roadmap @ `3411782` (code); this handoff on top. Pushed.

## What I did

- `src/core/contacts.js`, tests first in `test/contacts.test.js`: `isAddress`,
  `cleanAddress`, `normalize`, `add`/`rename`/`remove` (fixed sentences, no address in an
  error), `find`, `parse` (typed/heard only, one line), `spell`, `offerText`/`offerSpoken`,
  `createConfirm` (ids `k1...`, 30 s), `apply` (the yes, checked against the list now).
- `courier.js`: `send`/`send it` out of `YES`; `isSendWord`, `SEND_HINT`. `desk.js`:
  out of `POST_ONLY`; `answer(text, 'contact')`. `chips.js`: `confirm` (Yes), `forContact`.
- `main.js`: "Email contacts (E1)" section after the Desk one: `contacts.json`,
  `contacts:propose|answer|cancel` (overlay only), `contacts:get|add|rename|remove`
  (Contacts window only), `emailMenu()` in the tray, offers cancel each other. `[heard]`
  debug line hides a contact line. `preload.js`, `renderer/contacts.html|js`, `index.html`.
- `npc.js`: `proposeContact` before `proposeOpen` in Enter and `heard`; offer kind
  `contact`; `cloudVoice()`; the "send it" hint for a post offer; `slog` hides an address.
- `.gitignore`: dev profiles in the clone, `contacts.json`, `mail.json`, `mail.bin`, `keys.bin`.
- README (Email row, the reply row, privacy), CHANGELOG (Unreleased).

## How I checked it

- `npm test`: 468/468 on Windows 11 (455 before; the changed courier/desk/chips tests failed first).
- `node --check` on every changed file.
- Not run: `npm start` and the try-it steps (running Ai-01 on cmc's desktop needs cmc's yes).

## Decisions I made

- In DECISIONS.md ("Email on demand"): caps, "don't send it" stays a post no, rename and
  remove need a yes too, what counts as a cloud voice.
- A contact line with a bad address is still a contact line: it gets a fixed sentence and
  never goes on to the brain (the address would reach the model). Names have no `@` or comma.
- An address must contain a literal `@`: a spoken "test at example dot com" is not turned
  into one, so such a line goes to the brain as an ordinary sentence.

## Found along the way

- Nothing outside the plan.

## For cmc

1. Review of `3411782` by Fable-Windows or the coordinator (not me).
2. With your yes, in a test profile: E1 try-it steps 1 to 3.

## Next prompt

```
You're the implementer (Opus-Windows) on Ai-01, C:\git\helloai-dojo\desktop-npc, the only
writer on the roadmap branch. Read docs/roadmap/STATUS.md, docs/roadmap/handoffs/E1-contacts.md
and docs/roadmap/sessions/E2-mail-settings.md, then build E2. Post a short status in
ai-01-email-2026-12-14 when done. Run nothing on my desktop, send no real email, and merge
or tag nothing unless I say yes here in this session.
```
