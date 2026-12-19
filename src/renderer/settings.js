const $ = (id) => document.getElementById(id);
const api = window.npc;
let providers = {};
let active = 'ollama';
let chatgpt = { signedIn: false, email: '', plan: false, waiting: false, known: false };
let claudeLogin = '';

// The login the Anthropic SDK would use with no key saved (src/claude-login.js).
const CLAUDE_LOGIN = {
  key: 'An ANTHROPIC_API_KEY was found on this computer',
  token: 'An ANTHROPIC_AUTH_TOKEN was found on this computer',
  login: 'An Anthropic sign-in (ant auth login) was found on this computer',
  federation: 'An Anthropic workload identity was found on this computer',
};

// OpenAI has two ways in (S34): 'chatgpt' or 'key'; undefined for every other provider.
const authOf = (id) => (providers[id].auth ? document.querySelector('input[name=auth]:checked')?.value || 'key' : undefined);

function status(text, bad = false) {
  $('status').textContent = text;
  $('status').classList.toggle('bad', bad);
}

// what is in the form right now; an empty key box means "keep the saved key"
function form() {
  const key = $('key').value.trim();
  return {
    id: $('provider').value,
    baseUrl: $('baseUrl').value,
    model: $('model').value,
    vision: $('vision').checked,
    auth: authOf($('provider').value),
    ...(key ? { key } : {}),
  };
}

function show(id) {
  const p = providers[id];
  $('baseUrl').value = p.baseUrl;
  $('baseUrl').disabled = p.kind === 'claude';
  $('urlNote').textContent = p.kind === 'ollama' ? '(where Ollama is listening)'
    : p.kind === 'claude' ? '(set by the Anthropic SDK)'
    : '(OpenAI-compatible endpoint, usually ending in /v1)';
  $('model').value = p.model;
  $('model').disabled = Boolean(p.fixedModel);
  $('find').disabled = Boolean(p.fixedModel);
  $('models').replaceChildren();
  $('key').value = '';
  $('keyNote').textContent = p.hasKey ? '(a key is saved; leave empty to keep it)'
    : p.kind === 'claude' ? '(stored encrypted on this PC; without one, ANTHROPIC_API_KEY or an ant sign-in is used)'
    : p.needsKey ? '(required; stored encrypted on this PC)'
    : '(only if your server asks for one)';
  // Ollama reports vision support itself and Claude always sees; only the others need telling.
  $('visionBlock').hidden = p.kind !== 'compat';
  $('vision').checked = p.vision;
  for (const radio of document.querySelectorAll('input[name=auth]')) radio.checked = radio.value === p.auth;
  const login = p.kind === 'claude' && !p.hasKey ? CLAUDE_LOGIN[claudeLogin] : '';
  $('claudeLogin').hidden = !login;
  $('claudeLogin').textContent = login ? `${login}. Without a saved key Ai-01 uses it, and it bills that Anthropic API account.` : '';
  showAuth();
  showCloud();
  status('');
}

// Which of the two ways in is shown, and who is signed in.
function showAuth() {
  const id = $('provider').value;
  const p = providers[id];
  const plan = authOf(id) === 'chatgpt';
  $('authBlock').hidden = !p.auth;
  $('chatgptBlock').hidden = !plan;
  $('urlBlock').hidden = plan;
  $('keyBlock').hidden = plan || p.kind === 'ollama';
  $('forget').hidden = plan || !p.hasKey;
  $('who').textContent = chatgpt.waiting ? 'Finish signing in in your browser.'
    : !chatgpt.signedIn ? 'Not signed in.'
    : `Signed in${chatgpt.email ? ` as ${chatgpt.email}` : ''}${chatgpt.plan ? '.' : ', but without permission to use your plan. Sign in again and allow it.'}`;
  const ready = chatgpt.signedIn && chatgpt.plan;
  $('signIn').hidden = ready || chatgpt.waiting;
  $('signInOther').hidden = ready || chatgpt.waiting || !chatgpt.known;
  $('signInCancel').hidden = !chatgpt.waiting;
  $('signOut').hidden = !chatgpt.signedIn || chatgpt.waiting;
}

