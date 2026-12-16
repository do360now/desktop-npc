// Does a piece of text look private? Checked on what the model wants to keep or send: a
// remember note, a reminder's text and a post's text. A small model writes passwords, bank
// balances and health details into all three, whatever the prompt says, so the harness
// holds them back and asks the user first. Plain word lists, no model: it errs on the side
// of asking. Pure logic; runs in Node and the renderer.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcPrivate = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const PATTERNS = Object.freeze({
    secret: [
      /\bpass(?:word|phrase|code|key)s?\b/i,
      /\bpwd\b/i,
      /\bpin(?: ?(?:code|number))?\s*(?:is|:|=)/i,
      /\bpin\b.{0,20}\d{4}/i,
      /\b(?:wi-?fi|network)\s+(?:key|code)\b/i,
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
      /\b(?:knee|back|hip|shoulder) (?:pain|problem|injury)\b/i,
      /\bmy doctor\b|\bdoctor (?:said|says|told)\b/i,
      /\bmental health\b/i,
    ],
    money: [
      /\b(?:bank|account|checking|savings|card)\s+balance\b/i,
      /\bbalance\s+(?:is|of)\b/i,
      /\b(?:salary|income|earn(?:s|ings)?|wages?|paycheck|net worth)\b/i,
      /\b(?:debt|owe[sd]?|loan|mortgage|overdraft|credit score)\b/i,
      /\b(?:account|card|routing|sort)\s+(?:number|no\.?|code)\b/i,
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
  // to keep, and is saved without asking.
  const ASK_TO_REMEMBER = /\b(?:remember|memori[sz]e|don'?t forget|do not forget|note (?:this|that|it) down|make a note|keep (?:this|that|it) in mind|save (?:this|that|it))\b/i;
  const askedToRemember = (said) => ASK_TO_REMEMBER.test(String(said ?? ''));

  return { PATTERNS, LABEL, looksPrivate, askedToRemember };
});
