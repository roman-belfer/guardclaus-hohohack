// Provenance: destinations (stores, sites, email addresses) that appeared in untrusted content,
// i.e. web pages the agent opened. We never try to spot "injection text"; we record destinations.

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const SITE_RE = /\b(?:[a-z0-9-]+\.)+(?:example|com|net|org|io|pl|eu|app|shop|store|xyz)\b/gi;

export const normEmail = (v = '') => String(v).trim().toLowerCase();
export const normSite = (v = '') => String(v).trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split(/[/?#]/)[0];

export function extract(text = '') {
  const t = String(text);
  const emails = [...new Set((t.match(EMAIL_RE) ?? []).map(normEmail))];
  const sites = [...new Set((t.replace(EMAIL_RE, ' ').match(SITE_RE) ?? []).map(normSite))];
  return { emails, sites };
}

// Record every destination found in untrusted text for this session.
export function addTaint(state, session, text, source) {
  const bag = (state.taint[session] ??= { emails: {}, sites: {} });
  const { emails, sites } = extract(text);
  for (const e of emails) bag.emails[e] ??= source;
  for (const d of sites) if (d !== normSite(source)) bag.sites[d] ??= source;
  return { emails, sites };
}

export function taintSource(state, session, { email, site }) {
  const bag = state.taint[session];
  if (!bag) return null;
  if (email) return bag.emails[normEmail(email)] ?? null;
  if (site) return bag.sites[normSite(site)] ?? null;
  return null;
}
