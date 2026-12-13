const test = require('node:test');
const assert = require('node:assert/strict');
const { isCloudModel, isCloud, label } = require('../src/core/where.js');

test('an Ollama model is cloud by its tag only', () => {
  for (const name of ['glm-5.2:cloud', 'gpt-oss:120b-cloud', 'GLM-5.2:CLOUD', ' qwen3-coder:480b-cloud ']) assert.equal(isCloudModel(name), true, name);
  for (const name of ['qwen3:8b', 'cloud', 'cloud:8b', 'cloudy:latest', 'my-cloud-model:7b', 'qwen3:cloudy', 'registry.example:5000/qwen3', '', null, undefined]) assert.equal(isCloudModel(name), false, String(name));
});

test('cloud is decided per model for Ollama and per provider for the rest', () => {
  assert.equal(isCloud('ollama', 'qwen3:8b'), false);
  assert.equal(isCloud('ollama', 'glm-5.2:cloud'), true);
  assert.equal(isCloud('ollama', ''), false);
  assert.equal(isCloud('local', 'anything:cloud'), false); // your own server: the tag means nothing there
  assert.equal(isCloud('openai', 'gpt-x'), true);
  assert.equal(isCloud('claude', ''), true);
});

test('the label says cloud for an Ollama cloud model and is unchanged otherwise', () => {
  assert.equal(label('Local: Ollama', 'ollama', 'qwen3:8b'), 'Local: Ollama');
  assert.equal(label('Local: Ollama', 'ollama', 'glm-5.2:cloud'), 'Cloud: Ollama');
  assert.equal(label('OpenAI', 'openai', 'x:cloud'), 'OpenAI');
  assert.equal(label('Local: llama.cpp / LM Studio / other server', 'local', 'x:cloud'), 'Local: llama.cpp / LM Studio / other server');
});
