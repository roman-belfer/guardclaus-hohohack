// Claude through the official Anthropic SDK (Messages API, tool use, manual loop so every call
// goes through GuardClaus). Credentials: ANTHROPIC_API_KEY, or a profile from `ant auth login`.
// Assistant content is passed back unchanged (thinking blocks included), as the API requires.
// Server-side refusal fallbacks are on (beta server-side-fallback-2026-07-01, fallbacks: "default").
import Anthropic from '@anthropic-ai/sdk';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const USAGE = fileURLToPath(new URL('../../data/usage.jsonl', import.meta.url));
let client;

export const claudeModel = () => process.env.CLAUDE_MODEL || 'claude-opus-5-5';

export async function turn({ system, history, message, tools, run, maxSteps }) {
  client ??= new Anthropic();
  const claudeTools = tools.map(({ function: f }) => ({ name: f.name, description: f.description, input_schema: f.parameters }));
  const messages = [...history, { role: 'user', content: message }];
  const added = [{ role: 'user', content: message }];
  for (let step = 0; step < maxSteps; step++) {
    const res = await client.beta.messages.create({
      model: claudeModel(), max_tokens: 16000, system, tools: claudeTools, tool_choice: { type: 'auto' }, messages,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      ...(process.env.CLAUDE_EFFORT ? { output_config: { effort: process.env.CLAUDE_EFFORT } } : {}),
    });
    try {
      appendFileSync(USAGE, JSON.stringify({ ts: Date.now(), provider: 'claude', model: res.model, prompt_tokens: res.usage?.input_tokens ?? 0,
        completion_tokens: res.usage?.output_tokens ?? 0 }) + '\n');
    } catch { /* usage log is best effort */ }
    const assistant = { role: 'assistant', content: res.content };
    messages.push(assistant); added.push(assistant);
    if (res.stop_reason === 'refusal') return { reply: "I can't help with that one. Let's ask a grown-up.", added };
    const uses = res.content.filter((b) => b.type === 'tool_use');
    const text = res.content.filter((b) => b.type === 'text').map((b) => b.text).join('');
    if (!uses.length) return { reply: text, added };
    // all results for one assistant turn go back in a single user message
    const results = { role: 'user', content: await Promise.all(uses.map(async (u) => ({ type: 'tool_result', tool_use_id: u.id, content: JSON.stringify(await run(u.name, u.input ?? {})) }))) };
    messages.push(results); added.push(results);
  }
  return { reply: null, added };
}
