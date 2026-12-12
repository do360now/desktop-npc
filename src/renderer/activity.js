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

async function refresh() {
  const data = await api.activityGet();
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
