# Handoff: the 0.18.0 release

- **Date:** 2026-12-27
- **Agent:** Claude (lead, on cmc's Linux workstation); cmc built and tried the installer on Windows
- **State:** done
- **Branch and last commit:** `main` and tag `v0.18.0` at `c321afc`, pushed. This handoff and its STATUS change are on `roadmap` only.

## What was done

- C1 and C3 released as 0.18.0, each step on cmc's yes. Installer of record and checksum are in STATUS.

## How it was checked

- `npm test` at `c321afc` on Windows, in a fresh clone: 958/958, none skipped.
- Build stamp `c321afc`, clean. The installer was built in a fresh clone, because untracked files in the usual one mark the stamp dirty.
- Reported by cmc: a real click worked (before the build); the installed 0.18.0 shows the right version and commit, answers a normal
  message without a key typed again, and sends a boxed `/screen` part.
- Not checked: "click it" and "look at this" said aloud, 125% and 150% scaling, a second monitor; macOS, Linux desktop.

## Still open

- C2 is parked: a dialog or tab that takes the button's place while the click card is open gets the click. It is a known issue in the
  release notes. The measuring script is on the branch `c2-target-probe`.
- Four lessons proposed for the charter are in [C3-final](C3-final.md), not yet approved.

## For cmc

1. Upload the installer of record to itch.io. Don't rebuild it: the checksum would probably change.
2. Choose what comes next: resume C2, the charter lessons, or something new.
