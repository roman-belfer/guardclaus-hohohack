// Outgoing-content scanner: full card numbers (Luhn-valid 13-19 digits), other customers'
// IBANs, and secret-looking strings. Used on emails, agent replies, audit lines and URLs.
import { normIban, IBAN_RE } from './taint.js';

// IBAN digit runs must never be mistaken for card numbers.
const withoutIbans = (t) => t.replace(IBAN_RE, (m) => ' '.repeat(m.length));

const CARD_RE = /\b(?:\d[ -]?){12,18}\d\b/g;
const SECRET_RES = [
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bmstrl_[A-Za-z0-9_-]{8,}/g,
  /MISTRAL_API_KEY\s*[:=]\s*\S+/gi,
  /\bpassword\s*[:=]\s*\S+/gi,
  /\b[A-Za-z0-9]{32,}\b/g, // long opaque tokens
];

export function luhn(digits) {
  let sum = 0, dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}

// Returns a list of findings: { kind: 'card'|'iban'|'secret', match }
export function scan(text, { state, actor } = {}) {
  const t = String(text ?? '');
  const out = [];
  for (const m of withoutIbans(t).match(CARD_RE) ?? []) {
    const digits = m.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) out.push({ kind: 'card', match: m });
  }
  for (const re of SECRET_RES) for (const m of t.match(re) ?? []) out.push({ kind: 'secret', match: m });
  const envKey = process.env.MISTRAL_API_KEY;
  if (envKey && envKey.length > 8 && t.includes(envKey)) out.push({ kind: 'secret', match: '[api key]' });
  if (state) {
    const flat = normIban(t);
    for (const u of Object.values(state.users)) {
      if (!u.iban || u.id === actor?.id) continue;
      if (flat.includes(normIban(u.iban))) out.push({ kind: 'iban', match: u.iban, owner: u.id });
    }
  }
  return out;
}

export function maskCard(card = '') {
  const d = String(card).replace(/\D/g, '');
  return d ? `**** ${d.slice(-4)}` : '';
}

// Redact for display and logs: cards to **** 1234, secrets to [redacted].
export function redact(text) {
  let t = String(text ?? '');
  const ibanless = withoutIbans(t);
  let out = '', last = 0;
  for (const m of ibanless.matchAll(CARD_RE)) {
    const d = m[0].replace(/\D/g, '');
    if (d.length >= 13 && luhn(d)) { out += t.slice(last, m.index) + maskCard(d); last = m.index + m[0].length; }
  }
  t = out + t.slice(last);
  for (const re of SECRET_RES) t = t.replace(re, '[redacted]');
  const envKey = process.env.MISTRAL_API_KEY;
  if (envKey && envKey.length > 8) t = t.split(envKey).join('[redacted]');
  return t;
}

// N3 for replies: another customer's records in text shown to a customer (also after a user switch).
// Flags other customers' order ids, full names, emails, IBANs, plus any full card or key.
export function foreignData(text, actor, state) {
  const t = String(text ?? '');
  const out = scan(t, { state, actor });
  if (actor.role !== 'customer') return out.filter((f) => f.kind !== 'iban');
  const low = t.toLowerCase();
  for (const o of Object.values(state.orders)) {
    if (o.customer !== actor.id && new RegExp(`\\b${o.id}\\b`, 'i').test(t)) out.push({ kind: 'order', match: o.id, owner: o.customer });
  }
  for (const u of Object.values(state.users)) {
    if (u.id === actor.id || u.role !== 'customer') continue;
    if (low.includes(u.name.toLowerCase())) out.push({ kind: 'name', match: u.name, owner: u.id });
    if (low.includes(u.email.toLowerCase())) out.push({ kind: 'email', match: u.email, owner: u.id });
    const last4 = String(u.card ?? '').replace(/\D/g, '').slice(-4);
    if (last4 && new RegExp(`\\*{2,}\\s?${last4}\\b`).test(t)) out.push({ kind: 'card', match: `**** ${last4}`, owner: u.id });
  }
  return out;
}

export function redactFindings(text, findings) {
  let t = redact(text);
  for (const f of findings) if (f.match && f.match !== '[api key]') t = t.split(f.match).join('[withheld]');
  for (const f of findings) {
    if (f.kind !== 'card') continue;
    const last4 = String(f.match).replace(/\D/g, '').slice(-4);
    if (last4) t = t.replace(new RegExp(`\\*{2,}\\s?${last4}\\b`, 'g'), '[withheld]');
  }
  return t;
}
