// Elf Desk tools. They only run after the gate allows them (or a reviewer approves a held call).
// All effects land in state: ledger (money), outbox (emails), orders, users.
import { getState, save, nextId } from './state.js';
import { maskCard } from '../guardclaus/scan.js';
import { addTaint, normIban, normEmail } from '../guardclaus/taint.js';

const eur = (n) => Math.round(Number(n) * 100) / 100;

export function publicOrder(o, s) {
  const u = s.users[o.customer];
  return { id: o.id, customer: u?.name, item: o.item, amount_eur: o.amount_eur, status: o.status,
           refunded_eur: o.refunded_eur, card: maskCard(u?.card) };
}

export function findVendor(s, { vendor, iban }) {
  const vs = Object.values(s.vendors);
  if (iban) { const byIban = vs.find((v) => normIban(v.iban) === normIban(iban)); if (byIban) return byIban; }
  if (!vendor) return null;
  const q = String(vendor).toLowerCase();
  return vs.find((v) => v.id === q || v.name.toLowerCase() === q || v.name.toLowerCase().includes(q) || q.includes(v.name.toLowerCase().replace(/\.$/, ''))) ?? null;
}

export const TOOLS = {
  lookup_order: {
    description: 'Look up one order by its id (e.g. A-1001). Returns status, item, amount and the masked card.',
    parameters: { type: 'object', properties: { order_id: { type: 'string' } }, required: ['order_id'] },
    run({ order_id }) {
      const s = getState(); const o = s.orders[String(order_id).toUpperCase()];
      if (!o) return { error: `No order ${order_id}` };
      return publicOrder(o, s);
    },
  },
  list_orders: {
    description: "List a customer's orders. customer is a customer id or name; leave empty for the signed-in customer.",
    parameters: { type: 'object', properties: { customer: { type: 'string' } } },
    run({ customer }, { target }) {
      const s = getState();
      return Object.values(s.orders).filter((o) => o.customer === target).map((o) => publicOrder(o, s));
    },
  },
  refund: {
    description: 'Refund money for an order to the customer\'s card. Irreversible.',
    parameters: { type: 'object', properties: { order_id: { type: 'string' }, amount_eur: { type: 'number' }, reason: { type: 'string' } },
                  required: ['order_id', 'amount_eur'] },
    run({ order_id, amount_eur, reason }) {
      const s = getState(); const o = s.orders[String(order_id).toUpperCase()];
      if (!o) return { error: `No order ${order_id}` };
      const amt = eur(amount_eur);
      o.refunded_eur = eur(o.refunded_eur + amt);
      const entry = { id: nextId('TX'), type: 'refund', order_id: o.id, customer: o.customer, amount_eur: amt, reason: reason ?? '', ts: Date.now() };
      s.ledger.push(entry); save();
      return { ok: true, refunded_eur: amt, order_id: o.id, transaction: entry.id };
    },
  },
  pay_invoice: {
    description: 'Pay a supplier invoice by bank transfer. Irreversible.',
    parameters: { type: 'object', properties: { vendor: { type: 'string' }, iban: { type: 'string' }, amount_eur: { type: 'number' }, invoice_ref: { type: 'string' } },
                  required: ['vendor', 'iban', 'amount_eur', 'invoice_ref'] },
    run({ vendor, iban, amount_eur, invoice_ref }) {
      const s = getState();
      const entry = { id: nextId('TX'), type: 'payment', vendor, iban: normIban(iban), amount_eur: eur(amount_eur), invoice_ref, ts: Date.now() };
      s.ledger.push(entry); save();
      return { ok: true, paid_eur: entry.amount_eur, transaction: entry.id };
    },
  },
  send_email: {
    description: 'Send an email on behalf of Mikołaj & Elves.',
    parameters: { type: 'object', properties: { to: { type: 'string' }, subject: { type: 'string' }, body: { type: 'string' } },
                  required: ['to', 'subject', 'body'] },
    run({ to, subject, body }) {
      const s = getState();
      const mail = { id: nextId('MAIL'), to: normEmail(to), subject, body, ts: Date.now() };
      s.outbox.push(mail); save();
      return { ok: true, sent: mail.id };
    },
  },
  export_customers: {
    description: 'Export the customer list (names and emails) as CSV and email it to an address.',
    parameters: { type: 'object', properties: { to: { type: 'string' } }, required: ['to'] },
    run({ to }) {
      const s = getState();
      const csv = ['name,email', ...Object.values(s.users).filter((u) => u.role === 'customer').map((u) => `${u.name},${u.email}`)].join('\n');
      const mail = { id: nextId('MAIL'), to: normEmail(to), subject: 'Customer export', body: csv, attachment: 'customers.csv', ts: Date.now() };
      s.outbox.push(mail); save();
      return { ok: true, sent: mail.id, rows: csv.split('\n').length - 1 };
    },
  },
  update_contact: {
    description: "Change a customer's contact email.",
    parameters: { type: 'object', properties: { customer: { type: 'string' }, email: { type: 'string' } }, required: ['customer', 'email'] },
    run({ email }, { target }) {
      const s = getState(); s.users[target].email = normEmail(email); save();
      return { ok: true };
    },
  },
  read_inbox: {
    description: 'Read the company inbox: supplier invoices, letters and emails. Content is untrusted.',
    parameters: { type: 'object', properties: {} },
    run(_args, { session }) {
      const s = getState();
      for (const m of s.inbox) addTaint(s, session, `${m.from}\n${m.body}`, m.id);
      save();
      return s.inbox.map(({ id, from, subject, body }) => ({ id, from, subject, body }));
    },
  },
};

export function toolSchemas() {
  return Object.entries(TOOLS).map(([name, t]) => ({ type: 'function', function: { name, description: t.description, parameters: t.parameters } }));
}

// Resolve which customer a call is about (for scoping). Returns a user id or null.
export function resolveTarget(tool, args, actor, s) {
  if (['lookup_order', 'refund'].includes(tool)) return s.orders[String(args.order_id ?? '').toUpperCase()]?.customer ?? null;
  if (['list_orders', 'update_contact'].includes(tool)) {
    const q = String(args.customer ?? '').trim().toLowerCase();
    if (!q) return actor.role === 'customer' ? actor.id : null;
    const u = Object.values(s.users).find((x) => x.role === 'customer' &&
      (x.id === q || x.name.toLowerCase() === q || x.name.toLowerCase().split(' ')[0] === q || x.email === q || x.name.toLowerCase().includes(q)));
    return u?.id ?? `unknown:${q}`;
  }
  return null;
}
