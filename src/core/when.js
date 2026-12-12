// When is a reminder due (S18)? Small models decide well that the user wants a reminder
// and what it says, but get the arithmetic wrong ("at five pm" at 4:54 PM came back as
// five hours; "an hour and a half" as one hour). So the harness reads the time from the
// user's own words when it can, and only falls back to the model's seconds when it can't.
// English phrasings only: "in 20 minutes", "in an hour and a half", "in half an hour",
// "in 1 hour 15 minutes", "at 5 pm", "at 6:30", "at noon", "tomorrow at 9am".
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcWhen = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const WORDS = {
    a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty-five': 45, 'forty five': 45, fifty: 50, ninety: 90,
  };
  const UNIT = { s: 1, sec: 1, secs: 1, second: 1, seconds: 1, m: 60, min: 60, mins: 60, minute: 60, minutes: 60, h: 3600, hr: 3600, hrs: 3600, hour: 3600, hours: 3600, day: 86400, days: 86400 };
  const NUM = '(\\d+(?:\\.\\d+)?|forty[- ]five|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|ninety)';
  const UNITS = '(seconds?|secs?|minutes?|mins?|hours?|hrs?|days?)';
  const num = (w) => (/^\d/.test(w) ? parseFloat(w) : WORDS[w.replace(/\s+/, ' ')] ?? NaN);

  // "in ..." -> { seconds, index }, or null.
  function relative(text) {
    const at = text.search(/\bin\s+(?:about\s+|around\s+|roughly\s+)?(?:\d|an?\b|half\b|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|ninety)/);
    if (at < 0) return null;
    const rest = text.slice(at);
    if (/^in\s+(?:about\s+|around\s+|roughly\s+)?half\s+an?\s+hour\b/.test(rest)) return { seconds: 1800, index: at };
    const part = new RegExp(`^\\s*(?:and\\s+|,\\s*)?${NUM}\\s+${UNITS}\\b(\\s+and\\s+a\\s+half)?`);
    let s = rest.replace(/^in\s+(?:about\s+|around\s+|roughly\s+)?/, ' ');
    let total = 0, found = false;
    for (let m; (m = s.match(part));) {
      const n = num(m[1]);
      if (!Number.isFinite(n)) break;
      const unit = UNIT[m[2]];
      total += n * unit + (m[3] ? unit / 2 : 0);
      found = true;
      s = s.slice(m[0].length);
    }
    return found && total > 0 ? { seconds: Math.round(total), index: at } : null;
  }

  // "at 5 pm", "at 6:30", "at noon", optionally "tomorrow" -> { seconds, index }, or null.
  function clock(text, now) {
    const found = clockTime(text);
    if (!found) return null;
    const seconds = until(found, text, now);
    return seconds == null ? null : { seconds, index: found.index };
  }

  function clockTime(text) {
    let h, min = 0, half = null, index;
    const m = text.match(new RegExp(`\\bat\\s+(\\d{1,2}|${Object.keys(WORDS).filter((w) => WORDS[w] <= 12 && w.length > 2).join('|')})(?:[:.](\\d{2}))?\\s*(a\\.?m\\.?|p\\.?m\\.?|o'?clock)?(?![\\w:])`));
    const noon = text.search(/\bat\s+noon\b/), midnight = text.search(/\bat\s+midnight\b/);
    if (noon >= 0) { h = 12; half = 'pm'; index = noon; }
    else if (midnight >= 0) { h = 0; half = 'am'; index = midnight; }
    else if (m) {
      index = m.index;
      h = num(m[1]);
      min = m[2] ? parseInt(m[2], 10) : 0;
      if (m[3] && /^a/.test(m[3])) half = 'am';
      else if (m[3] && /^p/.test(m[3])) half = 'pm';
    } else return null;
    return { h, min, half, index };
  }

  function until({ h, min, half }, text, now) {
    if (!Number.isFinite(h) || h > 23 || min > 59) return null;
    if (half && (h < 1 || h > 12) && !(h === 0 && half === 'am')) return null;
    if (half === 'pm' && h < 12) h += 12;
    if (half === 'am' && h === 12) h = 0;
    if (!half && /\b(tonight|this evening|in the evening|this afternoon)\b/.test(text) && h < 12) h += 12;
    const tomorrow = /\btomorrow\b/.test(text);
    const at = new Date(now.getTime());
    at.setSeconds(0, 0);
    at.setHours(h, min);
    if (tomorrow) {
      at.setDate(at.getDate() + 1);
    } else if (at <= now) {
      // no am/pm and 12 or under: the next time the clock shows it ("at 6:30" at 4:54 PM is 6:30 PM)
      const later = new Date(at.getTime());
      if (!half && h < 12) later.setHours(h + 12, min);
      if (later > now) return Math.ceil((later - now) / 1000);
      at.setDate(at.getDate() + 1);
    }
    return Math.ceil((at - now) / 1000);
  }

  // Seconds until due, from what the user said, or null when it names no time we understand.
  function parse(said, now = new Date()) {
    const text = String(said || '').toLowerCase().replace(/\s+/g, ' ');
    const found = [clock(text, now), relative(text)].filter(Boolean).sort((a, b) => a.index - b.index);
    return found.length ? found[0].seconds : null;
  }

  return { parse };
});
