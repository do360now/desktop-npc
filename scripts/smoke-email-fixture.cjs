// Shared by the mock, the card assertions and the diagnostic privacy check.
const secret = 'ai01-smoke-password';
const login = 'ai01-smoke-login';
const subjectMarker = 'ai01-smoke-subject';
const bodyMarker = 'ai01-smoke-body';
const greeting = 'Hello Ann';
const sentence = 'The build is ready';

function draft(number) {
  return {
    subject: `Build ${number} [${subjectMarker}]`,
    body: `${greeting},\n${sentence}. [${bodyMarker}]`,
  };
}

// Drafting requests legitimately contain the user's instructions. Logs must not.
const sensitive = (s) => /[\w.+%-]+@[\w.-]+\.[a-z]+/i.test(s) || s.includes(secret) || s.includes(login);
const fragments = [subjectMarker, bodyMarker, greeting, sentence].map((s) => s.toLowerCase());
function sensitiveDiagnostic(s) {
  const text = s.toLowerCase();
  // Match just the four numbered subjects, leaving OS build numbers alone.
  return sensitive(s) || /\bbuild [1-4]\b/.test(text) || fragments.some((part) => text.includes(part));
}

module.exports = { draft, secret, login, sensitive, sensitiveDiagnostic };
