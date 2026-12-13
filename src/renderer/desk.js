// The Desk window (S26): what Ai-01 may open when asked, each with a name, a kind, its
// path and a tick. A path is never typed here: Add opens the system's file dialog in the
// main process, and Rename changes the name only.
const $ = (id) => document.getElementById(id);
const api = window.npc;
let renaming = null; // the id being renamed: a refresh from the tray must not close the box

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function note(text) {
  $('note').textContent = text || '';
}

function row(entry) {
  const li = document.createElement('li');
  const tick = document.createElement('input');
  tick.type = 'checkbox';
  tick.checked = entry.on;
  tick.disabled = Boolean(entry.problem); // as in the tray: it is not offered, ticked or not
  tick.title = entry.problem ? 'Ai-01 will not open this' : 'Ai-01 may open this when you ask';
  tick.addEventListener('change', () => api.deskTick(entry.id, tick.checked));

  const what = el('div', 'what');
  const head = el('div');
  if (renaming === entry.id) {
    const box = document.createElement('input');
    box.type = 'text';
    box.maxLength = 40;
    box.value = entry.name;
    box.spellcheck = false;
    const done = async (save) => {
      if (renaming !== entry.id) return;
      renaming = null;
      const r = save && box.value.trim() !== entry.name ? await api.deskRename(entry.id, box.value) : { ok: true };
      note(r.ok ? '' : r.why);
      refresh();
    };
    box.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') done(true);
      else if (e.key === 'Escape') done(false);
    });
    box.addEventListener('blur', () => done(true));
    head.append(box);
    setTimeout(() => { box.focus(); box.select(); });
  } else {
    head.append(el('span', 'name', entry.name), el('span', 'kind', entry.kind));
  }
  what.append(head, el('div', 'path', entry.path));
  if (entry.target) what.append(el('div', 'target', `shortcut to ${entry.target}`));
  if (entry.problem) what.append(el('div', 'problem', `Ai-01 will not open this: ${entry.problem}.`));

  const rename = el('button', null, 'Rename');
  rename.addEventListener('click', () => { renaming = entry.id; note(''); refresh(); });
  const remove = el('button', null, 'Remove');
  remove.addEventListener('click', async () => { await api.deskRemove(entry.id); note(''); });
  li.append(tick, what, rename, remove);
  return li;
}

async function refresh() {
  const s = await api.deskGet();
  $('list').replaceChildren(...s.entries.map(row));
  $('empty').hidden = s.entries.length > 0;
  $('count').textContent = `${s.entries.length} of ${s.max}`;
  $('add-app').hidden = s.platform !== 'win32' && s.platform !== 'darwin';
}

async function add(kind) {
  note('');
  const r = await api.deskAdd(kind);
  if (!r.ok && !r.cancelled) note(r.why);
  else if (r.ok) note('Added. Tick it to let Ai-01 open it.');
}

$('add-app').addEventListener('click', () => add('app'));
$('add-file').addEventListener('click', () => add('file'));
$('add-folder').addEventListener('click', () => add('folder'));
api.onDeskChanged(() => { if (!renaming) refresh(); });
refresh();
