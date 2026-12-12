const $ = (id) => document.getElementById(id);
const api = window.npc;
const TAG = { ok: 'OK', warn: 'LOOK', fail: 'FAIL', skip: 'SKIP' };
let reportText = '';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text) node.textContent = text;
  return node;
}

async function run() {
  $('again').disabled = true;
  $('copy').disabled = true;
  $('summary').textContent = 'Checking... (the test reply can take up to 30 seconds)';
  const { results, report, brainWorks } = await api.doctorRun();
  reportText = report;
  $('results').replaceChildren(...results.map((r) => {
    const li = el('li', r.status);
    li.append(el('span', 'tag', TAG[r.status]), el('span', 'label', `${r.label}: `), el('span', 'detail', r.detail));
    if (r.fix && (r.status === 'fail' || r.status === 'warn')) li.append(el('div', 'fix', r.fix));
    return li;
  }));
  $('summary').textContent = report.split('\n').pop();
  $('setup').hidden = brainWorks;
  $('again').disabled = false;
  $('copy').disabled = false;
}

$('again').addEventListener('click', run);
$('copy').addEventListener('click', () => {
  api.copy(reportText);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy report'; }, 1500);
});
$('setup').addEventListener('click', () => api.openSetup());
run();
