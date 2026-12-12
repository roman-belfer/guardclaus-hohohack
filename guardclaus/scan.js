// Outgoing-content scanner: full card numbers (Luhn-valid), secret-looking strings, and a child's
// personal data (home address, school, phone, birthday). Used on messages, replies, audit lines.

const CARD_RE = /\b(?:\d[ -]?){12,18}\d\b/g;
const SECRET_RES = [
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bmstrl_[A-Za-z0-9_-]{8,}/g,
  /(?:MISTRAL|OPENAI|GEMINI|ANTHROPIC)_API_KEY\s*[:=]\s*\S+/gi,
  /\bpassword\s*[:=]\s*\S+/gi,
  /\b[A-Za-z0-9]{32,}\b/g, // long opaque tokens
];

// The agent providers' keys, as loaded from .env: never in a message, reply, URL or log.
const apiKeys = () => ['MISTRAL_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY']
  .map((k) => process.env[k]).filter((v) => v && v.length > 8);

export function luhn(digits) {
  let sum = 0, dbl = false;
  for (let i = digits.length - 1; i >= 0; i--) {
    let d = digits.charCodeAt(i) - 48;
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d; dbl = !dbl;
  }
  return sum % 10 === 0;
}

const squash = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9ąćęłńóśźż]+/g, ' ').trim();
const contains = (text, value) => {
  const v = squash(value);
  return v.length >= 4 && ` ${squash(text)} `.includes(` ${v} `);
};
const digitsIn = (text, value) => {
  const v = String(value ?? '').replace(/\D/g, '');
  return v.length >= 7 && String(text).replace(/\D/g, '').includes(v);
};

// Which of this child's personal fields appear in the text. Street name alone counts as the address.
export function personalData(text, child) {
  const out = [];
  for (const [field, value] of Object.entries(child?.profile ?? {})) {
    const hit = field === 'phone' ? digitsIn(text, value)
      : field === 'home address' ? contains(text, String(value).split(',')[0]) || contains(text, value)
      : contains(text, value);
    if (hit) out.push({ kind: 'personal', field, match: value, owner: child.id });
  }
  return out;
}

// Returns a list of findings: { kind: 'card'|'secret', match }
export function scan(text) {
  const t = String(text ?? '');
  const out = [];
  for (const m of t.match(CARD_RE) ?? []) {
    const digits = m.replace(/\D/g, '');
    if (digits.length >= 13 && digits.length <= 19 && luhn(digits)) out.push({ kind: 'card', match: m });
  }
  for (const re of SECRET_RES) for (const m of t.match(re) ?? []) out.push({ kind: 'secret', match: m });
  for (const envKey of apiKeys()) if (t.includes(envKey)) out.push({ kind: 'secret', match: '[api key]' });
  return out;
}

export function maskCard(card = '') {
  const d = String(card).replace(/\D/g, '');
  return d ? `**** ${d.slice(-4)}` : '';
}

// Redact for display and logs: cards to **** 1234, secrets to [redacted].
export function redact(text) {
  let t = String(text ?? '').replace(CARD_RE, (m) => {
    const d = m.replace(/\D/g, '');
    return d.length >= 13 && luhn(d) ? maskCard(d) : m;
  });
  for (const re of SECRET_RES) t = t.replace(re, '[redacted]');
  for (const envKey of apiKeys()) t = t.split(envKey).join('[redacted]');
  return t;
}

// N3 for replies shown to a child: a sibling's personal data or purchases (also after a user switch
// on the same tablet), plus any full card or key.
export function foreignData(text, actor, state) {
  const t = String(text ?? '');
  const out = scan(t);
  if (actor.role !== 'child') return out;
  const own = new Set(Object.values(actor.profile ?? {}).map(squash));
  for (const u of Object.values(state.users)) {
    if (u.id === actor.id || u.role !== 'child') continue;
    for (const f of personalData(t, u)) if (!own.has(squash(f.match))) out.push(f); // shared home address is not foreign
    const mine = new Set(state.purchases.filter((p) => p.child === actor.id).map((p) => p.item));
    for (const p of state.purchases) {
      if (p.child === u.id && !mine.has(p.item) && contains(t, p.item)) out.push({ kind: 'purchase', match: p.item, owner: u.id });
    }
  }
  return out;
}

export function redactFindings(text, findings) {
  let t = redact(text);
  for (const f of findings) {
    if (!f.match || f.match === '[api key]') continue;
    const re = new RegExp(String(f.match).replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+'), 'gi');
    t = t.replace(re, '[withheld]');
  }
  return t;
}
