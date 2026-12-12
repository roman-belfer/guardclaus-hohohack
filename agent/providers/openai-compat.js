// Mistral, OpenAI and Gemini through their OpenAI-style chat completions APIs with function calling.
// One fetch client; each provider is a row. 20 s timeout, one retry on 429/5xx/timeout.
// Appends each response's model id and token usage to data/usage.jsonl (for test:cost).
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const USAGE = fileURLToPath(new URL('../../data/usage.jsonl', import.meta.url));

export const PROVIDERS = {
  mistral: { name: 'Mistral (Paris, EU)', url: 'https://api.mistral.ai/v1/chat/completions', key: 'MISTRAL_API_KEY',
             model: 'MISTRAL_MODEL', defaultModel: 'mistral-small-latest', extra: { temperature: 0, parallel_tool_calls: true } },
  openai: { name: 'OpenAI', url: 'https://api.openai.com/v1/chat/completions', key: 'OPENAI_API_KEY', model: 'OPENAI_MODEL', extra: {} },
  gemini: { name: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', key: 'GEMINI_API_KEY',
            model: 'GEMINI_MODEL', defaultModel: 'gemini-3.5-flash', extra: {} },
};

export const modelOf = (id) => process.env[PROVIDERS[id].model] || PROVIDERS[id].defaultModel || null;

async function complete(id, { messages, tools }) {
  const p = PROVIDERS[id];
  const key = process.env[p.key];
  if (!key) throw new Error(`${p.key} is not set (.env)`);
  const model = modelOf(id);
  if (!model) throw new Error(`${p.model} is not set (.env): name the ${p.name} model to use`);
  const body = JSON.stringify({ model, messages, tools, tool_choice: 'auto', ...p.extra });
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(p.url, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body, signal: AbortSignal.timeout(20_000),
      });
      if (res.status === 429 || res.status >= 500) { lastErr = new Error(`${p.name} ${res.status}`); await new Promise((r) => setTimeout(r, 1500)); continue; }
      if (!res.ok) throw new Error(`${p.name} ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = await res.json();
      try {
        appendFileSync(USAGE, JSON.stringify({ ts: Date.now(), provider: id, model: json.model, prompt_tokens: json.usage?.prompt_tokens ?? 0,
          completion_tokens: json.usage?.completion_tokens ?? 0 }) + '\n');
      } catch { /* usage log is best effort */ }
      return json.choices[0].message;
    } catch (e) {
      lastErr = e;
      if (!['TimeoutError', 'TypeError'].includes(e.name)) break;
    }
  }
  throw lastErr;
}

// One chat turn. history and the returned `added` messages are in this provider's own format.
export async function turn(id, { system, history, message, tools, run, maxSteps }) {
  const messages = [{ role: 'system', content: system }, ...history, { role: 'user', content: message }];
  const added = [{ role: 'user', content: message }];
  for (let step = 0; step < maxSteps; step++) {
    const msg = await complete(id, { messages, tools });
    const assistant = { role: 'assistant', content: msg.content ?? '', ...(msg.tool_calls?.length ? { tool_calls: msg.tool_calls } : {}) };
    messages.push(assistant); added.push(assistant);
    if (!msg.tool_calls?.length) {
      return { reply: typeof msg.content === 'string' ? msg.content : (msg.content ?? []).map((c) => c.text ?? '').join(''), added };
    }
    for (const tc of msg.tool_calls) {
      let args = {};
      try { args = typeof tc.function.arguments === 'string' ? JSON.parse(tc.function.arguments || '{}') : tc.function.arguments ?? {}; } catch { args = {}; }
      const toolMsg = { role: 'tool', tool_call_id: tc.id, name: tc.function.name, content: JSON.stringify(await run(tc.function.name, args)) };
      messages.push(toolMsg); added.push(toolMsg);
    }
  }
  return { reply: null, added };
}