for (const radio of document.querySelectorAll('input[name=auth]')) {
  radio.addEventListener('change', () => { $('models').replaceChildren(); showAuth(); status(''); });
}

// What is typed in the form stays as it is: only the sign-in part is drawn again.
async function refreshSignIn() {
  chatgpt = (await api.brainGet()).chatgpt;
  showAuth();
}

async function signIn(another) {
  chatgpt = { ...chatgpt, waiting: true };
  showAuth();
  status('Your browser is opening. Sign in there, then come back here.');
  const result = await api.chatgptSignIn({ another });
  await refreshSignIn();
  if (!result.ok || result.say) return status(result.say, true);
  if (authOf($('provider').value) !== 'chatgpt') return status('Signed in to ChatGPT.');
  await findModels('Signed in. ');
}
$('signIn').addEventListener('click', () => signIn(false));
$('signInOther').addEventListener('click', () => signIn(true));
$('signInCancel').addEventListener('click', () => api.chatgptCancel());
$('signOut').addEventListener('click', async () => {
  $('signOut').disabled = true;
  status('Signing out...');
  const result = await api.chatgptSignOut();
  $('signOut').disabled = false;
  await refreshSignIn();
  if (!result.ok) return status('Could not sign out: the saved sign-in could not be changed.', true);
  status(result.revoked ? 'Signed out. The sign-in is deleted here and ended at OpenAI.'
    : 'Signed out here. OpenAI did not confirm ending the sign-in: you can disconnect Ai-01 in your ChatGPT settings.', !result.revoked);
});

// An Ollama model with a cloud tag is not local, whatever the provider's name says.
function showCloud() {
  $('cloudWarn').hidden = !($('provider').value === 'ollama' && NpcWhere.isCloudModel($('model').value));
}
$('model').addEventListener('input', showCloud);

// keepIdle: the reload follows a save in the top half of the window. What is typed in
// the idle half and not yet saved with its own button stays as typed: it is neither
// applied nor thrown away.
async function load(select, keepIdle = false) {
  const draft = keepIdle ? { id: $('idleProvider').value, model: $('idleModel').value } : null;
  const state = await api.brainGet();
  providers = state.providers;
  active = state.active;
  chatgpt = state.chatgpt;
  claudeLogin = state.claudeLogin;
  loadIdle(state.idle);
  if (draft) {
    $('idleProvider').value = draft.id;
    $('idleModel').value = draft.model;
    showIdle();
    const saved = state.idle || { id: '', model: '' };
    if (draft.id !== saved.id || (draft.id && draft.model.trim() !== saved.model)) idleStatus('Not saved yet: press Save idle brain to use this choice.');
  }
  $('provider').replaceChildren(...Object.entries(providers).map(([id, p]) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = p.label + (id === state.active ? '  (in use)' : '');
    return option;
  }));
  $('provider').value = select || state.active;
  show($('provider').value);
}

$('provider').addEventListener('change', () => show($('provider').value));

async function findModels(before = '') {
  status(`${before}Asking for the model list...`);
  const data = form();
  const names = await api.brainModels(data);
  if (names.refused) return status(`${before}${names.refused}`, true);
  $('models').replaceChildren(...names.map((name) => {
    const option = document.createElement('option');
    option.value = name;
    return option;
  }));
  const check = data.auth === 'chatgpt' ? 'Check that you are signed in' : 'Check the address and API key';
  if (!names.length) return status(`${before}No model list came back. ${check}, or type the model name yourself.`, true);
  status(`${before}${names.length} models found. Clear the Model box and click it to choose one${before ? ', then press Save and use' : ''}.`);
  if (!$('model').value) $('model').focus();
}
$('find').addEventListener('click', () => findModels());

$('test').addEventListener('click', async () => {
  status('Testing...');
  const result = await api.brainTest(form());
  if (!result.ok) return status(`Test failed: ${result.say}`, true);
  status(`It works. Ai-01 said: "${result.say}"${result.actions.length ? ` and chose to: ${result.actions.join(', ')}` : ''}`);
});

