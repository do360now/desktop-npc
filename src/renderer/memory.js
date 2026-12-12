// The memory window (S17): every note Ai-01 keeps about the user, with delete and
// "Forget everything" (confirmed here, not in a system dialog).
const $ = (id) => document.getElementById(id);
const api = window.npc;

const when = (ms) => new Date(ms).toLocaleString([], { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

function showConfirm(on) {
  $('confirm').hidden = !on;
  $('forget').hidden = on;
}

async function refresh() {
  const data = await api.memoryGet();
  $('enabled').checked = data.enabled;
  $('cloud').hidden = !data.cloud;
  $('privacy').classList.toggle('cloud', data.cloud);
  const list = $('notes');
  list.replaceChildren(...[...data.notes].reverse().map((note) => {
    const li = document.createElement('li');
    const text = document.createElement('span');
    text.className = 'text';
    text.textContent = note.text;
    const date = document.createElement('span');
    date.className = 'when';
    date.textContent = note.at ? when(note.at) : '';
    const del = document.createElement('button');
    del.textContent = 'Delete';
    del.title = 'Forget this note';
    del.addEventListener('click', () => api.memoryDelete(note.id));
    li.append(text, date, del);
    return li;
  }));
  $('empty').hidden = data.notes.length > 0;
  $('forget').disabled = data.notes.length === 0;
  $('count').textContent = `${data.notes.length} of ${data.max} notes`;
  if (!data.notes.length) showConfirm(false);
}

$('enabled').addEventListener('change', (e) => api.memoryEnable(e.target.checked));
$('forget').addEventListener('click', () => showConfirm(true));
$('no').addEventListener('click', () => showConfirm(false));
$('yes').addEventListener('click', async () => { await api.memoryClear(); showConfirm(false); });
api.onMemoryChanged(refresh);
refresh();
