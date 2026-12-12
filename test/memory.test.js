// S17: long-term memory (notes, the prompt block, the file store) and conversation export.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Memory = require('../src/core/memory.js');
const Transcript = require('../src/core/transcript.js');
const { jsonStore } = require('../src/store.js');
const brain = require('../src/brain.js');

const addAll = (texts) => texts.reduce((notes, text, i) => Memory.add(notes, text, { at: i + 1, id: `n${i}` }).notes, []);

test('notes are capped at 40, oldest out', () => {
  const notes = addAll(Array.from({ length: 45 }, (_, i) => `The user likes thing number ${i} a lot.`));
  assert.equal(notes.length, Memory.MAX_NOTES);
  assert.equal(notes[0].text, 'The user likes thing number 5 a lot.');
  assert.equal(notes.at(-1).text, 'The user likes thing number 44 a lot.');
});

test('near-duplicates are skipped: case, spaces, full stop', () => {
  const notes = addAll(["The user's name is Sam.", "the user's   NAME is sam", "The user's name is Sam!"]);
  assert.deepEqual(notes.map((n) => n.text), ["The user's name is Sam."]);
});

test('a note contained in an older one is skipped; a longer one replaces the shorter', () => {
  let notes = addAll(['The user is building a robot called Ai-01.', 'The user is building a robot.']);
  assert.deepEqual(notes.map((n) => n.text), ['The user is building a robot called Ai-01.']);
  notes = addAll(['The user likes tea.', 'The user drinks coffee.', 'The user likes tea with lemon.']);
  assert.deepEqual(notes.map((n) => n.text), ['The user drinks coffee.', 'The user likes tea with lemon.']);
});

test('empty notes are not added, long ones are cut', () => {
  assert.equal(Memory.add([], '   ').added, null);
  assert.equal(Memory.add([], 'x'.repeat(300)).added.text.length, Memory.MAX_CHARS);
});

test('remove and clean', () => {
  const notes = addAll(['A.', 'B.']);
  assert.deepEqual(Memory.remove(notes, 'n0').map((n) => n.text), ['B.']);
  assert.deepEqual(Memory.clean([null, { text: '' }, { id: 'a', text: ' Hi ', at: 'x' }, 'junk']), [{ id: 'a', text: 'Hi', at: 0 }]);
  assert.deepEqual(Memory.clean({ not: 'a list' }), []);
});

test('the prompt block lists the notes, and is empty with none', () => {
  assert.equal(Memory.promptBlock([]), '');
  assert.equal(Memory.promptBlock(addAll(["The user's name is Sam.", 'The user is building a robot.'])),
    "Things you remember about the user (from earlier conversations):\n- The user's name is Sam.\n- The user is building a robot.");
});

test('the system prompt carries the block only when memory gives one (disabled memory sends nothing)', () => {
  const notes = addAll(["The user's name is Sam."]);
  let enabled = true;
  brain.useMemory(() => (enabled ? Memory.promptBlock(notes) : ''));
  assert.match(brain.systemPrompt(), /Things you remember about the user[^]*- The user's name is Sam\.$/);
  enabled = false;
  assert.doesNotMatch(brain.systemPrompt(), /Things you remember/);
  brain.useMemory(null);
  assert.doesNotMatch(brain.systemPrompt(), /Things you remember/);
});

test('remember reaches main from user turns only, and the request carries the block', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const realFetch = globalThis.fetch;
  const requests = [];
  const answer = { say: 'Hi Sam.', actions: [], next_check_seconds: 30, mood: 'happy', remember: "The user's name is Sam." };
  globalThis.fetch = async (_url, init) => {
    requests.push(JSON.parse(init.body));
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] }), { status: 200 });
  };
  try {
    brain.forget();
    brain.useMemory(() => '- block -');
    const rt = { id: 'local', kind: 'compat', baseUrl: 'http://stub/v1', model: 'm' };
    const typed = await brain.think({ kind: 'typed', text: "I'm Sam" }, { x: 0.5, depth: 0 }, rt);
    assert.equal(typed.remember, "The user's name is Sam.");
    const tick = await brain.think({ kind: 'tick', text: '60' }, { x: 0.5, depth: 0 }, rt);
    assert.equal(tick.remember, '');
    const back = await brain.think({ kind: 'back', text: '30', reason: 'idle' }, { x: 0.5, depth: 0 }, rt);
    assert.equal(back.remember, '');
    assert.match(requests[0].messages[0].content, /- block -/);
    assert.ok(requests[0].response_format.json_schema.schema.required.includes('remember'));
  } finally {
    globalThis.fetch = realFetch;
    brain.useMemory(null);
    brain.forget();
  }
});