$('save').addEventListener('click', async () => {
  const data = form();
  const p = providers[data.id];
  if (!p.fixedModel && !data.model.trim()) return status('Choose a model first.', true);
  if (data.auth === 'chatgpt' && !chatgpt.signedIn) return status('Sign in with ChatGPT first.', true);
  if (data.auth !== 'chatgpt' && p.needsKey && !p.hasKey && !data.key && p.kind !== 'claude') return status('This provider needs an API key.', true);
  const result = await api.brainSave(data);
  if (!result.ok) return status(`Could not save: ${result.message}`, true);
  await load(data.id, true);
  status('Saved. Ai-01 is now using this brain.');
});

$('forget').addEventListener('click', async () => {
  const id = $('provider').value;
  const result = await api.brainSave({ id, key: '', keyOnly: true });
  if (!result.ok) return status(`Could not remove the key: ${result.message}`, true);
  await load(id, true);
  status('Saved key removed.');
});

// ---- Brain for idle moments ----
function idleStatus(text, bad = false) {
  $('idleStatus').textContent = text;
  $('idleStatus').classList.toggle('bad', bad);
}

// { same: true } or { id, model }
function idleForm() {
  const id = $('idleProvider').value;
  return id ? { id, model: $('idleModel').value.trim() } : { same: true };
}

function showIdle() {
  const id = $('idleProvider').value;
  const p = providers[id];
  $('idleModelBlock').hidden = !id || Boolean(p.fixedModel);
  $('idleModels').replaceChildren();
  // Both local Ollama models and different: they compete for graphics memory.
  const main = providers[active];
  const idleModel = $('idleModel').value.trim();
  const idleCloud = id === 'ollama' && NpcWhere.isCloudModel(idleModel);
  // (a cloud model takes no graphics memory here, so it doesn't compete)
  $('idleWarn').hidden = !(id === 'ollama' && active === 'ollama' && idleModel && idleModel !== main.model && !idleCloud && !NpcWhere.isCloudModel(main.model));
  $('idleCloudWarn').hidden = !idleCloud;
}

function loadIdle(idle) {
  $('idleProvider').replaceChildren(...[['', 'Same as the main brain'], ...Object.entries(providers).map(([id, p]) => [id, p.label])].map(([id, label]) => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = label;
    return option;
  }));
  $('idleProvider').value = idle ? idle.id : '';
  $('idleModel').value = idle ? idle.model : '';
  showIdle();
}

$('idleProvider').addEventListener('change', () => {
  $('idleModel').value = '';
  showIdle();
  idleStatus('');
});
$('idleModel').addEventListener('input', showIdle);

$('idleFind').addEventListener('click', async () => {
  const id = $('idleProvider').value;
  const p = providers[id];
  idleStatus('Asking for the model list...');
  const names = await api.brainModels({ id, baseUrl: p.baseUrl, model: '', vision: p.vision });
  if (names.refused) return idleStatus(names.refused, true);
  $('idleModels').replaceChildren(...names.map((name) => {
    const option = document.createElement('option');
    option.value = name;
    return option;
  }));
  if (!names.length) return idleStatus('No model list came back. Save the address and key for this provider above first, or type the model name.', true);
  idleStatus(`${names.length} models found. Clear the Model box and click it to choose one.`);
});

$('idleTest').addEventListener('click', async () => {
  const data = idleForm();
  if (!data.same && !providers[data.id].fixedModel && !data.model) return idleStatus('Choose a model first.', true);
  idleStatus('Testing a quiet tick...');
  const result = await api.brainTestIdle(data);
  if (!result.ok) return idleStatus(`Test failed: ${result.say}`, true);
  idleStatus(`It works.${result.say ? ` Ai-01 said: "${result.say}".` : ' Ai-01 stayed quiet, as it should on a tick.'}${result.actions.length ? ` It chose to: ${result.actions.join(', ')}` : ''}`);
});

$('idleSave').addEventListener('click', async () => {
  const data = idleForm();
  const result = await api.brainSaveIdle(data);
  if (!result.ok) return idleStatus(`Could not save: ${result.message}`, true);
  idleStatus(data.same ? 'Saved. Idle moments use the main brain.' : 'Saved. Idle moments now use this brain; the conversation carries on.');
});

load();
