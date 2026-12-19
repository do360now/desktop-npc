// A saved key, token or password goes only to the server it was saved for (S40). When the
// address in a settings window names another server, the secret must be typed again.
// Pure logic: main.js asks before it sends or saves anything.
'use strict';

// Scheme, host and port, or null for an address nothing can be sent to. ws(s) counts as http(s).
function server(address) {
  let url;
  try { url = new URL(String(address || '').trim()); } catch { return null; }
  const scheme = { 'http:': 'http', 'ws:': 'http', 'https:': 'https', 'wss:': 'https' }[url.protocol];
  return scheme && url.host ? `${scheme}://${url.host}` : null;
}

// The same text is the same address, also when it is empty (Claude's is set by its SDK).
function sameServer(saved, next) {
  if (String(saved || '').trim() === String(next || '').trim()) return true;
  const to = server(next);
  return to !== null && to === server(saved);
}

// Must the secret be typed again? hasSaved: one is stored; typed: the form brings its own
// (or clears the stored one). known: false when what is stored couldn't be read (S43): there
// may be a secret, and it would go to the new server once it can be read again.
const mustAsk = ({ saved, next, hasSaved, known = true, typed }) => Boolean(hasSaved || !known) && !typed && !sameServer(saved, next);

const say = (what, orRemove = false) => `This is a different server from the one your ${what} was saved for. Type the ${what} again${orRemove ? ', or remove the saved one first' : ''}.`;

module.exports = { server, sameServer, mustAsk, say };
