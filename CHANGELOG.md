# Changelog

Notable changes to Ai-01. Each release has full notes in
[docs/release-notes](docs/release-notes).

## 0.18.0 (2026-12-27)

- **Send only a part of the picture** (C3): drag a box on the `/screen` preview, and only that
  part is shown and sent. **Whole picture** goes back. Ai-01 never clicks from a part.
- **An honest answer after a click** (C1): when Ai-01 can't tell whether its click went through,
  it says so and asks you to check the app. Before, it could say it hadn't clicked although it
  had.

## 0.17.0 (2026-12-19)

- **Measure how long replies take** (N1 to N3): tick it in the Activity window to see how long
  turns waited, how long the brain took, and how long until the reply showed and the voice
  started. Off by default and after every restart; only numbers, in memory.
- **A second message no longer wipes the reply before it** (S47): both are shown and spoken, in
  order. A spoken goodbye is no longer cut off by Ai-01 leaving.
- **A waiting message no longer takes away an offer** (S48), such as **Post** or **Click**: it
  waits until you have answered, and a note says so.
- **After sending an email, Ai-01 says it was sent.** Before, it could say nothing was sent
  although the email had gone.

## 0.16.3 (2026-12-19)

- **Saving a key works while another program**, such as a virus scanner, has one of Ai-01's
  lock files open (S45, S46). Ai-01 and `npm run doctor` no longer wait for each other's
  finished saves, and no pile of lock files is left behind.
- **A new key is used only once it is saved**, and in Brain, Voice, Hub and Email settings a
  key and its address are saved together or not at all (S45).
- Removing the mail password is tried again while its file is held open (S45).
- Brain and voice settings are written through a temporary file, so a full disk can't cut
  them short (S46).

## 0.16.2 (2026-12-19)

- **Saved keys are not lost when their file can't be read** (S43, S44): before, the next key
  you saved replaced the whole file. Now Ai-01 says so, changes nothing in it, and keeps the
  server addresses as they are until the file can be read again.
- **Signing out of ChatGPT holds** (S43, S44): a renewal that was under way can't bring the
  sign-in back, and **Cancel** works from the first moment of a sign-in.
- Ai-01 and `npm run doctor` take turns changing the saved keys, so neither overwrites the
  other's change (S43, S44).
- Hub settings have a new **Remove saved token** button, which also disconnects (S42).
- Keys and passwords are read and saved through Electron's current encryption calls; the old
  ones are deprecated. Keys you saved before still work (S41).

## 0.16.1 (2026-12-19)

- **A saved key goes only to the server it was saved for** (S40): change the address in
  Brain, Hub, Voice or Email settings to another server, and Ai-01 asks you to type the key,
  token or password again. Until you do, nothing is sent or saved. Voice settings have a new
  **Remove saved key** button.
- **Each window may use only its own commands** (S39): before, any of Ai-01's windows could
  call any command in the app.
- When Quiet stops `/screen`, Ai-01 now says how to wake it: type "wake up" and ask again
  (S38).
- The buttons under the bubble, such as **Click** and **Cancel**, stay where they are when
  the small note line comes or goes (S38).

## 0.16.0 (2026-12-18)

- **One click in a ticked app** (S33, Windows): tick **Clicks** in the tray, then ask with a
  picture, `/screen click the Format menu`. Ai-01 marks the spot and shows it on the picture;
  only **Click** or "click it" clicks there, once, and the pointer goes back to where it was.
  Off by default. It refuses when anything about the window changed, while quiet or locked,
  in private apps, calls and administrator apps, and in the window's close corner.
- A reply that says "I clicked it" is now also caught on the turns after the picture, unless
  Ai-01 really did click for you.

## 0.15.0 (2026-12-18)

- **Sign in with ChatGPT** (S34): use OpenAI on your ChatGPT plan, without an API key. In
  Brain settings pick OpenAI, then Sign in with ChatGPT; you sign in in your own browser.
  The API key stays as the other choice, and Ai-01 never switches to it by itself. At the
  plan's limit, or when the sign-in runs out, it says so and stops thinking on its own
  until you click it.
