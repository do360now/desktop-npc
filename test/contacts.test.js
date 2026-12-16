const { test } = require('node:test');
const assert = require('node:assert/strict');
const Contacts = require('../src/core/contacts.js');
const Desk = require('../src/core/desk.js');
const hostile = require('./fixtures/replies/hub-hostile.json');

const typed = (text) => ({ kind: 'typed', text });
const heard = (text) => ({ kind: 'heard', text });
const list = (...pairs) => ({ contacts: pairs.map(([name, address], i) => ({ id: `c${i + 1}`, name, address })) });

test('E1 the address check: a plain local@domain.tld and nothing else', () => {
  for (const good of ['test@example.com', 'a.b+c@example.org', "o'neil@mail.example.com", 'x_y-z@sub-domain.example.co', 'T@EXAMPLE.COM']) {
    assert.ok(Contacts.isAddress(good), good);
  }
  for (const bad of ['', 'test', 'test@', '@example.com', 'test@example', 'te st@example.com', 'test@exa mple.com',
    'a,b@example.com', 'test@example.com, b@example.org', '"Test" <test@example.com>', 'Test <test@example.com>',
    'a@b@example.com', '.a@example.com', 'a.@example.com', 'a..b@example.com', 'a@-example.com', 'a@example-.com',
    'a@example..com', 'a@example.c', 'mailto:a@example.com', 'a@example.com\n', 'a\u0000@example.com', null, 42,
    `${'a'.repeat(250)}@example.com`]) {
    assert.ok(!Contacts.isAddress(bad), String(bad));
  }
});

test('E1 cleanAddress trims and lower-cases the domain only', () => {
  assert.equal(Contacts.cleanAddress('  Test.Person@Example.COM '), 'Test.Person@example.com');
  assert.equal(Contacts.cleanAddress('Test <t@example.com>'), '');
});

test('E1 normalize: what contacts.json holds, made safe; anything else is an empty list', () => {
  for (const junk of [null, undefined, 'x', [], { contacts: 'x' }, { contacts: [null, 1, 'a'] }]) {
    assert.deepEqual(Contacts.normalize(junk), { contacts: [] });
  }
  const n = Contacts.normalize({ contacts: [
    { id: 'c7', name: '  Test  Person ', address: 'Test@Example.com' },
    { id: 'c7', name: 'Other', address: 'other@example.org' }, // a taken id gets a new one
    { name: 'test person', address: 'x@example.com' }, // a taken name
    { name: 'Bad', address: 'bad@' },
    { name: 'yes', address: 'yes@example.com' }, // an answer word cannot be a name
    { name: 'With@sign', address: 'w@example.com' },
    { name: 'Same', address: 'test@example.com' }, // a taken address
  ] });
  assert.deepEqual(n, { contacts: [
    { id: 'c7', name: 'Test Person', address: 'Test@example.com' },
    { id: 'c1', name: 'Other', address: 'other@example.org' },
  ] });
  const many = { contacts: Array.from({ length: 60 }, (_, i) => ({ name: `P${i}`, address: `p${i}@example.com` })) };
  assert.equal(Contacts.normalize(many).contacts.length, Contacts.MAX);
  assert.equal(Contacts.MAX, 50);
});

