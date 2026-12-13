const $ = (id) => document.getElementById(id);
const api = window.npc;
let providers = {};
let active = 'ollama';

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
  $('keyBlock').hidden = p.kind === 'ollama';
  $('keyNote').textContent = p.hasKey ? '(a key is saved; leave empty to keep it)'
    : p.kind === 'claude' ? '(stored encrypted on this PC; without one, ANTHROPIC_API_KEY or an ant sign-in is used)'
    : p.needsKey ? '(required; stored encrypted on this PC)'
    : '(only if your server asks for one)';
  $('forget').hidden = !p.hasKey;
  // Ollama reports vision support itself and Claude always sees; only the others need telling.
  $('visionBlock').hidden = p.kind !== 'compat';
  $('vision').checked = p.vision;
  showCloud();
  status('');
}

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

$('find').addEventListener('click', async () => {
  status('Asking for the model list...');
  const names = await api.brainModels(form());
  $('models').replaceChildren(...names.map((name) => {
    const option = document.createElement('option');
    option.value = name;
    return option;
  }));
  if (!names.length) return status('No model list came back. Check the address and API key, or type the model name yourself.', true);
  status(`${names.length} models found. Clear the Model box and click it to choose one.`);
  if (!$('model').value) $('model').focus();
});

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
  if (p.needsKey && !p.hasKey && !data.key && p.kind !== 'claude') return status('This provider needs an API key.', true);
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
