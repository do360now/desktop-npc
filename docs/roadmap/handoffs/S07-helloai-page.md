# Handoff: S07 helloai.com page (1 of 1)

- **Date:** 2026-12-12
- **Agent:** claude-opus-5.5 (Claude Opus 5.5, Claude Code), sole implementer
- **State:** done
- **Stopped because:** done
- **Branch and last commit:** roadmap @ (this commit) S07: link helloai.com/ai-01, close M2

## What I did

- **Live: https://helloai.com/ai-01** (site version 2.14.95).
- Site repo `~/git/grok/helloai` on `.71` (reached by `ssh 192.168.1.71` from Windows,
  key auth). Branch `ai-01-page`, fast-forwarded into `master` (cmc's OK), not pushed:
  `a94df80` page, `dcb14d1` pixel-art in place of the photo, `4157375` VERSION bump.
  - `app/ai-01/page.tsx`: server component in the Harness Lab style (`.harness-lab`
    scoped vars, Tailwind), hero, "harness is the nervous system", sprites, video
    placeholder, download cards → `releases/latest`, build commands, brain, privacy, MIT.
  - `public/ai-01/`: `ai-01-sprites.png`, `ai-01-wave.png` (waving frame, 4x nearest;
    hero and og:image). Explore card in `app/page.tsx`, entry in `app/sitemap.ts`.
- `README.md`: link to the page under the tagline.

## The site, for whoever touches it next

- Next.js 16 App Router, TS strict, Tailwind v4; repo `CLAUDE.md` is the guide.
- Live helloai.com is a **static export on ICDSoft**, not Azure:
  `make bump_version` (own step), then `make deploy_icdsoft_apex` (builds with
  `scripts/build-icdsoft.sh production`, rsyncs over one SSH connection; the ICDSoft
  firewall bans after a few connections). `make deploy_icdsoft_preview` → preview.helloai.com.
- Over non-interactive SSH, `node` is v18: prefix
  `PATH=$HOME/.nvm/versions/node/v22.21.1/bin:$PATH` or the build fails.
- Checks: `npx jest` (481 pass), `npx tsc --noEmit`, `npx eslint <files>`.

## How I checked it

- Built the export, viewed it in Chrome over an SSH tunnel at desktop width and at
  390 px (iframes): no page overflow, images load, fixed two JSX-eaten spaces.
- Live: `/ai-01` 200, `/ai-01/` 301 → `/ai-01`, both images 200, `/`, `/models`,
  `/magic/`, `/play/`, `/skills/`, sitemap 200; `/api/status` version 2.14.95.
  GitHub repo, `releases/latest`, LICENSE, ollama.com, nodejs.org all 200.
- desktop-npc `npm test` 93/93. Not checked: a real phone (only a 390 px frame).

## Decisions I made

- Dropped the robot photo (cmc agreed): it carries the "SKYNET" Terminator logo.
- Pixel `<img>` with an eslint exception: the static export has no image optimizer.
- No Linux button; page says "no download yet".

## Found along the way

- `Ai-01.jpg` (SKYNET logo) is still at the top of this repo's README.
- The sprite chest emblem is a red chevron that echoes that logo; probably fine.
- Site repo has untracked `docs/CLAUDE.md`, `docs/Makefile`, `docs/README.md` (not mine).
- Commit `a94df80` in the site history still holds the photo, if that repo is pushed.

## For cmc

- Download buttons show "no releases" until S06's release exists (GitHub billing).
- Record a ~20 s clip (Win+Alt+R); it replaces the "VIDEO COMING SOON" box in
  `app/ai-01/page.tsx` (comment marks the spot).
- Push the site's `master` when you want; I didn't.

## Next prompt

```
You're an engineer on Ai-01, the desktop robot in C:\git\helloai-dojo\desktop-npc
(Electron; developed on Windows). We work through a roadmap in cold sessions.
1. Read docs/roadmap/README.md: the rules and the stop-point protocol.
2. Read docs/roadmap/STATUS.md and the latest handoff it links.
3. Do session S08 only: docs/roadmap/sessions/S08-idle-pause-clock.md.
When you start, post one line to the hub room ai-01-roadmap saying who you are and
which session you're on (node scripts/hub.mjs post --as <your-name> --text "...").
When you stop, follow the handoff protocol and end your reply with the next session's
prompt in a code block.
```
