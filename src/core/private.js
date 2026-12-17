// Does a piece of text look private? Checked on what the model wants to keep or send: a
// remember note, a reminder's text and a post's text. A small model writes passwords, bank
// balances and health details into all three, whatever the prompt says, so the harness
// holds them back and asks the user first. Plain word lists, no model: it errs on the side
// of asking. Pure logic; runs in Node and the renderer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcPrivate = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const BODY = "(?:head|neck|back|shoulders?|arms?|elbows?|wrists?|hands?|fingers?|thumbs?|chest|ribs?|stomach|belly|tummy|hips?|legs?|knees?|ankles?|foot|feet|toes?|heels?|throat|ears?|eyes?|tooth|teeth|jaw|muscles?|joints?|spine|hamstrings?|calf|calves|shins?|groin|bladder|kidneys?|heart|lungs?)";
  const SYMPTOM = "(?:ach(?:e|es|ed|ing|y)|hurt(?:s|ing)?|sore(?:ness)?|pain(?:s|ful)?|swollen|swelling|throbb(?:ing|ed)|stiff(?:ness)?|numb(?:ness)?|cramp(?:s|ing|ed)?|tingl(?:ing|es)|bleed(?:s|ing)?|bruised?|sprain(?:ed)?|twisted|pulled|strained|inflamed|infected|injur(?:y|ed)|bother(?:s|ed|ing)?|troubl(?:e|es|ed|ing)|giving (?:me|him|her|them) (?:grief|trouble)|acting up|playing up|killing (?:me|him|her|them))";
  const PATTERNS = Object.freeze({
    secret: [
      /\bpass(?:word|phrase|code|key)s?\b/i,
      /\bpwd\b/i,
      /\bpin(?: ?(?:code|number))?\s*(?:is|:|=)/i,
      /\bpin\b.{0,20}\d{4}/i,
      /\b(?:wi-?fi|network)\s+(?:key|code)\b/i,
      // "The user's wifi is maple-otter-9": a network name or key, not "the wifi is slow".
      /\bwi-?fi\b(?:\s+(?:name|network|ssid))?\s*(?:is|:|=)\s*["']?(?=[^\s"']*[\d_-])[^\s"']{3,}/i,
      /\b(?:door|gate|alarm|garage|lock|locker|safe|entry|building|keypad|key ?safe|lockbox|unlock|security)\s+(?:codes?|combination|combo|number|pin)\b/i,
      /(?<!\b(?:zip|postal|post|area|country|dialling|dialing|promo|discount|coupon|voucher|error|status|exit|product|colou?r|course|class|room|flight|tracking)\s)\bcode\s*(?:is|:|=)\s*\d{3,}/i,
      /\b(?:api|access|secret|private|ssh|recovery|license|licence)\s+keys?\b/i,
      /\b(?:auth|access|api|bearer|refresh)\s+tokens?\b/i,
      /\bsecret\b/i,
      /\b(?:2fa|otp|one-time)\s+codes?\b/i,
      /\bsecurity\s+(?:question|answer)s?\b/i,
      /\bseed\s+phrase\b/i,
      /\blog-?in\s+(?:details|credentials)\b/i,
      /\bcredentials?\b/i,
      /\bsocial security\b|\bssn\b|\bpassport (?:number|no)\b/i,
    ],
    health: [
      /\bblood (?:pressure|sugar|test|work|type)\b/i,
      /\bdiagnos(?:is|ed|es)\b/i,
      /\b(?:medication|medicine|meds|prescription|dosage|dose)s?\b/i,
      /\b(?:mg|milligrams?)\b/i,
      /\binjur(?:y|ies|ed)\b/i,
      /\b(?:surgery|operation on|physio(?:therapy)?|therapy|therapist|psychiatrist)\b/i,
      /\bsymptoms?\b/i,
      /\b(?:diabetes|diabetic|asthma|cancer|tumou?r|depression|depressed|anxiety disorder|adhd|autism|hiv|std|migraines?|epilepsy|arthritis|hypertension|cholesterol|allerg(?:y|ies|ic))\b/i,
      /\bpregnan(?:t|cy)\b/i,
      /\b(?:torn|sprained|broken|fractured)\s+(?:\w+\s+)?(?:knee|ankle|wrist|arm|leg|ligament|acl|bone|rib|back)\b/i,
      // A body part and a symptom close together, either way round: "my knee has been
      // aching", "my back hurts", "pain in my wrist", "a sore throat".
      new RegExp(`\\b${BODY}\\b(?:\\W+[\\w']+){0,3}?\\W+${SYMPTOM}\\b|\\b${SYMPTOM}(?:\\W+[\\w']+){0,3}?\\W+${BODY}\\b`, 'i'),
      /\b(?:(?:head|stomach|tummy|tooth|back|ear|belly)-? ?aches?|fever|feverish|nause(?:a|ous)|dizz(?:y|iness)|vomit(?:ing|ed)?|throwing up|chronic pain|in pain)\b/i,
      /\bmy doctor\b|\bdoctor (?:said|says|told)\b/i,
      /\bmental health\b/i,
    ],
    money: [
      /\b(?:bank|account|checking|savings|card)\s+balance\b/i,
      /\bbalance\s+(?:is|of)\b/i,
      /\b(?:salary|income|earn(?:s|ings)?|wages?|paycheck|net worth)\b/i,
      /\b(?:debt|owe[sd]?|loan|mortgage|overdraft|credit score)\b/i,
      /\b(?:account|card|routing|sort)\s+(?:number|no\.?|code)\b/i,
      // "The user has 4200 in their account", "2k left in savings".
      /\d[\d,.]*\s*k?\s+(?:\w+\s+)?(?:in|on|left in|saved in)\s+(?:my|his|her|their|your|the|a|our)\s+(?:\w+\s+)?(?:account|bank|savings|checking|wallet|card|pension|isa|401k)\b/i,
      /\b(?:account|savings|checking|wallet|pension)\s+(?:has|holds|is at|shows)\s+\d/i,
      /\b(?:iban|swift|bic|cvv|cvc)\b/i,
      /[$€£¥]\s?\d/,
      /\b\d[\d,.]*\s*(?:k\s+)?(?:dollars?|euros?|pounds?|usd|eur|gbp|bucks)\b/i,
      /\d(?:[ -]?\d){11,}/, // a card or account number
    ],
  });

  const LABEL = Object.freeze({ secret: 'a password or secret', health: 'a health detail', money: 'a money detail' });

  // 'secret' | 'health' | 'money' for text that looks private, or '' for text that doesn't.
  function looksPrivate(text) {
    const s = String(text ?? '');
    if (!s.trim()) return '';
    for (const kind of Object.keys(PATTERNS)) if (PATTERNS[kind].some((re) => re.test(s))) return kind;
    return '';
  }

  // Did the user explicitly ask Ai-01 to remember something? Then a private note is theirs
  // to keep, and is saved without asking. Only a request counts: a clause that starts with
  // one ("remember that…", "please don't forget…", "can you note that…", "…, save it"). Not
  // a negation ("don't remember this"), a question ("do you remember my wifi?") or "I can't
  // remember if I told you".
  const REQUEST = /^(?:(?:ok(?:ay)?|hey|hi|so|and|also|oh|ai-?01|now|just)\s+)*(?:please\s+)?(?:(?:can|could|will|would) you\s+(?:please\s+)?|i (?:want|need|'d like) you to\s+|i'd like you to\s+|be sure to\s+|make sure (?:you|to)\s+)?(?:remember(?!\s+(?:when|how|if|whether|what|who|where|why|which)\b)|memori[sz]e|don'?t forget|do not forget|never forget|note (?:this|that|it|down)|make a note|take a note|keep (?:this|that|it) in mind|save (?:this|that|it))\b(?:\s+(?:please|for me))?/i;
  // The user said not to keep it: "remember, don't save this: ...", "don't write that down",
  // "off the record". Then nothing is kept, asked about or not.
  // Only a request to Ai-01 counts, about this note (Fable #7927, item 8): the negation starts
  // the clause or follows "you" ("please don't save this", "you don't need to keep that"), and
  // the keep verb takes this/that/it, the note, or nothing. "I don't keep alcohol at home,
  // please remember that" and "please remember I never save receipts" are the user's habits.
  const NOT_KEEP = /(?:^|[.,;:!?\n]\s*|\b(?:remember|so|and|but|just|please|ok(?:ay)?|also|oh|hey|ai-?01)\b[\s,]*|\byou\s+)(?:please\s+)?(?:don'?t|do not|never|no need to|(?:you\s+)?(?:don'?t|do not) (?:need|have) to)\s+(?:(?:you|ever|even|bother to|please)\s+)*(?:save|keep|store|record|log|memori[sz]e|write down|write|note|remember|hold on to)(?:\s+(?:(?:this|that|it|these|those|any of (?:this|that|it)|anything|any of it|what i (?:just )?(?:said|told you)|my \w+|the \w+)\b(?:\s+down)?|down\b)|\s*$|\s*(?=[.,;:!?]))|\boff the record\b|\bforget (?:i said|that i said|this|that) (?:straight away|right away|after|once)\b|\b(?:not|nothing) (?:to be )?(?:saved|kept|stored)\b/i;
  const askedNotToKeep = (said) => String(said ?? '').replace(/[‘’]/g, "'").split(/\n/).some((line) => NOT_KEEP.test(line.trim()));
  // A question about what Ai-01 recalls is not a request: "can you remember my password?",
  // "remember my wifi?", "remember that time I got hacked?". A request phrased as a question
  // still is: "could you remember that my birthday is May 3?".
  const RECALL = /^(?:(?:ok(?:ay)?|hey|hi|so|and|also|oh|ai-?01|now|just)\s+)*(?:(?:can|could|will|would|do|did) you\s+(?:still\s+|please\s+)?)?remember\s+(?!that\s+(?!time\b|day\b|night\b|one\b))/i;
  const REMINISCE = /\bremember (?:that|the) (?:time|day|night|week|trip|one)\b|\bremember (?:last|when|how)\b/i;
  const askedToRemember = (said) => {
    const text = String(said ?? '').replace(/[‘’]/g, "'");
    if (askedNotToKeep(text)) return false;
    return (text.match(/[^.,;:!?\n]+[.,;:!?\n]*/g) || [])
      .flatMap((part) => {
        const pieces = part.split(/\s(?:but|and then|so|because)\s/i);
        const end = part.trim().slice(-1);
        return pieces.map((p, i) => ({ clause: p.trim().replace(/[.,;:!?\n]+$/, ''), question: i === pieces.length - 1 && end === '?' }));
      })
      .some(({ clause, question }) => REQUEST.test(clause) && !REMINISCE.test(clause) && !(question && RECALL.test(clause)));
  };

  return { PATTERNS, LABEL, looksPrivate, askedToRemember, askedNotToKeep };
});
