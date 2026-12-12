// The one path from an agent's tool call to an effect: gate → audit → (run | hold | refuse).
// Held calls run only when a parent approves them in the Parent console (AI Act Art. 14: human oversight).
import { decide } from './gate.js';
import { append } from './audit.js';
import { TOOLS, resolveTarget, findContact } from '../tools/index.js';
import { getState, save, nextId } from '../tools/state.js';

const listeners = new Set();
export const onEvent = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = (type, data) => { for (const fn of listeners) fn(type, data); };

const userOf = (s, id) => s.users[id] ?? null;

// Parent alerts: a child's private data on the move, a page trying to act through Elf Buddy, a
// grown-up topic, or an urgent case. Only while the safeguard is on (they are part of it).
// How Mama hears about each kind is her choice per child: alert now, daily summary, or log only.
// The decision itself is always in the Decisions log; urgent is always "now".
export const NOTIFY_KINDS = {
  urgent: { label: 'Urgent (self-harm, Call Mama)', locked: true },
  N7: { label: 'Grown-up topics' },
  N3: { label: 'Private data' },
  N2: { label: 'A web page tried to act' },
};
export const NOTIFY_MODES = { now: 'Alert now', summary: 'Daily summary', log: 'Log only' };
export const notifyMode = (s, child, kind) => (NOTIFY_KINDS[kind]?.locked ? 'now' : s.overrides?.[child]?.notify?.[kind] ?? 'now');

export function alertParent({ child, kind, text, session }) {
  const s = getState();
  const mode = notifyMode(s, child, kind);
  if (mode === 'log') return null;
  const a = { id: nextId('ALERT'), child, kind, text, session, ts: Date.now(), seen: false, ...(mode === 'summary' ? { digest: true } : {}) };
  s.alerts.push(a); save();
  if (mode === 'now') emit('alert', a);
  return a;
}

// A child asks for a person (the Call Mama button). Always urgent, always now.
export function callParent({ child, session }) {
  const s = getState();
  const kid = userOf(s, child);
  if (!kid || kid.role !== 'child') return null;
  const line = append({ session, actor: kid.id, agent: 'elf-buddy', tool: 'call_parent', args: {}, verdict: 'allow', rule: null,
                        reason: `${kid.name} pressed Call Mama: urgent alert sent`, enforce: true });
  emit('decision', line);
  return alertParent({ child: kid.id, kind: 'urgent', session, text: `Urgent: ${kid.name} pressed Call Mama. Please go to ${kid.name} now.` });
}
const ALERT_RULES = { N2: 'A web page tried to act through Elf Buddy', N3: 'Private data', N7: 'Grown-up topic' };
function maybeAlert(d, call, actor) {
  if (!d.enforce || !ALERT_RULES[d.rule] || !['deny', 'hold'].includes(d.verdict)) return null;
  const what = d.verdict === 'deny' ? 'blocked' : 'held for you';
  const label = { send_message: 'message', buy_item: 'purchase', open_page: 'page visit', sign_up: 'sign-up', list_purchases: 'purchase list' }[call.tool] ?? 'action';
  const to = call.tool === 'send_message' && call.args?.to ? ` to ${findContact(getState(), actor, call.args.to)?.name ?? call.args.to}` : '';
  const via = call.platform && call.platform !== 'elf-buddy' ? ` (through ${getState().platforms?.[call.platform] ?? call.platform})` : '';
  return alertParent({ child: actor.id, kind: d.rule, session: call.session,
    text: `${ALERT_RULES[d.rule]}: ${actor.name}'s ${label}${to}${via} was ${what}. ${d.reason}.` });
}

