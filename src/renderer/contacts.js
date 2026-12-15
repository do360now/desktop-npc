// The Contacts window (E1): the people Ai-01 may email, each with a name and an address.
// Add, Rename and Remove here need no echo: the window shows what it changes. main.js
// checks every change again (contacts.js) and keeps the list in contacts.json.
const $ = (id) => document.getElementById(id);
const api = window.npc;
let renaming = null; // the id being renamed: a refresh must not close the box

const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function note(text) {
  $('note').textContent = text || '';
}

function row(contact) {
  const li = document.createElement('li');
  const what = el('div', 'what');
  const head = el('div');
  if (renaming === contact.id) {
    const box = document.createElement('input');
    box.type = 'text';
    box.maxLength = 40;
    box.value = contact.name;
    box.spellcheck = false;
    const done = async (save) => {
      if (renaming !== contact.id) return;
      renaming = null;
      const r = save && box.value.trim() !== contact.name ? await api.contactsRename(contact.id, box.value) : { ok: true };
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
    head.append(el('span', 'name', contact.name));
  }
  what.append(head, el('div', 'path', contact.address));
  const rename = el('button', null, 'Rename');
  rename.addEventListener('click', () => { renaming = contact.id; note(''); refresh(); });
  const remove = el('button', null, 'Remove');
  remove.addEventListener('click', async () => { await api.contactsRemove(contact.id); note(''); });
  li.append(what, rename, remove);
  return li;
}

async function refresh() {
  const s = await api.contactsGet();
  $('list').replaceChildren(...s.contacts.map(row));
  $('empty').hidden = s.contacts.length > 0;
  $('count').textContent = `${s.contacts.length} of ${s.max}`;
}

$('add').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await api.contactsAdd($('new-name').value, $('new-address').value);
  if (!r.ok) { note(r.why); return; }
  $('new-name').value = '';
  $('new-address').value = '';
  note('Added.');
});
api.onContactsChanged(() => { if (!renaming) refresh(); });
refresh();
