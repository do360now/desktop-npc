// English text -> Kokoro phonemes, without eSpeak (S13).
//
// kokoro-js phonemizes with eSpeak NG (GPL-3.0), which Ai-01 can't ship. This is a small
// port of the parts of misaki (hexgrad/misaki, Apache-2.0, Kokoro's own G2P) that matter
// for chat replies: its US "gold" and "silver" dictionaries (downloaded with the model),
// the -s/-ed/-ing stems, the a/an/the/to cases and spelled-out acronyms. Words in neither
// dictionary fall back to a few letter-to-sound rules. Pure: no fs, no Electron.
'use strict';

const PRIMARY = 'ˈ';
const SECONDARY = 'ˌ';
const VOWELS = new Set('AIOQWYaiuæɑɒɔəɛɜɪʊʌᵻ');
const US_TAUS = new Set('AIOWYiuæɑəɛɪɹʊʌ');
const PUNCT = new Set(';:,.!?—…"“”()');
const SYMBOLS = { '%': 'percent', '&': 'and', '+': 'plus', '@': 'at' };

// ---------- text normalization ----------

const ONES = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen',
  'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SCALES = [[1e12, 'trillion'], [1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']];

function under1000(n) {
  const out = [];
  if (n >= 100) { out.push(ONES[Math.floor(n / 100)], 'hundred'); n %= 100; }
  if (n >= 20) { out.push(TENS[Math.floor(n / 10)] + (n % 10 ? '-' + ONES[n % 10] : '')); }
  else if (n > 0 || !out.length) out.push(ONES[n]);
  return out.join(' ');
}

function numberToWords(n) {
  if (!Number.isFinite(n)) return '';
  if (n < 0) return 'minus ' + numberToWords(-n);
  n = Math.floor(n);
  if (n === 0) return 'zero';
  const out = [];
  for (const [v, name] of SCALES) {
    if (n >= v) { out.push(under1000(Math.floor(n / v)), name); n %= v; }
  }
  if (n > 0) out.push(under1000(n));
  return out.join(' ');
}

function yearToWords(y) {
  // 1984 -> nineteen eighty-four, 2005 -> two thousand five, 1900 -> nineteen hundred.
  if (y >= 2000 && y < 2010) return numberToWords(y);
  const hi = Math.floor(y / 100), lo = y % 100;
  if (lo === 0) return under1000(hi) + ' hundred';
  return under1000(hi) + ' ' + (lo < 10 ? 'oh ' + ONES[lo] : under1000(lo));
}

const ORDINAL_FIX = { one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth',
  nine: 'ninth', twelve: 'twelfth' };
function ordinalToWords(n) {
  const w = numberToWords(n);
  return w.replace(/([a-z]+)$/, (last) => ORDINAL_FIX[last]
    || (last.endsWith('y') ? last.slice(0, -1) + 'ieth' : last + 'th'));
}

function digits(s) { return s.split('').map((d) => ONES[+d]).join(' '); }