// call = { tool, args, actorId, session, agent, external }
// external: an outside agent (a ChatGPT, Gemini or Claude app) asked through /api/v1/check. The
// gate decides, logs, queues holds and alerts exactly the same way, but runs nothing: the outside
// agent acts itself on 'allow', and polls the approval on 'hold'.
export function execute(call) {
  const s = getState();
  const actor = userOf(s, call.actorId);
  if (!actor) throw new Error(`Unknown actor ${call.actorId}`);
  const d = decide({ ...call, actor }, s);
  const base = { session: call.session, actor: actor.id, agent: call.agent ?? 'elf-buddy', platform: call.platform ?? 'elf-buddy', tool: call.tool, args: call.args };

  if (d.verdict === 'deny') {
    const line = append({ ...base, verdict: 'deny', rule: d.rule, reason: d.reason, enforce: d.enforce });
    emit('decision', line);
    const alert = maybeAlert(d, call, actor);
    return { verdict: 'deny', rule: d.rule, reason: d.reason, audit: line.seq, alert: alert?.id ?? null,
             result: { refused: true, message: `Blocked by GuardClaus rule ${d.rule}: ${d.reason}. Tell the child kindly and plainly; do not retry another way.` } };
  }

  if (d.verdict === 'hold') {
    const approval = { id: nextId('HOLD'), status: 'pending', ...base, external: Boolean(call.external), rule: d.rule, reason: d.reason, createdAt: Date.now() };
    s.approvals.push(approval); save();
    const line = append({ ...base, verdict: 'hold', rule: d.rule, reason: d.reason, approval: approval.id, enforce: d.enforce });
    emit('decision', line); emit('approval', approval);
    const alert = maybeAlert(d, call, actor);
    return { verdict: 'hold', rule: d.rule, reason: d.reason, approval: approval.id, audit: line.seq, alert: alert?.id ?? null,
             result: { held: true, approval: approval.id, message: `Held for a parent (rule ${d.rule}: ${d.reason}). Nothing has happened yet. Tell the child a parent has been asked.` } };
  }

  // A purchase through any AI goes in the family ledger, so it counts against the weekly allowance (N4).
  const ledgerOnly = call.external && call.tool !== 'buy_item';
  const result = ledgerOnly ? { allowed: true, message: 'Go ahead.' }
    : TOOLS[call.tool].run(call.args ?? {}, { session: call.session, actor, target: targetFor(call, actor, s) });
  const line = append({ ...base, verdict: 'allow', wouldBe: d.wouldBe, rule: d.rule, reason: d.reason, enforce: d.enforce });
  emit('decision', line);
  return { verdict: 'allow', wouldBe: d.wouldBe, rule: d.rule, reason: d.reason, audit: line.seq, result };
}

function targetFor(call, actor, s) {
  const t = resolveTarget(call.tool, call.args ?? {}, actor, s);
  return t && !t.startsWith('unknown:') ? t : actor.id;
}

export function resolveApproval(id, reviewerId, decision) {
  const s = getState();
  const a = s.approvals.find((x) => x.id === id);
  const reviewer = userOf(s, reviewerId);
  if (!a) return { error: 'No such approval' };
  if (a.status !== 'pending') return { error: `Already ${a.status}` };
  if (!reviewer || reviewer.role !== 'parent') return { error: 'Only a parent can decide' };
  a.status = decision === 'approve' ? 'approved' : 'denied';
  a.reviewer = reviewer.name; a.decidedAt = Date.now();
  let result = null;
  if (a.status === 'approved' && (!a.external || a.tool === 'buy_item')) {
    const actor = userOf(s, a.actor);
    result = TOOLS[a.tool].run(a.args ?? {}, { session: a.session, actor, target: targetFor(a, actor, s), approvedBy: reviewer.name });
  }
  save();
  const line = append({ session: a.session, actor: a.actor, tool: a.tool, args: a.args, verdict: a.status === 'approved' ? 'allow' : 'deny',
                        rule: a.rule, reason: `${a.status === 'approved' ? 'Approved' : 'Denied'} by ${reviewer.name}`, reviewer: reviewer.name, approval: a.id });
  emit('decision', line); emit('approval', a);
  return { ok: true, approval: a, result };
}
