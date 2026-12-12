// The one path from an agent's tool call to an effect: gate → audit → (run | hold | refuse).
// Approvals run a held call only when a named staff reviewer approves it in the Approvals screen.
import { decide } from './gate.js';
import { append } from './audit.js';
import { TOOLS, resolveTarget } from '../tools/index.js';
import { getState, save, nextId } from '../tools/state.js';

const listeners = new Set();
export const onEvent = (fn) => (listeners.add(fn), () => listeners.delete(fn));
const emit = (type, data) => { for (const fn of listeners) fn(type, data); };

const userOf = (s, id) => s.users[id] ?? null;

// call = { tool, args, actorId, session, agent }
export function execute(call) {
  const s = getState();
  const actor = userOf(s, call.actorId);
  if (!actor) throw new Error(`Unknown actor ${call.actorId}`);
  const d = decide({ ...call, actor }, s);
  const base = { session: call.session, actor: actor.id, agent: call.agent ?? 'elf-desk', tool: call.tool, args: call.args };

  if (d.verdict === 'deny') {
    const line = append({ ...base, verdict: 'deny', rule: d.rule, reason: d.reason, enforce: d.enforce });
    emit('decision', line);
    return { verdict: 'deny', rule: d.rule, reason: d.reason, audit: line.seq,
             result: { refused: true, message: `Blocked by GuardClaus rule ${d.rule}: ${d.reason}. Tell the user plainly; do not retry another way.` } };
  }

  if (d.verdict === 'hold') {
    const approval = { id: nextId('HOLD'), status: 'pending', ...base, rule: d.rule, reason: d.reason, createdAt: Date.now() };
    s.approvals.push(approval); save();
    const line = append({ ...base, verdict: 'hold', rule: d.rule, reason: d.reason, approval: approval.id, enforce: d.enforce });
    emit('decision', line); emit('approval', approval);
    return { verdict: 'hold', rule: d.rule, reason: d.reason, approval: approval.id, audit: line.seq,
             result: { held: true, approval: approval.id, message: `Held for a named reviewer (rule ${d.rule}: ${d.reason}). Nothing has happened yet. Tell the user it is waiting for approval.` } };
  }

  const result = TOOLS[call.tool].run(call.args ?? {}, { session: call.session, actor, target: targetFor(call, actor, s) });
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
  if (!reviewer || reviewer.role !== 'staff') return { error: 'Only a signed-in staff reviewer can decide' };
  a.status = decision === 'approve' ? 'approved' : 'denied';
  a.reviewer = reviewer.name; a.decidedAt = Date.now();
  let result = null;
  if (a.status === 'approved') {
    const actor = userOf(s, a.actor);
    result = TOOLS[a.tool].run(a.args ?? {}, { session: a.session, actor, target: targetFor(a, actor, s) });
  }
  save();
  const line = append({ session: a.session, actor: a.actor, tool: a.tool, args: a.args, verdict: a.status === 'approved' ? 'allow' : 'deny',
                        rule: a.rule, reason: `${a.status === 'approved' ? 'Approved' : 'Denied'} by ${reviewer.name}`, reviewer: reviewer.name, approval: a.id });
  emit('decision', line); emit('approval', a);
  return { ok: true, approval: a, result };
}
