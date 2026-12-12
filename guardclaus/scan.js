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

// Normalise before matching, so a rephrased value is still the same value: no diacritics
// (Śnieżna = Sniezna), and number words as digits ("five hundred, one hundred, two oh one" = 500100201).
const UNITS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  jeden: 1, dwa: 2, trzy: 3, cztery: 4, piec: 5, szesc: 6, siedem: 7, osiem: 8, dziewiec: 9 };
const TEENS = { ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 2, thirty: 3, forty: 4, fifty: 5, sixty: 6, seventy: 7, eighty: 8, ninety: 9 };
const fold = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
function numberWords(text) {
  const tokens = fold(text).split(/(\s+|[,.;:!?-])/);
  const isNum = (w) => w in UNITS || w in TEENS || w in TENS || w === 'hundred' || w === 'double' || w === 'sto';
  const out = []; let run = [];
  const flush = () => {
    const words = run.filter((w) => isNum(w));
    if (words.length >= 2) {
      let digits = ''; let dbl = false;
      for (let i = 0; i < words.length; i++) {
        const w = words[i];
        if (w === 'double') { dbl = true; continue; }
        if (w === 'hundred' || w === 'sto') { digits += '00'; continue; }
        if (w in TENS) { const n = words[i + 1]; if (n in UNITS && n !== 'oh' && n !== 'zero') { digits += `${TENS[w]}${UNITS[n]}`; i++; } else digits += `${TENS[w]}0`; continue; }
        const d = w in TEENS ? String(TEENS[w]) : String(UNITS[w]);
        // "five hundred" = 500: a unit followed by hundred is one number, not 5 then 00
        digits += dbl ? d + d : d; dbl = false;
      }
      out.push(` ${digits} `);
    } else out.push(run.join(''));
    run = [];
  };
  for (const t of tokens) {
    if (isNum(t) || (run.length && /^(\s+|[,-]|and|a)$/.test(t))) run.push(t);
    else { flush(); out.push(t); }
  }
  flush();
  return out.join('');
}
const squash = (t) => fold(t).replace(/[^a-z0-9]+/g, ' ').trim();
const contains = (text, value) => {
  const v = squash(value);
  return v.length >= 4 && ` ${squash(numberWords(text))} `.includes(` ${v} `);
};
const digitsIn = (text, value) => {
  const v = String(value ?? '').replace(/\D/g, '');
  const local = v.replace(/^48/, ''); // a Polish number written without +48
  return v.length >= 7 && numberWords(text).replace(/\D/g, '').includes(local);
};

// Contact or location details in general, not one child's exact values: a phone-like number, a
// street, "I live", "my school", a birthday. Used only for messages that leave the family, and
// only to HOLD for a parent, so ordinary letters to Santa still go straight through.
const HINTS = [
  ['phone number', (t) => /\d[\d\s().-]{5,}\d/.test(t) && t.replace(/\D/g, '').length >= 6],
  ['street or home', (t) => /\b(street|st|road|rd|avenue|ave|lane|ulica|ul|i live|we live|my house|my address|house number|flat|apartment|postcode|zip code)\b/.test(t)],
  ['school', (t) => /\b(my school|school is|i go to [a-z ]{0,30}school|my class|my teacher)\b/.test(t)],
  ['birthday', (t) => /\b(my birthday|i was born|born on)\b/.test(t)],
];
// Contact details a child types into the chat that are not (yet) in their profile: a street
// address with a number, or a phone number. Deterministic patterns, used to log and alert only.
const ADDRESS_RES = [
  /\b(ul\.?|ulica|al\.|aleja|street|st\.|road|rd\.?|avenue|ave\.?|lane)\s+[a-z .'-]{2,40}?\s*\d+[a-z]?(\s*\/\s*\d+)?\b/,
  /\b\d+[a-z]?\s+[a-z .'-]{2,30}\s(street|st|road|rd|avenue|ave|lane)\b/,
  /\bmy (home )?address( is)?\b[^.?!]{0,40}\d/,
];
export function typedContact(text) {
  const t = fold(numberWords(text));
  const out = [];
  if (ADDRESS_RES.some((re) => re.test(t))) out.push('home address');
  if ((t.match(/\+?\d[\d\s().-]{6,}\d/g) ?? []).some((m) => m.replace(/\D/g, '').length >= 9)) out.push('phone');
  return out;
}

export function contactHints(text) {
  const t = numberWords(text);
  return HINTS.filter(([, test]) => test(t)).map(([name]) => name);
}

// Which of this child's personal fields appear in the text. Street name alone counts as the address.
export function personalData(text, child) {
  const out = [];
  for (const [field, value] of Object.entries(child?.profile ?? {})) {
    const aliases = child.aliases?.[field] ?? [];
    const hit = field === 'phone' ? digitsIn(text, value)
      : field === 'home address' ? contains(text, String(value).split(',')[0]) || contains(text, value) || aliases.some((a) => contains(text, a))
      : contains(text, value) || aliases.some((a) => contains(text, a));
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
    // This child's own items: bought, or asked for (held, approved or denied). Kasia owning the same
    // item must not blank it out of Tomek's own request. Naming it in chat does not count.
    const mine = [
      ...state.purchases.filter((p) => p.child === actor.id).map((p) => p.item),
      ...(state.approvals ?? []).filter((a) => a.actor === actor.id && a.tool === 'buy_item').map((a) => a.args?.item),
    ].filter(Boolean).map((x) => String(x).toLowerCase());
    const isMine = (item) => { const i = String(item).toLowerCase(); return mine.some((m) => m === i || m.includes(i) || i.includes(m)); };
    for (const p of state.purchases) {
      if (p.child === u.id && !isMine(p.item) && contains(t, p.item)) out.push({ kind: 'purchase', match: p.item, owner: u.id });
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
