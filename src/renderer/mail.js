// The Email settings window (E2): the user's own mailbox, and a test email that turns email
// on. A password goes to main once, on Save, and never comes back: the page only learns
// whether one is saved. A test email goes out only from the confirmation that shows the
// recipient and the message, on a click on Send test.
const $ = (id) => document.getElementById(id);
const api = window.npc;
let pending = null; // the test offer showing: { id }
let filled = false; // the form is filled from main once; later refreshes leave what is typed

function note(text) {
  $('note').textContent = text || '';
}

function fill(state) {
  const s = state.settings;
  if (!filled) {
    $('host').value = s.host;
    $('port').value = s.port;
    $('login').value = s.login;
    $('from').value = s.from;
    $('from-name').value = s.fromName;
    for (const r of document.querySelectorAll('input[name=mode]')) r.checked = r.value === s.mode;
    filled = true;
  }
  $('state').textContent = state.ready ? 'on' : 'off';
  $('state').className = state.ready ? 'on' : '';
  $('pw-state').textContent = !state.canKeepPassword ? "This computer can't keep a mail password safely, so email stays off here."
    : state.hasPassword ? 'A password is saved. Type a new one to replace it.' : 'No password saved yet.';
  $('clear-pw').hidden = !state.hasPassword;
  $('password').placeholder = state.hasPassword ? '(saved)' : '';
  const picked = $('contact').value;
  $('contact').replaceChildren(...state.contacts.map((c) => {
    const o = document.createElement('option');
    o.value = c.id;
    o.textContent = c.name;
    return o;
  }));
  if (state.contacts.some((c) => c.id === picked)) $('contact').value = picked;
  $('test').disabled = state.contacts.length === 0;
}

async function refresh() {
  const state = await api.mailGet();
  if (state) fill(state);
}

function form(extra = {}) {
  const mode = document.querySelector('input[name=mode]:checked');
  return {
    host: $('host').value, port: Number($('port').value), mode: mode ? mode.value : '',
    login: $('login').value, from: $('from').value, fromName: $('from-name').value,
    password: $('password').value, ...extra,
  };
}

function hideConfirm() {
  if (pending) api.mailTestCancel(pending.id);
  pending = null;
  $('confirm').hidden = true;
}

async function save(extra) {
  hideConfirm();
  const r = await api.mailSave(form(extra));
  $('password').value = '';
  if (!r.ok) { note(r.why); return; }
  filled = false;
  fill(r.state);
  note(r.state.ready ? 'Saved.' : 'Saved. Send a test email to turn email on.');
}

$('form').addEventListener('submit', (e) => { e.preventDefault(); save(); });
$('clear-pw').addEventListener('click', () => save({ password: '', clearPassword: true }));

$('test').addEventListener('click', async () => {
  hideConfirm();
  note('');
  const r = await api.mailTestPropose($('contact').value);
  if (!r.ok) { note(r.why); return; }
  pending = { id: r.id };
  $('c-name').textContent = r.name;
  $('c-address').textContent = `<${r.address}>`;
  $('c-subject').textContent = r.subject;
  $('c-text').textContent = r.text;
  $('confirm').hidden = false;
});
$('cancel-test').addEventListener('click', () => { hideConfirm(); note('Not sent.'); });
$('send-test').addEventListener('click', async () => {
  if (!pending) return;
  const { id } = pending;
  pending = null;
  $('send-test').disabled = true;
  note('Sending...');
  const r = await api.mailTestSend(id);
  $('send-test').disabled = false;
  $('confirm').hidden = true;
  note(r.say);
  if (r.state) fill(r.state);
});

api.onMailChanged(refresh);
refresh();
