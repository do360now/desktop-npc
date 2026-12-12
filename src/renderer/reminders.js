// The Reminders window (S18): the reminders still to come, soonest first, with Cancel.
const $ = (id) => document.getElementById(id);
const api = window.npc;

function when(ms) {
  const d = new Date(ms);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : d.toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}

async function refresh() {
  const list = await api.remindersGet();
  $('list').replaceChildren(...list.map((r) => {
    const li = document.createElement('li');
    const date = document.createElement('span');
    date.className = 'when';
    date.textContent = when(r.at);
    const text = document.createElement('span');
    text.className = 'text';
    text.textContent = r.text;
    const cancel = document.createElement('button');
    cancel.textContent = 'Cancel';
    cancel.addEventListener('click', () => api.remindersCancel(r.id));
    li.append(date, text, cancel);
    return li;
  }));
  $('empty').hidden = list.length > 0;
}

api.onRemindersChanged(refresh);
refresh();
setInterval(refresh, 60000); // "today" turns into a date at midnight
