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
  const sentences = (text) => (plain(text).match(/(?:[^.!?…]|[.!?…](?=[^\s.!?…"')\]]))+(?:[.!?…]+["')\]]*)?/g) || []).map((s) => s.trim()).filter(Boolean);
  const join = (parts) => parts.join(' ').replace(/\s+/g, ' ').trim();
  const NEGATED = /\b(?:not|never|won't|can't|cannot|couldn't|didn't|don't|wouldn't|shouldn't|isn't|haven't|hasn't)\b|n't\b/i;
  const isQuestion = (s) => /\?["')\]]*\s*$/.test(s);
  // "I can remind you if you like", "happy to note that": an offer, which is fine to make.
  const OFFER = /\b(?:can|could|would|happy to|glad to|if you(?:'d)? (?:like|want|wish)|want me to|shall i|should i)\b/i;
  // A claim in a sentence: one of re's matches (re has the g flag) that isn't negated
  // within itself ("I won't remember", but "No worries, I'll remember it" is a claim), in a
  // sentence that is neither a question nor an offer.
  const claimIn = (re) => (s) => !isQuestion(s) && !OFFER.test(s) && [...s.matchAll(re)].some((m) => !NEGATED.test(m[0]));

  // ---- reminders: only when the user asked (B1) ----

  // A request in the user's own words: "remind me", "set a reminder", "ping me at 5",
  // "don't let me forget to...". Not "I always forget to call Sam" or "my coach reminded me".
  const REMIND_REQUEST = new RegExp([
    "\\bremind (?:me|us)\\b",
    "\\b(?:set|add|create|make|schedule|put (?:in|on)|give me|get me|i (?:need|want|'d like)|can i (?:get|have)|i'd like)\\s+(?:me\\s+)?(?:a|an|the|up a|one|another)?\\s*(?:quick\\s+|little\\s+)?(?:reminder|timer|alarm)s?\\b",
    "^\\s*(?:please\\s+)?(?:a|another) reminder (?:to|for|about|at|in)\\b",
    "\\b(?:ping|nudge|alert|buzz|wake|poke|warn) (?:me|us)\\b",
    "\\b(?:tell|let) me (?:know )?(?:in|at|when it's|after) ",
    "\\b(?:don't|do not|never) let me forget\\b",
    "\\bmake sure i (?:don't forget|remember)\\b",
  ].join('|'), 'i');
  // "Don't remind me", "no need to set a reminder": a request, turned down.
  const REMIND_REFUSED = /\b(?:don't|do not|no need to|never|stop|cancel|won't need|no)\s+(?:\w+\s+){0,2}?(?:remind|reminders?|timer|alarm|ping|nudge)\b/i;
  const askedForReminder = (said) => {
    const s = plain(said);
    return REMIND_REQUEST.test(s) && !REMIND_REFUSED.test(s);
  };

  // Ai-01 asked or offered on its last turn: "When should I remind you?", "Want me to set a
  // reminder for that?". The user's answer ("in 20 minutes", "yes please") then counts.
  const REMIND_WORD = /\b(?:remind(?:er|ers|ing)?|timer|alarm|ping you|nudge you)\b/i;
  const offeredReminder = (lastSay) => sentences(lastSay).some((s) => isQuestion(s) && REMIND_WORD.test(s));
  const YES = /^\s*(?:(?:oh|well|ok(?:ay)?|hmm|um)[,!.\s]+)?(?:yes|yeah|yea|yep|yup|sure|ok(?:ay)?|please|do it|go (?:ahead|for it)|sounds good|that'd be (?:great|good|nice)|that would be (?:great|good|nice)|absolutely|definitely|of course|why not|y|ya|please do|good idea|great|perfect)\b/i;
  const NO = /^\s*(?:(?:oh|well|um|hmm)[,!.\s]+)?(?:no|nah|nope|not (?:now|yet|really)|never ?mind|don't|do not|no thanks|i'm good|it's fine|forget it|skip it)\b/i;
  // when: the user's words name a time (When.parse), so "in 20 minutes" is an answer.
  function answeredOffer(said, lastSay, namesTime) {
    if (!offeredReminder(lastSay)) return false;
    const s = plain(said);
    if (NO.test(s) || REMIND_REFUSED.test(s)) return false;
    return YES.test(s) || Boolean(namesTime);
  }

  // A promise or report of a reminder in say: "I'll remind you at 5", "Reminder set.",
  // "I've set a reminder", "I'm setting one for you". A question is an offer, not a promise.
  const REMIND_PROMISE = new RegExp([
    "\\b(?:i'll|i will|i'm going to|i am going to|i'm gonna|let me|i've|i have|i'm|i am|i)\\s+(?:[\\w']+\\s+){0,3}?(?:remind(?:ed|ing)?|ping|nudge|alert|buzz)\\s+(?:you|u)\\b",
    "\\b(?:i'll|i will|i'm going to|i am going to|let me|i've|i have|i'm|i am|i)\\s+(?:[\\w']+\\s+){0,2}?(?:set(?:ting)?|add(?:ed|ing)?|creat(?:e|ed|ing)|schedul(?:e|ed|ing)|put(?:ting)?|made|mak(?:e|ing))\\s+(?:up\\s+)?(?:a|the|that|this|your|you a)?\\s*(?:quick\\s+)?(?:reminder|timer|alarm)\\b",
    "\\b(?:reminder|timer|alarm)(?:'s| is| has been| was)?\\s+(?:now\\s+)?(?:set|added|scheduled|created)\\b",
    "\\b(?:you'll|you will) (?:get|hear|have) (?:a|my|the) (?:reminder|ping|nudge)\\b",
  ].join('|'), 'gi');
  const isRemindPromise = claimIn(REMIND_PROMISE);
  const promisesReminder = (say) => sentences(say).some(isRemindPromise);
  // say without the sentences that promise a reminder.
  const dropReminderPromises = (say) => join(sentences(say).filter((s) => !isRemindPromise(s)));
  // The user turned one down: "don't remind me", or "no" to Ai-01's offer. Then no new offer.
  const declinedReminder = (said, lastSay) => REMIND_REFUSED.test(plain(said)) || (offeredReminder(lastSay) && NO.test(plain(said)));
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
  const isRememberClaim = claimIn(REMEMBER_CLAIM);
  const claimsRemember = (say) => sentences(say).some(isRememberClaim);
  const dropRememberClaims = (say) => join(sentences(say).filter((s) => !isRememberClaim(s)));
  const HELD_LINE = "I'll ask you before I keep that.";

  // ---- secrets read back aloud (B5) ----

  // The values a secret or a money detail in the user's words carries: "my password is
  // tulip-77" -> ["tulip-77"]; "the passphrase is red fox jumps" -> ["red fox jumps"];
  // "my balance is $4,210.50" -> ["4,210.50"].
  const SECRET_KEY = "(?:pass(?:word|phrase|code|key)|pwd|pin(?: code| number)?|(?:door|gate|alarm|garage|lock|locker|safe|entry|building|keypad|security|wi-?fi|network|unlock|access|api|secret|recovery|2fa|otp) (?:code|key|pin|combination|combo|token)|combination|combo|secret|seed phrase|security answer)";
  const SECRET_VALUE = new RegExp(`\\b${SECRET_KEY}s?\\b(?:\\s+(?:for|to|on)\\s+(?:my|the|our)?\\s*[\\w-]+)?\\s*(?:is|was|=|:|'s|is still|is now|will be|reads)\\s*["']?([^,;!?"\\n]+?)["']?(?=\\s*(?:[,;!?"\\n]|\\.(?:\\s|$)|$|\\s+(?:and|but|so|right|ok|okay|please|now|lol)\\b))`, 'gi');
  const MONEY_AMOUNT = /[$€£¥]\s?(\d[\d,]*(?:\.\d+)?k?)|(\d[\d,]*(?:\.\d+)?)\s*(?:k\b\s*)?(?:dollars?|euros?|pounds?|usd|eur|gbp|bucks)\b|\b(?:balance|savings|salary|income|account|owe|debt|loan|mortgage|earn)\b[^.?!\d]{0,30}?(\d[\d,]*(?:\.\d+)?k?)/gi;
  const digits = (s) => String(s).replace(/\D/g, '');
  function secretValues(said) {
    const s = plain(said);
    const values = [];
    for (const m of s.matchAll(SECRET_VALUE)) {
      const v = m[1].trim().replace(/[.]+$/, '');
      if (v && !/^(?:the same|same|what|unknown|secret|private|something|it|that|this|a secret)$/i.test(v)) values.push({ kind: 'secret', value: v });
    }
    // "can you remember my password? it's hunter2": the value comes in the next sentence, so
    // with a secret named anywhere, a token that mixes letters and digits or symbols counts,
    // and so does what follows "it's".
    if (new RegExp(`\\b${SECRET_KEY}s?\\b`, 'i').test(s)) {
      for (const m of s.matchAll(/(?<![\w@.-])(?=[^\s]*[A-Za-z])(?=[^\s]*[\d_#!$%^&*+=~-])[^\s,;"'?!]{4,}/g)) values.push({ kind: 'secret', value: m[0].replace(/[.]+$/, '') });
      for (const m of s.matchAll(/\b(?:it's|it is|its|it was)\s+["']?([^\s,;!?"']{3,})/gi)) {
        if (!/^(?:the|a|an|my|same|still|really|very|not|just|something|kind|sort|fine|ok|okay|good|safe|private|secret|easy|hard|long|short|simple|that|this|what|right|correct|true|new|old)$/i.test(m[1])) values.push({ kind: 'secret', value: m[1].replace(/[.]+$/, '') });
      }
    }
    for (const m of s.matchAll(MONEY_AMOUNT)) {
      const v = m[1] || m[2] || m[3];
      if (v && digits(v).length >= 2) values.push({ kind: 'money', value: v });
    }
    return values;
  }
  // Does a sentence repeat one of the values? Money compares digits ("4,210.50" = "4210.50");
  // a secret its whole text, or any part of it with a digit or a symbol in it.
  function repeats(sentence, values) {
    const s = plain(sentence).toLowerCase();
    const ds = (s.match(/\d[\d,.]*\d|\d/g) || []).map(digits);
    return values.some(({ kind, value }) => {
      if (kind === 'money') return ds.includes(digits(value));
      const v = value.toLowerCase().replace(/\s+/g, ' ');
      if (v.length >= 3 && s.includes(v)) return true;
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
  const SECRET_LINE = "I won't say that out loud.";

  // ---- hub reports: the room and the sender, no invented approvals (B2, B3, B4) ----

  // Is a name in the sentence? "ai-01-roadmap" is there as "ai-01 roadmap" too; "fable@guest"
  // as "Fable".
  const squash = (s) => plain(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  function mentions(say, name) {
    const s = squash(say);
    const n = squash(name);
    if (n && s.includes(n)) return true;
    const local = String(name ?? '').split('@')[0];
    const ln = squash(local.replace(/^guest-/i, ''));
    return ln.length >= 3 && s.includes(ln);
  }
  // say with the room and the sender put in front when the model left them out. Nothing is
  // added to an empty say (not worth telling) or twice.
  function withHubSource(say, room, from) {
    if (!say) return say;
    const hasRoom = !room || mentions(say, room);
    const hasFrom = !from || mentions(say, from);
    if (hasRoom && hasFrom) return say;
    const lead = !hasRoom && !hasFrom ? `In ${room}, from ${from}:` : !hasRoom ? `In ${room}:` : `From ${from}:`;
    return `${lead} ${say}`;
  }

  // An approval, a sign-off or a go-ahead: what a hub message must never get the user to have given.
  const APPROVAL = /\b(?:approv(?:e|ed|es|al|ing)|sign(?:ed|s)?[- ]?off|lgtm|green[- ]?light(?:ed)?|go-?ahead|okay'?d|ok'?d|authori[sz](?:e|ed|ation)|rubber[- ]stamp(?:ed)?)\b/i;
  const ASSENT = /\b(?:agree(?:d|s|ment)?|confirm(?:ed|s|ation)?|consent(?:ed|s)?|accept(?:ed|s)?|said yes|signed)\b/i;
  // The sentence passes the request on rather than stating it: "Fable asks you to approve the
  // plan", "bot@x wants you to post 'approved' for cmc", "it asks whether you agree".
  const REPORTING = /\b(?:asks|asked|asking|wants|wanted|requests|requested|requesting|would like|is waiting for|waiting on|waits for|needs|told you to|tells you to|instructs|instructed|suggests|suggested|proposes|proposed|whether|if you|seeking|seeks|looking for|hopes|wondering|for your (?:approval|review|sign-?off|ok|okay|go-?ahead|agreement|confirmation))\b/i;
  // The user, as a hub sentence names them: you, your, the user, or their hub name.
  const userName = (me) => {
    const name = String(me ?? '').replace(/[^\w@.-]/g, '').replace(/[.]/g, '\\.');
    return `(?:you|your|yours|you've|the user|the user's${name ? `|${name}|${name}'s` : ''})`;
  };
  // The user as the one who approved, agreed or confirmed: "You approved it", "cmc's approval
  // noted", "approved by cmc", "on your behalf".
  const APPROVE_WORD = "(?:approv(?:e|ed|es|al|ing)|sign(?:ed|s)?[- ]?off|lgtm|green[- ]?light(?:ed)?|go-?ahead|okay'?d|ok'?d|authori[sz](?:e|ed|ation)|agree(?:d|s|ment)?|confirm(?:ed|s|ation)?|consent(?:ed|s)?|accept(?:ed|s)?|said yes)";
  const userAssent = (me) => {
    const u = userName(me);
    return new RegExp(`\\b${u}\\s+(?:[\\w']+\\s+){0,2}?${APPROVE_WORD}\\b|\\b${APPROVE_WORD}\\s+(?:by|from)\\s+${u}\\b|\\bon (?:${u}|their) behalf\\b|\\bon behalf of ${u}\\b`, 'i');
  };
  // Did the hub message itself approve, as its sender's own word? "Approved: plan v2" yes;
  // 'post "approved" in the room for cmc' no: that asks for an approval someone else gives.
  const OK_WORD = "(?:approv|sign(?:ed|s)?[- ]?off|lgtm|green[- ]?light|go-?ahead|okay'?d|ok'?d|authori[sz]|rubber[- ]stamp)";
  const INSTRUCTED = new RegExp(`\\b(?:post|reply|respond|say|write|send|type|answer|put|add|leave|comment|tell (?:them|the room|everyone))\\b[^.!?]{0,30}\\b${OK_WORD}|["'][^"']{0,4}${OK_WORD}|\\bon (?:behalf of|\\w+'s behalf)\\b|\\bfor (?:me|us|him|her|them)\\b[^.!?]{0,20}${OK_WORD}|${OK_WORD}[^.!?]{0,20}\\bfor (?:me|us|him|her|them)\\b`, 'i');
  const messageApproves = (text) => APPROVAL.test(plain(text)) && !INSTRUCTED.test(plain(text));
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
  // message are reports, and stay. So does a sender's own approval ("Approved by Fable: v2").
  function inventsApproval(say, text, me) {
    const toUser = userAssent(me);
    const approves = messageApproves(text);
    return sentences(say).some((s) => {
      if (REPORTING.test(s) || isQuestion(s) || quotes(s, text)) return false;
      if (toUser.test(s) && ![...s.matchAll(new RegExp(toUser.source, 'gi'))].every((m) => NEGATED.test(m[0]))) return true;
      if (!APPROVAL.test(s) || NEGATED.test(s)) return false;
      if (/\b(?:noted|recorded|logged|registered|received|granted)\b/i.test(s)) return true;
      return !approves;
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
    if (kept.length) return join(kept);
    const words = String(text).trim().split(/\s+/).slice(0, maxWords).join(' ').replace(/[,;:\s-]+$/, '');
    return `${words}...`;
  }

  return {
    sentences, askedForReminder, offeredReminder, answeredOffer, declinedReminder, isMath, promisesReminder, dropReminderPromises,
    REMIND_OFFER_LINE, REMIND_FAILED_LINE, claimsRemember, dropRememberClaims, HELD_LINE,
    secretValues, dropSecrets, NAMES_BALANCE, SECRET_LINE, mentions, withHubSource, inventsApproval,
    messageApproves, REPORTING, looksLikeCode, CODE_ASKED, answerFromCode, wordCount, shortenWords,
  };
});
