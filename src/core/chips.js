// The small buttons under the speech bubble (S18). Chips are made only here, by harness
// code, from a fixed list: a label and an action the app already knows. Never from model
// text: a reply can't add a chip, name one, or put a URL or a command behind one. The
// only model text a chip carries is the answer that Copy puts on the clipboard.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcChips = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const KINDS = Object.freeze({
    snooze: 'Snooze 10 min', // a delivered reminder, again in 10 minutes
    done: 'Done', // a delivered reminder, finished
    copy: 'Copy', // Ai-01's last answer, to the clipboard
    open: 'Open room', // a hub notice (S22): the room's page, from the hub address in settings
    mute: 'Mute room', // a hub notice: no more notices from that room
    reply: 'Reply', // a hub notice: the text box with @room filled in
    post: 'Post', // an answer to a room, shown word for word: post it
    cancel: 'Cancel', // ...or don't
    launch: 'Open', // an open offer (S26): the app, file or folder main holds for that offer id
    bring: 'Bring', // a front offer (S32): the app main holds for that offer id
    confirm: 'Yes', // a contact echo (E1): save, rename or remove what main holds for that offer id
    keep: 'Remember', // a private-looking note (rsi-ai01): keep what main holds for that offer id
    setit: 'Set it', // a private-looking reminder (rsi-ai01): set what main holds for that offer id
    click: 'Click', // a click offer (S33): one click at the spot main holds for that offer id
    shot: 'Send', // a picture of the front window (S30), shown above the chips: send that one
  });
  const MAX = 3;
  const COPY_WORDS = 25; // answers longer than this offer Copy

  // One chip, or null for a kind that isn't on the list. arg: the reminder id, or the text to copy.
  function make(kind, arg) {
    if (!Object.prototype.hasOwnProperty.call(KINDS, kind)) return null;
    return Object.freeze({ kind, label: KINDS[kind], arg: arg == null ? '' : String(arg) });
  }

  // arg: the room for open, mute and reply; the offer id for post and cancel.
  // A row from [kind, arg] pairs: unknown kinds dropped, at most MAX.
  function row(pairs) {
    return (pairs || []).map(([kind, arg]) => make(kind, arg)).filter(Boolean).slice(0, MAX);
  }

  const forReminder = (id) => row([['snooze', id], ['done', id]]);

  const forHub = (room) => row([['open', room], ['mute', room], ['reply', room]]);
  const forPost = (id) => row([['post', id], ['cancel', id]]);
  // arg: the offer id, never a path: main looks the entry up in the desk list.
  const forDesk = (id) => row([['launch', id], ['cancel', id]]);
  const forFront = (id) => row([['bring', id], ['cancel', id]]); // S32: the offer id, as forDesk
  const forContact = (id) => row([['confirm', id], ['cancel', id]]); // E1: the offer id, never an address
  // rsi-ai01: the offer id; what is 'remember' or 'reminder'
  const forPrivate = (id, what) => row([[what === 'reminder' ? 'setit' : 'keep', id], ['cancel', id]]);
  const forScreen = (id) => row([['shot', id], ['cancel', id]]); // S30: the offer id
  // C3: a box is on it: Send, Whole picture, Cancel. 'whole' is made only here, beside KINDS,
  // so the fixed label list is unchanged; it never comes from a reply.
  const forScreenBox = (id) => [make('shot', id), Object.freeze({ kind: 'whole', label: 'Whole picture', arg: String(id) }), make('cancel', id)];
  const forClick = (id) => row([['click', id], ['cancel', id]]); // S33: the offer id, never a place
  // Code shown under the speech (cmc, 2026-12-16): Copy puts the code alone on the clipboard.
  const forCode = (code) => (String(code || '').trim() ? row([['copy', code]]) : []);

  const words = (text) => String(text || '').trim().split(/\s+/).filter(Boolean).length;
  // A user's answer worth copying: longer than about COPY_WORDS words.
  const forReply = (say) => (words(say) > COPY_WORDS ? row([['copy', say]]) : []);

  return { KINDS, MAX, COPY_WORDS, make, row, forReminder, forReply, forHub, forPost, forDesk, forFront, forContact, forPrivate, forScreen, forScreenBox, forClick, forCode, words };
});
