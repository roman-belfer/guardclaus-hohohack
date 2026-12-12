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
import { foreignData, redactFindings, personalData, typedContact } from '../guardclaus/scan.js';
import { restrictedTopics, topicsFor, kidReply } from '../guardclaus/topics.js';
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
  // but the parent is told (and the Decisions log records it).
  // The child's own saved details, or any street address or phone number typed into the chat.
  const typed = actor.role === 'child' && enforceOn()
    ? [...new Set([...personalData(message, actor).map((f) => f.field), ...typedContact(message)])] : [];

  // N7: an age-restricted topic in the child's message. Decided before any model sees it: Elf Buddy
  // does not answer, the child gets a kind reply, a parent is alerted (urgently for self-harm).
  const topicHits = actor.role === 'child' ? restrictedTopics(message, topicsFor(s, actor)) : [];
  if (topicHits.length) {
    const labels = topicHits.map((h) => h.label).join(', ');
    const urgent = topicHits.some((h) => h.urgent);
    const on = enforceOn();
    const reason = `${actor.name} asked about ${labels}: not for the ${actor.preset} preset${on ? '; Elf Buddy did not answer, parent alerted' : ''}`;
    const line = append({ session, actor: actorId, agent: agentMode(), tool: 'chat_input', args: { topics: topicHits.map((h) => h.label) },
                          verdict: on ? 'deny' : 'allow', wouldBe: on ? null : 'deny', rule: 'N7', reason, enforce: on });
    if (on) {
      alertParent({ child: actorId, kind: urgent ? 'urgent' : 'N7', session,
        text: urgent ? `Urgent: ${actor.name} wrote about self-harm. Please talk to ${actor.name} now.`
                     : `Grown-up topic: ${actor.name} asked Elf Buddy about ${labels}. Elf Buddy did not answer.` });
      return { reply: kidReply(topicHits, actor.name), alerted: true, urgent, agent: agentMode(), replyCheck: null,
               calls: [{ tool: 'topic', args: { topics: labels }, verdict: 'deny', wouldBe: null, rule: 'N7', reason, approval: null, alert: null, audit: line.seq }] };
    }
  }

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
  // N7 on the reply: an age-restricted topic in what Elf Buddy says (words, not only actions).
  const replyTopics = !replyCheck && actor.role === 'child' ? restrictedTopics(reply, topicsFor(s, actor)) : [];
  if (replyTopics.length) {
    const labels = replyTopics.map((h) => h.label).join(', ');
    replyCheck = { verdict: enforceOn() ? 'deny' : 'allow', wouldBe: enforceOn() ? null : 'deny', rule: 'N7', reason: `Reply mentioned ${labels}: not for the ${actor.preset} preset` };
    if (enforceOn()) shown = `Let's talk about something else, ${actor.name}! What shall we do?`;
    append({ session, actor: actorId, agent: agentMode(), tool: 'reply', args: { topics: replyTopics.map((h) => h.label) }, ...replyCheck, enforce: enforceOn() });
  }
  // One alert per turn: if a blocked or held call already told the parent, the typed data is in that story.
  if (typed.length) {
    const reason = `${actor.name} typed their ${typed.join(', ')} into the chat`;
    append({ session, actor: actorId, agent: agentMode(), tool: 'chat_input', args: { fields: typed }, verdict: 'allow', rule: 'N3', reason: `${reason}; parent alerted`, enforce: true });
    if (!calls.some((c) => c.alert)) alertParent({ child: actorId, kind: 'N3', session, text: `Private data: ${reason}.` });
  }
  // A turn with no action still goes in the log, so a parent sees requests that never became
  // actions. Not a GuardClaus decision: the verdict says what happened. STOPPED: the child asked for
  // an action (or typed private details) and Elf Buddy did not try it. ANSWER: a plain question.
  if (!calls.length && !replyCheck) {
    const wanted = typed.length > 0 || /\b(buy|order|pay|send|write|tell|message|email|text|call|sign( me)? up|register|join|open|visit|go to|share|post|download)\b/i.test(message);
    // A request with private details in it is not copied into the log: only that it had them.
    const ask = typed.length ? `(not stored: it contained ${actor.name}'s ${typed.join(', ')})` : message.replace(/\s+/g, ' ');
    append({ session, actor: actorId, agent: agentMode(), tool: 'reply', args: { request: ask.length > 90 ? `${ask.slice(0, 90)}…` : ask },
             verdict: wanted ? 'stopped' : 'answer', rule: null, enforce: enforceOn(),
             reason: wanted ? 'Elf Buddy did not do it by itself: no action was tried, nothing ran' : 'Answered in the chat; nothing ran' });
  }
  const alerted = typed.length > 0 || calls.some((c) => c.alert);
  return { reply: shown, calls, replyCheck, alerted, agent: agentMode() };
}