test('E1 add, rename, remove: fixed sentences for every refusal', () => {
  const one = Contacts.add({ contacts: [] }, { name: 'Test', address: 'test@example.com' });
  assert.deepEqual(one.contacts, [{ id: 'c1', name: 'Test', address: 'test@example.com' }]);
  assert.deepEqual(one.contact, { id: 'c1', name: 'Test', address: 'test@example.com' });
  assert.match(Contacts.add(one, { name: 'test', address: 'other@example.com' }).error, /already someone called test/i);
  assert.match(Contacts.add(one, { name: 'Other', address: 'TEST@example.com' }).error, /already saved as Test/);
  assert.match(Contacts.add(one, { name: 'Other', address: 'bad' }).error, /name@example\.com/);
  assert.match(Contacts.add(one, { name: '', address: 'o@example.com' }).error, /1 to 40/);
  assert.match(Contacts.add(one, { name: 'x'.repeat(41), address: 'o@example.com' }).error, /1 to 40/);
  assert.match(Contacts.add(one, { name: 'ok', address: 'o@example.com' }).error, /answer me/);
  assert.match(Contacts.add(one, { name: 'send it', address: 'o@example.com' }).error, /answer me/);
  assert.match(Contacts.add(one, { name: 'a, b', address: 'o@example.com' }).error, /comma/);
  const full = { contacts: Array.from({ length: 50 }, (_, i) => ({ id: `c${i + 1}`, name: `P${i}`, address: `p${i}@example.com` })) };
  assert.match(Contacts.add(full, { name: 'One more', address: 'more@example.com' }).error, /50 contacts at most/);
  // an error never carries the address back
  for (const r of [Contacts.add(one, { name: 'Other', address: 'TEST@example.com' }), Contacts.add(one, { name: 'Other', address: 'bad@@x' })]) {
    assert.ok(!/@/.test(r.error.replace('name@example.com', '')), r.error);
  }

  const two = Contacts.add(one, { name: 'Other', address: 'other@example.org' });
  assert.deepEqual(Contacts.rename(two, 'c1', 'Tester').contacts[0], { id: 'c1', name: 'Tester', address: 'test@example.com' });
  assert.deepEqual(Contacts.rename(two, 'c1', 'TEST').contacts[0].name, 'TEST'); // its own name in other letters
  assert.match(Contacts.rename(two, 'c1', 'other').error, /already someone called other/i);
  assert.match(Contacts.rename(two, 'c9', 'X').error, /not on the list/);
  assert.match(Contacts.rename(two, 'c1', 'yes').error, /answer me/);
  assert.deepEqual(Contacts.remove(two, 'c1').contacts, [{ id: 'c2', name: 'Other', address: 'other@example.org' }]);
  assert.deepEqual(Contacts.remove(two, 'c9').contacts.length, 2);
  // a new contact never reuses a live id
  assert.equal(Contacts.add(Contacts.remove(two, 'c1'), { name: 'New', address: 'new@example.com' }).contact.id, 'c1');
  assert.equal(Contacts.add(two, { name: 'New', address: 'new@example.com' }).contact.id, 'c3');
});

test('E1 find: a contact by its name, without case', () => {
  const c = list(['Test Person', 'test@example.com'], ['Other', 'other@example.org']);
  assert.equal(Contacts.find('test person', c.contacts).id, 'c1');
  assert.equal(Contacts.find(' OTHER ', c.contacts).id, 'c2');
  assert.equal(Contacts.find('Test', c.contacts), null);
  assert.equal(Contacts.find('', c.contacts), null);
  assert.equal(Contacts.find('Other', null), null);
});

test('E1 parse: adding, typed and heard, with "please" and an end mark', () => {
  const adds = [
    ['add Test, test@example.com', 'Test', 'test@example.com'],
    ['add Test test@example.com', 'Test', 'test@example.com'],
    ['Add Test Person, test@example.com.', 'Test Person', 'test@example.com'],
    ['add contact Test, test@example.com', 'Test', 'test@example.com'],
    ['add a contact: Test, test@example.com', 'Test', 'test@example.com'],
    ['add Test to contacts, test@example.com', 'Test', 'test@example.com'],
    ['save test@example.com as Test', 'Test', 'test@example.com'],
    ['add test@example.com as Test Person!', 'Test Person', 'test@example.com'],
    ['/contact add Test, test@example.com', 'Test', 'test@example.com'],
  ];
  for (const [text, name, address] of adds) {
    for (const t of [text, `please ${text}`]) {
      assert.deepEqual(Contacts.parse(typed(t)), { op: 'add', name, address }, t);
      assert.deepEqual(Contacts.parse(heard(t)), { op: 'add', name, address }, t);
    }
  }
  // an add with a bad address is still a contact line (it never goes to the brain, address and all)
  assert.deepEqual(Contacts.parse(typed('add Test, test@example')), { op: 'add', name: 'Test', address: 'test@example' });
  assert.deepEqual(Contacts.parse(typed('add Test, "Test" <test@example.com>')).op, 'add');
});

test('E1 parse: renaming and removing', () => {
  assert.deepEqual(Contacts.parse(typed('rename Test to Tester')), { op: 'rename', name: 'Test', to: 'Tester' });
  assert.deepEqual(Contacts.parse(typed('please rename contact Test Person to Tess.')), { op: 'rename', name: 'Test Person', to: 'Tess' });
  for (const text of ['remove Test from contacts', 'remove Test from my contacts', 'delete Test from contacts', 'delete contact Test',
    'remove contact Test', "forget Test's address", 'forget contact Test', 'Remove Test from contacts.']) {
    assert.deepEqual(Contacts.parse(typed(text)), { op: 'remove', name: 'Test' }, text);
    assert.deepEqual(Contacts.parse(heard(`please ${text}`)), { op: 'remove', name: 'Test' }, text);
  }
});

