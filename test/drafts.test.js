const { test } = require('node:test');
const assert = require('node:assert/strict');
const Drafts = require('../src/core/drafts.js');

const CONTACTS = [{ id: 'c1', name: 'Ann', address: 'ann@example.com' }, { id: 'c2', name: 'Bob', address: 'bob@example.org' }];
const NEW = { contactId: 'c1', address: 'ann@example.com', name: 'Ann', subject: 'Build', body: 'It is up.\n\n— Ai-01', meta: { what: 'that it is up', raw: { subject: 'Build', body: 'It is up.' }, edits: [] } };

function clock(start = 1000) {
  let t = start;
  return { now: () => t, add: (ms) => { t += ms; } };
}

test('E4 create: one draft at a time, shown without its meta, five minutes to live', () => {
  const c = clock();
  const d = Drafts.createDrafts({ now: c.now });
  const a = d.create(NEW);
  assert.deepEqual(a, { draftId: 'e1', revision: 1, contactId: 'c1', address: 'ann@example.com', name: 'Ann', subject: 'Build', body: 'It is up.\n\n— Ai-01', state: 'open', until: 1000 + 5 * 60 * 1000 });
  assert.equal(Drafts.LIFE_MS, 5 * 60 * 1000);
  const b = d.create({ ...NEW, contactId: 'c2', address: 'bob@example.org', name: 'Bob' });
  assert.equal(b.draftId, 'e2');
  assert.equal(d.pending().draftId, 'e2'); // the new request replaced the old one
  assert.match(d.approve({ draftId: 'e1', revision: 1 }, CONTACTS).refused, /isn't waiting any more/);
  assert.deepEqual(d.meta('e2'), NEW.meta);
  assert.equal(d.meta('e1'), null);
});

test('E4 approve: sends the exact draft once; a double approval sends once', () => {
  const d = Drafts.createDrafts({ now: clock().now });
  const { draftId } = d.create(NEW);
  const ok = d.approve({ draftId, revision: 1 }, CONTACTS);
  assert.equal(ok.ok, true);
  assert.deepEqual({ to: ok.draft.contactId, subject: ok.draft.subject, body: ok.draft.body }, { to: 'c1', subject: 'Build', body: 'It is up.\n\n— Ai-01' });
  assert.equal(d.pending().state, 'sending');
  // a typed and a clicked approval, a double click, a retry: refused while it is sending
  for (let i = 0; i < 3; i++) assert.match(d.approve({ draftId, revision: 1 }, CONTACTS).refused, /already on its way/);
  d.done(draftId);
  assert.equal(d.pending(), null);
  assert.match(d.approve({ draftId, revision: 1 }, CONTACTS).refused, /isn't waiting any more/); // sent: gone
});

test('E4 a failed send is not retried by itself: the draft is gone', () => {
  const d = Drafts.createDrafts({ now: clock().now });
  const { draftId } = d.create(NEW);
  d.approve({ draftId, revision: 1 }, CONTACTS);
  d.done(draftId);
  assert.equal(d.pending(), null);
});

test('E4 approve refuses: unknown id, stale revision, expired, changed or removed contact, dropped', () => {
  const c = clock();
  const d = Drafts.createDrafts({ now: c.now });
  const { draftId } = d.create(NEW);
  assert.match(d.approve({ draftId: 'e9', revision: 1 }, CONTACTS).refused, /isn't waiting any more/);
  assert.match(d.approve({ draftId, revision: 2 }, CONTACTS).refused, /changed since/);
  assert.match(d.approve({ draftId, revision: '1' }, CONTACTS).refused, /changed since/); // the exact numbers only
  assert.match(d.approve({}, CONTACTS).refused, /isn't waiting any more/);
  assert.match(d.approve(null, CONTACTS).refused, /isn't waiting any more/);
  assert.match(d.approve({ draftId, revision: 1 }, [{ id: 'c1', name: 'Ann', address: 'other@example.com' }]).refused, /Ann's address changed or was removed/);
  assert.match(d.approve({ draftId, revision: 1 }, [CONTACTS[1]]).refused, /Ann's address changed or was removed/);
  assert.match(d.approve({ draftId, revision: 1 }, null).refused, /Ann's address changed or was removed/);
  assert.equal(d.pending().state, 'open'); // a refusal leaves it as it was
  c.add(5 * 60 * 1000 + 1);
  assert.match(d.approve({ draftId, revision: 1 }, CONTACTS).refused, /more than 5 minutes old/);
  assert.equal(d.pending(), null);
  const again = d.create(NEW);
  assert.equal(d.drop(again.draftId), true);
  assert.match(d.approve({ draftId: again.draftId, revision: 1 }, CONTACTS).refused, /isn't waiting any more/);
  assert.equal(d.drop('e99'), false);
});

test('E4 a redraft needs its own approval; nothing sends while it is being written', () => {
  const c = clock();
  const d = Drafts.createDrafts({ now: c.now });
  const { draftId } = d.create(NEW);
  assert.equal(d.writing(draftId, 1), true);
  assert.equal(d.pending().state, 'writing');
  assert.match(d.approve({ draftId, revision: 1 }, CONTACTS).refused, /still rewriting/);
  assert.equal(d.writing(draftId, 1), false); // one rewrite at a time
  c.add(60 * 1000);
  const r2 = d.revise(draftId, { subject: 'Build up', body: 'Up!\n\n— Ai-01' }, { edits: ['shorter'] });
  assert.equal(r2.revision, 2);
  assert.equal(r2.state, 'open');
  assert.equal(r2.until, 1000 + 60 * 1000 + 5 * 60 * 1000); // a new draft, a new five minutes
  assert.deepEqual(d.meta(draftId).edits, ['shorter']);
  assert.match(d.approve({ draftId, revision: 1 }, CONTACTS).refused, /changed since/); // the old one can't be sent
  const ok = d.approve({ draftId, revision: 2 }, CONTACTS);
  assert.equal(ok.draft.subject, 'Build up');
  // a rewrite that failed: back to the draft as it was
  const e = d.create(NEW);
  d.writing(e.draftId, 1);
  assert.equal(d.unwrite(e.draftId).state, 'open');
  assert.equal(d.pending().revision, 1);
  assert.equal(d.revise('e99', { subject: 's', body: 'b' }), null);
  assert.equal(d.writing(e.draftId, 7), false); // a stale revision can't be rewritten
});

test('E4 a draft dropped or replaced while it was being rewritten stays gone', () => {
  const d = Drafts.createDrafts({ now: clock().now });
  const { draftId } = d.create(NEW);
  d.writing(draftId, 1);
  d.drop(draftId);
  assert.equal(d.revise(draftId, { subject: 's', body: 'b' }), null);
  assert.equal(d.pending(), null);
});

test('E4 the words while a card is open: "send it" or "send the email" send; a bare yes never does', () => {
  for (const t of ['send it', 'Send it.', 'send it please', 'send the email', 'Send the email!']) assert.equal(Drafts.cardWord(t), 'send', t);
  for (const t of ["don't send", "don't send it", 'do not send it', "Don't send the email.", 'cancel the email']) assert.equal(Drafts.cardWord(t), 'drop', t);
  for (const t of ['send', 'send the mail', 'Send!']) assert.equal(Drafts.cardWord(t), 'hint', t);
  for (const t of ['make it shorter', 'say Friday instead', "don't mention the delay", 'add that I will bring cake']) assert.equal(Drafts.cardWord(t), 'edit', t);
  for (const t of ['yes', 'Yes!', 'ok', 'okay', 'sure', 'yep', 'go ahead', 'do it', 'confirm', 'post it', 'hello', 'add Test, test@example.com', '', null]) {
    assert.equal(Drafts.cardWord(t), null, String(t));
  }
  assert.equal(Drafts.SEND_HINT, "Say 'send it' or click Send to send the email.");
});
