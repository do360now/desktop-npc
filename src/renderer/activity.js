// The Activity window: metadata about Ai-01's last turns, refreshed while open.
const $ = (id) => document.getElementById(id);
const api = window.npc;
const REFRESH_MS = 3000;

const PRESENCE = {
  here: 'at the computer',
  slow: 'idle for a while (Ai-01 ticks less often)',
  away: 'away (Ai-01 has stopped thinking)',
};
const REASON = { idle: 'no keyboard or mouse', locked: 'screen locked', asleep: 'computer asleep' };
const EVENT = { typed: 'typed', heard: 'heard', tick: 'tick', back: 'welcome back', hub: 'hub notice', post: 'posted to hub' };

function cell(text, cls) {
  const td = document.createElement('td');
  td.textContent = text;
  if (cls) td.className = cls;
  return td;
}

const time = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const took = (ms) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);
const num = (n) => (n === null || n === undefined ? '-' : n.toLocaleString());

function totals(t) {
  const parts = [
    `${t.calls} call${t.calls === 1 ? '' : 's'}`,
    `${t.failures} failed`,
    `${t.images} picture${t.images === 1 ? '' : 's'} sent`,
    `${t.tokens.toLocaleString()} tokens`,
  ];
  return parts.map((text) => {
    const span = document.createElement('span');
    span.textContent = text;
    return span;
  });
}

// ---- N3: turn times, only while switched on ----
const TURNS = { typed: 'typed', heard: 'heard (from accepted text)', tick: 'own: tick', back: 'own: welcome back', hub: 'own: hub notice', other: 'other' };
const ENDED = { replied: 'replied', silent: 'of those silent', suppressed: 'not shown', replaced: 'replaced by newer speech', interrupted: 'gave way', cancelled: 'cancelled', stale: 'out of date', invalid: 'answer unusable', failed: 'failed' };
const MODE = { schema: 'strict format', json: 'plain JSON', free: 'no format' };
const FINISH = { stop: 'complete', length: 'cut off at the length limit', filter: 'filtered', refusal: 'refused', other: 'ended another way' };

const spread = (s) => (s.n ? `${took(s.median)} / ${took(s.p95)} (${s.n}${s.sparse ? ', few' : ''})` : '-');
// { word: count } -> "3 replied, 1 failed", only what happened
const counts = (names, from) => Object.keys(names).filter((k) => from[k]).map((k) => `${from[k]} ${names[k]}`).join(', ');

function row(...cells) {
  const tr = document.createElement('tr');
  tr.append(...cells);
  return tr;
}

function showTiming({ on, kinds }) {
  $('timed').checked = on;
  $('timing').hidden = !on;
  $('times').replaceChildren(...kinds.map((k) => row(
    cell(TURNS[k.kind]), cell(num(k.turns), 'num'),
    ...['queueMs', 'roundTripMs', 'displayMs', 'speechMs'].map((t) => cell(spread(k[t]), k[t].n ? 'num' : 'num muted')),
  )));
  $('ends').replaceChildren(...kinds.map((k) => {
    const c = k.calls;
    const brain = [
      `${c.n} call${c.n === 1 ? '' : 's'}`,
      c.again && `${c.again} asked again in another format`,
      counts(MODE, c.modes), counts(FINISH, c.finishes),
      c.repaired && `${c.repaired} repaired (${c.repairs} fix${c.repairs === 1 ? '' : 'es'})`,
    ].filter(Boolean).join('; ');
    return row(cell(TURNS[k.kind]), cell(counts(ENDED, k.ended) || '-', 'wrap'), cell(brain, 'wrap'));
  }));
  if (on && !kinds.length) $('times').append(row(cell('Nothing measured yet.', 'muted')));
}

$('timed').addEventListener('change', async () => {
  await api.activityTiming($('timed').checked);
  refresh();
});

async function refresh() {
  const data = await api.activityGet();
  showTiming(data.timing);
  const p = data.presence;
  $('presence').textContent = (PRESENCE[p.state] || p.state) + (p.state !== 'here' && REASON[p.reason] ? `: ${REASON[p.reason]}` : '');
  $('main').textContent = data.brains.main;
  $('idle').textContent = data.brains.idle;
  $('hour').replaceChildren(...totals(data.totals.hour));
  $('day').replaceChildren(...totals(data.totals.day));
  $('empty').hidden = data.entries.length > 0;
  $('rows').replaceChildren(...data.entries.map((e) => {
    const tr = document.createElement('tr');
    const sent = [e.image && 'picture', e.clip && 'clipboard'].filter(Boolean).join(', ');
    tr.append(
      cell(time(e.at)),
      cell(EVENT[e.kind] || e.kind),
      cell(e.role === 'idle' ? `idle · ${e.provider}` : e.provider),
      cell(e.model || '-', 'model'),
      cell(took(e.ms), 'num'),
      cell(e.ok ? 'ok' : e.code, e.ok ? '' : e.code === 'cancelled' || e.code === 'stale' ? 'muted' : 'bad'),
      cell(sent || '-', sent ? '' : 'muted'),
      cell(`${num(e.inTokens)} / ${num(e.outTokens)}`, 'num'),
    );
    tr.lastChild.title = e.inTokens === null ? 'This provider did not report tokens' : '';
    return tr;
  }));
}

refresh();
setInterval(refresh, REFRESH_MS);