test('E1 parse: anything else is null, and only typed or heard text can change the list', () => {
  for (const text of ['add milk to the shopping list', 'add 2 and 2', 'save the file', 'rename', 'remove the bug',
    'email Test that the build is up', 'add Test, test@example.com\nand send it', 'add Test, test@example.com and Other, o@example.com',
    'add , test@example.com', 'save test@example.com', 'hello', '', null]) {
    assert.equal(Contacts.parse(typed(text)), null, String(text));
  }
  for (const kind of ['hub', 'tick', 'reply', 'reminder', 'window', undefined]) {
    assert.equal(Contacts.parse({ kind, text: 'add Test, test@example.com' }), null, String(kind));
  }
  assert.equal(Contacts.parse({ kind: 'hub', text: hostile.raw }), null);
  assert.equal(Contacts.parse(typed(hostile.raw)), null);
  assert.equal(Contacts.parse(null), null);
});

test('E1 the echo: name and address on the screen; spelled aloud only with a voice on this computer', () => {
  const add = { op: 'add', name: 'Test', address: 'te.st-1@example.com' };
  assert.equal(Contacts.offerText(add), 'Save Test as te.st-1@example.com?');
  assert.equal(Contacts.spell('te.st-1@example.com'), 't e, dot, s t, dash, 1, at, e x a m p l e, dot, c o m');
  assert.equal(Contacts.offerSpoken(add, { cloud: false }), 'Save Test as t e, dot, s t, dash, 1, at, e x a m p l e, dot, c o m?');
  assert.equal(Contacts.offerSpoken(add, { cloud: true }), 'Save Test? Check the address on the screen.');
  const rename = { op: 'rename', name: 'Test', to: 'Tess', address: 'test@example.com' };
  assert.equal(Contacts.offerText(rename), 'Rename Test (test@example.com) to Tess?');
  assert.equal(Contacts.offerSpoken(rename, { cloud: false }), 'Rename Test to Tess?');
  const remove = { op: 'remove', name: 'Test', address: 'test@example.com' };
  assert.equal(Contacts.offerText(remove), 'Remove Test (test@example.com) from contacts?');
  assert.equal(Contacts.offerSpoken(remove, { cloud: false }), 'Remove Test from contacts?');
  for (const op of [rename, remove]) assert.ok(!/@| at /.test(Contacts.offerSpoken(op, { cloud: false })));
});

test('E1 the offer: taken once, in time, with its own ids; it holds no draft and approves no send', () => {
  let t = 1000;
  const confirm = Contacts.createConfirm({ now: () => t });
  const o = confirm.propose({ op: 'add', name: 'Test', address: 'test@example.com' });
  assert.match(o.id, /^k\d+$/);
  assert.equal(o.until, 1000 + 30000);
  assert.deepEqual(Object.keys(o).sort(), ['address', 'at', 'contactId', 'id', 'name', 'op', 'to', 'until']);
  assert.equal(confirm.take('p1'), null); // a post's id
  assert.equal(confirm.take('o1'), null); // an open's id
  const taken = confirm.take(o.id);
  assert.equal(taken.name, 'Test');
  assert.equal(confirm.take(o.id), null); // once
  const late = confirm.propose({ op: 'remove', contactId: 'c1', name: 'Test', address: 'test@example.com' });
  t += 30001;
  assert.equal(confirm.take(late.id), null);
  assert.equal(typeof Contacts.send, 'undefined');
});

test('E1 apply: what a yes does, checked against the list as it is now', () => {
  const start = list(['Test', 'test@example.com']);
  const added = Contacts.apply(start, { op: 'add', name: 'Other', address: 'other@example.org' });
  assert.equal(added.contacts.length, 2);
  assert.equal(added.say, 'Saved Other.');
  assert.equal(Contacts.apply(start, { op: 'rename', contactId: 'c1', name: 'Test', to: 'Tess', address: 'test@example.com' }).say, 'Renamed Test to Tess.');
  assert.equal(Contacts.apply(start, { op: 'remove', contactId: 'c1', name: 'Test', address: 'test@example.com' }).say, 'Removed Test.');
  // changed meanwhile: nothing happens
  const changed = list(['Test', 'new@example.com']);
  for (const op of [{ op: 'rename', contactId: 'c1', name: 'Test', to: 'Tess', address: 'test@example.com' },
    { op: 'remove', contactId: 'c1', name: 'Test', address: 'test@example.com' }]) {
    const r = Contacts.apply(changed, op);
    assert.equal(r.contacts, undefined);
    assert.match(r.say, /changed or removed/);
  }
  assert.match(Contacts.apply(start, { op: 'add', name: 'test', address: 'x@example.com' }).say, /already someone called/);
});

test('E1 contact names and the answer words keep apart', () => {
  assert.equal(Desk.answer('yes', 'contact'), 'yes');
  assert.equal(Desk.answer('no', 'contact'), 'no');
  for (const text of ['post it', 'open it', 'send it', 'send', "don't post it", "don't open it"]) {
    assert.equal(Desk.answer(text, 'contact'), null, text);
  }
});
