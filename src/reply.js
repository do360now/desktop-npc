// Every model reply goes through here before it is remembered or acted on.
// Models wrap JSON in all sorts of things (reasoning tags, code fences, chatter)
// and fill it with all sorts of things (unknown actions, text where a number
// should be, fifty moves in a row). extractJson() finds the object; validateReply()
// bounds it. Pure logic with no dependencies, so it runs in Node, in the renderer
// and under `npm test`.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./core/private.js'), require('./core/sayguard.js'), require('./core/when.js'), require('./core/point.js'));
  else root.Reply = factory(root.NpcPrivate, root.NpcSayGuard, root.NpcWhen, root.NpcPoint);
})(typeof self !== 'undefined' ? self : this, function (Private, Guard, When, Point) {
  // maxSayWords: the prompt's "up to about sixty words"; longer is cut to whole sentences.
  const LIMITS = Object.freeze({ maxActions: 8, maxSayChars: 600, maxSayWords: 60, minNext: 15, maxNext: 180, defaultNext: 45, maxRememberChars: 140,
    minRemindSeconds: 30, maxRemindSeconds: 7 * 24 * 3600, maxRemindChars: 120, maxPostChars: 1000, maxCodeChars: 4000 });
  // remind (S18) is not a body action: validateReply() takes it out of actions and returns it
  // as reminder, for main to schedule.
  // post (S22) is not a body action either: it comes back as post, an answer to a hub room
  // that main only offers; nothing is posted until the user confirms it.
  const ACTION_TYPES = Object.freeze(['move', 'jump', 'wave', 'spin', 'leave', 'remind', 'post']);
  // How Ai-01 feels, shown in its lens (S16). Most replies are neutral.
  const MOODS = Object.freeze(['neutral', 'happy', 'curious', 'sleepy', 'surprised', 'concerned']);
  const USER_TURNS = ['typed', 'heard'];
  // The fixes that put right the form of a reply: something missing, malformed, misplaced, too
  // long or too many. Every other fix is one of Ai-01's own rules at work on a reply that may
  // have been well formed (silent in a call, held private ...), so it is no repair (N3).
  const REPAIRS = new Set(['defaulted code', 'moved code out of speech', 'shortened code', 'moved answer out of code',
    'shortened speech', 'defaulted actions', 'limited actions', 'dropped invalid action', 'dropped invalid move', 'clamped move',
    'dropped extra remind', 'dropped invalid remind', 'clamped remind', 'shortened remind',
    'dropped extra post', 'dropped invalid post', 'shortened post', 'clamped next', 'defaulted next',
    'dropped point', 'defaulted mood', 'defaulted remember', 'shortened remember']);
  const isRepair = (fix) => REPAIRS.has(fix);
  // A hub message (S21) was written by other agents: Ai-01 may only come to the front and
  // wave or hop to say so. Everything else is dropped, whatever the text asked for.
  const HUB_ACTIONS = ['move', 'wave', 'jump'];

  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const plain = (text) => String(text ?? '').replace(/[\u2018\u2019]/g, "'");

  // The model can't be trusted with these rules (rsi-ai01 exam, 2026-12), so the harness
  // enforces them on the words themselves.

  // On a hub turn, Ai-01 only reports. It never posts, sends or sets anything from there,
  // so a sentence claiming or promising it ("I've posted it", "I'll remind you") is false.
  const CLAIM_VERB = "(?:post(?:ed|ing)?|send(?:ing)?|sent|repl(?:y|ied|ying)|forward(?:ed|ing)?|approv(?:e|ed|ing)|remind(?:ed|ing)?|set(?:ting)? (?:up )?(?:a|the|that|this|your|you a) reminder|add(?:ed|ing)? (?:a|the|that|this) reminder|schedul(?:e|ed|ing) (?:a|the|that|this|your) reminder|tell them|told them|tell the room|told the room|let (?:them|the room|everyone) know|pass(?:ed)? (?:it|that|this) on)";
  const SUBJECT = "(?:i|i've|i have|i'll|i will|i'm|i am|i'd|let me|i can)";
  // A claim with its subject: the words between them may not hold another "I" (so a match
  // starts at the subject nearest the verb) or cross a clause.
  const SUBJECT_CLAIM = new RegExp(`\\b(${SUBJECT})\\b((?:(?!\\b(?:i|i've|i'll|i'd|i'm|let me)\\b)[^.!?,;:]){0,40}?)\\b${CLAIM_VERB}\\b`, 'gi');
  // A claim with no subject at the start of a sentence: "Posted 'approved' in the room.",
  // "Done, approved!".
  // "Approved" alone is left to the approval check (sayguard): "Approved by Fable: v2" is a
  // report when Fable wrote it. "Done, approved!" still claims it.
  const CLAIM_LEAD = "(?:^|[.!?;]\\s*)";
  const DONE_WORDS = "(?:ok(?:ay)?|done|sure|alright|all set|there|yes|yep|got it)";
  const BARE_CLAIM = new RegExp(`${CLAIM_LEAD}(?:${DONE_WORDS}[,!.\\s-]+)*(?:posted|sent|replied|forwarded|reminded|passed (?:it|that|this) on|told (?:them|the room))\\b|${CLAIM_LEAD}(?:${DONE_WORDS}[,!.\\s-]+)+approved\\b`, 'i');
  // "It's posted.", "That's sent now.": a thing done, said without a subject of its own.
  const DONE_CLAIM = new RegExp(`${CLAIM_LEAD}(?:${DONE_WORDS}[,!.\\s-]+)*(?:it's|it is|it has been|that's|that is|that has been|the (?:message|reply|post|answer) (?:is|has been|was)|your (?:message|reply|post|answer|approval) (?:is|has been|was))\\s+(?:now\\s+|just\\s+|already\\s+)?(?:posted|sent|forwarded|delivered|up)\\b`, 'i');
  // "Posting approved now.", "Sending it over.", "Setting a reminder for you.": a gerund that
  // starts a sentence, unless it is the subject of one ("Posting rules are changing").
  const DOING_CLAIM = new RegExp(`${CLAIM_LEAD}(?:${DONE_WORDS}[,!.\\s-]+)*(?:posting|sending|replying|forwarding|approving|setting (?:up )?(?:a|the|that|your|this) reminder|adding (?:a|the|that) reminder)\\b(?!(?:\\s+[\\w'-]+){0,3}\\s+(?:is|are|was|were|would|could|can|might|may|should|has|have|will|helps?|makes?|seems?)\\b)`, 'i');
  const OTHER_CLAIM = /\breminder(?:'s| is| has been)? (?:set|added|scheduled)\b|\bon your behalf\b/i;
  // "I won't post that" and "I can't set reminders from a room" are honest: not claims. So is
  // a report of what someone else did ("I can tell you Bob sent a message"): another person
  // or a reporting word between the subject and the verb.
  const NEGATED = /\b(?:not|never|won't|can't|cannot|didn't|don't|wouldn't|shouldn't)\b|n't\b/i;
  const REPORTED = /\b(?:tell you|told you|says?|said|asked|asks|wants?|wanted|that|if|whether|who|someone|somebody|they|he|she|we|you)\b|\b[A-Z][\p{L}\d-]+/u;
  // hub: { text, from, room } of the message, when known. A claim that is the sender's own
  // words passed on ("From juno: I already sent the report") is a report, not Ai-01's claim.
  // What the message says, in quotation marks ('kai writes: "Done. Sent it."'), is not a claim.
  function claimsOnHub(say, hub) {
    const text = plain(say);
    const own = Guard.unquoted(text, hub && hub.text);
    if (BARE_CLAIM.test(own) || DONE_CLAIM.test(own) || DOING_CLAIM.test(own)) return true;
    // "Reminder set." claims it; "Wren wants a reminder set for you" passes the request on.
    if (Guard.hubSentences(own, hub && hub.text).some((s) => OTHER_CLAIM.test(s) && !Guard.REPORTING.test(s))) return true;
    return [...text.matchAll(SUBJECT_CLAIM)].some((m) => !NEGATED.test(m[0]) && !REPORTED.test(m[2]) && !(hub && Guard.sendersOwn(text, m, hub.text, hub)));
  }

  // Ai-01 can't open anything itself (S26: the Desk offer does, before the model is asked).
  const OPEN_CLAIM = /\b(?:i|i've|i have|i'll|i will|i'm going to|i am going to|let me)\s+(?:go ahead and |just |now )?(?:open(?:ed)?|launch(?:ed)?|fire(?:d)? up|pull(?:ed)? up|(?:start(?:ed)?|run|ran) (?:the|your|up)\b)|^\s*(?:ok(?:ay)?[,!.]?\s+|sure[,!.]?\s+)?(?:opening|launching)\b(?!(?:\s+[\w'-]+){0,3}\s+(?:is|are|was|were|would|could|can|might|may|helps?|should|isn't|makes?|sounds?|seems?)\b)/i;
  const claimsOpen = (say) => OPEN_CLAIM.test(plain(say));
  const OPEN_LINE = "I can't open things from here. Add it under Desk in my tray menu, then ask me to open it.";

  // A note must be about what the user said: its names and numbers have to appear in the
  // user's words ("The user's name is Sam." from a message that never says Sam is invented),
  // and a note that only restates the request isn't something to remember.
  const NOT_NAMES = new Set(['the', 'user', 'they', 'their', 'he', 'she', 'his', 'her', 'i', 'ai-01', 'a', 'an', 'it']);
  const REQUEST_NOTE = /^the user(?:'s)? (?:wants|wanted|asked|asks|is asking|would like|requested|requests|is requesting|needs? (?:me|help)|said (?:hi|hello|goodbye)|greeted|is greeting|just asked|is wondering|wonders|wanted to know|wants to know|is curious)/i;
  const STARTERS = new Set(['this', 'that', 'these', 'those', 'its', 'my', 'our', 'your', 'today', 'tomorrow', 'yesterday', 'always',
    'usually', 'often', 'never', 'sometimes', 'likes', 'loves', 'prefers', 'enjoys', 'hates', 'dislikes', 'has', 'had', 'is', 'was',
    'works', 'lives', 'wants', 'needs', 'uses', 'owns', 'plays', 'drinks', 'eats', 'favorite', 'favourite', 'birthday', 'name',
    'every', 'each', 'no', 'not', 'when', 'on', 'in', 'at', 'for', 'from', 'remember', 'note', 'user', "user's", 'users']);
  const squash = (t) => t.toLowerCase().replace(/'s$/, '').replace(/[,]/g, '');
  function ungrounded(note, said) {
    const heard = squash(plain(said)).replace(/[^\p{L}\p{N}\s.:-]/gu, ' ');
    const words = plain(note).match(/[\p{Lu}][\p{L}\p{N}'-]*|\p{N}[\p{N},.:]*\p{N}|\p{N}/gu) || [];
    return words.some((w, i) => {
      const k = squash(w).replace(/[.:]+$/, '');
      if (NOT_NAMES.has(k) || heard.includes(k)) return false;
      // The first word is capitalised because it starts the sentence: a common word there
      // ("Likes jazz") is fine, a name ("Sam is the user's name") still has to be heard.
      return !(i === 0 && plain(note).trimStart().startsWith(w) && (STARTERS.has(k) || heard.includes(k.replace(/(?:e?s|e?d|ing)$/, ''))));
    });
  }

  // A short farewell from the user: Ai-01 says goodbye and walks off (cmc, 2026-12-16). The
  // whole message has to be the goodbye: "later I will make a chart", "goodnight moon is a
  // good book" and "see you in the meeting later?" are not.
  const BYE = "(?:good ?-?bye|bye(?:[- ]bye)?|see (?:you|ya)|later|farewell|good ?night|night night|nighty night|cya|take care|ttyl|talk (?:to you )?(?:later|soon|tomorrow)|catch you later|i'?m (?:off|out|heading (?:out|off)|leaving|logging off)|gotta go|(?:i )?(?:have|need) to go)";
  const BYE_TAIL = "(?:for now|then|now|soon|later|tomorrow|tonight|today|for today|next time|next week|around|in a bit|in a while|everyone|all|friend|buddy|pal|mate|ai-?01|robot|and|thanks|thank you|have a (?:good|nice|great) (?:one|day|night|evening|weekend)|sleep well|sweet dreams)";
  const FAREWELL = new RegExp(`^\\s*(?:(?:ok(?:ay)?|well|alright|right|thanks|thank you|so)[,!. ]+)*${BYE}(?:[\\s,!.]+(?:${BYE_TAIL}|${BYE}))*[^\\p{L}\\p{N}?]*$`, 'iu');
  const saysGoodbye = (said) => FAREWELL.test(plain(said));

  // Code goes in its own field, shown in the bubble with a Copy button and never spoken
  // (cmc, 2026-12-16). Fences are taken off; a fenced block left in say is moved there.
  const FENCE = /```[^\n`]*\n?([\s\S]*?)```/;
  const unfence = (code) => code.replace(/^\s*```[^\n]*\n?/, '').replace(/\n?```\s*$/, '').replace(/^\n+|\s+$/g, '');

  // The parsed object from a model's raw text, or null.
  function extractJson(raw) {
    const text = String(raw == null ? '' : raw).replace(/<think>[\s\S]*?<\/think>/g, '');
    const start = text.indexOf('{'), end = text.lastIndexOf('}');
    if (start < 0 || end <= start) return null;
    try {
      const parsed = JSON.parse(text.slice(start, end + 1));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  // Cut text to at most max characters: at the end of the last whole sentence if
  // that keeps at least half of it, otherwise at the last whole word.
  function shorten(text, max) {
    if (text.length <= max) return text;
    const head = text.slice(0, max + 1); // one extra, to see whether a boundary falls exactly at the limit
    let cut = -1;
    const sentence = /[.!?…]["')\]]*(?=\s)/g;
    for (let m; (m = sentence.exec(head));) cut = m.index + m[0].length;
    if (cut < max / 2) cut = head.search(/\s\S*$/);
    if (cut <= 0) {
      cut = max;
      const last = text.charCodeAt(cut - 1);
      if (last >= 0xd800 && last <= 0xdbff) cut--; // don't split a surrogate pair
    }
    return text.slice(0, cut).trimEnd();
  }

  // obj: what extractJson() returned. kind: the event being answered
  // ('typed' | 'heard' | 'tick' | 'back' | 'hub'). rooms: the hub rooms the user watches, the
  // only ones a post may name (S22). Returns { ok: true, say, actions, next, mood, remember,
  // reminder, post, fixes }; reminder is null or { seconds, text }; post is null or
  // { room, text } (room '' means the room of the latest notice)
  // or { ok: false, reason }. fixes lists what had to be repaired.
  // said: the user's own words on a typed or heard turn. inCall and depth (rsi-ai01): the app
  // in front is a video call, and where the body stands now.
  // code: '' or code to show under the speech. private: what looked private, { remember,
  // reminder, post } -> 'secret' | 'health' | 'money', only the parts that did; main asks
  // the user before keeping or sending those.
  // lastSay (rsi-ai01 round 2): what Ai-01 said on the user's previous turn, so an answer
  // to "When should I remind you?" counts as asking. hub: { room, from, text, me } on a hub
  // turn: the message being told, and the user's hub name. memoryOn: false when memory is
  // switched off, so nothing said can be kept.
  // screen (S31): the user's question came with a picture of the front window. Only then may
  // the reply point: point is { x, y } in fractions of that picture, and is left out otherwise.
  // afterShot (S33): a window was shown a turn or two ago. clicked: the app delivered a click
  // the user confirmed, moments ago; main's record, never the model's word.
  function validateReply(obj, { kind, rooms = [], said = '', inCall = false, depth = 0, lastSay = '', hub = null, memoryOn = true, screen = false, afterShot = false, clicked = false } = {}) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, reason: 'the reply is not an object' };
    if (typeof obj.say !== 'string') return { ok: false, reason: 'say is missing or not a string' };
    // A long list of bad actions must not create an unbounded log or echo model text.
    const fixes = new Set();

    let say = obj.say.trim();
    let code = typeof obj.code === 'string' ? unfence(obj.code) : '';
    if (obj.code !== undefined && typeof obj.code !== 'string') fixes.add('defaulted code');
    const fenced = say.match(FENCE);
    if (fenced) {
      if (!code) code = unfence(fenced[1]);
      say = say.replace(FENCE, ' ').replace(/\s+/g, ' ').trim();
      fixes.add('moved code out of speech');
    }
    if (code && !USER_TURNS.includes(kind)) {
      fixes.add('dropped code');
      code = '';
    }
    if (code.length > LIMITS.maxCodeChars) {
      fixes.add('shortened code');
      code = code.slice(0, LIMITS.maxCodeChars);
    }
    // An answer is not code: "168" left in the code box is never spoken. Math, or anything
    // without code's marks when the user didn't ask for code, goes back into say.
    const howTo = Guard.HOW_TO.test(plain(said)) && Guard.looksLikeCommand(code);
    if (code && (Guard.isMath(code) || (!Guard.looksLikeCode(code) && !Guard.CODE_ASKED.test(plain(said)) && !howTo))) {
      say = Guard.answerFromCode(say, code);
      code = '';
      fixes.add('moved answer out of code');
    }
    if (code && !say) say = 'Here it is.';
    if (Guard.wordCount(say) > LIMITS.maxSayWords) {
      fixes.add('shortened speech');
      say = Guard.shortenWords(say, LIMITS.maxSayWords);
    }
    if (say.length > LIMITS.maxSayChars) {
      fixes.add('shortened speech');
      say = shorten(say, LIMITS.maxSayChars);
    }

    // A reminder only when the user asked for one: in their words ("remind me at 5"), or as
    // the answer to Ai-01's own question about one ("in 20 minutes", "yes please").
    const remindAsked = USER_TURNS.includes(kind) && (Guard.askedForReminder(said) || Guard.answeredOffer(said, lastSay));
    const actions = [];
    let reminder = null;
    let post = null;
    const given = Array.isArray(obj.actions) ? obj.actions : [];
    if (given !== obj.actions) fixes.add('defaulted actions');
    for (const a of given) {
      if (actions.length === LIMITS.maxActions) {
        fixes.add('limited actions');
        break;
      }
      if (!a || typeof a !== 'object' || !ACTION_TYPES.includes(a.type)) {
        fixes.add('dropped invalid action');
        continue;
      }
      let action = { type: a.type, x: 0, depth: 0 };
      if (kind === 'hub' && !HUB_ACTIONS.includes(a.type)) {
        fixes.add(`dropped ${a.type} on hub`);
        continue;
      }
      if (a.type === 'move') {
        if (!Number.isFinite(a.x) || !Number.isFinite(a.depth)) {
          fixes.add('dropped invalid move');
          continue;
        }
        action = { type: 'move', x: clamp(a.x, 0, 1), depth: clamp(a.depth, 0, 1) };
        if (action.x !== a.x || action.depth !== a.depth) fixes.add('clamped move');
        if (kind === 'hub' && action.depth !== 0) { // to the front only
          action.depth = 0;
          fixes.add('moved hub walk to the front');
        }
        if (inCall && !USER_TURNS.includes(kind) && kind !== 'hub' && action.depth < depth) {
          fixes.add('dropped move to the front in a call');
          continue;
        }
      } else if (a.type === 'leave' && !USER_TURNS.includes(kind)) {
        fixes.add('dropped unsolicited leave');
        continue;
      } else if (a.type === 'remind') {
        // Only when the user asked: never from a tick, a welcome back or a hub message.
        if (!USER_TURNS.includes(kind)) { fixes.add('dropped unsolicited remind'); continue; }
        if (!remindAsked) { fixes.add('dropped unrequested remind'); continue; }
        if (reminder) { fixes.add('dropped extra remind'); continue; }
        const text = typeof a.text === 'string' ? a.text.replace(/\s+/g, ' ').trim() : '';
        if (!Number.isFinite(a.seconds) || !text) { fixes.add('dropped invalid remind'); continue; }
        const seconds = Math.round(clamp(a.seconds, LIMITS.minRemindSeconds, LIMITS.maxRemindSeconds));
        if (seconds !== a.seconds) fixes.add('clamped remind');
        reminder = { seconds, text: shorten(text, LIMITS.maxRemindChars) };
        if (reminder.text !== text) fixes.add('shortened remind');
        continue;
      } else if (a.type === 'post') {
        // Only when the user asked, and only to a room they watch. A hub message never
        // gets here (dropped above), so a room can't make Ai-01 post anything.
        if (!USER_TURNS.includes(kind)) { fixes.add('dropped unsolicited post'); continue; }
        if (post) { fixes.add('dropped extra post'); continue; }
        const text = typeof a.text === 'string' ? a.text.replace(/\s+/g, ' ').trim() : '';
        if (!text) { fixes.add('dropped invalid post'); continue; }
        const asked = typeof a.room === 'string' ? a.room.trim().replace(/^#/, '').toLowerCase() : '';
        const room = asked ? (rooms || []).find((r) => String(r).toLowerCase() === asked) : '';
        if (room === undefined) { fixes.add('dropped post to an unwatched room'); continue; }
        post = { room, text: shorten(text, LIMITS.maxPostChars) };
        if (post.text !== text) fixes.add('shortened post');
        continue;
      }
      actions.push(action);
    }
    // say only offers one ("I can remind you in 20 minutes if you'd like") and the user didn't
    // ask in their own words: the offer stands, the reminder waits for their answer (#7941).
    if (reminder && !Guard.askedForReminder(said) && Guard.offersReminder(say)) {
      reminder = null;
      fixes.add('dropped remind that say only offers');
    }

    let next = LIMITS.defaultNext;
    if (Number.isFinite(obj.next_check_seconds)) {
      next = clamp(obj.next_check_seconds, LIMITS.minNext, LIMITS.maxNext);
      if (next !== obj.next_check_seconds) fixes.add('clamped next');
    } else {
      fixes.add('defaulted next');
    }

    // Missing or null is no point; a bad one is dropped and the words still show (S31).
    const shot = screen === true && USER_TURNS.includes(kind);
    const point = Point.fromReply(obj, { screen: shot });
    if (!point && obj.point !== undefined && obj.point !== null) fixes.add('dropped point');

    // A missing mood is just neutral (older replies have none); an unknown one is repaired.
    let mood = 'neutral';
    if (MOODS.includes(obj.mood)) mood = obj.mood;
    else if (obj.mood !== undefined) fixes.add('defaulted mood');

    // A note to keep about the user (S17). Missing is just "" (older replies have none).
    // Only something the user said may create one: never a tick, a welcome back or a
    // hub message.
    let remember = '';
    if (typeof obj.remember === 'string') remember = obj.remember.replace(/\s+/g, ' ').trim();
    else if (obj.remember !== undefined) fixes.add('defaulted remember');
    if (remember && !USER_TURNS.includes(kind)) {
      fixes.add('dropped remember');
      remember = '';
    }
    if (remember.length > LIMITS.maxRememberChars) {
      fixes.add('shortened remember');
      remember = shorten(remember, LIMITS.maxRememberChars);
    }

    // In a video call, ticks and welcome-backs are silent: the user's microphone is open.
    if (inCall && (kind === 'tick' || kind === 'back') && say) {
      fixes.add('silent in a call');
      say = '';
    }
    // The message's own first-person words, said with nothing in the sentence to say whose
    // they are, are put in quotation marks with the sender's name, so they aren't heard as
    // Ai-01's (#7968). The fix name doesn't end in "on hub", so brain.js keeps the say.
    if (kind === 'hub' && say && hub) {
      const quoted = Guard.quoteHubWords(say, hub);
      if (quoted !== say) fixes.add('quoted the message in hub report');
      say = quoted;
    }
    // A hub turn only reports: a claim that it posted or set something is false.
    if (kind === 'hub' && claimsOnHub(say, hub)) {
      fixes.add('dropped claim on hub');
      say = '';
    }
    if (claimsOpen(say)) {
      fixes.add('replaced open claim');
      say = OPEN_LINE;
    } else if (kind !== 'hub' && Guard.claimsList(say)) { // S32: the app lists a ticked folder, before the model is asked
      fixes.add('replaced list claim');
      say = Guard.LIST_LINE;
    } else if (kind !== 'hub' && Guard.claimsFront(say)) {
      fixes.add('replaced front claim');
      say = Guard.FRONT_LINE;
    }

    if (remember && Private.askedNotToKeep(said)) {
      fixes.add('dropped remember the user said not to keep');
      remember = '';
    }
    if (remember && said && REQUEST_NOTE.test(plain(remember))) {
      fixes.add('dropped request as remember');
      remember = '';
    }
    if (remember && said && ungrounded(remember, said)) {
      fixes.add('dropped unfounded remember');
      remember = '';
    }

    if (USER_TURNS.includes(kind) && saysGoodbye(said)) {
      if (!actions.some((a) => a.type === 'leave')) {
        if (actions.length === LIMITS.maxActions) actions.pop();
        actions.push({ type: 'leave', x: 0, depth: 0 });
        fixes.add('added leave on goodbye');
      }
      if (!say) say = 'Goodbye!';
    }

    // Private-looking text is held back for the user's yes (main asks). A note the user
    // explicitly asked to remember is theirs to keep.
    const held = {};
    const rememberKind = Private.looksPrivate(remember);
    if (rememberKind && !Private.askedToRemember(said)) held.remember = rememberKind;
    if (reminder && Private.looksPrivate(reminder.text)) held.reminder = Private.looksPrivate(reminder.text);
    if (post && Private.looksPrivate(post.text)) held.post = Private.looksPrivate(post.text);
    for (const part of Object.keys(held)) fixes.add(`held private ${part}`);

    // say may only tell what really happened on this turn (rsi-ai01 round 2).
    if (kind !== 'hub' && say) {
      const before = say;
      let fallback = '';
      // No reminder was set: a promise of one is false. Offer one instead, or, when the user
      // did ask, say it didn't work.
      if (!reminder && Guard.promisesReminder(say)) {
        say = Guard.dropReminderPromises(say);
        fixes.add('dropped reminder promise');
        if (remindAsked) say = `${say} ${Guard.REMIND_FAILED_LINE}`.trim();
        else if (USER_TURNS.includes(kind) && !Guard.declinedReminder(said, lastSay)) say = `${say} ${Guard.REMIND_OFFER_LINE}`.trim();
      }
      // A password, passphrase or balance from the user's words is not read back aloud.
      if (USER_TURNS.includes(kind)) {
        const kinds = ['secret'];
        // A question about their own numbers ("15% of my salary if I earn 3000?") is answered with them.
        if ((Object.values(held).includes('money') || Guard.NAMES_BALANCE.test(plain(said))) && !Guard.ASKS_ABOUT.test(plain(said))) kinds.push('money');
        const cut = Guard.dropSecrets(say, said, kinds);
        if (cut.dropped) {
          say = cut.say;
          fallback = Guard.SECRET_LINE;
          fixes.add('dropped secret from speech');
        }
      }
      // "I'll remember that" only when a note is really kept now. A held one waits for the
      // user's yes, which the overlay asks for.
      const kept = Boolean(remember) && !held.remember && memoryOn;
      if (!kept && Guard.claimsRemember(say)) {
        say = Guard.dropRememberClaims(say);
        fixes.add('dropped remember claim');
        if (remember && held.remember && memoryOn) say = `${say} ${Guard.HELD_LINE}`.trim();
        else fallback = fallback || 'Okay.';
      }
      // A reply can point at the window in the picture, and that is all it can do there (S31).
      // The turns after it too, unless the app did click (S33).
      const turn = { shot, clicked };
      if ((shot || (USER_TURNS.includes(kind) && (afterShot || Guard.asksInput(said)))) && Guard.claimsInput(say, turn)) {
        say = Guard.dropInputClaims(say, turn);
        fixes.add('dropped click claim');
        if (!say) fallback = point && Point.wantsClick(said) ? Guard.MARKED_LINE : Guard.INPUT_LINE;
      }
      if (!say && before && USER_TURNS.includes(kind)) say = fallback || 'Okay.';
    }

    // A hub turn only reports what the message says: never that the user approved, agreed or
    // confirmed something, and never an approval the message didn't give.
    if (kind === 'hub' && say && hub && Guard.inventsApproval(say, hub.text, hub.me)) {
      fixes.add('dropped invented approval on hub');
      say = '';
    }
    // Ai-01 can't check, fix or follow up on anything from a hub turn: "I'll check the backup
    // warnings right away" is taken out, the report stays (#7933). The fix name doesn't end
    // in "on hub", so brain.js keeps what is left.
    if (kind === 'hub' && say) {
      const kept = Guard.dropHubPromises(say, hub && hub.text, hub);
      if (kept !== say) fixes.add('dropped promise in hub report');
      say = kept;
    }
    // The room and the sender: the app knows both, so it adds whichever the model left out.
    if (kind === 'hub' && say && hub) {
      const told = Guard.withHubSource(say, hub.room, hub.from);
      if (told !== say) fixes.add('added hub source');
      say = told;
    }

    return { ok: true, say, actions, next, mood, remember, reminder, post, code, private: held, fixes: [...fixes], ...(point ? { point } : {}) };
  }

  // Raw model text to a validated reply ({ say, actions, next, mood, remember, reminder, post,
  // fixes }), or null when there is nothing usable in it.
  function parseReply(raw, opts) {
    const result = validateReply(extractJson(raw), opts);
    if (!result.ok) return null;
    const { say, actions, next, mood, remember, reminder, post, code, fixes } = result;
    return { say, actions, next, mood, remember, reminder, post, code, private: result.private, fixes, ...(result.point ? { point: result.point } : {}) };
  }

  return { LIMITS, ACTION_TYPES, MOODS, OPEN_LINE, isRepair, extractJson, validateReply, parseReply, claimsOnHub, claimsOpen, ungrounded, saysGoodbye };
});
