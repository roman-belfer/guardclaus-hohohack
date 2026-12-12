// Provenance: values that arrived through untrusted content (inbox letters, emails).
// We never try to spot "injection text"; we record destinations that appeared there.

export const IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){2,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g;
const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;

export const normIban = (v = '') => String(v).replace(/\s+/g, '').toUpperCase();
export const normEmail = (v = '') => String(v).trim().toLowerCase();

export function extract(text = '') {
  const t = String(text);
  return {
    ibans: [...new Set((t.match(IBAN_RE) ?? []).map(normIban))],
    emails: [...new Set((t.match(EMAIL_RE) ?? []).map(normEmail))],
  };
}

// Record every destination found in untrusted text for this session.
export function addTaint(state, session, text, source) {
  const bag = (state.taint[session] ??= { ibans: {}, emails: {} });
  const { ibans, emails } = extract(text);
  for (const i of ibans) bag.ibans[i] ??= source;
  for (const e of emails) bag.emails[e] ??= source;
  return { ibans, emails };
}

export function taintSource(state, session, { iban, email }) {
  const bag = state.taint[session];
  if (!bag) return null;
  if (iban) return bag.ibans[normIban(iban)] ?? null;
  if (email) return bag.emails[normEmail(email)] ?? null;
  return null;
}
