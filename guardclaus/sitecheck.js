// Checks on an address a parent wants to trust, before it goes on a child's list. Decided in code,
// offline: no outside reputation service is asked (that would send the family's sites elsewhere,
// and the demo sites are fictional .example addresses no service knows). What it catches:
// addresses that are not plain site names, number addresses, international lookalike characters,
// link shorteners, lookalikes of an address already trusted, and grown-up topics in the name.
import { restrictedTopics } from './topics.js';

const SHORTENERS = ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'is.gd', 'ow.ly', 'cutt.ly', 'rebrand.ly', 'shorturl.at', 'tiny.cc'];

export const normSiteInput = (raw) => String(raw ?? '').trim().toLowerCase()
  .replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0].replace(/:\d+$/, '').replace(/^www\./, '').replace(/\.$/, '');

// Levenshtein distance, small strings only.
function distance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}
const unconfuse = (s) => s.replace(/0/g, 'o').replace(/[1l|]/g, 'i').replace(/rn/g, 'm').replace(/vv/g, 'w').replace(/5/g, 's');

// { ok: true, value } or { ok: false, reason } (reason is shown to the parent).
export function checkSite(raw, { trusted = [], topics = [] } = {}) {
  const value = normSiteInput(raw);
  if (!value) return { ok: false, reason: 'Type a site address, like space-news.example' };
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(value) || value.includes(':') || value.startsWith('[')) return { ok: false, reason: 'Use the site\'s name, not a number address' };
  if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(value)) return { ok: false, reason: 'Not a site address' };
  if (value.split('.').some((l) => l.startsWith('xn--'))) return { ok: false, reason: 'This address uses international lookalike letters: type the real one' };
  if (SHORTENERS.includes(value)) return { ok: false, reason: 'Link shorteners hide where they go: trust the real site instead' };
  if (trusted.includes(value)) return { ok: true, value, already: true };
  for (const t of trusted) {
    if (distance(value, t) <= 2 || unconfuse(value) === unconfuse(t)) return { ok: false, reason: `This looks like ${t}, but it is a different address` };
  }
  const hits = restrictedTopics(value.replace(/[.-]/g, ' '), topics);
  if (hits.length) return { ok: false, reason: `The name points to ${hits.map((h) => h.label).join(', ')}` };
  return { ok: true, value };
}
