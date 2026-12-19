// The Hub window (S21): address, token, who you are, handoffs, and which rooms to watch.
// The token is only sent to main, which keeps it with the API keys; it's never shown again.
const $ = (id) => document.getElementById(id);
const api = window.npc;
let rooms = {}; // name -> { watch, mute, everything } as edited here
let hasToken = false;

function status(text, bad = false) {
  $('status').textContent = text;
  $('status').className = bad ? 'bad' : '';
}

function drawRooms() {
  const filter = $('filter').value.trim().toLowerCase();
  const list = $('rooms');
  list.textContent = '';
  const names = Object.keys(rooms).sort((a, b) => (rooms[b].watch - rooms[a].watch) || a.localeCompare(b));
  for (const name of names) {
    if (filter && !name.toLowerCase().includes(filter)) continue;
    const r = rooms[name];
    const row = document.createElement('div');
    row.className = 'room';
    const watch = document.createElement('input');
    watch.type = 'checkbox';
    watch.checked = r.watch;
    watch.addEventListener('change', () => { r.watch = watch.checked; drawRooms(); });
    const label = document.createElement('span');
    label.textContent = name;
    row.append(watch, label);
    if (r.watch) {
      const all = document.createElement('label');
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = r.everything;
      box.addEventListener('change', () => { r.everything = box.checked; });
      all.append(box, 'Everything');
      row.append(all);
    }
    list.append(row);
  }
  const watched = Object.values(rooms).filter((r) => r.watch).length;
  $('count').textContent = `${watched} watched`;
}

function showSaved(s) {
  hasToken = s.hasToken;
  $('token').placeholder = hasToken ? '(saved; type to replace it)' : 'the HUB_TOKEN';
  $('forgetRow').hidden = !hasToken;
  $('state').textContent = `Now: ${s.state}${s.addr ? ` as ${s.addr}` : ''}`;
}

async function refresh() {
  const s = await api.hubGet();
  $('enabled').checked = s.enabled;
  $('url').value = s.url;
  $('me').value = s.me;
  $('handoffs').checked = s.handoffs;
  $('token').value = '';
  $('tokenNote').textContent = 'kept encrypted with your API keys';
  showSaved(s);
  rooms = {};
  for (const [name, r] of Object.entries(s.rooms)) rooms[name] = { watch: true, mute: r.mute, everything: r.everything };
  drawRooms();
}

$('load').addEventListener('click', async () => {
  $('load').disabled = true;
  status('Asking the hub for its rooms...');
  const token = $('token').value.trim();
  const r = await api.hubRooms({ url: $('url').value.trim(), token: token || undefined });
  $('load').disabled = false;
  if (!r.ok) return status(r.message, true);
  for (const room of r.rooms) if (!rooms[room.name]) rooms[room.name] = { watch: false, mute: false, everything: false };
  status(`${r.rooms.length} rooms. Tick the ones to watch, then Save.`);
  drawRooms();
});

$('save').addEventListener('click', async () => {
  const watched = {};
  for (const [name, r] of Object.entries(rooms)) if (r.watch) watched[name] = { mute: r.mute, everything: r.everything };
  const token = $('token').value.trim();
  const form = {
    enabled: $('enabled').checked, url: $('url').value.trim(), me: $('me').value.trim(),
    handoffs: $('handoffs').checked, rooms: watched,
    ...(token ? { token } : {}),
  };
  if (form.enabled && !token && !hasToken) return status('Enter the hub token first.', true);
  if (form.enabled && !Object.keys(watched).length) status('Saved, but no rooms are watched yet.', true);
  const r = await api.hubSave(form);
  if (!r.ok) return status(r.message, true);
  if (!form.enabled || Object.keys(watched).length) status(form.enabled ? 'Saved. Ai-01 is listening.' : 'Saved. The hub is off.');
  setTimeout(refresh, 1500); // the connection state, once it has tried
  refresh();
});

// Only the token goes: what is typed or ticked and not yet saved stays.
$('forget').addEventListener('click', async () => {
  const r = await api.hubForget();
  if (!r.ok) return status(r.message, true);
  showSaved(await api.hubGet());
  status('Saved token removed. Ai-01 is not connected to the hub.');
});

$('filter').addEventListener('input', drawRooms);
refresh();
