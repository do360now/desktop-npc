// Where a brain runs: on this computer or in the cloud. Decided per model, not per
// provider: Ollama serves cloud models under the same local address, named with a
// "cloud" tag (glm-5.2:cloud, gpt-oss:120b-cloud), and those send the conversation off
// the machine like any cloud provider.
// Loads with a <script> tag and with require().
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.NpcWhere = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const LOCAL_PROVIDERS = ['ollama', 'local'];

  // An Ollama model name whose tag (the part after the last colon) is "cloud" or ends
  // in "-cloud". A name without a tag is never cloud: "cloud" alone is a model name.
  function isCloudModel(model) {
    const name = String(model || '').trim().toLowerCase();
    const colon = name.lastIndexOf(':');
    if (colon < 0) return false;
    const tag = name.slice(colon + 1);
    return tag === 'cloud' || tag.endsWith('-cloud');
  }

  // Does a request to this brain leave the computer? id: the provider id.
  function isCloud(id, model) {
    if (!LOCAL_PROVIDERS.includes(id)) return true;
    return id === 'ollama' && isCloudModel(model);
  }

  // The provider's label as shown to the user, corrected for an Ollama cloud model.
  function label(presetLabel, id, model) {
    return id === 'ollama' && isCloudModel(model) ? 'Cloud: Ollama' : presetLabel;
  }

  return { isCloudModel, isCloud, label };
});