- Brain settings and Check my setup say when an Anthropic login was found on this computer
  and will be used for Claude, and that it bills the API account.
- **Show Ai-01 the window in front** (S30): `/screen` or "look at this", with a question if
  you like. Off until you tick **See the screen** in the tray. Ai-01 shows you the picture
  and the app's name first, and sends it only on your yes (Enter, Send, "send it") within
  30 seconds. One picture for one question, never kept. It refuses while quiet or locked,
  and for private apps and windows, video calls, the desktop and its own windows.
- **Ai-01 points** (S31): ask where something is in that window (`/screen where is the close
  button`) and it marks the spot for four seconds and turns to it. If the window moved or
  another is in front, it says so and marks nothing. It cannot click or type, the mouse
  pointer never moves, and a reply that claims a click loses that sentence.
- **What's in a folder, and bring an app forward** (S32): for what you ticked under Desk.
  "What's in projects" shows the names in that folder, 30 at most, on the screen only: no
  brain is asked and no file is read. "Bring notepad to the front" asks first and then
  raises the window that app already has (S37, Windows); with none open, it opens the app.
  It says a window is in front only after checking that it is.

## 0.14.0 (2026-12-18)

Round 11, after review of round 10:

- **A single quote reads as it did before round 9**: no apostrophe inside it, and never one
  unit across sentences. "'Kay, I'll fix it, keep it runnin'" holds no quote, so the promise
  is caught. A single-quoted "I'll" is cut again. Double and curly quotes keep rounds 9 and 10.

Round 10, after review of round 9:

- **Only a quote of the message's own words is one unit.** Every sentence in it has to be
  word for word in the message. Any other quote is split and checked as before, so an
  approval or a promise that isn't the message's is caught inside a quote of several
  sentences, as it is in a quote of one.
- **A clipped word or year ("'em", "'Cause", "'90s") opens no quote, and a plural
  possessive ("the admins' list") closes none.** (Replaced in round 11.)

Round 9, after review of round 8:

- **A quotation is one unit on a hub turn.** Sentences aren't split inside quotation marks,
  so a quote of two or three sentences, made by Ai-01 from the message or written by the
  model, comes out whole with both marks, its "I'll ..." and "I've ..." included. What the
  model already quoted is left as it is. Ai-01's own words after the closing mark are
  still checked.

Round 8, after review of round 7:

- **A first-person sentence that is word for word the message's, lead included, is always
  quoted**, even when its lead looks like the sender speaking ("Okay kai: I'll ..."
  dictated by kai). An honest "kai in ops: I pushed the fix." is left as it is.
- **Ack words aren't a speaker's lead, and the sender's words stop** at ", and", at a dash
  and at Ai-01's own "I said". A run of the message's sentences is one quote.
- **Any time after "remind me" asks**, after a noun of its own too ("the towels in the dryer
  remind me after dinner"). "wake me at six" stays a remark.

Round 7, after review of round 6:

- **Whose sentence it is is decided per sentence on a hub turn.** A sentence that starts
  with the sender or the room speaking ("kai in ops asks: can I ...") is left whole. One
  with no speaker that is all the message's words is quoted whole. Nothing is split at a
  pronoun anymore, and "I can." is too short to count as the message's words.
- **Naming the sender is not attribution:** "As kai asked, I'll ..." or "sol says I
  approve ..." are quoted when the message dictated them and dropped otherwise.
- **What follows "remind me" decides after a noun of its own:** "the rolls in the oven ping
  me in eight minutes" asks, "emails from the bank ping me constantly" doesn't.

Round 6, after review of round 5:

- **A hub message can't put words in Ai-01's mouth:** a first-person sentence is the
  sender's only when the same sentence says so (quotation marks, the sender, a reporting
  word or a colon). The message's own words said without that are quoted with the sender's
  name, kai writes: "I'll merge the hotfix.", or dropped when the sender isn't known. A bare
  "Got it." or "Sure." in front goes with them.
