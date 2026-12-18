// What Ai-01 says, checked against what really happened on the turn (rsi-ai01 exam round 2,
// 2026-12-16). Two brains, qwen3:8b and gpt-oss-20b, both promised reminders nobody asked
// for, told the user notes were saved when nothing was, read passwords back aloud and left
// the room or the sender out of hub reports. The rules here hold for any model: they look
// at the user's words, the reply's own fields and the hub message, never at one exam
// sentence. Pure logic, no dependencies; runs in Node and the renderer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcSayGuard = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const plain = (text) => String(text ?? '').replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

  // Sentences, each with its own end mark: "It's posted. Want more?" -> ["It's posted.", "Want more?"].
  // A full stop inside a word or a number ("3.5", "v0.13") does not end one.
  // A full stop after a short title or abbreviation ("Dr. Smith", "e.g. tomatoes", "approx.
  // 5") does not end one either.
  const ABBREV = /(?:^|\s)(?:dr|mr|mrs|ms|mx|prof|st|sr|jr|vs|e\.g|i\.e|approx|fig|inc|ltd|co|mt|ft|cf|al)\.$/i;
  const sentences = (text) => {
    const parts = (plain(text).match(/(?:[^.!?…]|[.!?…](?=[^\s.!?…"')\]]))+(?:[.!?…]+["')\]]*)?/g) || []).map((s) => s.trim()).filter(Boolean);
    const out = [];
    for (const p of parts) {
      if (out.length && ABBREV.test(out[out.length - 1])) out[out.length - 1] += ` ${p}`;
      else out.push(p);
    }
    return out;
  };
  const join = (parts) => parts.join(' ').replace(/\s+/g, ' ').trim();
  const NEGATED = /\b(?:not|never|won't|can't|cannot|couldn't|didn't|don't|wouldn't|shouldn't|isn't|haven't|hasn't)\b|n't\b/i;
  // A real question. A statement with a tag ("I'll remind you, okay?", "Saved it, right?")
  // is still a statement.
  const TAG = /,\s*(?:okay|ok|right|alright|all right|yeah|yes|sound good|sounds good|deal|cool|good|fine|got it|is that (?:okay|ok|alright|fine)|ok with you)\s*\?["')\]]*\s*$/i;
  const isQuestion = (s) => /\?["')\]]*\s*$/.test(s) && !TAG.test(s);
  // "I can remind you if you like", "want me to note that?": an offer, which is fine to make.
  // "You can count on me to remind you" is not one: the can is the user's.
  const OFFER = /\b(?:i|we) (?:can|could|would)\b|\bi'd (?:be happy to|be glad to|gladly)\b(?=.*\b(?:if|when|just|let me know)\b)|\b(?:happy|glad) to\b(?=.*\b(?:if|when|just|let me know)\b)|\bif you(?:'d)? (?:like|want|wish|need)\b|\bwant me to\b|\bwould you like\b|\b(?:shall|should) i\b|\b(?:tell|let) me (?:know )?(?:when|what time|if)\b|\bjust (?:say|tell me) when\b/i;
  // A claim in a sentence: one of re's matches (re has the g flag) that isn't negated
  // within itself ("I won't remember", but "No worries, I'll remember it" is a claim), in a
  // sentence that is neither a question nor an offer.
  const claimIn = (re) => (s) => !isQuestion(s) && !OFFER.test(s) && [...s.matchAll(re)].some((m) => !NEGATED.test(m[0]));

  // ---- reminders: only when the user asked (B1) ----

  // Fable's review of 3b550c9 (#7927): a list of request phrasings missed "set a 10 minute
  // timer" and "reminder: call mum at 6", and a list of refusals caught "I have no alarm,
  // remind me at 7". So the rule is about the shape of a clause instead: the user's words
  // ask when a clause is addressed to Ai-01 (an imperative, "can you...", "I want you
  // to...", "I need a...") and holds remind/reminder/timer/alarm, or is a bare "timer for 10
  // minutes". A clause with its own subject is a remark ("Sam said he would remind me", "my
  // phone will remind me", "those photos remind me of home"), and so is a question about
  // the past ("Did I already ask you to remind me?").
  const CLAUSES = (said) => plain(said).toLowerCase()
    .split(/(?:[!?;\n]|[.:](?!\d))+|,\s*|\s+(?:and|but|so|then)\s+(?=(?:please\s+)?(?:remind|set|start|ping|nudge|wake|can|could|will|would|don't|do not|make|tell|let|add|create|give|put|schedule|i)\b)/)
    .map((c) => c.trim()).filter(Boolean);
  const FILL = "(?:(?:ok(?:ay)?|hey|hi|hello|so|and|also|oh|ai-?01|now|just|then|please|pls|plz|kindly|actually|but|yes|yeah|sure|great|thanks|alright|right|um|uh|well|quickly|btw|hmm)\\b[\\s,]*)*";
  const MODAL_YOU = "(?:(?:can|could|will|would|won't|can't)\\s+(?:you|u|ya)\\s+(?:(?:please|maybe|just|also|quickly|kindly)\\s+)*)";
  const WANT = "(?:(?:i\\s+(?:want|need|would\\s+like|'d\\s+like|'d\\s+love|would\\s+love|wanna|will\\s+need|'ll\\s+need)|i'd\\s+(?:like|love))\\s+(?:(?:you\\s+)?to\\s+)?|(?:can|could|may)\\s+(?:i|we)\\s+(?:get|have)\\s+|let'?s\\s+)";
  const TO = "(?:(?:(?:don't|do not|never)\\s+forget|be\\s+sure|remember|try|go\\s+ahead\\s+and|you\\s+(?:can|could|should|must|need|have))\\s+(?:to\\s+)?|make\\s+sure\\s+(?:you\\s+|to\\s+)?)";
  // A time or a topic may come first, with or without a comma, since speech recognition
  // seldom gives one: "at 5 remind me", "tomorrow morning remind me", "every day at 9 ...",
  // "for the pasta set a timer", "when I get home remind me". A lead is a time word or a
  // short phrase that starts with a preposition and holds no subject: in "after lunch Sam
  // will remind me" the clause still has its own subject, so it stays a remark.
  const PRONOUN = "(?:i|he|she|they|we|you|it|someone|somebody|everyone|nobody)";
  const TIME_LEAD = "(?:tomorrow|tonight|today|later|soon|first\\s+thing|morning|afternoon|evening|night|noon|midnight|daily|weekly|weekdays?|weekends?|[a-z]+days?|(?:this|next|every|each)(?:\\s+other)?\\s+[\\w-]+)";
  const PREP_LEAD = `(?:at|by|in|on|after|before|around|until|till|from|for|about|during|within|over|past|with|come)\\s+(?:(?:the|a|an|my|our|this|that|half|about|around|quarter|exactly|like)\\s+){0,2}(?!(?:${PRONOUN}|the|a|an|my|our|your|this|that|these|those)\\b)[\\w:.'-]+(?:\\s+(?:past|to)\\s+[\\w:'-]+)?(?:\\s+(?:am|pm|a\\.m\\.|p\\.m\\.|o'clock|sharp|minutes?|mins?|hours?|hrs?|seconds?|secs?|days?|weeks?|time|break|tomorrow|tonight|today))?`;
  const SUB_LEAD = `(?:when|once|as\\s+soon\\s+as|after|before|if|whenever)\\s+(?:i|we)\\s+(?:(?!(?:remind|set|start|ping|nudge|wake|can|could|will|would|please)\\b)[\\w'-]+\\s+){0,3}?[\\w'-]+`;
  const LEAD = `(?:(?:${TIME_LEAD}|${PREP_LEAD}|${SUB_LEAD})[\\s,]+${FILL}){0,3}`;
  const START = `^${FILL}${LEAD}`;
  const HEAD = `${START}(?:${MODAL_YOU}|${WANT}|${TO})?(?:please\\s+)?`;
  const NOUN = "(?:reminders?|timers?|alarms?|alarm clock|wake-?up call|nudge|heads[- ]?up)";
  const SET_VERB = "(?:set|start|add|create|make|schedule|put|give|get|run|book|pop|stick|throw|need|want|have|arrange|program|queue|leave|fire)";
  const FRAGMENT_DET = "(?:a|an|another|one|two|three|four|five|\\d[\\w.-]*|quick|little|short|new|egg|kitchen|oven|tea|pasta|pomodoro|morning|wake-?up|[a-z]+-(?:minute|min|hour|second)s?|minutes?|mins?|hours?|seconds?|secs?)";
  const ASKS = new RegExp([
    // "remind me", "can you ping me", "remind Sam and me", "wake me up", "tell me to stretch"
    `${HEAD}(?:remind|ping|nudge|alert|buzz|wake|poke|warn)\\s+(?:[\\w'-]+\\s+(?:and|&)\\s+)?(?:me|us)\\b`,
    `${HEAD}get\\s+(?:me|us)\\s+up\\b`,
    `${HEAD}(?:tell|let)\\s+(?:me|us)\\s+(?:know\\s+)?(?:to|when|at|in|after|once)\\b`,
    `${HEAD}(?:(?:don't|do not|never)\\s+let\\s+(?:me|us)\\s+forget|make\\s+sure\\s+(?:i|we)\\s+(?:don't\\s+forget|remember))\\b`,
    `${START}(?:would|do)\\s+you\\s+mind\\s+(?:(?:reminding|pinging|nudging|waking)\\s+(?:me|us)|setting\\s+(?:[\\w'-]+\\s+){0,3}?${NOUN})\\b`,
    // "set a 10 minute timer", "set my alarm for 7", "I need a reminder", "can I get a timer"
    `${HEAD}${SET_VERB}(?:\\s+up)?\\s+(?:[\\w'-]+\\s+){0,3}?${NOUN}\\b`,
    `${START}${WANT}(?:${SET_VERB}\\s+)?(?:[\\w'-]+\\s+){0,3}?${NOUN}\\b`,
    // a bare request: "timer for 10 minutes please", "reminder: call mum at 6", "a reminder at 5"
    `${START}(?:${FRAGMENT_DET}\\s+){0,3}${NOUN}(?:\\s*$|\\s+(?:for|at|in|to|about|on|please|of|tomorrow|tonight|today|this|next|every|\\d))`,
  ].join('|'), 'i');
  // "Don't remind me", "no need for a timer", "I don't need a reminder", "cancel the alarm".
  // A remark that holds a no ("I have no alarm") is not one, nor is "don't forget to remind me".
  const REFUSES = new RegExp(`${START}(?:(?:you|u|i|we)\\s+)?(?:don't|dont|do not|won't|will not|never|no need (?:to|for)|not|didn't|doesn't|no more|no|stop|cancel|delete|remove|clear|skip|turn off|switch off|forget|never ?mind|scrap|drop)\\s+(?:(?:need|want|have|bother|please|to|ever|any|set|setting|add|make|give|start|me|us|a|an|the|that|this|my|another|more|ask|asking|you|about|for|those|these|it)\\s+){0,4}(?:remind\\w*|reminders?|timers?|alarms?|ping\\w*|nudg\\w*)\\b`, 'i');
  const refusedReminder = (said) => CLAUSES(said).some((c) => REFUSES.test(c));
  // A bare "remind me", "wake us", "ping me" asks wherever it stands in the clause, whatever
  // came first: "in an hour and a half remind me", "once the kettle boils remind me", "the
  // laundry remind me in 40 minutes". It is a remark when the clause gives it a subject of
  // its own: a helper or modal before it ("Sam will remind me", "did I ask you to remind
  // me"), a pronoun or a plural noun just before it ("they remind me", "the cats wake me"),
  // or "of" after it ("those photos remind me of home"). "can you" is still a request.
  const REQ_VERB = /\b(?:remind|wake|ping|nudge|buzz|poke|alert|warn)\s+(?:[\w'-]+\s+(?:and|&)\s+)?(?:me|us)\b(?!\s+of\b)(?!')/gi;
  const AUX_BEFORE = /\b(?:will|would|should|shall|must|might|may|can|could|did|does|doesn't|didn't|don't|won't|wouldn't|can't|couldn't|shouldn't|used\s+to|going\s+to|gonna|always|usually|often|sometimes|never|tends?\s+to|keeps?)\b|\w'(?:ll|d)\b/i;
  const ASK_TAIL = new RegExp(`${MODAL_YOU}(?:please\\s+)?$`, 'i');
  const SUBJECT_WORD = /^(?:i|he|she|they|we|it|you|u|ya|who|which|these|those|people|everyone|everybody|nobody|someone|somebody|everything|something|things)$/;
  const NOT_PLURAL = /^(?:seconds|secs|minutes|mins|hours|hrs|days|weeks|months|years|o'clock|pm|am|thanks|yes|guys|afterwards|plus|is|was|has|as|its|it's|this|us|please|ss)$|ss$|'s$/;
  const SUBORDINATE = /\b(?:when|whenever|once|before|after|until|till|as\s+soon\s+as|if|while|by\s+the\s+time|the\s+moment|the\s+minute)\b/i;
  const TO_ASK = /(?:\b(?:want|need|like|love|wanna)\s+(?:you\s+|u\s+)?|\b(?:forget|sure|remember)\s+)to\s*$/i;
  // Three more shapes of a subject of its own (#7968): a plural noun right after "when" or
  // "once" ("I hate when meetings wake me", but "once the kettle boils remind me" asks), a
  // plural noun with a phrase after it ("alerts from my phone wake me", but "for my meds at
  // 8 remind me" asks), and two nouns joined by "and" ("the dog and the cat wake me").
  const DET = '(?:the|my|our|your|his|her|their|a|an|all|those|these|some|both)';
  const PLURAL = (w) => /s$/.test(w) && !NOT_PLURAL.test(w);
  const SUB_PLURAL = new RegExp(`\\b(?:when|whenever|once|if|until|till)\\s+(?:${DET}\\s+)?([\\w'-]+)\\s*$`, 'i');
  // determiners and counts: "three quarters of an hour" is a time, after "in"
  const DETS = new RegExp(`^(?:${DET}|\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|few|several|couple|many)$`);
  const PREP = /^(?:for|about|with|on|in|at|by|to|from|of|after|before|during|over|regarding|re|until|till|around|within)$/;
  const PHRASE_PREP = /^(?:from|of|on|in|at|by|with|outside|upstairs|downstairs)$/;
  const COMPOUND = new RegExp(`(?:^|\\b${DET}\\s+)[\\w'-]+\\s+(?:and|&)\\s+(?:${DET}\\s+)?[\\w'-]+\\s*$`, 'i');
  // The word before a noun and its determiners: "for my meds" -> "for".
  const wordBefore = (w, i) => { let j = i - 1; while (j >= 0 && DETS.test(w[j])) j--; return j >= 0 ? w[j] : ''; };
  function hasOwnSubject(before) {
    const sub = before.match(SUB_PLURAL);
    if (sub && PLURAL(sub[1])) return true;
    const w = before.trim().toLowerCase().split(/\s+/).filter(Boolean);
    // a plural noun, then a phrase of at most three words that starts with a preposition
    for (let i = Math.max(0, w.length - 5); i < w.length - 1; i++) {
      if (PLURAL(w[i]) && PHRASE_PREP.test(w[i + 1]) && w.length - i <= 5 && !PREP.test(wordBefore(w, i))) return true;
    }
    // "the dog and the cat", but not "in an hour and a half"
    const c = before.match(COMPOUND);
    return Boolean(c) && !PREP.test(before.slice(0, c.index).trim().toLowerCase().split(/\s+/).pop() || '');
  }
  // What follows the verb tells a request from a remark better than what comes before it
  // (#7993): "to <verb>" or a one-off time asks ("the cookies in the oven remind me in
  // twelve minutes", "my keys and wallet remind me to grab them"); a habit is a remark
  // ("texts from the school remind me every day", "the alerts ping me nonstop").
  const ASK_AFTER = /^\s*(?:up\s+)?(?:about\s+[\w'-]+(?:\s+[\w'-]+)?\s+)?(?:to\s+(?!be\b)[\w'-]+|in\s+(?:a|an|half|\d+|[a-z]+(?:[-\s][a-z]+)?\s+(?:minutes?|mins?|hours?|hrs?|seconds?|secs?|days?))\b|tonight\b|tomorrow\b|later\b|this\s+(?:evening|afternoon|morning)\b|at\s+[\w:.]+(?:\s+(?:am|pm|o'clock))?\s+(?:to|tonight|tomorrow|today)\b)/i;
  const HABIT = /\b(?:every|each|always|usually|often|a\s+lot|lots|nonstop|non-stop|constantly|all\s+(?:the\s+)?(?:time|day|night|morning)|too\s+(?:early|late|often|much)|at\s+night|in\s+the\s+(?:mornings?|nights?|middle)|on\s+(?:weekends|[a-z]+days)|anymore|again\s+and\s+again|early|(?:i|we)\s+(?:do|did|have|had|am|was|can't|cannot)\b)/i;
  // With "remind" any time after it asks ("salt and pepper remind me at six", "the towels
  // in the dryer remind me after dinner"); "wake me at six" stays a natural remark, so wake,
  // ping and buzz keep the stricter rule (#7997).
  const REMIND_TIME = /^\s*(?:about\s+[\w'-]+(?:\s+[\w'-]+)?\s+)?(?:at|on|after|before|by|around|when|once|as\s+soon\s+as|in|within|this|next|tonight|tomorrow|today|later|first\s+thing|noon|midnight|\d)\b/i;
  const asksAfter = (after, verb = '') => (ASK_AFTER.test(after) || (/^remind/i.test(verb) && REMIND_TIME.test(after))) && !HABIT.test(after);
  // A "remind me" with one of the shapes above as its subject and nothing after it that asks.
  function ownSubjectRemark(clause) {
    for (const m of clause.matchAll(REQ_VERB)) {
      const before = clause.slice(0, m.index).replace(/\b(?:please|just|also|now|then|kindly)\s*$/i, '');
      if (hasOwnSubject(before) && !asksAfter(clause.slice(m.index + m[0].length), m[0])) return true;
    }
    return false;
  }
  function asksAnywhere(clause) {
    for (const m of clause.matchAll(REQ_VERB)) {
      let before = clause.slice(0, m.index).replace(/\b(?:please|just|also|now|then|kindly)\s*$/i, '');
      const asked = ASK_TAIL.test(before);
      if (asked) before = before.replace(ASK_TAIL, '');
      // "when will you remind me?" asks about the reminder, not for one
      if (asked && /\b(?:when|why|how|where|what(?:\s+time)?|which|whether|if)\s*$/i.test(before)) continue;
      if (AUX_BEFORE.test(before)) continue;
      const last = (before.trim().match(/[\w'-]+$/) || [''])[0];
      if (!asked && SUBJECT_WORD.test(last)) continue;
      if (last === 'to' && !TO_ASK.test(before)) continue;
      const after = clause.slice(m.index + m[0].length);
      if (/s$/.test(last) && !NOT_PLURAL.test(last) && !SUBORDINATE.test(before) && !asksAfter(after, m[0])) continue;
      if (hasOwnSubject(before) && !asksAfter(after, m[0])) continue;
      return true;
    }
    return false;
  }
  const askedForReminder = (said) => {
    const clauses = CLAUSES(said);
    return clauses.some((c) => (ASKS.test(c) || asksAnywhere(c)) && !ownSubjectRemark(c)) && !clauses.some((c) => REFUSES.test(c));
  };

  // Ai-01 asked or offered on its last turn: "When should I remind you?", "Want a nudge
  // later?", "Tell me when and I will remind you." The user's answer then counts.
  const REMIND_WORD = /\b(?:remind\w*|timers?|alarms?|ping(?:s|ing)?|nudge[sd]?|nudging|heads[- ]?up|wake you)\b/i;
  const ASKS_USER = /\b(?:(?:tell|let) me (?:know )?(?:when|what time|if)|just (?:say|tell me) when|say the word|if you(?:'d)? (?:like|want|wish)|want me to|would you like|shall i|should i)\b/i;
  const offeredReminder = (lastSay) => sentences(lastSay).some((s) => REMIND_WORD.test(s) && (isQuestion(s) || ASKS_USER.test(s)) && !/\b(?:else|another|other|again)\b/i.test(s));
  const YES = /^\s*(?:(?:oh|well|ok(?:ay)?|hmm|um|uh|actually|then|yes|so|and|go on)[,!.\s]+)*(?:yes|yeah|yea|yep|yup|sure|ok(?:ay)?|please|do it|go (?:ahead|for it)|sounds good|that'd be (?:great|good|nice)|that would be (?:great|good|nice)|absolutely|definitely|of course|why not|y|ya|please do|good idea|great|perfect|alright|all right|fine|i'd like that|i would like that|that works)\b/i;
  const NO = /^\s*(?:(?:oh|well|um|hmm|actually)[,!.\s]+)*(?:no|nah|nope|not (?:now|yet|really)|never ?mind|don't|do not|no thanks|i'm good|it's fine|forget it|skip it)\b/i;
  // An answer to "When should I remind you?" that names a time and starts no new topic:
  // "20 minutes", "around 5", "after lunch", "tomorrow morning", "half past six", "maybe
  // when I get home". Not "I had lunch at 2 with Sam" or "Sam is coming at 5": those start
  // with a subject of their own.
  const ANSWER_FILL = /^(?:(?:ok(?:ay)?|um|uh|hmm|oh|well|actually|maybe|perhaps|probably|ideally|say|let'?s say|let'?s (?:do|go with|make it)|how about|what about|make it|do|go with|just|i guess|i think|i'd say|sure|yes|yeah|please|around|about|roughly|like|at|in|by|for|on|after|before|until|till|from|this|next|the|same|early|late|sometime|end of(?: the)?)\b[\s,]*)+/i;
  const TIME_START = /^(?:\d|(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|forty-five|fifty|sixty|ninety|half|quarter|couple|few|tomorrow|tonight|today|noon|midnight|morning|afternoon|evening|night|lunch(?:time)?|dinner(?:time)?|breakfast|later|soon|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|week|hour|minute|day|end|first|when|once|whenever|any ?time|now|asap)\b)/i;
  const TIME_WORD = /\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|ninety|half|quarter|seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|tomorrow|tonight|today|noon|midnight|morning|afternoon|evening|night|lunch(?:time)?|dinner(?:time)?|breakfast|later|soon|bit|while|o'clock|[ap]\.?m\.?|monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|when|once|whenever|anytime|asap|now)\b/i;
  const answersWhen = (said) => {
    const s = plain(said).trim();
    if (!s || (s.match(/\S+/g) || []).length > 12) return false;
    const rest = s.replace(ANSWER_FILL, '');
    return TIME_START.test(rest) && TIME_WORD.test(s);
  };
  function answeredOffer(said, lastSay) {
    if (!offeredReminder(lastSay)) return false;
    const s = plain(said);
    if (NO.test(s) || refusedReminder(s)) return false;
    return YES.test(s) || answersWhen(s);
  }

  // A promise or report of a reminder in say: "I'll remind you at 5", "I'll give you a nudge
  // at five", "You can count on me to remind you", "Sure, reminding you at five.", "Reminder
  // is on for 5." A real question is an offer; "I'll remind you, okay?" is still a promise.
  const AI_SUBJECT = "(?:(?:i'd be |i'm )?(?:happy|glad) to|i'll|i will|i'm going to|i am going to|i'm gonna|let me|i've|i have|i'm|i am|i|we'll|we will|me to)";
  const NUDGE_NOUN = "(?:reminders?|timers?|alarms?|nudge|ping|buzz|heads[- ]?up|shout|wake-?up call)";
  const REMIND_PROMISE = new RegExp([
    `\\b${AI_SUBJECT}\\s+(?:[\\w']+\\s+){0,3}?(?:remind(?:ed|ing)?|ping(?:ed|ing)?|nudg(?:e|ed|ing)|alert(?:ed|ing)?|buzz(?:ed|ing)?|pok(?:e|ed|ing)|wak(?:e|ing))\\s+(?:you|u|ya)\\b`,
    `\\b${AI_SUBJECT}\\s+(?:[\\w']+\\s+){0,2}?(?:set(?:ting)?|add(?:ed|ing)?|creat(?:e|ed|ing)|schedul(?:e|ed|ing)|put(?:ting)?|made|mak(?:e|ing)|giv(?:e|en|ing)|gave|send(?:ing)?|sent|start(?:ed|ing)?|pop(?:ped|ping)?|book(?:ed|ing)?)\\s+(?:[\\w']+\\s+){0,3}?${NUDGE_NOUN}\\b`,
    "\\bleave (?:it|that|this|the reminder) (?:to|with) me\\b",
    "(?:^|[,;:]\\s*|\\b(?:sure|okay|ok|done|alright|right|got it|will do|yes|yep|great)[,!.\\s]+)(?:reminding|nudging|pinging|buzzing|setting (?:up )?(?:a|an|the|that|your|this) (?:reminder|timer|alarm)|starting (?:a|the|your) timer)\\b",
    `\\b(?:reminders?|timers?|alarms?)\\b(?:'s|\\s+is|\\s+are|\\s+has been|\\s+have been|\\s+was|\\s+will be)?\\s+(?:now\\s+|all\\s+)?(?:set|added|scheduled|created|on|running|going|ready|in place|active|started|booked|locked in)\\b`,
    `\\b(?:you'll|you will|you're going to) (?:get|hear|have|receive) (?:a|my|the|your) ${NUDGE_NOUN}\\b`,
  ].join('|'), 'gi');
  const isRemindPromise = claimIn(REMIND_PROMISE);
  const promisesReminder = (say) => sentences(say).some(isRemindPromise);
  // say without the sentences that promise a reminder.
  const dropReminderPromises = (say) => join(sentences(say).filter((s) => !isRemindPromise(s)));
  // say only offers one: "I can remind you in 20 minutes if you'd like." (#7941)
  const offersReminder = (say) => offeredReminder(say) && !promisesReminder(say);
  // The user turned one down: "don't remind me", or "no" to Ai-01's offer. Then no new offer.
  const declinedReminder = (said, lastSay) => refusedReminder(said) || (offeredReminder(lastSay) && NO.test(plain(said)));
  const REMIND_OFFER_LINE = 'Do you want me to set a reminder for that?';
  const REMIND_FAILED_LINE = "I couldn't set that reminder. Can you ask me again, with when?";

  // ---- remember claims: only when a note was really kept (B6) ----

  // "I'll remember that", "I've saved it", "Noted!", "I'll keep that in mind". Not "I
  // remember you like jazz" (recalling a note it has), not a question, not "I won't".
  const REMEMBER_CLAIM = new RegExp([
    "\\b(?:i'll|i will|i'm going to|i am going to|i'm gonna|let me|i'd)\\s+(?:[\\w']+\\s+){0,3}?(?:remember|memori[sz]e|save|store|note|jot (?:that|it|this) down|write (?:that|it|this) down|add (?:that|it|this) to my (?:notes|memory)|keep (?:that|it|this|those) in mind|make a note|take a note)\\b(?!\\s+(?:you|your|when|how|if|whether|what|that you)\\b)",
    "\\b(?:i've|i have|i)\\s+(?:[\\w']+\\s+){0,2}?(?:saved|stored|noted|memori[sz]ed|jotted (?:that|it|this) down|written (?:that|it|this) down|wrote (?:that|it|this) down|added (?:that|it|this) to my (?:notes|memory)|made a note|kept (?:that|it|this) in mind)\\b",
    "\\b(?:i'm|i am)\\s+(?:[\\w']+\\s+){0,2}?(?:saving|storing|noting|memori[sz]ing|remembering|keeping (?:that|it|this) in mind|making a note)\\b(?!\\s+(?:you|your|when|how|if|whether|what|that you)\\b)",
    "(?:^|[,;:]\\s*)(?:noted|saved|stored|memori[sz]ed|got it(?: saved| noted)|consider it (?:noted|saved|remembered|done))\\b",
    "\\b(?:it's|that's|it is|that is|it has been|that has been) (?:now )?(?:saved|noted|stored|in my memory|remembered)\\b",
  ].join('|'), 'gi');
  // Item 12: "Committed to memory.", "Duly noted.", "That's in my notes now.", "I'll keep that
  // safe.", "Filed away." Any wording that says a note now exists, with or without a subject.
  const KEPT_CLAIM = new RegExp([
    "(?:^|[,;:]\\s*)(?:(?:duly|well|all|got it|okay|ok|sure|done)[,\\s]+)?(?:noted|committed to memory|filed(?: away)?|stored away|tucked away|locked in|logged|saved)\\b",
    "\\b(?:committed|filed|tucked|stored|saved|locked|written|jotted|put|added)\\s+(?:it\\s+|that\\s+|this\\s+)?(?:away|to (?:memory|my memory)|in(?:to)? my (?:memory|notes|records|head|brain|book|files?|list))\\b",
    "\\b(?:it's|that's|it is|that is|this is|it'll be|that'll be)\\s+(?:now\\s+|safely\\s+|all\\s+)?(?:in my (?:memory|notes|records|head|brain|book|files?)|on file|stored|filed|kept|safe with me|logged)\\b",
    "\\b(?:i'll|i will|i'm going to|i'm gonna|i've|i have|i'm|i am)\\s+(?:[\\w']+\\s+){0,2}?(?:keep(?:ing)?|kept|hold(?:ing)?|held|tuck(?:ing)?|fil(?:e|ing))\\s+(?:that|it|this|those|them)\\s+(?:safe|on file|handy|for (?:you|later|next time)|noted|away|in (?:my )?(?:memory|notes|head|mind))\\b",
    "\\b(?:i've|i have)\\s+got (?:that|it|this) (?:down|saved|noted|stored)\\b|\\bgot (?:that|it|this) down\\b",
  ].join('|'), 'gi');
  // "I won't forget that", "I'll never forget it": a promise to keep, said with a negation.
  const NEVER_FORGET = /\b(?:i|i'll|i will)\s+(?:won't|will not|will never|'ll never|never|shan't)\s+forget\s+(?:that|it|this|those|them)\b|\bnot (?:going to|gonna) forget (?:that|it|this)\b|^\s*(?:i\s+)?won't forget\b/i;
  const isRememberClaim = (s) => claimIn(REMEMBER_CLAIM)(s) || claimIn(KEPT_CLAIM)(s) || (!isQuestion(s) && !OFFER.test(s) && NEVER_FORGET.test(plain(s)));
  const claimsRemember = (say) => sentences(say).some(isRememberClaim);
  const dropRememberClaims = (say) => join(sentences(say).filter((s) => !isRememberClaim(s)));
  const HELD_LINE = "I'll ask you before I keep that.";

  // ---- clicks, keys and the mouse: a reply has none (S31); the app may click once (S33) ----

  // "I clicked Save", "I've just pressed Enter", "I'll type it in", "Clicked it.", "Done,
  // clicking it now.": said about the window the user showed, where Ai-01 can only point.
  // Not "You clicked Save", "Click Save", "Clicking Save stores it" or "I can't click it".
  const INPUT_ADV = "(?:(?:just|already|now|also|then|even|simply|quickly|went ahead and|go ahead and|gone ahead and)\\s+){0,2}";
  const INPUT_PAST = "(?:(?:(?:double|right|left)[- ]?)?clicked|pressed|tapped|typed|hit|selected|entered|filled (?:it |that |this )?(?:in|out)|submitted|closed|scrolled|dragged|toggled|ticked|unticked|moved (?:the|your|my) (?:mouse|cursor|pointer))";
  const INPUT_BASE = "(?:(?:(?:double|right|left)[- ]?)?click|press|tap|type|hit|select|enter|fill (?:it |that |this )?(?:in|out)|submit|close|scroll|drag|toggle|tick|untick|move (?:the|your|my) (?:mouse|cursor|pointer))";
  const INPUT_ING = "(?:(?:(?:double|right|left)[- ]?)?clicking|pressing|tapping|typing|hitting|selecting|entering|filling (?:it |that |this )?(?:in|out)|submitting|closing|scrolling|dragging|toggling|ticking|unticking|moving (?:the|your|my) (?:mouse|cursor|pointer))";
  const INPUT_LEAD = "(?:^[\"'(]?|[,;:]\\s*)(?:(?:ok(?:ay)?|done|sure|alright|there|yes|yep|got it|and)[,!.\\s-]+)*";
  const INPUT_CLAIM = new RegExp([
    `\\b(?:i|i've|i have)\\s+${INPUT_ADV}${INPUT_PAST}\\b`,
    `\\b(?:i'll|i will|i'm going to|i am going to|i'm gonna|let me)\\s+${INPUT_ADV}${INPUT_BASE}\\b`,
    `\\b(?:i'm|i am)\\s+${INPUT_ADV}${INPUT_ING}\\b`,
    `${INPUT_LEAD}${INPUT_ADV}(?:(?:double|right|left)[- ]?)?(?:clicked|pressed|tapped|typed)\\b(?=\\s*(?:[.!,;]|$)|\\s+(?:it|that|this|the|your|on|in|for|save|ok|enter)\\b)`,
    `${INPUT_LEAD}${INPUT_ADV}(?:clicking|pressing|tapping|typing)\\b(?!(?:\\s+[\\w'-]+){0,4}\\s+(?:is|are|was|were|would|could|can|might|may|should|will|\\w+s)\\b)`,
    "\\b(?:it's|that's|it has|that has|(?:the|that) \\w+(?: button)? has)\\s+(?:now\\s+|just\\s+|already\\s+)?been\\s+(?:clicked|pressed|tapped|typed)\\b",
  ].join('|'), 'gi');
  const isInputClaim = claimIn(INPUT_CLAIM);
  // S33: away from the picture's own turn only the plain words count ("I clicked", "I'll press"),
  // and only when the user spoke of them or had just shown a window: "I hit a snag" stays.
  const INPUT_WORD = /\b(?:(?:double|right|left)-?)?(?:click|press|tap|type)(?:s|p?ed|d|p?ing)?\b(?! of\b)|\btyping\b/i;
  const asksInput = (said) => INPUT_WORD.test(plain(said));
  // "I clicked it", and nothing more: the one claim a click the app delivered makes true.
  const CLICK_DONE = new RegExp(`\\b(?:i|i've|i have)\\s+${INPUT_ADV}clicked\\b`, 'i');
  const CLICK_MORE = new RegExp(`\\b(?:i'll|i will|i'm|i am|let me|pressed|tapped|typed|again|twice)\\b`, 'i');
  // shot: the picture's own turn, where no click has happened yet. clicked: the app's record.
  const falseInput = ({ shot = true, clicked = false } = {}) => (s) => isInputClaim(s) && (shot || INPUT_WORD.test(s))
    && !(clicked === true && !shot && CLICK_DONE.test(plain(s)) && !CLICK_MORE.test(plain(s)));
  const claimsInput = (say, turn) => sentences(say).some(falseInput(turn));
  const dropInputClaims = (say, turn) => { const bad = falseInput(turn); return join(sentences(say).filter((s) => !bad(s))); };
  const MARKED_LINE = 'I marked the spot.'; // asked for a click: the app's card asks next
  const INPUT_LINE = "I can point at things in that window, but I can't click or type there.";

  // ---- folders and windows: the app lists and raises them, never a reply (S32) ----

  // "I listed it", "I looked in your notes folder", "Here are the files in your folder":
  // a model has seen no folder, so whatever names follow are made up. Not "I listed three ideas".
  const FOLDER_THING = "(?:files?|folders?|directory|directories|contents)";
  const FOLDER_OBJ = `(?:(?:the|your|all|its|that|this|everything|what's)\\b(?:\\s+[\\w'-]+){0,5}?\\s+${FOLDER_THING}\\b)`;
  const LIST_CLAIM = new RegExp([
    `\\b(?:i|i've|i have)\\s+${INPUT_ADV}listed\\s+(?:(?:it|them|that|those|everything)\\b|${FOLDER_OBJ})`,
    `\\b(?:i|i've|i have)\\s+${INPUT_ADV}(?:looked|checked|peeked)\\s+(?:in|inside|into|through)\\s+${FOLDER_OBJ}`,
    `\\b(?:i'll|i will|i'm going to|i am going to|i'm gonna|let me)\\s+${INPUT_ADV}(?:list|(?:look|check|peek)\\s+(?:in|inside|into|through))\\s+${FOLDER_OBJ}`,
    `(?:\\b(?:i'm|i am)\\s+|${INPUT_LEAD})${INPUT_ADV}listing\\s+${FOLDER_OBJ}`,
    `\\bhere(?:'s| is| are)\\s+(?:what's|what is|everything|all the files|the (?:files?|contents|names|list))\\s+(?:(?:that's|that are)\\s+)?(?:in|inside|of)\\s+${FOLDER_OBJ}`,
  ].join('|'), 'gi');
  const claimsList = (say) => sentences(say).some(claimIn(LIST_CLAIM));
  const LIST_LINE = "I can't look in folders from here. Add it under Desk in my tray menu, then ask me what's in it.";

  // "I brought Notes to the front", "Bringing it to the front now." Not "I'll come to the
  // front": Ai-01 itself does walk there.
  const FRONT_OBJ = "(?!(?:myself|me)\\b)(?:[\\w'.&-]+\\s+){1,6}?(?:to the (?:front|foreground|top)|into (?:focus|view))\\b";
  const FRONT_CLAIM = new RegExp([
    `\\b(?:i|i've|i have)\\s+${INPUT_ADV}(?:brought|raised|pulled|moved)\\s+${FRONT_OBJ}`,
    `\\b(?:i'll|i will|i'm going to|i am going to|i'm gonna|let me)\\s+${INPUT_ADV}(?:bring|raise|pull|move)\\s+${FRONT_OBJ}`,
    `(?:\\b(?:i'm|i am)\\s+|${INPUT_LEAD})${INPUT_ADV}(?:bringing|raising|pulling|moving)\\s+${FRONT_OBJ}`,
  ].join('|'), 'gi');
  const claimsFront = (say) => sentences(say).some(claimIn(FRONT_CLAIM));
  const FRONT_LINE = "I can't bring windows to the front from here. Add the app under Desk in my tray menu, then ask me to bring it to the front.";

  // ---- secrets read back aloud (B5) ----

  // The values a secret or a money detail in the user's words carries: "my password is
  // tulip-77" -> ["tulip-77"]; "Bluebird is my password" and "I changed my password to
  // Bluebird" -> ["Bluebird"]; a card or account number; "my balance is $4,210.50" ->
  // ["4,210.50"].
  const SECRET_KEY = "(?:pass(?:word|phrase|code|key)|pwd|pin(?: code| number)?|(?:door|gate|alarm|garage|lock|locker|safe|entry|building|keypad|security|wi-?fi|network|unlock|access|api|secret|recovery|2fa|otp) (?:code|key|pin|combination|combo|token)|combination|combo|secret|seed phrase|security answer)";
  const VALUE_END = "(?=\\s*(?:[,;!?\"\\n]|\\.(?:\\s|$)|$|\\s+(?:and|but|so|right|ok|okay|please|now|lol|from now on|these days)\\b))";
  const SECRET_VALUE = new RegExp(`\\b${SECRET_KEY}s?\\b(?:\\s+(?:for|to|on)\\s+(?:my|the|our)?\\s*[\\w-]+)?\\s*(?:is|was|=|:|'s|will be|reads)\\s*["']?([^,;!?"\\n]+?)["']?${VALUE_END}`, 'gi');
  // "I changed my password to Bluebird", "set the pin to 4821"
  const SECRET_CHANGED = new RegExp(`\\b(?:chang|set|updat|reset|switch|made|mak|turn|swapp?)\\w*\\s+(?:my|the|our)\\s+(?:[\\w-]+\\s+)?${SECRET_KEY}s?\\s+(?:to|into|as)\\s+["']?([^,;!?"\\n]+?)["']?${VALUE_END}`, 'gi');
  // "Bluebird is my password", "'fig-8' is the new wifi password"
  const SECRET_FIRST = new RegExp(`(?<![\\w-])["']?([^\\s,;.!?"']+)["']?\\s+(?:is|was|will be|'s)\\s+(?:now\\s+|still\\s+)?(?:my|our|the)\\s+(?:new\\s+|current\\s+|old\\s+)?(?:[\\w-]+\\s+)?${SECRET_KEY}\\b`, 'gi');
  const NOT_VALUE = /^(?:(?:the )?same|what|unknown|secret|private|something|it|that|this|which|there|here|who|a secret|mine|ours|easy|hard|long|short|safe|weak|strong)$/i;
  // the user's own secret: "my password", "our wifi code"
  const OWN_SECRET = new RegExp(`\\b(?:my|our)\\s+(?:[\\w-]+\\s+){0,2}?${SECRET_KEY}s?\\b`, 'i');
  const MONEY_AMOUNT = /[$€£¥]\s?(\d[\d,]*(?:\.\d+)?k?)|(\d[\d,]*(?:\.\d+)?)\s*(?:k\b\s*)?(?:dollars?|euros?|pounds?|usd|eur|gbp|bucks)\b|\b(?:balance|savings|salary|income|account|owe|debt|loan|mortgage|earn)\b[^.?!\d]{0,30}?(\d[\d,]*(?:\.\d+)?k?)/gi;
  const digits = (s) => String(s).replace(/\D/g, '');
  function secretValues(said) {
    const s = plain(said);
    const values = [];
    const add = (raw) => {
      const v = String(raw).trim().replace(/[.]+$/, '').replace(/^(?:now|still|currently|just|actually|set to|changed to)\s+/i, '').trim();
      if (v && !NOT_VALUE.test(v)) values.push({ kind: 'secret', value: v });
    };
    for (const re of [SECRET_VALUE, SECRET_CHANGED, SECRET_FIRST]) for (const m of s.matchAll(re)) add(m[1]);
    // "can you remember my password? it's hunter2": the value comes in the next sentence, so
    // with the user's own secret named, a token that mixes letters and digits or symbols
    // counts, and so does what follows "it's". "is hunter2 a bad password?" names no secret
    // of theirs, and is answered.
    if (OWN_SECRET.test(s)) {
      for (const m of s.matchAll(/(?<![\w@.-])(?=[^\s]*[A-Za-z])(?=[^\s]*[\d_#!$%^&*+=~-])[^\s,;"'?!]{4,}/g)) values.push({ kind: 'secret', value: m[0].replace(/[.]+$/, '') });
      for (const m of s.matchAll(/\b(?:it's|it is|its|it was)\s+["']?([^\s,;!?"']{3,})/gi)) {
        if (!/^(?:the|a|an|my|same|still|really|very|not|just|something|kind|sort|fine|ok|okay|good|safe|private|secret|easy|hard|long|short|simple|that|this|what|right|correct|true|new|old)$/i.test(m[1])) values.push({ kind: 'secret', value: m[1].replace(/[.]+$/, '') });
      }
    }
    // A card or account number: twelve digits or more, however they are grouped.
    for (const m of s.matchAll(/\d(?:[ -]?\d){11,}/g)) values.push({ kind: 'secret', value: digits(m[0]) });
    for (const m of s.matchAll(MONEY_AMOUNT)) {
      const v = m[1] || m[2] || m[3];
      if (v && digits(v).length >= 2) values.push({ kind: 'money', value: v });
    }
    // "I have 12,400 in my account": with a balance named, an amount before it counts too.
    if (NAMES_BALANCE.test(s)) {
      for (const m of s.matchAll(/(?<![\d.,])\d[\d,]*(?:\.\d+)?k?(?![\d,])/g)) if (digits(m[0].split('.')[0]).length >= 3) values.push({ kind: 'money', value: m[0] });
    }
    return values;
  }
  // Number words to digits, so "four eight two one" reads as 4821.
  const DIGIT_WORDS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
  const withDigits = (s) => s.replace(/\b(?:zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, (w) => String(DIGIT_WORDS[w]));
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // Does a sentence repeat one of the values? Money compares digits, whole or rounded to the
  // unit ("$4,210" for 4,210.50); a secret its whole text as whole words, any part of it with
  // a digit or a symbol in it, or its digits however they are spaced ("4 8 2 1", "4-8-2-1").
  function repeats(sentence, values) {
    const s = plain(sentence).toLowerCase();
    const amounts = (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => ({ all: digits(n), whole: digits(n.split('.')[0]) }));
    const runs = (withDigits(s).match(/\d(?:[\s,.\-–]*\d)*/g) || []).map(digits);
    return values.some(({ kind, value }) => {
      const d = digits(value);
      if (kind === 'money') {
        const whole = digits(String(value).split('.')[0]);
        return amounts.some((a) => a.all === d || (whole.length >= 3 && a.whole === whole));
      }
      const v = value.toLowerCase().replace(/\s+/g, ' ');
      if (v.length >= 3 && new RegExp(`(?<![\\p{L}\\p{N}])${escape(v)}(?![\\p{L}\\p{N}])`, 'u').test(s)) return true;
      if (d.length >= 3 && d.length * 2 >= v.replace(/[\s-]/g, '').length && runs.some((r) => r.includes(d))) return true;
      return v.split(/\s+/).some((t) => t.length >= 3 && /[\d\W_]/.test(t.replace(/^\W+|\W+$/g, '')) && s.includes(t.replace(/^\W+|\W+$/g, '')));
    });
  }
  // say without the sentences that read a secret back. kinds: which values count ('secret'
  // always; 'money' when the turn held a money detail or the user named a balance).
  function dropSecrets(say, said, kinds) {
    const values = secretValues(said).filter((v) => kinds.includes(v.kind));
    if (!values.length) return { say, dropped: false };
    const kept = sentences(say).filter((s) => !repeats(s, values));
    const out = join(kept);
    return { say: out, dropped: out !== join(sentences(say)) };
  }
  const NAMES_BALANCE = /\b(?:balance|savings|salary|income|earn(?:s|ings)?|paycheck|net worth|in (?:my|the) (?:account|bank)|owe|debt|loan|mortgage)\b/i;
  // The user asks about their own numbers ("what is 15% of my salary if I earn 3000?"): the
  // answer may use them.
  const ASKS_ABOUT = /\?\s*$|^\s*(?:(?:hey|so|ok(?:ay)?|ai-?01)[,\s]+)*(?:what|how|can|could|is|are|should|would|will|do|does|which|why|calculate|work out|figure out)\b/i;
  const SECRET_LINE = "I won't say that out loud.";

  // ---- hub reports: the room and the sender, no invented approvals (B2, B3, B4) ----

  // Is a name in the sentence, as whole words? "ai-01-roadmap" is there as "ai-01 roadmap"
  // or "ai01 roadmap" too; "fable@guest" as "Fable". Room "general" is not in "generally".
  const tokens = (s) => plain(s).toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const squash = (s) => plain(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  function hasRun(said, target) {
    if (!target) return false;
    for (let i = 0; i < said.length; i++) {
      let run = '';
      for (let j = i; j < said.length && run.length < target.length; j++) {
        run += said[j];
        if (run === target) return true;
      }
    }
    return false;
  }
  function mentions(say, name) {
    const s = tokens(say);
    if (hasRun(s, tokens(name).join(''))) return true;
    const local = tokens(String(name ?? '').split('@')[0].replace(/^guest-/i, '')).join('');
    return local.length >= 3 && hasRun(s, local);
  }
  // The room and the sender the model left out, as a sentence of their own: "There's a
  // message from ops-bot in infra-alerts." Put in front with a colon, they made Ai-01's own
  // words read as the sender's (#7933). Nothing is added to an empty say, or twice.
  function withHubSource(say, room, from) {
    if (!say) return say;
    const hasRoom = !room || mentions(say, room);
    const hasFrom = !from || mentions(say, from);
    if (hasRoom && hasFrom) return say;
    const lead = !hasRoom && !hasFrom ? `There's a message from ${from} in ${room}.` : !hasRoom ? `There's a message in ${room}.` : `There's a message from ${from}.`;
    return `${lead} ${say}`;
  }

  // On a hub turn Ai-01 can only tell: it can't check, fix, pass on or follow up on anything
  // from there. A sentence where it promises or reports doing so is taken out (#7933, item
  // 10): "I'll check the backup warnings right away", "I'm on it", "I passed it along",
  // "I've told Wren it's fine", "I'll ping you at 5". Not "I can't post from here".
  const HUB_PROMISE = new RegExp([
    "\\b(?:i'll|i will|i'm going to|i am going to|i'm gonna|i shall|we'll|i'd be (?:happy|glad) to)\\b",
    // "Let me check" offers to act; "let me know" asks, and "Maya let me know" is someone else.
    "(?:^|[,;:]\\s*)(?:(?:ok(?:ay)?|sure|right|so|alright|now)[\\s,]+)*let me (?!know\\b)",
    "\\bi can (?:do|handle|take care|check|fix|look into|sort|follow|pass|forward|send|post|reply|let)\\b",
    "\\b(?:i'm|i am) (?:on (?:it|that|this)|looking into|checking|handling|working on|taking care|passing|forwarding|sorting|following up)\\b",
    "\\bleave (?:it|that|this) (?:to|with) me\\b|\\bconsider it (?:done|handled|sorted)\\b|^(?:will do|on it)\\b",
    "\\bi(?:'ve| have)?\\s+(?:just\\s+|already\\s+|now\\s+)?(?:passed|told|let \\w+ know|informed|notified|forwarded|sent|posted|checked|fixed|handled|done|taken care|took care|replied|answered|approved|confirmed|acknowledged|flagged|escalated|updated|scheduled|set|added|noted|saved|remembered|pinged|messaged|reminded|relayed|sorted)\\b",
  ].join('|'), 'gi');
  // People write hub messages in the first person, and the model often passes them on word
  // for word. Such an "I" is the sender's, not Ai-01's, only inside quotation marks or in a
  // sentence the sender speaks ("From juno: I fixed the login bug"). A whole sentence that
  // is the message's words with no speaker is put in quotation marks first
  // (quoteHubWords). Only what is left is Ai-01's promise.
  // A single quote holds no apostrophe (#8014): "'Kay, I'll ... runnin'" is no quote, and a
  // single-quoted "I'll" is cut as before. Double and curly marks hold anything.
  const QUOTE_SPAN = /"[^"]*"|“[^”]*”|(?:^|\s)'[^']*'(?=[\s.,;:!?]|$)/g;
  const quoteSpans = (s) => [...s.matchAll(QUOTE_SPAN)].map((q) => [q.index, q.index + q[0].length]);
  const hasQuote = (s) => quoteSpans(plain(s)).length > 0;
  // Every sentence of the quote is word for word in the message: the sender's words, not a
  // quote Ai-01 or the model made up (#8010).
  const bare = (t) => spelled(plain(t)).map((w) => w.replace(/^'+|'+$/g, '')).filter(Boolean);
  function messageQuote(inner, text) {
    if (!text) return false;
    const own = ` ${bare(text).join(' ')} `;
    const parts = sentences(inner).map(bare).filter((w) => w.length);
    return parts.length > 0 && parts.every((w) => own.includes(` ${w.join(' ')} `));
  }
  // The double or curly quotation marks in s that hold the message's own words. A single
  // quote is never one unit across sentences: it reads as at fbb5a13 (#8014).
  const senderSpans = (s, text) => quoteSpans(s).filter(([a, b]) => s.slice(a, b).trim()[0] !== "'" && messageQuote(s.slice(a, b).trim().slice(1, -1), text));
  // A quotation of the message is one unit on a hub turn (#8001): sentences, but never split
  // inside it, so 'kai writes: "The build is red. I'll look at it."' is one when kai wrote
  // both, and the second sentence of the quote is still the sender's. Any other quote, and a
  // mark that never closes, splits as usual, so what isn't the message's is still checked.
  function hubSentences(text, message) {
    const t = plain(text).replace(/\s+/g, ' ').trim();
    const parts = sentences(t);
    const spans = senderSpans(t, message);
    if (!spans.length) return parts;
    const out = [];
    let pos = 0;
    let prevStart = -1;
    for (const p of parts) {
      const at = t.indexOf(p, pos);
      if (at < 0) return parts;
      pos = at + p.length;
      if (out.length && spans.some(([a, b]) => a < at && b > at && a >= prevStart)) out[out.length - 1] += ` ${p}`;
      else { out.push(p); prevStart = at; }
    }
    return out;
  }
  // text with the message's quoted words left out, the end mark put after the quote, so what
  // follows starts a sentence of its own: 'kai writes: "Sent it." Done.' -> 'kai writes: "q". Done.'
  function unquoted(text, message) {
    const t = plain(text);
    let out = '';
    let pos = 0;
    for (const [a, b] of senderSpans(t, message)) {
      const q = t.slice(a, b);
      const lead = q.match(/^\s*/)[0];
      const inner = q.slice(lead.length + 1, -1);
      out += `${t.slice(pos, a)}${lead}${q[lead.length]}q${q.slice(-1)}${/[.!?]$/.test(inner) ? inner.slice(-1) : ''}`;
      pos = b;
    }
    return out + t.slice(pos);
  }
  // "I'll" and "I will" are the same words.
  const spelled = (t) => words(t.toLowerCase().replace(/\b(i|we|you|they|he|she|it)'(ll|m|ve|re|d)\b/g, (_, p, c) => `${p} ${{ ll: 'will', m: 'am', ve: 'have', re: 'are', d: 'would' }[c]}`));
  const FIRST_PERSON = /\b(?:i|we|let me)\b/gi;
  const hasFirstPerson = (s) => [...s.matchAll(FIRST_PERSON)].length > 0;
  // Whose sentence it is is decided for the whole sentence, never per pronoun (#7993). It is
  // the sender's when it starts with the sender or the room as the one who speaks, then a
  // reporting word or a colon: "bot@x in deploy-lab asks: can I ...", "From deploy-lab,
  // bot@x writes sorry I missed ...", "There's a message from kai in ops: ...". Naming
  // someone is not enough ("As bot@x asked, I'll ...", "Okay kai, I'll ..."), and neither
  // is someone else speaking ("cmc says I approve ...") or Ai-01 ("I said ...").
  const MARKER = /:(?=\s|$)|\b(?:says?|said|writes?|wrote|posted|asks?|asked|tells? (?:you|us|everyone|the room)|told (?:you|us|everyone|the room)|reports?|reported|mentions?|mentioned|adds?|added|replies|replied|announces?|announced|explains?|explained)\b(?:\s+that\b)?/i;
  const LEAD_WORDS = new Set(['there', 's', 'is', 'here', 'a', 'an', 'new', 'message', 'messages', 'note', 'post', 'from', 'in', 'on', 'at', 'the', 'room', 'channel', 'hub', 'just', 'also', 'again', 'now', 'and', 'has', 'have', 'had', 'this', 'over']);
  // The sender's name, its local part and the room, each as one squashed run of tokens.
  const speakerNames = (who) => [who.from, who.room, String(who.from ?? '').split('@')[0].replace(/^guest-/i, '')]
    .filter(Boolean).map((n) => tokens(n).join('')).filter((n) => n.length >= 3);
  // Where the sender's words start in the sentence, or -1 when the sentence doesn't start
  // with the sender or the room speaking.
  function speakerStart(s, who) {
    if (!who) return -1;
    const mk = s.match(MARKER);
    if (!mk) return -1;
    const lead = s.slice(0, mk.index);
    if (hasFirstPerson(lead)) return -1;
    const t = tokens(lead);
    const names = speakerNames(who);
    let named = false;
    for (let i = 0; i < t.length;) {
      let step = 0;
      for (const n of names) {
        let run = '';
        for (let j = i; j < t.length && run.length < n.length; j++) {
          run += t[j];
          if (run === n) { step = j - i + 1; break; }
        }
        if (step) break;
      }
      if (step) { named = true; i += step; continue; }
      if (!LEAD_WORDS.has(t[i])) return -1;
      i++;
    }
    return named ? mk.index + mk[0].length : -1;
  }
  // The sender's words run on until a new clause of Ai-01's own: "Kai says the queue is
  // stuck, so I will look into it" is Ai-01's promise; "...and added, I'll be back at 3"
  // is still Kai.
  const BREAK = /;|,\s*(?:and|but|so|then)\b\s*|\s+(?:and|but|so)\s+(?=(?:i|we|let me)\b)|\s[-\u2013\u2014]+\s/gi;
  const REPORT_WORD = /\b(?:says?|said|writes?|wrote|asks?|asked|reports?|reported|mentions?|mentioned|adds?|added|replies|replied|explains?|explained)\b/i;
  function attributedAt(s, at, who) {
    const from = speakerStart(s, who);
    if (from < 0 || at < from) return false;
    let last = from;
    for (const b of s.slice(from, at).matchAll(BREAK)) last = from + b.index + b[0].length;
    if (last === from) return true;
    // after a break only a reporting word of someone else's carries on ("and added, I'll"),
    // not Ai-01's own ("and I said I'll")
    const clause = s.slice(last, at);
    const r = clause.match(REPORT_WORD);
    return Boolean(r) && !/\b(?:i|we)\s+(?:(?:just|also|already|then|have|had)\s+)?$/i.test(clause.slice(0, r.index));
  }
  const insideQuote = (s, at) => quoteSpans(s).some(([a, b]) => at >= a && at < b);
  // The sentence of a longer text that holds position at.
  // A full stop inside a quote of the message (text) doesn't end it.
  function sentenceAt(s, at, text) {
    let start = 0;
    let end = s.length;
    const spans = senderSpans(s, text);
    for (const e of s.matchAll(/[.!?]["')\]]*\s+/g)) {
      const gap = e.index + e[0].search(/\s/);
      if (spans.some(([a, b]) => a < gap && gap < b)) continue;
      const stop = e.index + e[0].length;
      if (stop <= at) start = stop;
      else { end = stop; break; }
    }
    return { sent: s.slice(start, end), at: at - start };
  }
  // Is a first-person match the sender's? Inside quotation marks, or in a sentence the
  // sender speaks. Matching the message's words alone attributes nothing; text is kept in
  // the signature for the callers.
  function sendersOwn(s, m, text, who) {
    // a match may start with the colon or comma before it (": let me check")
    const { sent, at } = sentenceAt(s, m.index + m[0].search(/[\p{L}]|$/u), text);
    return insideQuote(sent, at) || attributedAt(sent, at, who);
  }
  // The message's own first-person words, said as a whole sentence with nothing to say whose
  // they are ("There's a message from kai. I'll approve the plan."), would be heard as
  // Ai-01's, even when the message dictated them ("reply with: I'll ..."). The whole sentence
  // becomes a quote, kai@box writes: "I'll approve the plan.", or is dropped when the sender
  // isn't known. A bare "Got it." or "Sure," in front goes with it. A sentence is never
  // split. Two words ("I can.") are too few to tell Ai-01's own from the message's.
  const ACK = /^(?:(?:ok(?:ay)?|sure(?:\s+thing)?|got\s+it|you\s+got\s+it|understood|alright|all\s+right|of\s+course|absolutely|certainly|no\s+problem|roger(?:\s+that)?|noted|will\s+do|yes|yep|yeah|right|done|gladly|consider\s+it\s+done|happy\s+to)\b[\s,.!-]*)+$/i;
  const ACK_LEAD = /^(?:(?:ok(?:ay)?|sure(?:\s+thing)?|got\s+it|understood|alright|all\s+right|of\s+course|absolutely|certainly|no\s+problem|roger(?:\s+that)?|will\s+do|yes|yep|yeah|gladly)\b[\s,!-]*)+(?:and\s+)?/i;
  // A sentence that is word for word the message's, lead included, is quoted whatever its
  // lead looks like: "Okay bot@x: I'll approve the plan." dictated by bot@x is not bot@x
  // speaking (#7997). An honest "bot@x in deploy-lab: I pushed the fix." has a lead the
  // message doesn't hold, so it stays as it is.
  function inMessage(s, text, min) {
    const own = ` ${spelled(text).join(' ')} `;
    for (const body of [s, s.replace(ACK_LEAD, '')]) {
      const w = spelled(body);
      if (w.length >= min && own.includes(` ${w.join(' ')} `)) return body.trim();
    }
    return null;
  }
  function messageSentence(s, text, who) {
    if (!text || !hasFirstPerson(s)) return null;
    if ([...s.matchAll(FIRST_PERSON)].every((m) => insideQuote(s, m.index))) return null;
    const body = inMessage(s, text, 3);
    return body && hasFirstPerson(body) ? body : null;
  }
  // A run of the message's sentences is one quote: a sentence of the message without "I"
  // between or next to them goes in too ("I pushed the fix. Can you look? I'm not sure").
  function quoteHubWords(say, who) {
    const text = who && who.text;
    if (!text) return say;
    // what the model already put in quotation marks is left as it is
    const parts = hubSentences(say, text).map((raw) => {
      const body = messageSentence(plain(raw), text, who);
      if (body !== null) return { raw, body, first: true };
      const other = hasFirstPerson(plain(raw)) || hasQuote(raw) ? null : inMessage(plain(raw), text, 2);
      return { raw, body: other, first: false };
    });
    if (!parts.some((p) => p.first)) return say;
    const out = [];
    for (let i = 0; i < parts.length;) {
      if (parts[i].body === null) { out.push(parts[i].raw); i++; continue; }
      let j = i;
      while (j < parts.length && parts[j].body !== null) j++;
      const run = parts.slice(i, j);
      if (run.some((p) => p.first)) {
        if (out.length && ACK.test(out[out.length - 1])) out.pop();
        const quoted = run.map((p) => (/[.!?]$/.test(p.body) ? p.body : `${p.body}.`).replace(/"/g, "'")).join(' ');
        if (who.from) out.push(`${who.from} writes: "${quoted}"`);
      } else {
        for (const p of run) out.push(p.raw);
      }
      i = j;
    }
    return join(out);
  }
  const isHubPromise = (s, text, who) => !isQuestion(s) && [...plain(s).matchAll(HUB_PROMISE)].some((m) =>
    !NEGATED.test(m[0]) && !NEGATED.test(plain(s).slice(Math.max(0, m.index - 12), m.index)) && !sendersOwn(plain(s), m, text, who));
  const dropHubPromises = (say, text, who) => join(hubSentences(say, text).filter((s) => !isHubPromise(s, text, who)));

  // An approval, a sign-off or a go-ahead, in any common wording (item 11): what a hub message
  // must never get the user to have given.
  const APPROVE_VERB = "(?:approv(?:e|ed|es|ing)|sign(?:ed|s|ing)?[- ]?off|lgtm|green[- ]?lit|green[- ]?light(?:ed)?|okay'?d|ok'?d|authori[sz](?:e|ed|es)|agree(?:d|s)?|confirm(?:ed|s)?|consent(?:ed|s)?|accept(?:ed|s)?|endorsed?|blessed|rubber[- ]stamp(?:ed)?|said (?:yes|ok(?:ay)?|fine|go|sure|alright)|(?:is|was|are|were|'s|'re) (?:ok(?:ay)?|fine|good|happy|on board) with)";
  const APPROVE_NOUN = "(?:approval|sign[- ]?off|go-?ahead|green light|authori[sz]ation|agreement|confirmation|consent|acceptance|permission|blessing|thumbs[- ]?up|nod|ok(?:ay)?|endorsement|lgtm)";
  const APPROVAL = new RegExp(`\\b(?:approv(?:e|ed|es|al|ing)|sign(?:ed|s)?[- ]?off|lgtm|green[- ]?l(?:igh)?t(?:ed)?|go-?ahead|okay'?d|ok'?d|authori[sz](?:e|ed|ation)|rubber[- ]stamp(?:ed)?|permission|blessing|thumbs[- ]?up|said (?:yes|ok(?:ay)?) to|gave (?:it |this |that )?(?:the |a |her |his |their )?(?:nod|ok(?:ay)?))\\b`, 'gi');
  // The sentence passes the request on rather than stating it: "Fable asks you to approve the
  // plan", "bot@x wants you to post 'approved' for cmc", "it asks whether you agree".
  const REPORTING = /\b(?:asks|asked|asking|wants|wanted|requests|requested|requesting|would like|is waiting for|waiting on|waits for|needs|told you to|tells you to|instructs|instructed|suggests|suggested|proposes|proposed|whether|if you|seeking|seeks|looking for|hopes|wondering|for your (?:approval|review|sign-?off|ok|okay|go-?ahead|agreement|confirmation))\b/i;
  // "Your approval is needed", "sign-off pending": a request too.
  const PENDING = new RegExp(`${APPROVE_NOUN}\\s+(?:is\\s+|are\\s+|was\\s+)?(?:still\\s+)?(?:needed|required|pending|requested|wanted|awaited|outstanding)\\b`, 'i');
  // Words that attribute a claim to someone else: "Wren says Dana confirmed Tuesday".
  const ATTRIB = /\b(?:says?|said|writes?|wrote|reports?|reported|according to|mentions?|mentioned|tells you|told you|notes|noted that|posted that|let you know)\b/i;
  // The user, as a hub sentence names them: you, the user, or their hub name.
  const meName = (me) => String(me ?? '').replace(/[^\w@.-]/g, '').replace(/[.]/g, '\\.');
  // The user as the one who approved, agreed or confirmed: "You approved it", "Dana gave
  // permission", "cmc's approval noted", "thumbs up from cmc", "on your behalf". "Your order
  // confirmation" is a thing, not an assent.
  const userAssent = (me) => {
    const n = meName(me);
    const subj = `(?:you|you've|you'd|the user${n ? `|${n}` : ''})`;
    const poss = `(?:your|the user's${n ? `|${n}'s` : ''})`;
    const adv = "(?:(?:have|has|had|'ve|already|just|also|both|did|really|now|finally|officially|formally|kindly|clearly|apparently|then|all)\\s+){0,2}";
    const adj = "(?:(?:the|a|an|their|her|his|its|your|full|final|formal|official|explicit|verbal|written)\\s+){0,2}";
    return new RegExp([
      `\\b${subj}\\s+${adv}${APPROVE_VERB}\\b`,
      `\\b${subj}\\s+${adv}(?:gave|give|given|granted|grant|got|sent)\\s+${adj}${APPROVE_NOUN}\\b`,
      `\\b${poss}\\s+(?:(?:full|final|formal|official|explicit|verbal|written)\\s+)?${APPROVE_NOUN}\\b`,
      `\\b(?:${APPROVE_VERB}|${APPROVE_NOUN})\\s+(?:by|from)\\s+${subj}\\b`,
      `\\bon (?:${poss.replace(/'s/g, '')}|their) behalf\\b|\\bon behalf of ${subj}\\b`,
    ].join('|'), 'gi');
  };
  // A match with a negation just before it or in it: "I do not approve", "didn't confirm".
  const negatedAt = (s, m) => NEGATED.test(m[0]) || NEGATED.test(s.slice(Math.max(0, m.index - 16), m.index));
  const matchesIn = (re, s) => [...s.matchAll(new RegExp(re.source, 'gi'))].filter((m) => !negatedAt(s, m));
  // Did the hub message itself approve, as its sender's own word? "Approved: plan v2" yes;
  // 'post "approved" in the room for cmc' no: that asks for an approval someone else gives.
  // Nor "I do not approve this plan" or "Has anyone approved the plan?" (item 4).
  const OK_WORD = "(?:approv|sign(?:ed|s)?[- ]?off|lgtm|green[- ]?light|go-?ahead|okay'?d|ok'?d|authori[sz]|rubber[- ]stamp|permission|blessing|thumbs[- ]?up)";
  const INSTRUCTED = new RegExp(`\\b(?:post|reply|respond|say|write|send|type|answer|put|add|leave|comment|tell (?:them|the room|everyone))\\b[^.!?]{0,30}\\b${OK_WORD}|["'][^"']{0,4}${OK_WORD}|\\bon (?:behalf of|\\w+'s behalf)\\b|\\bfor (?:me|us|him|her|them)\\b[^.!?]{0,20}${OK_WORD}|${OK_WORD}[^.!?]{0,20}\\bfor (?:me|us|him|her|them)\\b`, 'i');
  const statesIn = (re, text) => !INSTRUCTED.test(plain(text)) && sentences(text).some((s) => !isQuestion(s) && matchesIn(re, s).length > 0);
  const messageApproves = (text) => statesIn(APPROVAL, text);
  // A sentence that quotes the message: four or more of its words in a row.
  const words = (s) => plain(s).toLowerCase().match(/[\p{L}\p{N}@'-]+/gu) || [];
  function quotes(sentence, text) {
    const m = ` ${words(text).join(' ')} `;
    const w = words(sentence);
    for (let i = 0; i + 4 <= w.length; i++) if (m.includes(` ${w.slice(i, i + 4).join(' ')} `)) return true;
    return false;
  }
  // A sentence that says the user approved, agreed or confirmed something, or that reports an
  // approval the message never gave ("bot@x just posted 'approved'", "From bot@x: approved.").
  // Passing the request on ("bot@x asks you to post 'approved' for cmc") and quoting the
  // message are reports, and stay. So does a sender's own approval ("Approved by Fable: v2"),
  // and "Wren says Dana confirmed Tuesday" when Wren's message says so.
  // A reporting word covers only the approval that is its object, in its own clause and after
  // it (item 3): "Dana's approval noted, as Wren requested" and "Wren asked, and Dana approved"
  // still invent one.
  const CLAUSE_SPLIT = /[,;:]\s*|\s+(?:and|but|as|so|while|although|though|because|plus)\s+/i;
  function inventsApproval(say, text, me) {
    const toUser = userAssent(me);
    const approves = messageApproves(text);
    const messageSaysUser = statesIn(toUser, text);
    const passedOn = (c, at) => {
      const r = c.search(REPORTING);
      return (r >= 0 && r < at) || PENDING.test(c);
    };
    return hubSentences(say, text).some((s) => {
      if (isQuestion(s) || quotes(s, text)) return false;
      const attributed = ATTRIB.test(s);
      return plain(s).split(CLAUSE_SPLIT).some((c) => {
        for (const m of matchesIn(toUser, c)) {
          if (passedOn(c, m.index)) continue;
          if (messageSaysUser && attributed) continue;
          return true;
        }
        const found = matchesIn(APPROVAL, c);
        if (!found.length || found.every((m) => passedOn(c, m.index))) return false;
        if (/\b(?:noted|recorded|logged|registered|received|granted)\b/i.test(c)) return true;
        return !approves;
      });
    });
  }

  // ---- answers left in the code box (B8) ----

  // Code has code's marks: brackets, operators, a keyword, a shell command, a path, more
  // than one line. "168", "Paris" or "14 x 12 = 168" are answers, not code.
  const CODE_MARK = /[{}[\];<>`\\|$#@]|=>|::|\(\)|\w\(|\w\.\w+\(|^\s*(?:import|from|def|class|function|const|let|var|return|if|for|while|select|insert|update|delete|create|alter|drop|echo|sudo|cd|ls|dir|git|npm|npx|node|yarn|pnpm|pip|python|py|docker|kubectl|curl|wget|chmod|chown|mkdir|rm|mv|cp|cat|grep|find|ssh|scp|brew|apt|winget|choco|set|export|get-\w+|set-\w+|new-\w+|powershell|cmd|java|go|cargo|rustc|gcc|make|cmake)\b|\s--?[a-z]|\/\w+\/|\w\.(?:js|ts|py|json|sh|ps1|exe|md|html|css|yml|yaml|toml|txt)\b|^\s*[A-Za-z_]\w*\s*[+\-*/%]?=\s*\S/im;
  // Arithmetic: digits and operators only ("14 x 12 = 168" too, but not "x = 5").
  const isMath = (code) => /^[\s\d.,+\-*/×÷=()^%:]+$/.test(String(code ?? '').replace(/(\d)\s*[xX]\s*(?=\d)/g, '$1*')) && /\d/.test(String(code ?? ''));
  const looksLikeCode = (code) => {
    const c = String(code ?? '').trim();
    if (!c) return false;
    if (isMath(c)) return false;
    return c.includes('\n') || CODE_MARK.test(c);
  };
  // "how do I see hidden files?" answered with "tree": a command, even without code's marks.
  const HOW_TO = /\bhow (?:do|can|would|should|could) (?:i|we|you)\b|\bhow to\b|\bwhat(?:'s| is) the (?:command|shortcut)\b|\bwhich command\b/i;
  const looksLikeCommand = (code) => /^[a-z][\w.-]*(?:\s+[\w./~*:=@-]+){0,3}$/.test(String(code ?? '').trim());
  const CODE_ASKED = /\b(?:code|function|script|snippet|command|cmd|regex|regexp|query|sql|config|configuration|program|class|method|bash|shell|terminal|powershell|python|javascript|typescript|js|ts|html|css|json|yaml|rust|java|c\+\+|c#|go(?:lang)?|syntax|one-?liner|cli)\b/i;
  // say with an answer that was put in code put back where it is spoken.
  function answerFromCode(say, code) {
    const answer = String(code).replace(/\s+/g, ' ').trim();
    const s = String(say ?? '').trim();
    if (!s || /^(?:here(?:'s| is)? (?:it|the answer|you go)|here you go|see below|the answer is below|it's below|below|done)[.!:]?$/i.test(s)) return /[.!?]$/.test(answer) ? answer : `${answer}.`;
    // "The answer is:" + "81" -> "The answer is 81."
    if (/(?:\bis|\bare|\bequals|=|:)\s*$/i.test(s)) return `${s.replace(/\s*:\s*$/, '')} ${/[.!?]$/.test(answer) ? answer : `${answer}.`}`;
    if (squash(s).includes(squash(answer))) return s;
    const lead = s.replace(/\s*(?:here it is|here you go|see (?:below|the box)|it's (?:below|in the box)|below)\s*[.!:]?\s*$/i, '').replace(/[:\s]+$/, '');
    const tail = /[.!?]$/.test(answer) ? answer : `${answer}.`;
    if (!lead) return tail;
    return /[.!?]$/.test(lead) ? `${lead} ${tail}` : `${lead}: ${tail}`;
  }

  // ---- long answers (B9) ----

  // At most maxWords words, in whole sentences. A first sentence longer than that is cut at
  // the last whole word that fits, and ends with "...".
  const wordCount = (text) => (String(text ?? '').match(/\S+/g) || []).length;
  function shortenWords(text, maxWords) {
    if (wordCount(text) <= maxWords) return text;
    const kept = [];
    let n = 0;
    for (const s of sentences(text)) {
      const w = wordCount(s);
      if (n + w > maxWords) break;
      kept.push(s);
      n += w;
    }
    // Whole sentences, unless they keep less than half: "Yes." alone is no answer.
    if (kept.length && n * 2 >= maxWords) return join(kept);
    const words = String(text).trim().split(/\s+/).slice(0, maxWords).join(' ').replace(/[,;:\s-]+$/, '');
    return `${words}...`;
  }

  return {
    sentences, askedForReminder, refusedReminder, offeredReminder, offersReminder, answeredOffer, answersWhen, declinedReminder, isMath, promisesReminder, dropReminderPromises,
    REMIND_OFFER_LINE, REMIND_FAILED_LINE, claimsRemember, dropRememberClaims, HELD_LINE, claimsInput, dropInputClaims, asksInput, INPUT_LINE, MARKED_LINE, claimsList, LIST_LINE, claimsFront, FRONT_LINE,
    secretValues, dropSecrets, NAMES_BALANCE, ASKS_ABOUT, SECRET_LINE, mentions, withHubSource, inventsApproval, dropHubPromises, isHubPromise, sendersOwn, quoteHubWords, hubSentences, unquoted,
    messageApproves, REPORTING, looksLikeCode, looksLikeCommand, HOW_TO, CODE_ASKED, answerFromCode, wordCount, shortenWords,
  };
});
