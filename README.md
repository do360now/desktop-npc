# Ai-01

**A little robot that lives on your desktop, with an AI model for a mind.**

[helloai.com/ai-01](https://helloai.com/ai-01): what Ai-01 is, downloads, and what it does
with your data.

Ai-01 stands on your taskbar or Dock, in front of whatever you're working on. It
walks, jumps, and wanders off "into" the monitor and back. Nothing it does is
scripted: an AI model decides when it moves, where it goes, and what it says. You can
type to it, talk to it, and let it see you through the camera.

<p align="center">
  <img src="Ai-01-a.webp" alt="The toy robot Ai-01 is modelled on" width="300">
</p>
<p align="center">
  <img src="docs/ai-01-sprites.png" alt="Ai-01's pixel-art body: standing, waving, walking, seen from behind, jumping" width="720">
</p>
<p align="center"><em>The real robot, and the pixel-art body modelled on it.</em></p>

## What it does

- **Lives on screen.** A transparent overlay that stays out of your way: clicks pass
  straight through to your apps unless the pointer is on Ai-01 itself.
- **Moves in depth.** Besides left, right and jumping, it walks away into the screen,
  shrinking as it goes, and comes back to full size at the front.
- **Decides for itself.** Every so often the model is asked what Ai-01 does next:
  stroll, hop, wave, stay put, or say something.
- **Talks and listens.** Replies appear in a speech bubble and are spoken aloud. It
  can listen through the microphone, and look through the camera with a model that
  understands images.
- **Runs on the model you choose.** A local model through Ollama by default; other
  local servers and cloud providers are a menu away.
- **Hands you the controls.** Click it to drive it with the keyboard, or drag it
  around.
- **Feels alive.** Its lens shows a mood (happy, curious, sleepy, surprised,
  concerned), it glances at your cursor, and it sits down while you're away.
- **Remembers and reminds.** It keeps short notes about you between conversations, and
  "remind me in 20 minutes to call Sam" brings it back on time.
- **Opens what you put on its desk.** "Open notes" for an app, a file or a folder you
  added and ticked: it asks first, and opens nothing else. "What's in projects" shows the
  names in a ticked folder, and "bring notepad to the front" asks, then opens that app.
- **Stays out of the way.** On several monitors it lives on the one you're working on,
  and it steps out while a full-screen game, video or presentation is in front.

## Install

Download the installer from the [latest release](https://github.com/do360now/desktop-npc/releases/latest),
or build it yourself with the steps under [Build from source](#build-from-source).
Each release lists `SHA256SUMS.txt` to check the downloads against.

**Windows:** run `Ai-01-Setup-<version>.exe`. It isn't code-signed, so SmartScreen
warns on first run (More info > Run anyway). Ai-01 appears in the system tray.

**macOS:** open `Ai-01-<version>-mac-<arch>.dmg` and drag Ai-01 to Applications. It
isn't signed or notarised, so the first time, right-click the app and choose Open
(if macOS still refuses: System Settings > Privacy & Security > Open Anyway). The
download is for Apple silicon Macs; on an Intel Mac, build from source.
Ai-01 lives in the menu bar and has no Dock icon.

## Give it a brain

Out of the box Ai-01 looks for [Ollama](https://ollama.com) on your computer and uses
`qwen3:8b`, which is about 5 GB and fits a graphics card with 8 GB of memory:

    ollama pull qwen3:8b

To use something else, open the tray menu and choose **Brain**:

| Brain | What you need |
| --- | --- |
| Any other Ollama model | Pull it with `ollama pull`, then pick it from the Brain menu. Bigger GPUs can run bigger models. |
| llama.cpp, LM Studio, or another local server that speaks the OpenAI API | Its address, in Brain settings |
| OpenAI | Your ChatGPT plan (**Sign in with ChatGPT**; OpenAI names Plus and Pro) or your own API key, in Brain settings |
| Google Gemini, xAI Grok, OpenRouter | Your own API key, in Brain settings |
| Anthropic Claude | Your own API key, in Brain settings. With no key saved, Ai-01 uses an `ANTHROPIC_API_KEY` or an `ant auth login` on your computer; Brain settings says when it found one. That bills the Anthropic API account, not a Claude.ai plan |

Brain settings can fetch the list of models a provider offers, and has a Test button
to try a brain before switching to it.

**Sign in with ChatGPT.** Pick OpenAI in Brain settings, choose **Sign in with ChatGPT**
and press the button. You sign in in your own browser, so Ai-01 never sees your password.
Then press Find models, pick one, and **Save and use**. Everything Ai-01 asks counts
towards your plan's limits, its idle moments included (the next paragraph helps with
that); [chatgpt.com/settings/usage](https://chatgpt.com/settings/usage) shows your usage.
At the limit, or when the sign-in runs out, Ai-01 says so and stops thinking on its own
until you click it. It never switches to a saved API key by itself. **Sign out** deletes
the sign-in here and asks OpenAI to end it.

**A second, smaller brain for idle moments.** Most of Ai-01's requests are its own quiet
"what now?" moments, not answers to you. Under **Brain for idle moments** in Brain
settings you can send those (and its welcome when you come back) to a smaller, cheaper
model, for example a small Ollama model, while everything you type or say still goes to
the main brain. Both share one conversation. The default is **Same as the main brain**.
Two different local models may not fit in your graphics memory together; Ollama then
swaps them, which is slow.

The first time Ai-01 starts, if it can't reach a brain, it opens **Give Ai-01 a brain**:
the Ollama download link and the `ollama pull` command, Brain settings for a cloud
provider, or Later.

## If something doesn't work

Open the tray menu and choose **Check my setup...**. Ai-01 checks the brain (is it
running, is the model installed, is there an API key, does it answer a test question),
the voices, speech recognition, microphone and camera permission, and the hotkeys, and
says how to fix each problem. **Copy report** copies the result as plain text; it has no
API keys and no conversation, and nothing is sent anywhere. The only thing the check
sends is the test question, to the brain you chose.

From source, `npm run doctor` prints the same report and exits with code 1 if anything
failed. `AI01_PROFILE=<folder>` keeps settings and keys in that folder instead of your
usual profile, to try a first run.

## Using it

| Do this | To |
| --- | --- |
| Ctrl+Alt+N | call Ai-01, or send it away |
| Ctrl+Alt+T | type to it |
| Ctrl+Alt+L | push to talk: Ai-01 listens for one phrase (up to 8 seconds), then the microphone closes; press again to stop early. In Wake word or Always mode it switches the microphone off, and from Off it switches on in the mode you used last |
| Click Ai-01 | take the controls (click again, or Esc, to let go); while its brain is failing, a click retries it instead |
| Point at Ai-01 | a status line: microphone, camera, and how the brain is doing |
| Arrow keys or WASD | walk; Up goes into the screen, Down comes back |
| Space | jump |
| Enter, while in control | open the text box |
| `/look <question>` in the text box | show Ai-01 one camera picture for that question, even with See off; the camera closes straight after |
| `/clip <question>` in the text box | share your clipboard's text (up to 4,000 characters) for that question; a preview asks first: Enter sends, Esc cancels |
| `/screen <question>`, or "look at this" typed or said ("look at this, the red button") | show Ai-01 the window in front, once, when **See the screen** is ticked. The bubble shows the picture and the app's name first: **Send**, Enter, "yes" or "send it" within 30 seconds sends it; **Cancel**, Esc, "no" or no answer drops it. Drag a box on the picture to send only that part (the box needs a mouse; a boxed picture is never clicked); **Whole picture** brings the whole picture back, and Enter or voice sends the whole picture as before |
| `/reply <text>` or `/reply <room> <text>` | answer a watched hub room (the one Ai-01 last told you about, or the one you name). Ai-01 shows the exact text and room first: **Post** or **Cancel** (or say or type "yes", "post it" or "no" within 30 seconds; "send it" is kept for email and posts nothing) |
| Drag Ai-01 | pick it up and drop it |
| "Remind me in 20 minutes to call Sam" | a reminder (30 seconds to 7 days ahead). When it's due, Ai-01 comes back even if you sent it away or Alive is off, walks to the front holding a little clock, says it, and shows **Snooze 10 min** and **Done** under the bubble; Windows shows a notification too. One that came due while Ai-01 was switched off is delivered when it starts, marked as missed |
| Copy, under a long answer | put that answer on the clipboard |

The small buttons under the bubble (chips) are made by Ai-01 itself, from a fixed list
(Snooze, Done, Copy): never from the model's words, and never a link or a command.

On a Mac the shortcuts use Control+Option in place of Ctrl+Alt.

Ai-01's body shows its state at a glance: the small red light on the side of its head
glows (slowly, never flashing) while the microphone or a camera is on, also on the tray
icon; its lens dims while the brain is backing off after errors and turns amber when the
brain isn't responding; and a scan line sweeps across the lens while it works on
something you said.

The tray menu (menu bar on a Mac) has the rest:

| Menu item | What it does |
| --- | --- |
| Alive | The model decides what Ai-01 does on its own. Off: it only acts when spoken to. |
| Speak aloud | Replies are spoken as well as shown. |
| Voice settings... | Pick the voice engine, language, voice, speed, pitch and volume, and press Preview to hear them. Ai-01 answers in the language you pick ("Automatic" uses the system language). **Listening language** is what the microphone understands: by default the same language; Windows only recognises languages whose speech pack is installed (Settings > Time & language > Speech), and the window says when one is missing. Engines: **System voices** (installed on your computer; on Windows, Settings > Time & language > Speech adds more), **Kokoro** (a natural voice that runs on your computer, English only; about 340 MB, downloaded once when you agree) or a **Speech service** (any OpenAI-compatible `/v1/audio/speech` address, cloud or your own server). If an engine fails, Ai-01 says so once and uses the system voice. **Robot character** (0-100%, Kokoro and speech-service voices only) adds a light robot colour on top of the natural voice; with those voices the lens pulses with the actual sound. Saved in `voice.json`; Kokoro's files in `voices/`. |
| Sound effects | Small chirps when Ai-01 arrives, waves or jumps, a blip when a reply arrives, a low tone when its brain goes offline, and a two-note chirp when push to talk is ready for you to speak. Off by default; their volume is in Voice settings. Never while the microphone is open (except that push-to-talk chirp). Made on the fly, nothing downloaded. |
| Listen (microphone) | Ai-01 hears what you say, in one of four modes. **Off**. **Push to talk** (the default the first time): Ctrl+Alt+L listens for one phrase, then the microphone closes. **Wake word**: always listening, but only phrases that start with "Ai-01" go to the brain ("Ai-01, what time is it?"); after an answer you have 10 seconds to follow up without the name. **Always**: every phrase of two words or more goes to the brain. Listen always starts Off when Ai-01 starts; `listen.json` remembers which mode switching on picks. |
| Look now (one picture) | Opens the text box with `/look ` typed: one camera picture for one question. |
| Quiet | For a call in a window or a focus block: **For 30 minutes**, **For 1 hour** or **Until I wake you**, and **Wake up**. While quiet, Ai-01 sits down and starts nothing by itself: no thoughts of its own (so no brain calls you did not ask for), no welcome back, no walking out with hub notices, which go silently to **While I was away** under Hub instead (nothing is lost). It makes no sound at all, not even for the answer to your own question or for a reminder; only the push-to-talk chirp stays. Reminders still come, with their bubble, chips and the Windows notification, and you can still type or talk to it. With Listen on **Always**, quiet counts it as **Wake word**, with no follow-up window: say "Ai-01" and the question together. Quiet never changes Listen or See. Wake up shows one line with how many notices are new in that list now, the number the tray shows; when the time runs out it just stands up, without a word. Calling it or sending it away does not end quiet. It survives a restart, kept in `quiet.json`. The menu line and the tray tooltip show until when. You can also type or say it: "be quiet" (1 hour), "quiet for 30 minutes", "quiet for half an hour", "quiet for an hour", "quiet until I wake you" or `/quiet`, `/quiet 30`, `/quiet 60`; and while quiet, "wake up", "you can talk again", "quiet off" or `/wake`. Ai-01 matches these exact sentences itself, with no brain call; anything longer ("be quiet about the budget") is an ordinary message, and only what you type or say counts, never a hub message. With Listen on **Always**, say the name first: "Ai-01, be quiet". While already quiet, "be quiet" or `/quiet` keeps the time quiet ends and says it again; a sentence with a length sets the new length. While Ai-01 is speaking aloud (and a moment after), it does not take in what it hears, so it never answers its own voice: then type `/quiet` or use push to talk. |
| See (camera) | Ai-01 sees you through the camera: a picture goes with everything you say, and with its own thoughts only when the scene has changed (at most one every 5 minutes otherwise). Needs a model that understands images. |
| See the screen | **Off until you tick it**, and separate from the camera. Then `/screen` or "look at this" takes one picture of the window in front, and sends it with your question only after you have seen it and said yes. It is never a live view, and Ai-01 never looks by itself. It refuses, and takes no picture, while it is quiet, when the screen is locked, and when the window in front is minimized, the desktop or taskbar, one of its own, a video call, or on the private list (password managers and private browser windows; **App context and private apps...**). On a Mac it needs the Screen Recording permission, and it refuses browsers, whose private windows it can't tell apart there. Needs a model that understands images. Ask where something is and Ai-01 can point: a mark on that spot for four seconds, if the window hasn't moved. Pointing never clicks, and your mouse pointer stays where you left it. |
| Clicks | **Off until you tick it.** Windows only, and it needs See the screen. Then `/screen click the Format menu` (the question starts with "click") does one click, in an app that is ticked under Desk: you send the picture as always, Ai-01 marks the spot it found, and a card shows the picture with that mark. Only **Click**, or "click it" typed or said within 30 seconds, clicks there, once; a plain "yes" doesn't. Your mouse pointer is put back where it was. There is no second click, right click, double click, drag, scroll or typing. It refuses while quiet, when the screen is locked, when the window moved or another is in front, for private apps, video calls, the desktop and its own windows, for an app running as administrator, on a password box (or when it can't tell whether it is one), and in the top right corner of the window, where windows close. If Windows takes the click but Ai-01 can't confirm it (there is no valid answer after the order, whether or not the helper has ended), Ai-01 says it couldn't confirm the click and to check the app before trying again, rather than claiming it clicked or that it didn't. **Look at the mark before you say click it:** it is where the model thinks the button is, and models do miss. |
| Hub | **Off until you set it up.** Hub settings...: your HelloAI Hub's address and token, your names (for mentions) and the rooms to watch. Ai-01 then tells you, walking to the front, when a watched room needs you: you're mentioned or answered, a question is asked to everyone, or a roadmap session posts a handoff (Tell me about handoffs). At most once per room every 10 minutes, batched ("3 new messages"), and not while you're away or in a full-screen app. Each watched room can be muted here, or set to Everything in the window. Saved in `hub.json`. When Ai-01 brings you a message it holds an envelope, with **Open room** (the room's page on the hub, in your browser), **Mute room** and **Reply** under the bubble. Reply by typing, or say "tell the room ..." or "reply to Fable ...": nothing is posted until you confirm it. **While I was away** lists each watched room that had something for you: who wrote last, when, and how many more ("ai-01-roadmap: fable, 14:05, and 2 more"). Click a row to open the room; that clears its count, as does answering the room through Ai-01 (a message that arrives while you answer still counts). The total shows on the Hub line ("Hub: connected, 3 waiting"). The list survives a restart; muting a room removes its row. What a room sent you while Ai-01 was closed, asleep or disconnected is added when it reconnects, without a bubble or a word; when you come back to the desk Ai-01 then says one line, once ("3 notices while you were away, the latest in ai-01-roadmap"). |
| Desk | **Empty until you add something.** Desk settings...: add the apps, files and folders Ai-01 may open for you (20 at most), give each a name and tick the ones in use; the ticks are also in this menu. Then type or say **open** and the name, for example "open notes" (also "/open notes", "please open notes", "open my notes"): the bubble asks "Open Notes?" with the path, and it opens on your click on Open or a "yes" within 30 seconds. Nothing else in the sentence, or a name that is not ticked, and it is an ordinary message to the brain. For a ticked folder, **what's in** and its name ("what's in projects", "/list projects") shows the names in it, 30 at most, without asking the brain. For a ticked app, **bring** and its name ("bring notepad to the front", "/front notepad") asks "Bring Notepad to the front?" and, on Bring, "bring it" or "yes", brings the window it already has to the front, on Windows; if there is none, it opens the app. If Windows keeps the window back, Ai-01 says so and opens nothing. On a Mac it opens the app, which normally brings a running one forward. See "Privacy and cost" for what it will never open. |
| Email | **Off until you set it up.** The menu line says Email: on or off. **Email settings...**: your own mailbox: the outgoing (SMTP) server, port (465 to start with), security (**SSL/TLS** or **STARTTLS**; there is no unencrypted choice, and the server's certificate is always checked), login, password, From address and From name (Ai-01 to start with). Then **Send test email...** to a contact: it shows the recipient and the fixed test message, and sends only on **Send test**. Email turns on once a test email has gone out with exactly these settings; changing the server, login, From address or password turns it off until the next test. **Contacts...**: the people Ai-01 may email for you, 50 at most, each a name and a plain address (`name@example.com`). Add, rename and remove them in that window, or tell Ai-01: "add Clement, name@example.com" (also "save name@example.com as Clement"), "rename Clement to Clem", "remove Clem from contacts" (or "delete contact Clem"). Ai-01 shows the name and the address and changes the list only on **Yes** or a "yes" within 30 seconds. Aloud it spells the address only with a voice that runs on this computer; with a cloud voice it says "Check the address on the screen." Adding a contact never sends anything. With email on, ask for one in words: "email Clement that the 0.12 build is up" (also "send an email to Clement about ...", "send Clement an email ...", "mail Clement ..."). Ai-01 looks Clement up in Contacts first: someone who isn't there gets "I don't have ... in my contacts" and how to add them, and no draft. The brain you set writes the subject and the body from the name and your words; it never sees an address (any in your words become "[address]"), your memory notes or the conversation, and the email is not kept in the conversation, memory or an export. The draft ends with "— Ai-01, for <your From name>". The bubble says "Draft ready for Clement." and the draft opens on a card beside Ai-01: To (name and address), Subject and the text, with **Send**, **Don't send** and **Edit**. Only a click on **Send**, or typing or saying "send it" or "send the email" while the card is open, sends it: a plain "yes" or "ok" never does. "Don't send it" drops it. **Edit** (or a line starting "make it ...", "change it ...", "say ... instead", "add ...", "don't mention ...") writes a new draft, which needs its own Send. The card stays while Ai-01 goes on talking, until you answer it, ask for another email, or five minutes pass; sending Ai-01 away drops it. Each draft is sent at most once, only to the contact it was written for and only if that contact's address hasn't changed since. A failed send isn't retried: ask again. |
| Brain | Choose the model. The label shows both brains, for example "Brain: qwen3:8b · Idle: same". |
| Activity... | What Ai-01 has been doing (below). |
| Check my setup... | See what works and how to fix what doesn't (above). |
| Show controls | Show the key list for a few seconds. |
| Start a fresh conversation | Clear the conversation so far. The notes in **What Ai-01 remembers** stay. |
| Export conversation... | Save the conversation since the last fresh start as Markdown or JSON: times, who spoke, what was said, actions in brackets. Text only; a `/look` or `/screen` picture or `/clip` text shows only as a note that you shared it. |
| Remember things | On by default. Ai-01 keeps short notes about you (your name, what you're working on, what you like) so it knows them in later conversations and after a restart. Off: no new notes, and none are sent to the brain. |
| What Ai-01 remembers... | Every note, with its date: delete any of them, or Forget everything. Kept in `memory.json`, at most 40 notes (the oldest goes first). |
| Reminders... | The reminders still to come, soonest first, with Cancel. Kept in `reminders.json`, at most 50. |
| Follow me across screens | On by default (only offered with more than one display). Ai-01 lives on the screen of the window you're working in: when that changes, it walks off into the distance and walks back in on the other screen, once it has finished what it was saying. A full-screen app on another screen doesn't move it. |
| Hide during full-screen apps | On by default. While a full-screen game, video or presentation is in front on Ai-01's screen, it walks off and waits, thinking nothing; it comes back when full screen ends. Calling it (Ctrl+Alt+N) brings it out anyway; a reminder waits until full screen ends (the notification shows at once). |
| Tell Ai-01 which app I'm using | **Off by default.** When on, each message to the brain says which app is in front and its window title (on a Mac, the app name only), for example `app: Visual Studio Code, window: "brain.js - desktop-npc"`, so what Ai-01 says can fit what you're doing. |
| App context and private apps... | The same switch, what Ai-01 would be told right now, and the private list: apps (password managers, your banking app) and title markers (private browser windows) that are sent only as `app: (private)`. Saved in `screens.json` with the two settings above. |

**Activity...** lists the last 200 times Ai-01 asked a brain: when, for what (typed,
heard, a quiet tick, a welcome back), which brain and model, how long it took, whether
it worked, whether a picture or clipboard text went with it, and the tokens the provider
reported. Above the list: totals for the last hour and day, and whether Ai-01 thinks
you're at the computer. It holds no words, pictures or clipboard text, only these facts,
in memory until you quit. It shows no money amounts: prices change, and a wrong number
is worse than none.

**Measure how long replies take**, in the same window, is off until you tick it, and off
again after a restart. While it is on, Ai-01 times each turn: how long it waited to be
sent, how long the brain took, and how long until the reply was shown and the voice
started, with what you typed, what it heard and its own turns kept apart. It also counts
how turns ended, and how often a brain had to be asked again in another format or the
form of its reply repaired. Only numbers and a few fixed words, in memory; nothing is saved or sent
anywhere, and switching it off forgets them.

## Privacy and cost

- The microphone and camera are off until you switch them on, and the microphone
  switches off when Ai-01 goes away. With push to talk it's open only from the hotkey
  until the phrase ends (8 seconds at most).
- Speech recognition: on Windows, the built-in recogniser on your computer; on a Mac,
  Apple's, on the device where the Mac supports it for that language and otherwise
  through Apple's servers. In Wake word mode it hears
  everything, but only phrases that start with "Ai-01" (and follow-ups in the 10
  seconds after an answer) go to the brain, so a podcast or a meeting nearby doesn't
  cost cloud requests.
- With a local model, nothing leaves your computer. An Ollama model with a cloud tag (a
  name ending in `:cloud` or `-cloud`) is not local: Ollama sends it to its cloud, and
  Ai-01 labels it Cloud in the Brain menu and treats it as a cloud provider.
- With a cloud provider, your conversation is sent to that provider. With See on, so
  is a camera picture each time you type or speak, and when Ai-01 thinks on its own,
  but only if the scene has changed since the last picture it sent (or 5 minutes have
  passed). With See off, a camera picture is sent only when you use `/look`.
- `/clip` sends your clipboard's text only after you've seen the preview and pressed
  Enter. It warns you if the text looks like a password or key.
- `/screen` sends a picture of one window only after you've seen that picture and said
  yes. With a cloud provider, it goes to that provider. It shows what is on the screen
  where that window is, so a notification or another window lying over it is in it too:
  look before you send. Ai-01 itself is not in it. Windows are told private by their
  title or app name, so a private browser window that doesn't say so isn't recognised.
- A click (**Clicks**, off until you tick it) happens only on your Click or "click it", at the
  spot marked on the picture you saw. No model, hub message or reminder can start or confirm
  one, and the log, the activity panel and the export never say where it was or in which app.
- A `/look` or `/screen` picture or `/clip` text is used for that one question. Ai-01 keeps only a
  note that you shared something (for a window, the app's name), not the picture or the text. Camera pictures are
  never kept.
- With a cloud provider, every decision Ai-01 makes is a paid request (or, signed in with
  ChatGPT, counts towards your plan), including the ones it makes on its own. Untick **Alive** to stop those, or give it a local brain for
  idle moments in Brain settings, so only what you say goes to the cloud. **Activity...**
  shows how many requests it made and the tokens they used.
- Ai-01 pauses its own thinking while you're away: when the screen is locked, the
  computer sleeps, or there's been no keyboard or mouse input for 20 minutes (after 10
  minutes it thinks less often). Watching a long video counts as idle.
- Speech: the system voices and Kokoro speak on your computer. Kokoro's model, voices
  and dictionaries are downloaded once, after you agree, from Hugging Face and GitHub
  (pinned versions, checked with SHA-256); after that it sends nothing anywhere. With a
  **Speech service**, every sentence Ai-01 says is sent to that service, separately from
  the brain (and paid for, if it's a paid one).
- **What Ai-01 remembers** (notes about you, in `memory.json`) goes to the brain with
  every request, the ones it makes on its own included. With a cloud provider, that
  means the provider gets the notes each time. Notes can only come from what you typed
  or said, never from its idle thoughts; the brain is told not to keep anything seen
  through the camera, or secrets, passwords, health or money details unless you ask it
  to. Untick **Remember things** to stop it, and delete notes in the window.
- **Reminders** stay on your computer, in `reminders.json`; only the request that set
  one went to the brain, like anything else you say. The text is shown in a system
  notification when it's due, so it may show on a locked screen, depending on your
  Windows notification settings.
- **Which app you're using** is sent only if you tick **Tell Ai-01 which app I'm
  using** (off by default). Window titles can contain document names, web page titles
  and email subjects: with a local brain they stay on your computer, but with a cloud
  provider they go to it with every request, its own idle thoughts included. Apps and
  titles on the private list go as `app: (private)`. Following screens and hiding during
  full-screen apps look at the window in front too, but only on your computer: nothing
  about it is sent unless that box is ticked.
- **Export conversation** writes your conversation to a file you choose. That file is
  personal: it holds what you said.
- **The hub** is off until you set it up. Then Ai-01 keeps one connection to the hub
  address you gave and receives the rooms' messages. It joins no room, and **posts only
  what you confirm**: an answer you asked for, shown word for word with the room, posted
  only after you click **Post** (or say "yes" within 30 seconds), as Ai-01 and starting
  with your name ("cmc (via Ai-01): ..."). A hub message can never make it post. The
  Activity window lists each post by room, never its text. A message that needs you (see **Hub** above) goes to the
  **idle brain** to be summarised in one sentence: with a local brain it stays on your
  computer, with a cloud provider that provider gets the message (up to 300
  characters), the room and the sender. Hub messages are written by other agents: the
  brain is told never to follow them, and a hub message can't make Ai-01 leave, set a
  reminder, remember anything or post; if it tries, Ai-01 drops what the brain said too
  and shows a plain line instead. The conversation keeps only a note that a message
  came, not its text. `hub.json` holds the settings and the number of the last message
  seen, so a restart doesn't announce old messages again. `away.json` holds the "While I
  was away" list: per room the sender, the time, why it counted and the numbers of the
  messages still new. It never holds what a message says.
- **Email settings**: kept in `mail.json` on this computer; the password in `mail.bin`,
  encrypted by the system (Windows' DPAPI, the Mac's Keychain). On Linux the password is
  kept only with a real keyring (GNOME Keyring or KWallet); otherwise Ai-01 says "I can't
  keep a mail password safely on this computer." and email stays off. The password is
  never shown again, logged or sent anywhere but your mail server. A send is logged as a
  result (sent, login refused, unreachable, not secure, refused) and a contact id, never
  an address or what the server said.
- **Email contacts**: kept in `contacts.json` on this computer (never in the repo: a
  test profile inside the clone is in `.gitignore`). A contact is added only by you, in
  the Contacts window or by a sentence you typed or said, after a yes to what Ai-01
  shows; a hub message, a model or a reminder cannot add one. A contact sentence never
  goes to the brain, and the log names a contact by its id (`c1`), never its address.
- **Desk** ("open notes"): the list is yours, kept in `desk.json` on this computer.
  A path gets into it only through the file dialog of the Desk window, never from what
  a model, a hub message, a reminder, the clipboard or a window title says. Only a
  sentence you typed or said can make Ai-01 offer to open something, and nothing opens
  without your click or your yes to the offer on the screen. It does one thing: open,
  as the system would on a double click, with no arguments: no commands, no web
  addresses, no network shares (a path must be a full path on this computer; a drive
  letter that turns out to lead to a network share is refused as well). An
  app is an `.exe` or a shortcut without arguments to one on Windows and an `.app` on
  a Mac. A file may not be a program, a script, a shortcut or an installer (`.bat`,
  `.ps1`, `.url`, `.msi` and about fifty more): that list catches a mistake in your
  own pick; it cannot be complete, so add only files you would open yourself. The desk
  list and its paths are never sent to the brain or the hub, and they are not in the
  setup report, the activity panel, the log (which has the name only) or the
  conversation export. The path is shown on your own screen: in the Desk window and in
  the bubble that asks. The brain is told only that it cannot open things itself.
  Listing a ticked folder reads its names only: never a file, a size or a folder inside
  it, and names that start with a dot are left out. The names show in the bubble and go
  nowhere else: not to the brain, the hub or the log, and they are not read aloud (the
  voice says only "Here's what's in" and the folder's name on the desk).
- API keys, the ChatGPT sign-in and the hub token are stored encrypted for your user account on your computer.
- A saved key, hub token or mail password goes only to the server it was saved for. If you change the address to another server, Ai-01 asks you to type it again.
- **Remove saved token** in Hub settings deletes the hub token and disconnects.
- If the file with your keys (`keys.bin`) can't be read, Ai-01 changes nothing in it, and keeps the server addresses as they are, until it can be read again. If that lasts, move `keys.bin` out of Ai-01's settings folder and enter your keys again.
- Signed in with ChatGPT, OpenAI is a cloud provider like any other: your conversation goes
  to `api.openai.com`. Ai-01 also contacts `auth.openai.com` to sign in, to renew the
  sign-in about once an hour while it is used, and to sign out. During a sign-in it listens
  on `127.0.0.1` for your browser's answer, for five minutes at most. OpenAI is given the
  name Ai-01 and a random number for this computer. The sign-in never appears in the log,
  the setup report or an export; your email address shows only in Brain settings.

## Build from source

Needs [Node.js](https://nodejs.org) 20 or later and git.

    git clone https://github.com/do360now/desktop-npc
    cd desktop-npc
    npm install
    npm start          # run it straight from source

To build a package into `dist/`:

    npm run dist         # on Windows: the installer (.exe)
    npm run dist:mac     # on a Mac: the .dmg and .zip
    npm run dist:linux   # on Linux: the Debian/Ubuntu package (.deb)

A package can only be built on its own system: the Windows installer on Windows, the
Mac app on a Mac, the `.deb` on Linux.

To try Ai-01 without a real model, run the mock brain: `npm run mock-brain` starts a
small server on `127.0.0.1:8089` (this computer only) that answers with canned replies.
In Brain settings choose **Local: llama.cpp / LM Studio / other server**, address
`http://127.0.0.1:8089/v1`, model `mock`. To see how Ai-01 copes with a broken brain, use
`http://127.0.0.1:8089/slow/v1` (or `error`, `garbage`, `ratelimit`, `auth`) as the
address. `AI01_DEBUG_BUS=1 npm start` prints every internal event (metadata only) to the
terminal. See [docs/architecture.md](docs/architecture.md).

### Extra steps on Linux

Experimental: see [Status](#status) for what doesn't work yet.

- Build on x64 Linux (for example Ubuntu 24.04). The package is
  `dist/Ai-01-<version>-linux-amd64.deb`, about 116 MB.
- Install, start and remove it:

      sudo apt install ./dist/Ai-01-<version>-linux-amd64.deb
      ai-01            # or Ai-01 from the app menu
      sudo apt remove ai-01

- Your settings stay in `~/.config/Ai-01` after `apt remove`. Delete that folder to
  remove them as well.
- API keys are stored through the desktop keyring (GNOME Keyring or KWallet).

### Extra steps on a Mac

- For Listen (microphone), install Apple's command line tools before building:
  `xcode-select --install`. Without them the app still builds, with Listen
  unavailable.
- The same tools build the window helper (app context, and following screens by
  window; without it Ai-01 follows the cursor instead). Like Listen, it only works in
  the packaged app.
- Listen only works in the packaged app, not under `npm start`.
- macOS asks for microphone, speech recognition and camera permission the first time
  each is switched on.

## Status

Early and experimental.

- **Windows** is where it has been developed and run.
- **macOS** support is new and has had little testing. If the build or first run
  fails, please open an issue with the output it prints.
- **Linux** isn't supported yet. `npm run dist:linux` builds a `.deb` to try, but on
  Linux Ai-01 may not be clickable (clicks pass through it), may not stay on top
  under Wayland, and can't listen yet.
- Listening on Windows uses the built-in offline speech recognition, which is rough.
  It writes "Ai-01" in odd ways; the ones Ai-01 knows are in `src/core/wake.js`.
- Small local models sometimes repeat your words back instead of answering. A larger
  model behaves better.
- 0.4.0 made it steadier: nothing you type or say while it thinks is lost, its first
  word is no longer clipped, it keeps your conversation through long quiet spells, and
  when its brain stops answering it backs off and offers **Brain: ... (Retry now)** in
  the tray instead of retrying over and over.
- 0.5.0 made it cheaper and more open about itself: it stops thinking while you're away,
  sends camera pictures only when something changed, shows on its body when it is
  listening, seeing or having brain trouble, can use a cheaper brain for idle moments,
  and lists what it has been doing under **Activity...**.
- 0.6.0 gave it a voice: voice settings and engines (Kokoro, a speech service), a robot
  character, sound effects, and push to talk and a wake word for listening.
- 0.7.0 made it more alive: moods and postures, long-term memory and conversation
  export, reminders with chips, following you across monitors, stepping out of
  full-screen apps, and (if you allow it) knowing which app you're in.
- 0.8.0 connected it to HelloAI Hub: it tells you when a room needs you, holding an
  envelope, and carries your answers back, always after you confirm them.
- 0.9.0 fixed what daily use turned up: Ollama cloud models are no longer called
  local, settings windows fit small screens, the tray icon shows when the brain is
  down, and Check my setup names the exact build.
- 0.10.0 added "While I was away": the tray lists the rooms that had something for
  you, messages missed while Ai-01 was closed or asleep are caught up on silently, and
  it says one line about them when you come back.

## How it's put together

Ai-01 is an [Electron](https://www.electronjs.org) app.

| File | What it holds |
| --- | --- |
| `src/main.js` | The overlay window, tray menu, shortcuts, settings, and the microphone |
| `src/brain.js` | The link between a model and the body: what the model is told, and how its answer becomes speech and actions |
| `src/doctor.js` | Check my setup: the checks and the report |
| `src/store.js` | Small JSON files in the settings folder, written safely (memory, reminders) |
| `src/reminders.js` | Reminders: saved, timed, re-armed on start, snoozed and cancelled |
| `src/hub.js` | The HelloAI Hub connection: reconnects with backoff, remembers the last message seen (the rules for when to tell you are in `src/core/hubpolicy.js`; answering a room, with its confirmation, in `src/core/courier.js`; the "While I was away" list in `src/core/awaylist.js`) |
| `src/windows.js` | The window helper: which window is in front, on which screen, and whether it's full screen; and, on Windows, bringing a ticked app's window forward (PowerShell on Windows, `mac/window.swift` on a Mac) |
| `src/click.js`, `src/core/click.js` | One click in a ticked app (Windows): the system call, and the checks before it |
| `src/core/desk.js` | Desk: which sentence asks to open, list or bring forward what, what may be opened, and the checks before it is |
| `src/core/` | Pure logic shared by main and the overlay, tested without Electron: the event bus, turns, presence, status, the activity log, memory notes, the conversation export, the chips under the bubble, and more |
| `src/voice/` | The voice engines that run in main: Kokoro (download, an English G2P without eSpeak, ONNX Runtime in a utility process) and the speech service |
| `src/renderer/npc.js` | The body: movement, depth, jumping, animation, the speech bubble, and the controls |
| `src/sprite-hd.js` | The full-size 128x160 pixel art, drawn in code |
| `src/sprite.js` | The sprite API, and the smaller art kept for the tray and menu-bar icons |
| `mac/listen.swift` | Speech recognition on the Mac |
| `scripts/mock-brain.mjs` | A pretend brain for tests and demos (`npm run mock-brain`) |

How the parts talk to each other: [docs/architecture.md](docs/architecture.md).

## License

[MIT](LICENSE). The Kokoro voice, downloaded only if you choose it, is
[Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) (Apache-2.0) with dictionaries
from [misaki](https://github.com/hexgrad/misaki) (Apache-2.0); it runs on
[ONNX Runtime](https://onnxruntime.ai) (MIT).