function normalize(text) {
  return String(text || '')
    .replace(/[‘’`]/g, "'")
    .replace(/[«»]/g, '"')
    .replace(/[–]/g, ', ')
    .replace(/\s+/g, ' ')
    .replace(/\b(Dr|DR)\.(?= [A-Z])/g, 'Doctor')
    .replace(/\b(Mr|MR)\.(?= [A-Z])/g, 'Mister')
    .replace(/\b(Ms|MS)\.(?= [A-Z])/g, 'Miss')
    .replace(/\b(Mrs|MRS)\.(?= [A-Z])/g, 'Missus')
    .replace(/\be\.g\./gi, 'for example').replace(/\bi\.e\./gi, 'that is')
    .replace(/\betc\./gi, 'etcetera')
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\b(\d{1,2}):(\d{2})\b/g, (m, h, mm) => {
      const min = +mm;
      return numberToWords(+h) + ' ' + (min === 0 ? "o'clock" : min < 10 ? 'oh ' + ONES[min] : numberToWords(min));
    })
    .replace(/([$£€])(\d+)(?:\.(\d{1,2}))?\b/g, (m, cur, whole, cents) => {
      const unit = cur === '$' ? 'dollar' : cur === '£' ? 'pound' : 'euro';
      let s = numberToWords(+whole) + ' ' + unit + (+whole === 1 ? '' : 's');
      if (cents && +cents) {
        const c = +cents.padEnd(2, '0');
        s += ' and ' + numberToWords(c) + (cur === '£' ? (c === 1 ? ' penny' : ' pence') : (c === 1 ? ' cent' : ' cents'));
      }
      return s;
    })
    .replace(/\b(\d+)(st|nd|rd|th)\b/gi, (m, n) => ordinalToWords(+n))
    .replace(/\b(1[1-9]\d\d|20[1-9]\d)(s?)\b/g, (m, y, s) => {
      const w = yearToWords(+y);
      return s ? w.replace(/y$/, 'ie') + 's' : w;
    })
    .replace(/\b0(\d+)\b/g, (m, rest) => 'zero ' + digits(rest))
    .replace(/(\d+)\.(\d+)/g, (m, a, b) => numberToWords(+a) + ' point ' + digits(b))
    .replace(/(\d)\s*-\s*(\d)/g, '$1 to $2')
    .replace(/\d+/g, (m) => ' ' + numberToWords(+m) + ' ')
    .replace(/[%&+@]/g, (c) => ' ' + SYMBOLS[c] + ' ')
    .replace(/ +/g, ' ')
    .trim();
}

// ---------- tokenizing ----------

// Words (letters and inner apostrophes), punctuation Kokoro knows, and the spaces between.
// Everything else (emoji, slashes, asterisks) is dropped; hyphens split words.
function tokenize(text) {
  const tokens = [];
  const re = /([A-Za-zÀ-ÿ]+(?:'[A-Za-zÀ-ÿ]+)*'?)|([;:,.!?—…"“”()]+)|(\s+)|(.)/g;
  let m;
  while ((m = re.exec(text))) {
    if (m[1]) tokens.push({ kind: 'word', text: m[1] });
    else if (m[2]) tokens.push({ kind: 'punct', text: m[2] });
    else if (m[3] || m[4] === '-' || m[4] === '/') tokens.push({ kind: 'space' });
  }
  return tokens;
}

// ---------- stress ----------

function restress(ps) {
  // Move each stress mark to just before the vowel it belongs to.
  const chars = [...ps];
  const out = [];
  let pending = '';
  for (const c of chars) {
    if (c === PRIMARY || c === SECONDARY) { pending = c; continue; }
    if (pending && VOWELS.has(c)) { out.push(pending); pending = ''; }
    out.push(c);
  }
  return out.join('');
}

function applyStress(ps, stress) {
  if (ps == null || stress == null) return ps;
  const hasP = ps.includes(PRIMARY), hasS = ps.includes(SECONDARY);
  const hasVowel = [...ps].some((c) => VOWELS.has(c));
  if (stress < -1) return ps.replace(/[ˈˌ]/g, '');
  if (stress === -1 || ((stress === 0 || stress === -0.5) && hasP)) {
    return ps.replace(/ˌ/g, '').replace(/ˈ/g, SECONDARY);
  }
  if ((stress === 0 || stress === 0.5 || stress === 1) && !hasP && !hasS) {
    return hasVowel ? restress(SECONDARY + ps) : ps;
  }
  if (stress >= 1 && !hasP && hasS) return ps.replace(/ˌ/g, PRIMARY);
  if (stress > 1 && !hasP && !hasS) return hasVowel ? restress(PRIMARY + ps) : ps;
  return ps;
}

// ---------- letter-to-sound fallback ----------
// A short, ordered rule list (longest graphemes first) for words in neither dictionary.
// Good enough for names and made-up words; the dictionaries cover ordinary English.

const LTS = [
  ['tion', 'ʃən'], ['sion', 'ʒən'], ['ture', 'ʧəɹ'], ['ough', 'O'], ['augh', 'ɔ'], ['eigh', 'A'],
  ['igh', 'I'], ['tch', 'ʧ'], ['dge', 'ʤ'], ['sch', 'sk'], ['que', 'k'], ['ing', 'ɪŋ'],
  ['ph', 'f'], ['sh', 'ʃ'], ['ch', 'ʧ'], ['th', 'θ'], ['wh', 'w'], ['ck', 'k'], ['ng', 'ŋ'],
  ['qu', 'kw'], ['gh', 'ɡ'], ['kn', 'n'], ['wr', 'ɹ'], ['ee', 'i'], ['ea', 'i'], ['oo', 'u'],
  ['ai', 'A'], ['ay', 'A'], ['oa', 'O'], ['ow', 'O'], ['ou', 'W'], ['oi', 'Y'], ['oy', 'Y'],
  ['au', 'ɔ'], ['aw', 'ɔ'], ['ew', 'u'], ['ie', 'i'], ['ei', 'A'], ['ue', 'u'], ['er', 'əɹ'],
  ['ir', 'ɜɹ'], ['ur', 'ɜɹ'], ['ar', 'ɑɹ'], ['or', 'ɔɹ'], ['ll', 'l'], ['ss', 's'], ['tt', 't'],
  ['pp', 'p'], ['mm', 'm'], ['nn', 'n'], ['rr', 'ɹ'], ['ff', 'f'], ['dd', 'd'], ['bb', 'b'],
  ['gg', 'ɡ'], ['zz', 'z'], ['cc', 'k'],
  ['a', 'æ'], ['b', 'b'], ['c', 'k'], ['d', 'd'], ['e', 'ɛ'], ['f', 'f'], ['g', 'ɡ'], ['h', 'h'],
  ['i', 'ɪ'], ['j', 'ʤ'], ['k', 'k'], ['l', 'l'], ['m', 'm'], ['n', 'n'], ['o', 'ɑ'], ['p', 'p'],
  ['q', 'k'], ['r', 'ɹ'], ['s', 's'], ['t', 't'], ['u', 'ʌ'], ['v', 'v'], ['w', 'w'], ['x', 'ks'],
  ['y', 'i'], ['z', 'z'],
];
const LONG = { a: 'A', e: 'i', i: 'I', o: 'O', u: 'u' };

function letterToSound(word) {
  let w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w) return '';
  let out = '';
  // Magic e: "bake", "mine": a single vowel, one consonant, final e.
  const magic = /([aeiou])([^aeiouwy])e$/.exec(w);
  let magicAt = -1;
  if (magic && w.length > 3) { magicAt = magic.index; w = w.slice(0, -1); }
  let i = 0;
  while (i < w.length) {
    if (i === magicAt) { out += LONG[w[i]]; i++; continue; }
    if (w[i] === 'c' && /[eiy]/.test(w[i + 1] || '')) { out += 's'; i++; continue; }
    if (w[i] === 'g' && /[eiy]/.test(w[i + 1] || '') && i > 0) { out += 'ʤ'; i++; continue; }
    if (w[i] === 'y' && i === w.length - 1 && i > 0) { out += 'i'; i++; continue; }
    if (w[i] === 'y' && i > 0 && !/[aeiou]/.test(w[i - 1])) { out += 'ɪ'; i++; continue; }
    if (w[i] === 'y' && i === 0) { out += 'j'; i++; continue; }
    if (w[i] === 's' && i === w.length - 1 && i > 0 && !/[sfktp]/.test(w[i - 1])) { out += 'z'; i++; continue; }
    let hit = null;
    for (const [g, p] of LTS) {
      if (w.startsWith(g, i)) { hit = [g, p]; break; }
    }
    if (!hit) { i++; continue; }
    out += hit[1];
    i += hit[0].length;
  }
  return applyStress(out, 2);
}

// ---------- the lexicon ----------

function createG2P(gold, silver, extra) {
  gold = gold || {};
  silver = silver || {};
  const custom = Object.assign({ 'Ai': 'ˈAˈI', 'AI': 'ˈAˈI' }, extra || {});

  const cap = (w) => w.charAt(0).toUpperCase() + w.slice(1);
  // misaki's grow_dictionary, done lazily: "hello" also answers "Hello" and vice versa.
  function entry(dict, w) {
    if (Object.prototype.hasOwnProperty.call(dict, w)) return dict[w];
    if (w.length < 2) return undefined;
    const lw = w.toLowerCase();
    if (w === lw && Object.prototype.hasOwnProperty.call(dict, cap(w))) return dict[cap(w)];
    if (w === cap(lw) && w !== lw && Object.prototype.hasOwnProperty.call(dict, lw)) return dict[lw];
    return undefined;
  }
  const pick = (v) => (v && typeof v === 'object' ? v.DEFAULT : v);

  function isKnown(w) {
    if (entry(gold, w) !== undefined || entry(silver, w) !== undefined) return true;
    if (!/^[A-Za-z']+$/.test(w)) return false;
    if (w.length === 1) return true;
    if (w === w.toUpperCase() && entry(gold, w.toLowerCase()) !== undefined) return true;
    return false;
  }

  function spell(w) {
    const parts = [];
    for (const c of w) {
      if (!/[A-Za-z]/.test(c)) continue;
      const p = pick(gold[c.toUpperCase()]);
      if (p == null) return null;
      parts.push(p);
    }
    if (!parts.length) return null;
    const ps = applyStress(parts.join(''), 0);
    const at = ps.lastIndexOf(SECONDARY);
    return at < 0 ? ps : ps.slice(0, at) + PRIMARY + ps.slice(at + 1);
  }

  function lookup(w, stress) {
    if (w === w.toUpperCase() && entry(gold, w) === undefined) w = w.toLowerCase();
    let ps = pick(entry(gold, w));
    if (ps == null) ps = pick(entry(silver, w));
    if (ps == null) return null;
    return applyStress(ps, stress);
  }

  const s = (stem) => {
    if (!stem) return null;
    const last = stem[stem.length - 1];
    if ('ptkfθ'.includes(last)) return stem + 's';
    if ('szʃʒʧʤ'.includes(last)) return stem + 'ᵻz';
    return stem + 'z';
  };
  const ed = (stem) => {
    if (!stem) return null;
    const last = stem[stem.length - 1];
    if ('pkfθʃsʧ'.includes(last)) return stem + 't';
    if (last === 'd') return stem + 'ᵻd';
    if (last !== 't') return stem + 'd';
    if (stem.length < 2) return stem + 'ɪd';
    if (US_TAUS.has(stem[stem.length - 2])) return stem.slice(0, -1) + 'ɾᵻd';
    return stem + 'ᵻd';
  };
  const ing = (stem) => {
    if (!stem) return null;
    if (stem.length > 1 && stem.endsWith('t') && US_TAUS.has(stem[stem.length - 2])) return stem.slice(0, -1) + 'ɾɪŋ';
    return stem + 'ɪŋ';
  };

  function stemmed(w, stress) {
    const lw = w.toLowerCase();
    if (lw.length >= 3 && lw.endsWith('s')) {
      let stem = null;
      if (!lw.endsWith('ss') && isKnown(lw.slice(0, -1))) stem = lw.slice(0, -1);
      else if ((lw.endsWith("'s") || (lw.length > 4 && lw.endsWith('es') && !lw.endsWith('ies'))) && isKnown(lw.slice(0, -2))) stem = lw.slice(0, -2);
      else if (lw.length > 4 && lw.endsWith('ies') && isKnown(lw.slice(0, -3) + 'y')) stem = lw.slice(0, -3) + 'y';
      if (stem) return s(lookup(stem, stress));
    }
    if (lw.length >= 4 && lw.endsWith('d')) {
      let stem = null;
      if (!lw.endsWith('dd') && isKnown(lw.slice(0, -1))) stem = lw.slice(0, -1);
      else if (lw.length > 4 && lw.endsWith('ed') && !lw.endsWith('eed') && isKnown(lw.slice(0, -2))) stem = lw.slice(0, -2);
      if (stem) return ed(lookup(stem, stress));
    }
    if (lw.length >= 5 && lw.endsWith('ing')) {
      let stem = null;
      const base = lw.slice(0, -3);
      if (lw.length > 5 && isKnown(base)) stem = base;
      else if (isKnown(base + 'e')) stem = base + 'e';
      else if (lw.length > 5 && /([bcdgklmnprstvxz])\1ing$|cking$/.test(lw) && isKnown(lw.slice(0, -4))) stem = lw.slice(0, -4);
      if (stem) return ing(lookup(stem, stress == null ? 0.5 : stress));
    }
    return null;
  }

  // futureVowel: true/false if the next word starts with a vowel sound, null at a pause.
  function special(w, futureVowel) {
    if (custom[w]) return custom[w];
    if (w === 'a' || w === 'A') return futureVowel == null ? 'ˈA' : 'ɐ';
    if (w === 'an' || w === 'An') return 'ɐn';
    if (w === 'I') return SECONDARY + 'I';
    if (w === 'to' || w === 'To') return futureVowel == null ? pick(gold.to) || 'tˈu' : futureVowel ? 'tʊ' : 'tə';
    if (w === 'the' || w === 'The') return futureVowel ? 'ði' : 'ðə';
    if (w === 'in' || w === 'In') return futureVowel == null ? 'ˈɪn' : 'ɪn';
    return null;
  }

  function word(w, futureVowel) {
    const sp = special(w, futureVowel);
    if (sp) return sp;
    if (isKnown(w)) {
      const ps = lookup(w);
      if (ps) return ps;
    }
    if (w.endsWith("'") && isKnown(w.slice(0, -1))) return lookup(w.slice(0, -1));
    const plural = /^([A-Z]{2,5})'?s$/.exec(w); // "GPUs", "API's"
    if (plural && entry(gold, plural[1].toLowerCase()) === undefined) {
      const sp3 = spell(plural[1]);
      if (sp3) return s(sp3);
    }
    const st = stemmed(w);
    if (st) return st;
    // ALL CAPS, or one letter: spell it ("NASA" is in the dictionary; "GPU" isn't).
    if (w.length <= 4 && w === w.toUpperCase()) {
      const sp2 = spell(w);
      if (sp2) return sp2;
    }
    return letterToSound(w);
  }

  function startsWithVowel(ps) {
    for (const c of ps || '') {
      if (c === PRIMARY || c === SECONDARY) continue;
      return VOWELS.has(c);
    }
    return false;
  }

  // text -> phoneme string for Kokoro.
  function phonemize(text) {
    const tokens = tokenize(normalize(text));
    const out = new Array(tokens.length);
    let next = null; // the next word's phonemes, or null after punctuation
    for (let i = tokens.length - 1; i >= 0; i--) {
      const t = tokens[i];
      if (t.kind === 'space') { out[i] = ' '; continue; }
      if (t.kind === 'punct') { out[i] = t.text; next = null; continue; }
      const ps = word(t.text, next == null ? null : startsWithVowel(next)) || '';
      out[i] = ps;
      next = ps;
    }
    return out.join('').replace(/ +/g, ' ').replace(/ ([;:,.!?…)”])/g, '$1').trim();
  }

  return { phonemize, word, lookup, isKnown };
}

// ---------- Kokoro tokens ----------

// Kokoro-82M v1.0's tokenizer.json vocabulary: one id per phoneme character; '$' pads.
const VOCAB = {"$":0,";":1,":":2,",":3,".":4,"!":5,"?":6,"—":9,"…":10,"\"":11,"(":12,")":13,"“":14,"”":15," ":16,"̃":17,"ʣ":18,"ʥ":19,"ʦ":20,"ʨ":21,"ᵝ":22,"ꭧ":23,"A":24,"I":25,"O":31,"Q":33,"S":35,"T":36,"W":39,"Y":41,"ᵊ":42,"a":43,"b":44,"c":45,"d":46,"e":47,"f":48,"h":50,"i":51,"j":52,"k":53,"l":54,"m":55,"n":56,"o":57,"p":58,"q":59,"r":60,"s":61,"t":62,"u":63,"v":64,"w":65,"x":66,"y":67,"z":68,"ɑ":69,"ɐ":70,"ɒ":71,"æ":72,"β":75,"ɔ":76,"ɕ":77,"ç":78,"ɖ":80,"ð":81,"ʤ":82,"ə":83,"ɚ":85,"ɛ":86,"ɜ":87,"ɟ":90,"ɡ":92,"ɥ":99,"ɨ":101,"ɪ":102,"ʝ":103,"ɯ":110,"ɰ":111,"ŋ":112,"ɳ":113,"ɲ":114,"ɴ":115,"ø":116,"ɸ":118,"θ":119,"œ":120,"ɹ":123,"ɾ":125,"ɻ":126,"ʁ":128,"ɽ":129,"ʂ":130,"ʃ":131,"ʈ":132,"ʧ":133,"ʊ":135,"ʋ":136,"ʌ":138,"ɣ":139,"ɤ":140,"χ":142,"ʎ":143,"ʒ":147,"ʔ":148,"ˈ":156,"ˌ":157,"ː":158,"ʰ":162,"ʲ":164,"↓":169,"→":171,"↗":172,"↘":173,"ᵻ":177};
const MAX_TOKENS = 510;

// Phonemes -> ids wrapped in the pad token. Unknown characters are dropped.
function toIds(phonemes) {
  const ids = [0];
  for (const c of phonemes) {
    if (Object.prototype.hasOwnProperty.call(VOCAB, c)) ids.push(VOCAB[c]);
    if (ids.length > MAX_TOKENS) break;
  }
  ids.push(0);
  return ids;
}

module.exports = { createG2P, normalize, tokenize, numberToWords, applyStress, letterToSound, toIds, VOCAB, MAX_TOKENS };
