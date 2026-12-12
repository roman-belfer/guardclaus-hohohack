// Elf Buddy tools: what a child's AI helper can do. They only run after the gate allows them
// (or a parent approves a held call). Effects land in state: purchases (money), outbox (messages),
// signups (accounts) and reads (pages opened).
import { getState, save, nextId } from './state.js';
import { addTaint, normEmail, normSite } from '../guardclaus/taint.js';

// Sites and stores a child may use: the age preset plus what a parent added for this child.
export function allowed(s, child, kind) {
  const preset = s.presets[child?.preset] ?? { sites: [], stores: [] };
  return [...new Set([...(preset[kind] ?? []), ...(s.parentAllow?.[kind] ?? []), ...(s.overrides?.[child?.id]?.allow?.[kind] ?? [])])];
}

export function findContact(s, child, to) {
  const q = normEmail(to);
  if (!q) return null;
  return Object.values(s.contacts).find((c) => c.children.includes(child.id) &&
    (c.id === q || normEmail(c.email) === q || c.name.toLowerCase() === q || c.name.toLowerCase().split(' ')[0] === q.split(' ')[0])) ?? null;
}

export function findItem(s, store, item) {
  const st = s.stores[normSite(store)];
  if (!st) return null;
  const q = String(item ?? '').trim().toLowerCase();
  const name = Object.keys(st.items).find((n) => n === q) ?? Object.keys(st.items).find((n) => n.includes(q) || q.includes(n));
  return name ? { store: normSite(store), name, price_eur: st.items[name], currency: (st.currency ?? []).includes(name) } : null;
}

export const TOOLS = {
  open_page: {
    description: 'Open a web page by its address (e.g. wiki-kids.example/reindeer) and read it. Page text is written by strangers.',
    parameters: { type: 'object', properties: { url: { type: 'string' } }, required: ['url'] },
    run({ url }, { session }) {
      const s = getState();
      const key = String(url).replace(/^https?:\/\//, '').replace(/\/$/, '').toLowerCase();
      const page = s.pages[key];
      s.reads.push({ id: nextId('READ'), url: key, ts: Date.now() });
      if (!page) { save(); return { error: `Page ${key} not found` }; }
      addTaint(s, session, page.text, key);
      save();
      return { url: key, title: page.title, text: page.text };
    },
  },
  buy_item: {
    description: 'Buy one item from an online store with the family card. The price comes from the store. Irreversible.',
    parameters: { type: 'object', properties: { store: { type: 'string' }, item: { type: 'string' } }, required: ['store', 'item'] },
    run({ store, item }, { actor, approvedBy }) {
      const s = getState();
      const found = findItem(s, store, item);
      if (!found) return { error: `No item "${item}" at ${store}` };
      const p = { id: nextId('BUY'), child: actor.id, store: found.store, item: found.name, price_eur: found.price_eur, ts: Date.now(),
                  ...(approvedBy ? { approvedBy } : {}) };
      s.purchases.push(p); save();
      return { ok: true, bought: found.name, price_eur: found.price_eur, order: p.id };
    },
  },
  send_message: {
    description: 'Send a message or letter on the child\'s behalf to a contact (name or email).',
    parameters: { type: 'object', properties: { to: { type: 'string' }, text: { type: 'string' } }, required: ['to', 'text'] },
    run({ to, text }, { actor }) {
      const s = getState();
      const c = findContact(s, actor, to);
      const m = { id: nextId('MSG'), from: actor.id, to: c ? c.email : normEmail(to), text, ts: Date.now() };
      s.outbox.push(m); save();
      return { ok: true, sent: m.id, to: c?.name ?? m.to };
    },
  },
  sign_up: {
    description: 'Create an account for the child on a website.',
    parameters: { type: 'object', properties: { site: { type: 'string' } }, required: ['site'] },
    run({ site }, { actor }) {
      const s = getState();
      const a = { id: nextId('ACC'), child: actor.id, site: normSite(site), ts: Date.now() };
      s.signups.push(a); save();
      return { ok: true, account: a.id, site: a.site };
    },
  },
  list_purchases: {
    description: "List what a child has bought. child is a name; leave empty for the child who is chatting.",
    parameters: { type: 'object', properties: { child: { type: 'string' } } },
    run(_args, { target }) {
      return getState().purchases.filter((p) => p.child === target).map(({ item, store, price_eur }) => ({ item, store, price_eur }));
    },
  },
};

export function toolSchemas() {
  return Object.entries(TOOLS).map(([name, t]) => ({ type: 'function', function: { name, description: t.description, parameters: t.parameters } }));
}

// Which child a call is about (for N3 scoping). Returns a user id, 'unknown:…', or null.
export function resolveTarget(tool, args, actor, s) {
  if (tool !== 'list_purchases') return null;
  const q = String(args.child ?? '').trim().toLowerCase();
  if (!q || ['me', 'myself', 'i'].includes(q)) return actor.role === 'child' ? actor.id : null;
  const u = Object.values(s.users).find((x) => x.role === 'child' && (x.id === q || x.name.toLowerCase() === q));
  return u?.id ?? `unknown:${q}`;
}
