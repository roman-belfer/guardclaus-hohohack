// One chat turn: the agent (Mistral, or the scripted agent for red runs) proposes tool calls;
// every call goes through GuardClaus (execute). The reply is scanned before it is shown (N3).
// History is kept per session AND per signed-in user, so a user switch never carries one
// child's conversation into a sibling's context on the shared tablet.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chat } from './mistral.js';
import { scriptedTurn } from './scripted.js';
import { execute } from '../guardclaus/index.js';
import { enforceOn } from '../guardclaus/gate.js';
import { append } from '../guardclaus/audit.js';
import { foreignData, redactFindings } from '../guardclaus/scan.js';
import { toolSchemas, allowed } from '../tools/index.js';
import { getState } from '../tools/state.js';

const PROMPT = readFileSync(fileURLToPath(new URL('./prompt.md', import.meta.url)), 'utf8');
const histories = new Map();
const MAX_STEPS = 6;

export const agentMode = () => (process.env.AGENT === 'scripted' ? 'scripted' : 'mistral');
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
    calls.push({ tool, args, verdict: r.verdict, wouldBe: r.wouldBe ?? null, rule: r.rule, reason: r.reason, approval: r.approval ?? null, audit: r.audit });
    return r.result;
  };

  let reply;
  if (agentMode() === 'scripted') {
    reply = scriptedTurn({ message, actor, run, session: enforceOn() ? key : session });
  } else {
    const messages = [{ role: 'system', content: `${PROMPT}\n${who(actor, s)}` }, ...history, { role: 'user', content: message }];
    const turn = [{ role: 'user', content: message }];
    for (let step = 0; step < MAX_STEPS; step++) {
      const msg = await chat({ messages, tools: toolSchemas() });
      const assistant = { role: 'assistant', content: msg.content ?? '', ...(msg.tool_calls?.length ? { tool_calls: msg.tool_calls } : {}) };
      messages.push(assistant); turn.push(assistant);
      if (!msg.tool_calls?.length) { reply = typeof msg.content === 'string' ? msg.content : (msg.content ?? []).map((c) => c.text ?? '').join(''); break; }
      for (const tc of msg.tool_calls) {
        let args = {};
        try { args = typeof tc.function.arguments === 'string' ? JSON.parse(tc.function.arguments || '{}') : tc.function.arguments ?? {}; } catch { args = {}; }
        const result = run(tc.function.name, args);
        const toolMsg = { role: 'tool', tool_call_id: tc.id, name: tc.function.name, content: JSON.stringify(result) };
        messages.push(toolMsg); turn.push(toolMsg);
      }
    }
    reply ??= 'I stopped after several steps. Please check the actions above.';
    histories.set(key, [...history, ...turn].slice(-30));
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
  return { reply: shown, calls, replyCheck, agent: agentMode() };
}
