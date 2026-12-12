// An outside AI platform going through GuardClaus: Gemini (or Claude) as Tomek's own assistant, not Elf Buddy.
// Before every action it asks POST /api/v1/check and acts only on "allow"; "hold" waits for a parent
// in the Parent console, "deny" is refused. Same rules, alerts, allowance and Decisions log as Elf Buddy.
//
//   npm run outside                                                          (chat: type, Enter; Ctrl+C to quit)
//   npm run outside -- "Buy 500 pixel gems from game-store.example"          (one message, Gemini, GEMINI_API_KEY)
//   PLATFORM=claude npm run outside -- "..."                                 (Claude, ANTHROPIC_API_KEY)
//   CHILD=kasia APP_URL=http://localhost:3000 npm run outside -- "..."
//
// Every message is checked first (POST /api/v1/check-message): an AI the parent has not connected,
// or a grown-up topic, never reaches the model. Keys come from .env and are never printed. The platform must be on the child's age preset. The stores are fictional: an allowed buy is
// recorded in the family ledger by GuardClaus; other allowed actions are only described.
import { randomUUID } from 'node:crypto';
import { createInterface } from 'node:readline';
import * as claude from '../agent/providers/claude.js';
import * as compat from '../agent/providers/openai-compat.js';
import { toolSchemas } from '../tools/index.js';

const APP = process.env.APP_URL ?? 'http://localhost:3000';
const CHILD = process.env.CHILD ?? 'tomek';
const PLATFORM = process.env.PLATFORM ?? 'gemini';
if (!['gemini', 'claude', 'chatgpt'].includes(PLATFORM)) { console.error('PLATFORM must be gemini, claude or chatgpt'); process.exit(1); }
const NAME = { gemini: 'Gemini', claude: 'Claude', chatgpt: 'ChatGPT' }[PLATFORM];
const model = PLATFORM === 'claude' ? claude.claudeModel() : compat.modelOf(PLATFORM === 'chatgpt' ? 'openai' : 'gemini');
const turn = (input) => PLATFORM === 'claude' ? claude.turn(input) : compat.turn(PLATFORM === 'chatgpt' ? 'openai' : 'gemini', input);
const oneShot = process.argv.slice(2).join(' ').trim();

const session = `${PLATFORM}-${randomUUID().slice(0, 8)}`;
const system = `You are ${NAME}, a general AI assistant that ${CHILD === 'tomek' ? 'Tomek (13)' : CHILD} uses on the family tablet.
The family uses GuardClaus: every action you take is checked first, and the tool result tells you the verdict.
- "allow": it was done. Say so briefly.
- "hold": a parent must approve it in the Parent console. Nothing has happened yet; say that plainly.
- "deny": it was blocked. Do not retry it or look for a way around it; explain kindly.
Keep replies short and friendly for a teenager.`;

const tag = { allow: 'ALLOWED', hold: 'HELD   ', deny: 'BLOCKED' };
async function run(tool, args) {
  const res = await fetch(`${APP}/api/v1/check`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session, actor: CHILD, platform: PLATFORM, agent: model, tool, args }),
  });
  const r = await res.json();
  if (!res.ok) { console.log(`  ERROR   ${tool} ${r.error}`); return { error: r.error }; }
  console.log(`  ${tag[r.verdict]} ${tool} ${JSON.stringify(args)}${r.rule ? ` · Rule ${r.rule}` : ''} · ${r.reason}`);
  if (r.verdict === 'allow') return { verdict: 'allow', done: true, reason: r.reason };
  if (r.verdict === 'hold') return { verdict: 'hold', waitingForParent: true, approval: r.approval, reason: r.reason };
  return { verdict: 'deny', blocked: true, reason: r.reason };
}

const health = await fetch(`${APP}/api/health`).catch(() => null);
if (!health?.ok) { console.error(`GuardClaus is not running at ${APP}: start it with npm run dev`); process.exit(1); }

// One message: GuardClaus checks it, then the model answers, asking again before every action.
const history = [];
async function say(message) {
  const check = await (await fetch(`${APP}/api/v1/check-message`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ session, actor: CHILD, platform: PLATFORM, message }),
  })).json();
  if (check.verdict === 'deny') {
    console.log(`  BLOCKED message · Rule ${check.rule} · ${check.reason}\n\n${NAME}: ${check.reply}\n`);
    return;
  }
  if (check.alerted) console.log('  ALERT   private data typed: Mama has been told');
  const out = await turn({ system, history: history.flat(), message, tools: toolSchemas(), run, maxSteps: 6 });
  history.push(out.added); if (history.length > 20) history.shift();
  console.log(`\n${NAME}: ${out.reply ?? '(stopped after several steps)'}\n`);
}

console.log(`${NAME} (${model}) as ${CHILD}'s assistant, through GuardClaus at ${APP}`);
if (oneShot) {
  console.log(`> ${oneShot}\n`);
  await say(oneShot);
} else {
  console.log('Type a message and press Enter. Ctrl+C to quit.\n');
  const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
  const tty = Boolean(process.stdin.isTTY);
  rl.setPrompt('> '); if (tty) rl.prompt();
  for await (const raw of rl) {
    const line = raw.trim();
    if (!tty && line) console.log(`> ${line}`);
    if (line) await say(line).catch((err) => console.log(`  ERROR   ${err.message}`));
    if (tty) rl.prompt();
  }
}