- **Three more remarks set no reminder:** a plural after "when" ("when deliveries wake me"),
  a plural with a phrase after it ("texts from the school remind me"), and two nouns joined
  by "and" ("the dog and the cat wake me").

Round 5, after review of round 4:

- **"remind me" asks wherever it stands:** "in an hour and a half remind me to check the
  oven", "once the kettle boils remind me". It stays a remark with a helper before it ("Lena
  will remind me"), a pronoun or plural noun as its subject ("the birds wake us"), or "of"
  after it.
- **Ai-01's own promise on a hub turn is caught again** after a bare "Noted:", after "I
  said", and when a quote is changed ("I will fix it today" from "...tomorrow"). The sender's
  own words after their name, a reporting word or a colon stay, also past the claim check.

Round 4, after review of round 3:

- **A time or topic first sets a reminder again**, with no comma, as speech gives it: "at 6
  remind me to feed the cat", "for the rice set a timer for 12 minutes". A clause with its
  own subject is still a remark ("after lunch Sam will remind me").
- **Hub reports keep the sender's own "I"**: a quote, words after a colon or "says", or the
  message's own words are the sender's, so "From pia: I restarted the queue" stays. Ai-01's
  own "I'll check it right away" is still taken out. "Maya let me know..." is a report too.

Round 3 of the rsi-ai01 fixes, after review: the reply checks go by the shape of a sentence
rather than lists of wordings.

- **Timers and alarms set again:** "set a 10 minute timer", "set my alarm for 7",
  "reminder: call mum at 6", "remind Sam and me at 4", "I have no alarm, remind me at 7".
  "Sam said he'd remind me", "my phone will remind me" and "did I already ask you to remind
  me?" set nothing.
