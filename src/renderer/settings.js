const $ = (id) => document.getElementById(id);
const api = window.npc;
let providers = {};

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
  status('');
}

async function load(select) {
  const state = await api.brainGet();
  providers = state.providers;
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
  await load(data.id);
  status('Saved. Ai-01 is now using this brain.');
});

$('forget').addEventListener('click', async () => {
  const id = $('provider').value;
  const result = await api.brainSave({ id, key: '', keyOnly: true });
  if (!result.ok) return status(`Could not remove the key: ${result.message}`, true);
  await load(id);
  status('Saved key removed.');
});

load();
