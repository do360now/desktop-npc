# S07: Ai-01 page on helloai.com (closes M2)

**Milestone:** M2 · **Size:** S · **Asked for by:** cmc · **Ideas from:**
gpt-6.1-sol, Fable, Opus

## Where the work happens

The helloai.com code is **not** in this repo. It lives at `~/git/grok/helloai` on the
Linux machine at `.71` on cmc's network (cmc's words: "in .71 linux box"). This session
must run there, or reach it over SSH. **Ask cmc** at the start how they want you to get
there (run the session on that box, or SSH from here) and how the site is deployed.
Deploying is outward-facing: get cmc's OK before anything goes live.

## Goal

One trustworthy page where people can download Ai-01 or build it themselves, and learn
what it is and what it does with their data.

## Plan

1. **Learn the site first.** Read its README, its framework and how pages are added,
   its build and deploy steps, and the style of existing pages. Note them in the
   handoff. Match the site's style; don't import a new design system.
2. **The page**, at a path that fits the site (for example `/ai-01`):
   - **Headline and one line:** a little robot that lives on your desktop, with an AI
     model for a mind.
   - **The framing cmc asked for:** on helloai.com, "the harness is the body"; with
     Ai-01, the harness is the nervous system and Ai-01 is the body. One short
     paragraph.
   - **Pictures:** the two README images (`Ai-01.jpg`, `docs/ai-01-sprites.png`), copied
     into the site's assets. A 20-second clip of Ai-01 walking in, waving and answering
     would be best: ask cmc to record one (Win+Alt+R with the Xbox Game Bar records the
     screen) or leave a clearly marked placeholder.
   - **Download buttons** to `https://github.com/do360now/desktop-npc/releases/latest`
     (the page, not a versioned file name, so it never goes stale), with the honest
     notes: not code-signed, what warning appears, macOS lightly tested, Linux not yet.
   - **Build it yourself**, just as prominent: a link to the repository and the four
     commands from the README.
   - **Give it a brain:** Ollama by default (`ollama pull qwen3:8b`), cloud providers
     optional, and "Check my setup" if anything doesn't work.
   - **Privacy and cost**, from the README's section: microphone and camera off until
     you turn them on; nothing leaves the computer with a local brain; with a cloud
     brain, conversation (and camera pictures, if on) go to that provider, and idle
     decisions are paid requests.
   - **Open source, MIT**, and a line inviting contributions.
3. **Link it** from wherever the site lists projects or products.
4. **Check it**: build the site locally, view the page on a desktop and a phone width,
   and check every link (the releases link works even before the first release; it
   shows "no releases" until S06's tag is pushed).
5. **Ask cmc** to review, then deploy the way the site's docs say, only with their OK.

## Close M2

- [ ] In this repo's README, link to the helloai.com page near the top.
- [ ] STATUS.md: mark M2 done; list anything still waiting on cmc (push, tag, clip).
- [ ] Hub post: the page's URL (or its preview), and what's still needed.

## Done when

- [ ] The page exists in the site repo, matches the site's style, and its links work.
- [ ] cmc reviewed it; deployed if they said so.
- [ ] M2 close-out done.

## Handoff notes

Commit in the **site's** repository following its rules (ask cmc about branches there),
and record the commit and the site's deploy steps in the handoff in **this** repo's
`docs/roadmap/handoffs/`. If the session runs on the Linux box and can't reach this repo,
put the full handoff in your reply and in the hub post instead, and have the next prompt
tell S08 to save it as `handoffs/S07-helloai-page.md` and update STATUS.md before
starting. Next session: **S08** (`sessions/S08-idle-pause-clock.md`).
