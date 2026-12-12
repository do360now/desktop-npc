// The App context window (S19): the opt-in switch, what the note would say now, and the
// private-app list.
const $ = (id) => document.getElementById(id);
const api = window.npc;
let defaults = [];
let edited = false; // don't overwrite what the user is typing when main says something changed

async function refresh() {
  const s = await api.appsGet();
  defaults = s.defaults;
  $('mac-note').hidden = !s.mac;
  $('on').checked = s.appContext;
  $('preview').textContent = s.appContext ? (s.preview || '(nothing yet: switch to another app)') : '(off: nothing is sent)';
  if (!edited) $('list').value = s.exclusions.join('\n');
}

async function save(extra = {}) {
  const r = await api.appsSave({ appContext: $('on').checked, exclusions: $('list').value, ...extra });
  edited = false;
  $('list').value = r.exclusions.join('\n');
  $('saved').textContent = 'Saved.';
  setTimeout(() => { $('saved').textContent = ''; }, 2000);
  refresh();
}

$('on').addEventListener('change', () => save());
$('save').addEventListener('click', () => save());
$('defaults').addEventListener('click', () => { $('list').value = defaults.join('\n'); save(); });
$('list').addEventListener('input', () => { edited = true; });
api.onAppsChanged(refresh);
refresh();
