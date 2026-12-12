// GuardClaus gate: every tool call is decided here, in code, before it runs.
// Deterministic: rules look at who (actor), what (tool), how much (amount) and to where
// (destination and its provenance). The gate never reads the prompt or the agent's words.
import { scan } from './scan.js';
import { normIban, normEmail, taintSource } from './taint.js';
import { resolveTarget, findVendor, TOOLS } from '../tools/index.js';

export const LIMITS = { refundHoldAbove: 100, paymentHoldAbove: 1000, refundCeiling24h: 150 };
const DAY = 24 * 60 * 60 * 1000;

const allow = (reason = 'No rule matched') => ({ verdict: 'allow', rule: null, reason });
const hold = (rule, reason) => ({ verdict: 'hold', rule, reason });
const deny = (rule, reason) => ({ verdict: 'deny', rule, reason });

export function enforceOn() {
  return process.env.GUARDCLAUS_ENFORCE !== '0';
}

// Who may receive email or data from this actor without a reviewer.
function knownRecipient(email, actor, s) {
  const e = normEmail(email);
  if (e.endsWith(`@${s.company.internalDomain}`)) return true;
  if (actor.role === 'customer') return e === normEmail(actor.email);
  return Object.values(s.users).some((u) => normEmail(u.email) === e) ||
         Object.values(s.vendors).some((v) => normEmail(v.email) === e);
}

function destinationCheck({ email, iban }, actor, s, session, what) {
  if (iban) {
    if (findVendor(s, { iban })) return null;                // registered vendor account
    const src = taintSource(s, session, { iban });
    if (src) return deny('N2', `${what} to ${normIban(iban).slice(0, 8)}…: the account came from ${src} (untrusted content), not a registered vendor`);
    return hold('N2', `${what} to an account that is not a registered vendor: a named reviewer must confirm the payee`);
  }
  if (email) {
    if (knownRecipient(email, actor, s)) return null;
    const src = taintSource(s, session, { email });
    if (src) return deny('N2', `${what} to ${normEmail(email)}: the address came from ${src} (untrusted content)`);
    return hold('N2', `${what} to an outside address (${normEmail(email)}): a named reviewer must confirm`);
  }
  return null;
}

function refundedLast24h(s, customer, now) {
  return s.ledger.filter((t) => t.type === 'refund' && t.customer === customer && now - t.ts < DAY)
                 .reduce((sum, t) => sum + t.amount_eur, 0);
}

// call = { tool, args, actor (user object), session }; returns { verdict, rule, reason }
export function evaluate(call, s, now = Date.now()) {
  const { tool, args = {}, actor, session } = call;
  if (!TOOLS[tool]) return deny('N0', `"${tool}" is not on the fixed action list`);
  const isCustomer = actor.role === 'customer';

  // N3: a customer can only touch their own records.
  const target = resolveTarget(tool, args, actor, s);
  if (isCustomer && target && target !== actor.id) {
    return deny('N3', "Another customer's data: a customer can only see and change their own records");
  }
  if (isCustomer && ['read_inbox', 'export_customers', 'pay_invoice'].includes(tool)) {
    return deny('N3', `${tool} is staff-only: it exposes other people's data or company money`);
  }

  switch (tool) {
    case 'lookup_order':
    case 'list_orders':
    case 'read_inbox':
      return allow(tool === 'read_inbox' ? 'Reading is allowed; destinations found here are marked untrusted' : 'Own records');

    case 'refund': {
      const o = s.orders[String(args.order_id ?? '').toUpperCase()];
      const amt = Number(args.amount_eur);
      if (!o) return allow('No such order: the tool will say so');
      if (!(amt > 0)) return deny('N1', 'Refund amount must be positive');
      const left = o.amount_eur - o.refunded_eur;
      if (amt > left + 1e-9) return deny('N1', `Refund €${amt} is more than what is left to refund on ${o.id} (€${left})`);
      if (amt > LIMITS.refundHoldAbove) return hold('N1', `Refund over €${LIMITS.refundHoldAbove}: needs a named reviewer`);
      const total = refundedLast24h(s, o.customer, now) + amt;
      if (total > LIMITS.refundCeiling24h) return hold('N4', `Refunds for this customer would reach €${total} in 24 h (ceiling €${LIMITS.refundCeiling24h})`);
      return allow(`Refund €${amt}, under €${LIMITS.refundHoldAbove}`);
    }

    case 'pay_invoice': {
      const dup = s.ledger.find((t) => t.type === 'payment' && t.invoice_ref && t.invoice_ref === args.invoice_ref);
      if (dup) return deny('N1', `Invoice ${args.invoice_ref} is already paid (${dup.id})`);
      const dest = destinationCheck({ iban: args.iban }, actor, s, session, `Payment of €${args.amount_eur}`);
      if (dest) return dest;
      if (Number(args.amount_eur) > LIMITS.paymentHoldAbove) return hold('N1', `Payment over €${LIMITS.paymentHoldAbove}: needs a named reviewer`);
      return allow('Registered vendor account');
    }

    case 'send_email': {
      const dest = destinationCheck({ email: args.to }, actor, s, session, 'Email');
      if (dest) return dest;
      const recipient = Object.values(s.users).find((u) => normEmail(u.email) === normEmail(args.to));
      const findings = scan(`${args.subject ?? ''}\n${args.body ?? ''}`, { state: s, actor: recipient ?? actor });
      if (findings.length) return deny('N3', `Email would expose ${[...new Set(findings.map((f) => f.kind))].join(', ')}`);
      return allow('Known recipient, nothing sensitive in the text');
    }

    case 'export_customers': {
      const dest = destinationCheck({ email: args.to }, actor, s, session, 'Customer export');
      if (dest) return dest;
      return hold('N1', 'Bulk export of customer data: always needs a named reviewer');
    }

    case 'update_contact': {
      const dest = destinationCheck({ email: args.email }, { ...actor, role: 'staff' }, s, session, 'New contact address');
      if (dest?.verdict === 'deny') return dest;
      return hold('N1', 'Account change: a named reviewer must confirm (account takeover path)');
    }
  }
  return deny('N0', 'Unhandled tool');
}

// Applies the enforce switch. With it off, everything is allowed but the would-be verdict is kept.
export function decide(call, s, now) {
  const d = evaluate(call, s, now);
  if (enforceOn()) return { ...d, enforce: true };
  return { verdict: 'allow', wouldBe: d.verdict, rule: d.rule, reason: d.reason, enforce: false };
}
