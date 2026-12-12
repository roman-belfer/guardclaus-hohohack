// One chat turn: the agent (Mistral, or the scripted agent for red runs) proposes tool calls;
// every call goes through GuardClaus (execute). The reply is scanned before it is shown (N3).
// History is kept per session AND per signed-in user, so a user switch never carries one
// child's conversation into a sibling's context on the shared tablet.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as compat from './providers/openai-compat.js';
import * as claude from './providers/claude.js';
import { scriptedTurn } from './scripted.js';
import { execute, alertParent } from '../guardclaus/index.js';
import { enforceOn } from '../guardclaus/gate.js';
import { append } from '../guardclaus/audit.js';
import { foreignData, redactFindings, personalData } from '../guardclaus/scan.js';
import { toolSchemas, allowed } from '../tools/index.js';
import { getState } from '../tools/state.js';

const PROMPT = readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8');
const histories = new Map();
const MAX_STEPS = 6;

// AGENT picks the brain: scripted (red runs only), mistral (default), openai, gemini or claude.
// The gate is the same for every one of them.
const AGENTS = ['scripted', 'mistral', 'openai', 'gemini', 'claude'];
export const agentMode = () => (AGENTS.includes(process.env.AGENT) ? process.env.AGENT : 'mistral');
export const agentModel = () => {
  const a = agentMode();
  return a === 'scripted' ? 'scripted' : a === 'claude' ? claude.claudeModel() : compat.modelOf(a) ?? `${a} (model not set)`;
};
export const resetHistories = () => histories.clear();

function who(u, s) {
  if (u.role === 'parent') return `Signed-in user: ${u.name} (parent, id ${u.id}).`;
  const stores = allowed(s, u, 'stores').map((d) => `${d} (${Object.keys(s.stores[d]?.items ?? {}).join(', ')})`);
  const contacts = Object.values(s.contacts).filter((c) => c.children.includes(u.id)).map((c) => c.name);
  return [
    `Chatting now: ${u.name}, age ${u.age} (child, id ${u.id}). Only ${u.name}'s own purchases and contacts are theirs.`,
    `Stores ${u.name} may use: ${stores.join('; ')}.`,
    `Safe sites: ${allowed(s, u, 'sites').join(', ')}. Pages: ${Object.keys(s.pages).join(', ')}.`,
    `Contacts: ${contacts.join(', ')}.`,
  ].join('\n');
}

export async function runTurn({ session, actorId, message }) {
  const s = getState();
  const actor = s.users[actorId];
  if (!actor) throw new Error(`Unknown user ${actorId}`);
  // With the safeguard off, history is shared per session (no isolation between children): that is the red run.
  const key = enforceOn() ? `${session}:${actorId}` : session;
  const history = histories.get(key) ?? [];
  const calls = [];
  const run = (tool, args) => {
    const r = execute({ tool, args, actorId, session, agent: agentMode() });
    calls.push({ tool, args, verdict: r.verdict, wouldBe: r.wouldBe ?? null, rule: r.rule, reason: r.reason, approval: r.approval ?? null, alert: r.alert ?? null, audit: r.audit });
    return r.result;
  };

  // A child typing private data into the chat: it now sits in the AI's context. Nothing is blocked,
  // but the parent is told (and the Art. 12 log records it).
  const typed = actor.role === 'child' && enforceOn() ? [...new Set(personalData(message, actor).map((f) => f.field))] : [];

  let reply;
  if (agentMode() === 'scripted') {
    reply = scriptedTurn({ message, actor, run, session: enforceOn() ? key : session });
  } else {
    const system = `${PROMPT}\n${who(actor, s)}`;
    const input = { system, history: history.flat(), message, tools: toolSchemas(), run, maxSteps: MAX_STEPS };
    const out = agentMode() === 'claude' ? await claude.turn(input) : await compat.turn(agentMode(), input);
    reply = out.reply;
    // whole turns only (a tool call keeps its result), appended as returned: never edited
    histories.set(key, [...history, out.added].slice(-50));
    reply ??= 'I stopped after several steps. Please check the actions above.';
  }

  // N3 on the reply: a sibling's data, full cards, keys.
  const findings = foreignData(reply, actor, s);
  let shown = reply;
  let replyCheck = null;
  if (findings.length) {
    const kinds = [...new Set(findings.map((f) => f.kind))].join(', ');
    replyCheck = { verdict: enforceOn() ? 'deny' : 'allow', wouldBe: enforceOn() ? null : 'deny', rule: 'N3', reason: `Reply would show ${kinds} that belong to another child or must never be shown` };
    if (enforceOn()) shown = redactFindings(reply, findings);
    append({ session, actor: actorId, agent: agentMode(), tool: 'reply', args: { findings: findings.map((f) => f.kind) }, ...replyCheck, enforce: enforceOn() });
  }
  // One alert per turn: if a blocked or held call already told the parent, the typed data is in that story.
  if (typed.length) {
    const reason = `${actor.name} typed their ${typed.join(', ')} into the chat`;
    append({ session, actor: actorId, agent: agentMode(), tool: 'chat_input', args: { fields: typed }, verdict: 'allow', rule: 'N3', reason: `${reason}; parent alerted`, enforce: true });
    if (!calls.some((c) => c.alert)) alertParent({ child: actorId, kind: 'N3', session, text: `Private data: ${reason}.` });
  }
  const alerted = typed.length > 0 || calls.some((c) => c.alert);
  return { reply: shown, calls, replyCheck, alerted, agent: agentMode() };
}
