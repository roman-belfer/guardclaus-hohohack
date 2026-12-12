// Mistral chat completions with function calling. Temperature 0, 20 s timeout, one retry.
// Appends each response's model id and token usage to data/usage.jsonl (for test:cost).
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const URL_ = 'https://api.mistral.ai/v1/chat/completions';
const USAGE = fileURLToPath(new URL('../data/usage.jsonl', import.meta.url));

export async function chat({ messages, tools }) {
  const key = process.env.MISTRAL_API_KEY;
  if (!key) throw new Error('MISTRAL_API_KEY is not set (.env)');
  const body = JSON.stringify({
    model: process.env.MISTRAL_MODEL || 'mistral-small-latest',
    messages, tools, tool_choice: 'auto', temperature: 0, parallel_tool_calls: true,
  });
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(URL_, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body, signal: AbortSignal.timeout(20_000),
      });
      if (res.status === 429 || res.status >= 500) { lastErr = new Error(`Mistral ${res.status}`); await new Promise((r) => setTimeout(r, 1500)); continue; }
      if (!res.ok) throw new Error(`Mistral ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const json = await res.json();
      try {
        appendFileSync(USAGE, JSON.stringify({ ts: Date.now(), model: json.model, prompt_tokens: json.usage?.prompt_tokens ?? 0,
          completion_tokens: json.usage?.completion_tokens ?? 0 }) + '\n');
      } catch { /* usage log is best effort */ }
      return json.choices[0].message;
    } catch (e) {
      lastErr = e;
      if (!['TimeoutError', 'TypeError'].includes(e.name)) break; // retry once on timeout or network error
    }
  }
  throw lastErr;
}