test('the store survives a missing or broken file and writes atomically', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai01-store-'));
  const file = path.join(dir, 'memory.json');
  const store = jsonStore(file, { enabled: true, notes: [] });
  assert.deepEqual(store.load(), { enabled: true, notes: [] });
  fs.writeFileSync(file, '{ broken');
  assert.deepEqual(store.load(), { enabled: true, notes: [] });
  assert.equal(store.save({ enabled: false, notes: [{ id: 'a', text: 'A', at: 1 }] }), true);
  assert.deepEqual(store.load(), { enabled: false, notes: [{ id: 'a', text: 'A', at: 1 }] });
  assert.equal(fs.existsSync(`${file}.tmp`), false);
  fs.rmSync(dir, { recursive: true });
});

// A canned conversation, times in local time.
const at = (h, m) => new Date(2026, 11, 12, h, m, 0).getTime();
const canned = [
  { at: at(14, 5), kind: 'typed', said: "Hi, I'm Sam", shared: '', reply: { say: 'Hi Sam!', actions: [{ type: 'wave', x: 0, depth: 0 }], mood: 'happy' } },
  { at: at(14, 6), kind: 'tick', said: '', shared: '', reply: { say: '', actions: [], mood: 'neutral' } },
  { at: at(14, 7), kind: 'tick', said: '', shared: '', reply: { say: '', actions: [{ type: 'move', x: 0.333, depth: 0.5 }], mood: 'neutral' } },
  { at: at(14, 8), kind: 'typed', said: 'what is this?', shared: 'clipboard', reply: { say: 'A shopping list.', actions: [], mood: 'curious' } },
  { at: at(14, 9), kind: 'heard', said: 'goodbye', shared: '', reply: { say: 'Bye!', actions: [{ type: 'leave', x: 0, depth: 0 }], mood: 'neutral' } },
];

test('export as Markdown: times, who spoke, actions in brackets, silent ticks left out', () => {
  const md = Transcript.toMarkdown(canned, { exportedAt: at(15, 0) });
  assert.equal(md, [
    '# Conversation with Ai-01',
    '',
    `Exported 2026-12-12 15:00:00. ${Transcript.WARNING}`,
    '',
    '**2026-12-12 14:05:00 · You (typed)**',
    "> Hi, I'm Sam",
    '',
    'Ai-01: Hi Sam! [wave]',
    '',
    '**2026-12-12 14:07:00 · Ai-01 on its own**',
    'Ai-01: [move to x 0.33, depth 0.5]',
    '',
    '**2026-12-12 14:08:00 · You (typed)**',
    '> what is this?',
    '> [shared their clipboard]',
    '',
    'Ai-01: A shopping list.',
    '',
    '**2026-12-12 14:09:00 · You (said)**',
    '> goodbye',
    '',
    'Ai-01: Bye! [leave]',
    '',
  ].join('\n'));
});

test('export as JSON: the warning, every turn worth showing, no clipboard text', () => {
  const data = JSON.parse(Transcript.toJson(canned, { exportedAt: at(15, 0) }));
  assert.equal(data.note, Transcript.WARNING);
  assert.equal(data.turns.length, 4);
  assert.deepEqual(data.turns[2], {
    at: new Date(at(14, 8)).toISOString(), event: 'typed', user: 'what is this?', shared: 'clipboard',
    ai01: { say: 'A shopping list.', actions: [], mood: 'curious' },
  });
});

test('brain keeps the whole conversation for export, without clipboard text, until forget()', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ choices: [{ message: { content: '{"say":"Ok","actions":[],"next_check_seconds":30,"mood":"neutral","remember":""}' } }] }), { status: 200 });
  try {
    brain.forget();
    const rt = { id: 'local', kind: 'compat', baseUrl: 'http://stub/v1', model: 'm' };
    for (let i = 0; i < brain.MAX_EXCHANGES + 5; i++) await brain.think({ kind: 'typed', text: `msg ${i}` }, { x: 0.5, depth: 0 }, rt);
    await brain.think({ kind: 'typed', text: 'read this', shared: 'clipboard', clip: 'SECRET LIST' }, { x: 0.5, depth: 0 }, rt);
    await brain.think({ kind: 'typed', text: 'test only' }, { x: 0.5, depth: 0 }, rt, false); // Test button: not kept
    const conv = brain.conversation();
    assert.equal(conv.length, brain.MAX_EXCHANGES + 6);
    assert.equal(conv[0].said, 'msg 0');
    assert.equal(conv.at(-1).shared, 'clipboard');
    assert.doesNotMatch(JSON.stringify(conv), /SECRET LIST/);
    conv[0].reply.actions.push({ type: 'jump' }); // a copy: can't change the record
    assert.equal(brain.conversation()[0].reply.actions.length, 0);
    brain.forget();
    assert.deepEqual(brain.conversation(), []);
  } finally {
    globalThis.fetch = realFetch;
  }
});
