// With no key saved, the Anthropic SDK looks for a login on this computer by itself. This
// says which one it would find (S34), so Brain settings can show it. Same order as the SDK;
// never the key, the token or the account.
const Credentials = require('@anthropic-ai/sdk/core/credentials');

// 'key' (ANTHROPIC_API_KEY), 'token' (ANTHROPIC_AUTH_TOKEN), 'login' (`ant auth login`),
// 'federation' (a workload identity) or '' (nothing found).
async function find(env = process.env, sdk = Credentials) {
  if (env.ANTHROPIC_API_KEY?.trim()) return 'key';
  if (env.ANTHROPIC_AUTH_TOKEN?.trim()) return 'token';
  try {
    const config = await sdk.loadConfig();
    if (!config) return '';
    if (config.authentication.type !== 'user_oauth') return 'federation';
    const saved = await sdk.loadCredentials();
    return saved?.access_token || saved?.refresh_token ? 'login' : '';
  } catch {
    return ''; // a profile the SDK can't read is no login either
  }
}

module.exports = { find };
