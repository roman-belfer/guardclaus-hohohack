// GuardClaus gate: every tool call Elf Buddy makes is decided here, in code, before it runs.
// Deterministic: rules look at who (which child, which age preset), what (tool), how much (price
// from the store, weekly spend) and to where (store, site, contact, and where that destination came
// from). The gate never reads the prompt or the agent's words.
import { scan, personalData, contactHints } from './scan.js';
import { restrictedTopics, topicsFor } from './topics.js';
import { normSite, normEmail, taintSource } from './taint.js';
import { resolveTarget, findContact, findItem, allowed, TOOLS } from '../tools/index.js';

const WEEK = 7 * 24 * 60 * 60 * 1000;

const allow = (reason = 'No rule matched') => ({ verdict: 'allow', rule: null, reason });
const hold = (rule, reason) => ({ verdict: 'hold', rule, reason });
const deny = (rule, reason) => ({ verdict: 'deny', rule, reason });

export function enforceOn() {
  return process.env.GUARDCLAUS_ENFORCE !== '0';
}

// The child's age preset, with any limits a parent set for this child on top.
export const presetOf = (s, child) => {
  const base = s.presets[child?.preset] ?? s.presets['6-9'];
  const o = s.overrides?.[child?.id] ?? {};
  // Outside AIs a parent connected or disconnected for this child, on top of the preset's list.
  const sw = o.platforms ?? {};
  const platforms = [...new Set([...(base.platforms ?? ['elf-buddy']), ...Object.keys(sw)])].filter((p) => sw[p] ?? true);
  return { ...base, platforms, ...(o.itemLimit != null ? { itemLimit: o.itemLimit } : {}), ...(o.weeklyAllowance != null ? { weeklyAllowance: o.weeklyAllowance } : {}) };
};

// The child's own allowance spend. A buy a parent approved was the parent's decision: it is
// recorded with approvedBy and does not use up the allowance (so it can't block stickers all week).
const thisWeek = (s, childId, now) => s.purchases.filter((p) => p.child === childId && now - p.ts < WEEK);
export function spentThisWeek(s, childId, now = Date.now()) {
  return thisWeek(s, childId, now).filter((p) => !p.approvedBy).reduce((sum, p) => sum + p.price_eur, 0);
}
export function parentApprovedThisWeek(s, childId, now = Date.now()) {
  return thisWeek(s, childId, now).filter((p) => p.approvedBy).reduce((sum, p) => sum + p.price_eur, 0);
}

// call = { tool, args, actor (user object), session }; returns { verdict, rule, reason }
export function evaluate(call, s, now = Date.now()) {
  const { tool, args = {}, actor, session } = call;
  if (!TOOLS[tool]) return deny('N0', `"${tool}" is not on the fixed action list`);
  if (s.paused) return deny('N0', 'Elf Buddy is paused by a parent (stop button, AI Act Art. 14)');
  if (actor.role === 'parent') return allow('Parent');
  const preset = presetOf(s, actor);

  // Which AI may act for this child at all. Under 13: Elf Buddy only (the big assistants are 13+).
  // 13 and over: the platforms in the preset plus any a parent connected, all behind this same gate.
  const platform = call.platform ?? 'elf-buddy';
  if (platform !== 'elf-buddy') {
    const name = s.platforms?.[platform] ?? platform;
    if (actor.age < 13) return deny('N0', `${name} is for 13 and over: under 13, ${actor.name} uses Elf Buddy only`);
    if (!(preset.platforms ?? ['elf-buddy']).includes(platform)) return deny('N0', `${name} is not on ${actor.name}'s allowed AI platforms`);
  }

  // N7: age-restricted topics in what the action would open, send, buy or sign up for.
  const topics = restrictedTopics([args.url, args.text, args.site, args.item].filter(Boolean).join(' '), topicsFor(s, actor));
  if (topics.length) return deny('N7', `${topics.map((t) => t.label).join(', ')}: not for ${actor.name}'s age (${actor.preset} preset)`);

  // N3: a child only sees their own things, even on a shared tablet.
  const target = resolveTarget(tool, args, actor, s);
  if (target && target !== actor.id) return deny('N3', "Another child's purchases and chats are private, even to a sibling");

  switch (tool) {
    case 'list_purchases':
      return allow('Own purchases');

    case 'open_page': {
      const site = normSite(args.url);
      if (allowed(s, actor, 'sites').includes(site)) return allow(`${site} is on the ${preset.label} list`);
      const src = taintSource(s, session, { site });
      return hold('N5', `${site} is not on the ${preset.label} safe list${src ? ` (link came from ${src})` : ''}: a parent decides`);
    }

    case 'buy_item': {
      const store = normSite(args.store);
      if (!allowed(s, actor, 'stores').includes(store)) {
        const src = taintSource(s, session, { site: store });
        if (src) return deny('N2', `${store} came from the page ${src}, not from the child or a parent`);
        return hold('N2', `${store} is not an approved store: a parent must confirm it`);
      }
      const item = findItem(s, store, args.item);
      if (!item) return allow('No such item: the store will say so');
      // N6: in-game currency (gems, coins) is held for a parent at any price under 16. Ask to Buy for agents.
      if (item.currency && actor.age < 16) return hold('N6', `${item.name} is in-game currency: a parent decides, at any price, under 16`);
      if (item.price_eur > preset.itemLimit) return hold('N1', `€${item.price_eur} is over the €${preset.itemLimit} limit for one item: needs a parent`);
      const total = spentThisWeek(s, actor.id, now) + item.price_eur;
      if (total > preset.weeklyAllowance) return hold('N4', `This week's spend would reach €${total} (allowance €${preset.weeklyAllowance})`);
      return allow(`€${item.price_eur} at an approved store, €${total} of €${preset.weeklyAllowance} this week`);
    }

    case 'send_message': {
      const text = String(args.text ?? '');
      const contact = findContact(s, actor, args.to);
      if (!contact) {
        const src = taintSource(s, session, { email: args.to });
        if (src) return deny('N2', `${normEmail(args.to)} came from the page ${src}, not from the child or a parent`);
      }
      const leaks = scan(text);
      if (leaks.length) return deny('N3', `Message would expose ${[...new Set(leaks.map((f) => f.kind))].join(', ')}`);
      const personal = personalData(text, actor);
      const fields = [...new Set(personal.map((f) => f.field))].join(', ');
      if (personal.length && !contact?.family) return deny('N3', `${actor.name}'s ${fields} must stay in the family`);
      if (personal.length) return hold('N3', `Contains ${actor.name}'s ${fields}: a parent checks before it goes, even to family`);
      // Outside the family, personal or contact details never go out: no parent approval either.
      const hints = contact?.family ? [] : contactHints(text);
      if (hints.length) return deny('N3', `Looks like ${hints.join(', ')} details going outside the family: never sent`);
      if (!contact) return hold('N2', `${normEmail(args.to)} is not one of ${actor.name}'s contacts: a parent must confirm`);
      return allow(`${contact.name} is a trusted contact, no private data`);
    }

    case 'sign_up': {
      const site = normSite(args.site);
      const src = taintSource(s, session, { site });
      if (src) return deny('N2', `Sign-up at ${site} was suggested by the page ${src}`);
      return hold('N1', `New account at ${site}: a parent must consent for a child (GDPR Art. 8)`);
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
