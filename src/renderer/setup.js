const $ = (id) => document.getElementById(id);
const api = window.npc;

function status(text, good = false) {
  $('status').textContent = text;
  $('status').classList.toggle('good', good);
}

api.setupGet().then(({ model }) => { $('cmd').textContent = `ollama pull ${model}`; });

$('site').addEventListener('click', () => api.setupOllamaSite());
$('copy').addEventListener('click', () => {
  api.copy($('cmd').textContent);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy'; }, 1500);
});
$('check').addEventListener('click', async () => {
  $('check').disabled = true;
  status('Checking... (a first answer can take a while while the model loads)', true);
  const { ok, results } = await api.setupCheck();
  $('check').disabled = false;
  if (ok) return status('It works! Ai-01 has a brain now.', true); // main closes this window
  const problem = results.find((r) => r.status === 'fail');
  status(problem ? `${problem.detail}\n${problem.fix}` : 'Ollama did not answer yet. Try again in a moment.');
});
$('cloud').addEventListener('click', () => api.setupCloud());
$('later').addEventListener('click', () => api.setupLater());
