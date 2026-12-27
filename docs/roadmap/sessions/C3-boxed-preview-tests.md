# C3 tests

`test/box.test.js` with `node --test` (T1 to T9), and one check in a real Electron window on a virtual screen (T10).
T4 to T8 run the real functions out of `src/renderer/npc.js`, as `test/overlay.js` does, extended with the page and api parts
they need; copies of the functions don't count.

| Row | For | Check | Pass |
| --- | --- | --- | --- |
| T1 | B2 | `box` with drags in all four directions; 0 and 1; outside 0..1; odd sizes (1279 x 717); fractions that fall between pixels; NaN, Infinity, missing values, size 0 or 10.5; 31 and 32 pixels | Whole pixels inside the picture and inside the drawn box; the invalid ones and 31 give `null`, 32 gives a box |
| T2 | B9 | `fromBox` at 0, 0.5 and 1 for boxes in each corner and in the middle, then through `Point.toScreen` for desktop areas at 100, 125, 150 and 200 %, a clipped window and a monitor left of the main one | Each place is within 1 pixel of the same spot marked on the whole picture; invalid input gives `null` |
| T3 | B5, B10 | `forScreen` with and without a box; `offerText`; `Click.WHY.part` | The words and buttons of B5 and B10; the unboxed ones exactly as before |
| T4 | B3, B8 | Box, then yes | `api.chat` is called once; its event has the shown string without its prefix as `image`; the whole picture's data is nowhere in the event; `screenSend` got `true` |
| T5 | all | No box, then yes | Event and `screenSend` as before C3, with `false`; the reply's spot goes to `screenPlace` untouched |
| T6 | B4, B6, B7 | A plain press; too small; failing or empty cut; Whole picture and a new box; yes during a box drag, typed, heard and by button; yes during a drag of Ai-01; no, expiry through the real timer, quiet, leaving, a second offer, a note from main and a reply during a box drag, then letting go | As in B4, B6 and B7. After each end nothing is sent, and the offer, box, frame and whole picture are gone. A yes while Ai-01 is dragged sends as today. After a new text the picture is still in the bubble |
| T7 | B9, B10 | Reply with a spot to a boxed picture, with and without a click question. Main's handlers as text or run out of `src/main.js`: argument `true`, `false`, missing, `'false'` | The mapped spot goes to `screenPlace` once, and the box's numbers are gone afterwards, also after a reply without a spot or a failed one. `offerClick` is reached only for exactly `false`; otherwise a click question gives `refused` and a mark |
| T8 | B11 | Enter, leave, drag out and let go outside, box made, sent, cancelled, expired, replaced by another offer, a note or a reply, each with the pointer on the picture. A box drag that crosses the chips, the text box and an email card; the chips disappearing under the pointer during a box drag | After the end, on the next frame at the latest, the last `setClickThrough` is `true` every time with the pointer on none of the overlay's parts, and during a box drag it is never `true`. A click card and a boxed picture never cause `false` |
| T9 | limits | `git diff --name-only 5f45476..<candidate>`; no new `console` line has a picture, box or place; `npm test` | Only the allowed files and `docs/roadmap/`; 0 failures, 2 skipped on Linux |
| T10 | B1, B3, B5, B7 | `xvfb-run -a node scripts/smoke-box.cjs`: the real `index.html`, `npc.js` and style in an Electron window (sandbox and context isolation on, a new temporary profile, every web request refused), with a test preload in place of `src/preload.js`. The picture is 1280 x 720 in a few plain colours, one of them only outside the box. Real mouse input (`sendInputEvent`) drags a box, then Enter in the text box | One `chat` call. The picture sent equals the shown `img.src`, has the size B2 gives, its colours are the ones in the box, and the outside colour is nowhere in it (allowing for JPEG, away from colour edges). The text box still has the focus after the drag. Exit 0; on any failure exit 1. The profile is deleted |

T10 runs neither `src/main.js` nor a brain. It must not run on cmc's desktop: the script refuses to start unless it is on
Linux and `XAUTHORITY` shows that `xvfb-run` started it. It passes no `WAYLAND_DISPLAY` on and starts Electron with
`--ozone-platform=x11`. It never turns the sandbox off, waits on conditions and not on fixed times, and gives up after 45 seconds.

On this workstation the sandbox needs `CHROME_DEVEL_SANDBOX=/usr/share/code/chrome-sandbox` in the environment, which the
script passes on. The lead checked on 2026-12-27 that Electron 45.7.0 from the clone's `node_modules` starts this way with the
sandbox on. A fresh clone can use that copy through `ELECTRON_OVERRIDE_DIST_PATH`, as `scripts/smoke-email.cjs` does.