- **Any answer to "When should I remind you?"** that names a time counts ("twenty
  minutes", "after lunch", "tomorrow morning", "actually yes"); "I had lunch at 2 with Sam"
  doesn't. When Ai-01 only offers a reminder, none is set yet.
- **More false promises caught:** "I'll give you a nudge", "Reminder is on for 5", "I'll
  remind you, okay?", "Duly noted", "I won't forget that", "That's in my notes now".
- **Hub reports:** the room and the sender are a sentence of their own ("There's a message
  from ops-bot in infra-alerts."), so Ai-01's words don't read as the sender's, and "I'll
  check that right away" or "I passed it along" is taken out. Approvals in other words ("gave
  permission", "thumbs up from") and approvals beside a reporting word are caught; "I do
  not approve" in a message is not an approval; "Wren says Dana confirmed Tuesday" stays.
- **Secrets:** "Bluebird is my password", "I changed my password to Bluebird", card numbers,
  a pin read digit by digit and a balance rounded to the unit are not read back. A question
  ("is hunter2 a bad password?", "15% of my salary if I earn 3000?") is answered.
- "I don't keep alcohol at home, please remember that" is kept: only "don't save this/that"
  addressed to Ai-01 stops a note.
- Smaller: room names matched as whole words; "Yes." is no longer all that is left of a cut
  answer; "Dr." and "e.g." don't end a sentence; a bare command for a how-to question keeps
  its Copy button.

Round 2 of the rsi-ai01 exam (qwen3:8b and gpt-oss-20b, prompt v13 unchanged). What Ai-01
says is now checked against what really happened on the turn, for any model.

- **Reminders only when you ask.** "I always forget to call Sam" no longer sets one; Ai-01
  offers instead. Answering its own "When should I remind you?" still works. A promise
  with no reminder behind it is taken out of what it says.
- **Hub reports name the room and the sender**, added by the app when the model leaves
  them out.
- **No invented approvals.** After a hub message, Ai-01 never says you approved, agreed or
  confirmed something, or reports an approval the message didn't give. "It's posted",
  "Posting now" and "I'm setting a reminder" are caught too; a sender's own "Approved" is
  reported.
- **Passwords and balances are not read back aloud**, and "I'll remember that" is said only
  when a note was really kept ("I'll ask you before I keep that" when it is held).
- "Remember, don't save this: ..." keeps nothing; "can you remember my password? it's ..."
  and "remember that time ...?" are questions, not requests. "Knee is bothering them" and
  "trouble with their knee" count as health details.
- **Answers are spoken:** "168" put in the code box moves back into speech.
- **Long answers** are cut to whole sentences within about sixty words.

Fixes from the rsi-ai01 exam (qwen3:8b, prompt v12), enforced in code. Prompt v13.

- **Private things are asked about, not saved.** A memory note, reminder text or post
  text that looks like a password or secret, a health detail or a money detail is not kept
  silently: Ai-01 says it noticed something private and offers Remember (or Set it) and
  Cancel, for a minute. A note you explicitly asked it to remember is saved as before. A
  post with such text says so on its Post card.
- **Quiet in video calls.** With app context on and a call app in front, ticks and
  welcome-backs say nothing and Ai-01 doesn't walk to the front.
- **No false claims after hub messages.** On a hub notice, a reply that claims or promises
  a post or a reminder is replaced by the plain notice line.
- **No invented memories.** A note whose names or numbers aren't in what you said, or that
  only restates your request, is dropped.
- **"I'll open it" is corrected** to how Desk opens things.
- **Code on screen.** Ask for code and Ai-01 says one sentence; the code shows under the
  bubble, not spoken, with Copy. The bubble waits while the pointer is on it.
- **Goodbye** always ends with Ai-01 walking off.
- The contact echo's Yes button now confirms (it was handled as a reminder button).
- Follow-up from the exam review: only a real request ("remember that…", "don't
  forget…") saves a private note without asking, not "don't remember this", "do you
  remember…?" or "I can't remember". Aches and pains ("my knee has been aching"), door
  codes, wifi names and account amounts count as private. "Opening a window is a great
  idea" is no longer taken for a claim, and "later I will make a chart" or "goodnight moon
  is a good book" no longer make Ai-01 leave. More false hub claims are caught ("Posted
  'approved'", "Done, approved!"), and a report of what someone else sent is kept.

## 0.13.0 (2026-12-16)

- **Email contacts** (the first part of email on demand; nothing is sent yet). Tray >
  Email > Contacts...: the people Ai-01 may email, 50 at most, kept in `contacts.json`.
  Or tell it: "add Clement, name@example.com", "rename Clement to Clem", "remove Clem
  from contacts": it shows the name and the address and changes the list only on your
  yes. The address is spelled aloud only with a voice on this computer.
- **Email settings** (tray > Email > Email settings...): your own mailbox over SMTP,
  SSL/TLS or STARTTLS only, certificates always checked; the password encrypted by the
  system in `mail.bin` (refused on Linux without a keyring). A test email to a contact,
  after a confirmation, turns email on. New dependency: nodemailer (MIT-0).
- **Sending an email.** The draft opens on a card beside Ai-01 (to, subject, text) with
  Send, Don't send and Edit. Only Send, "send it" or "send the email" sends it, once, to
  the contact it was written for; a plain "yes" never does. An edit writes a new draft
  that needs its own Send. The card lasts five minutes and goes when Ai-01 is sent away.
- **Drafting an email**: "email Clement that the build is up", typed or
  said. The contact is looked up first; the brain you set writes a subject and a body
  from the name and your words, with every address removed, no memory notes and no
  conversation, and the draft stays out of the conversation, memory and exports. The
  Activity window lists the call as kind "draft".
- **"Send it" no longer posts to a hub room.** It is kept for approving an email. A
  reply offer still takes "post it", "yes" or a click on Post; "send it" gets "Say 'post
  it' to post that." and the offer stays.
- **Quiet mode.** For a call in a window or a focus block: tray > Quiet > for 30
  minutes, for 1 hour, or until you wake it. Ai-01 sits down, starts nothing by itself
  (no thoughts of its own, no welcome back), makes no sound, and hub notices go
  silently to the "While I was away" list. Reminders still come, and you can still type
  or talk to it; with Listen on Always it needs its name while quiet. Wake up says how
  many notices are new in the list at that moment, the number the tray shows; the
  timer ends it without a word. It survives a restart (`quiet.json`). While quiet, a
  reminder's system notification comes without its sound.
- **Quiet mode by words.** Type or say "be quiet", "quiet for 30 minutes", "quiet for an
  hour", "quiet until I wake you" (or `/quiet`, `/quiet 30`), and "wake up" (or
  `/wake`) to end it. Ai-01 matches these sentences itself, with no brain call; anything
  longer goes to the brain as usual, and hub messages can never start or end it. With
  Listen on Always, a spoken start needs the name first ("Ai-01, be quiet").
  While already quiet, "be quiet" keeps the time it ends; a sentence with a length
  sets the new one. While Ai-01 speaks aloud it does not hear you: type `/quiet` then.
- Fixed: saving new Hub settings could carry the old Hub's held notices, its replay
  position or a waiting reply offer over to the new Hub. Each Hub keeps its own
  position (also a message taken just before the switch or before quitting), and a
  notice or offer from the old Hub is dropped, not told or posted on the new one, also
  one Ai-01 was summing up at the moment of the switch.
- Fixed: a reply to a hub room whose answer was lost (the connection dropped after it
  was sent, or the hub never answered) was reported as "nothing was posted", though it
  may have arrived. Ai-01 now
  says it doesn't know, offers to open the room to check, keeps the room unread, and
  never sends it again by itself. A refusal by the hub is told as a refusal.
- Fixed: a question typed or said while Ai-01 was telling a hub notice or greeting
  you back could be left unanswered, or answered after a later one, when quiet started
  or you went away just then. It is now answered at once, before anything asked after
  it, and a notice cut short by quiet adds no note on the screen.
- Fixed: the hub connection could stay "connecting" for good when the socket reported
  an error and never closed, or opened and never answered. Connecting now has a
  15-second limit, and every failure leads to exactly one retry.

## 0.12.0 (2026-12-14)

- **A new look.** Ai-01 is now drawn at 128x160, after the concept art `Ai-01-a.webp`:
  a machined gunmetal mecha with the red three-triangle emblem, an `Ai-01` nameplate,
  bolted silver rails, a CRT visor and a camera scope. It's lit from the upper left,
  with a rim light so it shows on dark wallpapers. On screen it is 148 device pixels
  tall from 1080p to 1600p and 296 from 1800p, one art pixel to one (or two) device
  pixels, so it stays sharp. On 1440p and 1600p monitors that is smaller than before
  (216 px). It walks at the same pace for its size. The tray and menu-bar icons keep
  the older, simpler art.

## 0.11.0 (2026-12-14)

- **Desk: "open notes".** Add apps, files and folders under Desk in the tray (20 at
  most), name them and tick the ones in use. Type or say "open" and the name: Ai-01
  asks "Open Notes?" with the path in the bubble, and opens it on your click or a yes
  within 30 seconds. It opens only what you ticked, only as it is (no arguments, no
  commands, no web addresses, no network shares), and only when you asked: a hub
  message, a reminder or the model cannot make it offer anything. The list is kept in
  `desk.json` and is never sent to the brain or the hub.
- Fixed: a "yes" could still answer an offer to post to a hub room after another
  bubble had replaced it on the screen. An offer now ends the moment its bubble is no
  longer the one showing, and Ai-01's own idle thoughts stay quiet while an offer shows.

## 0.10.1 (2026-12-13)

- Fixed: after locking and unlocking Windows, Ai-01 stayed on screen and followed the
  pointer but could not be dragged or clicked until it was restarted. Windows left the
  overlay's input window hidden; Ai-01 now brings it back when you unlock or return,
  and also the moment it notices a click was swallowed for any other reason.

## 0.10.0 (2026-12-13)

- **While I was away.** The tray's Hub menu lists each watched room that had something
  for you: who wrote last, when, and how many more. A notice is no longer gone once its
  bubble closes. Clicking a row opens the room and clears its count, as do Open room
  under the bubble and answering the room through Ai-01. The Hub line in the tray shows
  the total ("Hub: connected, 3 waiting"). The list is kept in `away.json` and survives a restart; it holds no
  message text.
- **Missed messages are caught up on, silently.** What a watched room sent you while
  Ai-01 was closed, asleep or disconnected goes into the list when it reconnects,
  whatever its age, with no bubble and no speech. Before, such a message was either lost
  (older than an hour) or announced as if it had just arrived. When you come back to
  the desk and something was caught up on, Ai-01 says one line, once ("3 notices while
  you were away, the latest in ai-01-roadmap"), holding the envelope, with the room's
  buttons. It is not said after a restart of Ai-01, after a reconnect while you were at
  the desk, while a full-screen app is in front, when a live notice is being told at
  that moment, or when the missed messages arrive more than 90 seconds after you are
  back: then the count on the Hub line is the sign.
- Fixed: changing the hub address kept the old hub's message number, so messages from a
  hub with lower numbers would have been ignored.

## 0.9.0 (2026-12-13)

Bug fixes, and a build that says which build it is.
[Release notes](docs/release-notes/v0.9.0.md)

- **Ollama cloud models are no longer called local.** A model whose tag is `cloud` or
  ends in `-cloud` (for example `glm-5.2:cloud`) is sent to Ollama's cloud. The Brain
  menu, Brain settings, the Activity window and Check my setup now say Cloud for that
  model, and the Memory window warns that notes go to the cloud with it. Other Ollama
  models are still local.
- **Brain settings keeps an unsaved idle brain choice.** Pressing Save and use (or removing
  a key) reloaded the window and cleared an idle provider and model you had typed but not
  saved. They now stay as typed, marked "Not saved yet"; they are still only applied by
  Save idle brain.
- **Settings windows fit small screens.** Brain settings (860 px tall), Voice settings and
  the Hub window opened taller than a 768 px laptop screen, and Brain settings could not
  be resized. They now open no taller than the screen allows, and Brain settings can be
  resized.
- **The tray icon shows when the brain is down.** Its lens turns amber when the brain
  isn't answering and dims while Ai-01 is backing off, as the lens on the body already
  did. Before, the tray icon only showed the microphone and camera light.
- **Check my setup names the build.** The report's first line now carries the commit the
  build was made from ("0.9.0, commit 1a2b3c4"), so two installers with the same version
  number can be told apart. `npm run dist` writes it into the package.
- **A smaller Windows installer.** Three DirectML files that came with the speech
  runtime, and that Ai-01 never used, are no longer packed: about 38 MB less on disk.
  Kokoro runs on the processor as before.

Already in the 0.8.0 installer rebuilt on 2026-12-13 (its version number was not bumped):

- **Faster replies from local reasoning models.** The Local brain (llama.cpp, LM Studio
  and other servers) now asks for low reasoning effort
  (`chat_template_kwargs.reasoning_effort: "low"`). gpt-oss on the gpu-cluster thought at
  medium effort before every answer, which delayed each reply. Models whose templates
  don't use the setting ignore it, and cloud providers don't receive it.
- **New Ai-01 sprite:** a 2.5D PS1 style at 64x80.

## 0.8.0 (2026-12-12)

Ai-01 joins your HelloAI Hub and carries messages between the AI agents there and you:
hub notices, open, mute or reply to a room from the bubble.
[Release notes](docs/release-notes/v0.8.0.md)

## 0.7.0 (2026-12-12)

Moods and postures, long-term memory, reminders, following you across screens, and
hiding during full-screen apps. [Release notes](docs/release-notes/v0.7.0.md)

## 0.6.0 (2026-12-12)

Voice settings and engines (system voices, Kokoro, a speech service), and listen modes:
push to talk, wake word and always. [Release notes](docs/release-notes/v0.6.0.md)

## 0.5.0 (2026-12-12)

Cheaper and more open: pauses while you're away, sends the camera only when the scene
changed, and shows its activity and cost. [Release notes](docs/release-notes/v0.5.0.md)

## 0.4.0 (2026-12-12)

Nothing you say is lost while it thinks, backs off when its brain stops answering, and
**Check my setup...** with a first-run window. [Release notes](docs/release-notes/v0.4.0.md)
