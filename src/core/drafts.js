// The pending email draft and its approval (E4). Pure logic with an injected clock: main.js
// holds the one draft; the overlay only shows it. Loads with require() and with a <script>
// tag (after email.js), so the overlay can sort the words said while the card is open.
//
// The promises it keeps:
// - One draft at a time: a new request replaces it.
// - An approval names the draft and its revision. It is taken only for the draft that is
//   open now, at that revision, within its five minutes, while the contact still has the
//   address it was written for. Anything else is refused with a fixed sentence.
// - A draft is marked as sending before the mail goes and is gone after, sent or not: a
//   second approval, a retry or a double click never sends it twice.
// - A rewrite makes a new revision, which needs its own approval; nothing sends while one
//   is being written.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./email.js'));
  else root.NpcDrafts = factory(root.NpcEmail);
})(typeof self !== 'undefined' ? self : this, function (Email) {
  const LIFE_MS = 5 * 60 * 1000;

  const NO = Object.freeze({
    gone: "That email isn't waiting any more, so I didn't send it.",
    sending: "It's already on its way.",
    old: "That draft is more than 5 minutes old, so I didn't send it. Ask me again.",
    writing: "I'm still rewriting it. Send it when the new draft shows.",
    stale: "That draft has changed since, so I didn't send it. Check the new one.",
    contact: (name) => `${name}'s address changed or was removed after I wrote it, so I didn't send it.`,
  });

  function createDrafts({ now = Date.now, ms = LIFE_MS } = {}) {
    let draft = null; // { draftId, revision, contactId, address, name, subject, body, state, until, meta }
    let n = 0;
    let expiredId = '';
    const show = (d) => {
      if (!d) return null;
      const { meta, ...rest } = d;
      return { ...rest };
    };
    const expire = () => {
      if (draft && draft.state !== 'sending' && now() > draft.until) {
        expiredId = draft.draftId;
        draft = null;
      }
    };
    const mine = (id) => Boolean(draft) && draft.draftId === String(id);

    return {
      create({ contactId, address, name, subject, body, meta = {} }) {
        draft = {
          draftId: `e${++n}`, revision: 1, contactId: String(contactId), address: String(address), name: String(name),
          subject: String(subject), body: String(body), state: 'open', until: now() + ms, meta,
        };
        return show(draft);
      },
      pending() {
        expire();
        return show(draft);
      },
      meta(id) {
        expire();
        return mine(id) ? draft.meta : null;
      },
      // approval: { draftId, revision } -> { ok: true, draft } (now sending) or { refused }
      approve(approval, contacts) {
        const id = approval && typeof approval.draftId === 'string' ? approval.draftId : '';
        if (draft && mine(id) && draft.state !== 'sending' && now() > draft.until) {
          draft = null;
          return { refused: NO.old };
        }
        if (!draft || !mine(id)) return { refused: expiredId && expiredId === id ? NO.old : NO.gone };
        if (draft.state === 'sending') return { refused: NO.sending };
        if (draft.state === 'writing') return { refused: NO.writing };
        if (approval.revision !== draft.revision) return { refused: NO.stale };
        const c = (Array.isArray(contacts) ? contacts : []).find((x) => x && x.id === draft.contactId);
        if (!c || c.address !== draft.address) return { refused: NO.contact(draft.name) };
        draft.state = 'sending';
        return { ok: true, draft: show(draft) };
      },
      // The send is over, whatever came of it: the draft is gone (no retry by itself).
      done(id) {
        if (mine(id)) draft = null;
      },
      drop(id) {
        if (draft && (id === undefined || mine(id)) && draft.state !== 'sending') {
          draft = null;
          return true;
        }
        return false;
      },
      // A rewrite starts: only for the open draft at the revision on show.
      writing(id, revision) {
        expire();
        if (!mine(id) || draft.state !== 'open' || draft.revision !== revision) return false;
        draft.state = 'writing';
        return true;
      },
      // The rewrite failed: the draft as it was.
      unwrite(id) {
        if (!mine(id) || draft.state !== 'writing') return null;
        draft.state = 'open';
        return show(draft);
      },
      // The new text: a new revision and a new five minutes. null when the draft was
      // dropped or replaced meanwhile.
      revise(id, { subject, body }, meta = {}) {
        if (!mine(id) || draft.state !== 'writing') return null;
        draft = { ...draft, revision: draft.revision + 1, subject: String(subject), body: String(body), state: 'open', until: now() + ms, meta: { ...draft.meta, ...meta } };
        return show(draft);
      },
    };
  }

  // ---- the words while the card is open ----
  // 'send' ("send it", "send the email"), 'drop' ("don't send it"), 'hint' (a bare "send"),
  // 'edit' (Email.isEdit) or null: anything else, a bare "yes" included, is ordinary chat.
  const SEND = /^(?:please\s+)?(?:send it|send the email)(?:,? please)?[.!]*$/i;
  const DROP = /^(?:(?:don't|do not)\s+send(?:\s+it|\s+the email)?|cancel the email)[.!]*$/i;
  const HINT = /^(?:send|send the mail)[.!]*$/i;
  const SEND_HINT = "Say 'send it' or click Send to send the email.";
  function cardWord(text) {
    const t = typeof text === 'string' ? text.trim() : '';
    if (!t) return null;
    if (SEND.test(t)) return 'send';
    if (DROP.test(t)) return 'drop';
    if (HINT.test(t)) return 'hint';
    if (Email.isEdit(t)) return 'edit';
    return null;
  }

  return { LIFE_MS, NO, SEND_HINT, createDrafts, cardWord };
});
