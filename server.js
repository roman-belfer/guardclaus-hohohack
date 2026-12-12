// GuardClaus: one process serves the API and the static UI.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTurn, agentMode, resetHistories } from './agent/loop.js';
import { resetScripted } from './agent/scripted.js';
import { onEvent, resolveApproval } from './guardclaus/index.js';
import { enforceOn } from './guardclaus/gate.js';
import { readAll, verify, tamper, clear } from './guardclaus/audit.js';
import { getState, reset } from './tools/state.js';
import { publicOrder } from './tools/index.js';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT ?? 3000);
const TEST_MODE = process.env.NODE_ENV === 'test' || process.env.GUARDCLAUS_TEST === '1';
const rules = JSON.parse(await readFile(join(ROOT, 'guardclaus/rules.json'), 'utf8')).rules;

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png',
};

const sendJson = (res, status, body) => { res.writeHead(status, { 'content-type': TYPES['.json'], 'cache-control': 'no-store' }); res.end(JSON.stringify(body)); };
async function readBody(req) {
  let raw = ''; for await (const c of req) { raw += c; if (raw.length > 1e6) throw new Error('too large'); }
  return raw ? JSON.parse(raw) : {};
}

async function serveStatic(res, pathname) {
  const clean = pathname === '/' ? '/index.html' : pathname.endsWith('/') ? `${pathname}index.html` : extname(pathname) ? pathname : `${pathname}.html`;
  const file = normalize(join(PUBLIC, clean));
  if (!file.startsWith(PUBLIC)) return sendJson(res, 403, { error: 'forbidden' });
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch { sendJson(res, 404, { error: 'not found' }); }
}

// Live updates for all screens.
const clients = new Set();
onEvent((type, data) => { for (const res of clients) res.write(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`); });

// What any screen may see: people without cards or IBANs; cards masked.
function publicState() {
  const s = getState();
  return {
    users: Object.values(s.users).map(({ id, name, role }) => ({ id, name, role })),
    orders: Object.values(s.orders).map((o) => publicOrder(o, s)),
    ledger: s.ledger, outbox: s.outbox, approvals: s.approvals,
  };
}

const routes = {
  'GET /api/config': () => ({ enforce: enforceOn(), agent: agentMode(), model: agentMode() === 'mistral' ? (process.env.MISTRAL_MODEL || 'mistral-small-latest') : 'scripted', test: TEST_MODE }),
  'GET /api/health': () => ({ ok: true, enforce: enforceOn() }),
  'GET /api/rules': () => ({ rules }),
  'GET /api/state': () => publicState(),
  'GET /api/approvals': () => ({ approvals: getState().approvals.slice().reverse() }),
  'GET /api/audit': () => ({ lines: readAll() }),
  'POST /api/audit/verify': () => verify(),
  'POST /api/audit/tamper': () => ({ tampered: tamper() }),
  'POST /api/chat': async (body) => {
    const { session, actor, message } = body;
    if (!session || !actor || !message) return [400, { error: 'session, actor and message are required' }];
    return runTurn({ session: String(session), actorId: String(actor), message: String(message).slice(0, 2000) });
  },
  'POST /test/reset': () => {
    if (!TEST_MODE) return [403, { error: 'test mode only' }];
    reset(); clear(); resetHistories(); resetScripted();
    return { ok: true };
  },
};

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (pathname === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': hello\n\n'); clients.add(res); req.on('close', () => clients.delete(res));
      return;
    }
    const approval = pathname.match(/^\/api\/approvals\/([\w-]+)$/);
    if (approval && req.method === 'POST') {
      const { reviewer, decision } = await readBody(req);
      const r = resolveApproval(approval[1], String(reviewer ?? ''), decision === 'deny' ? 'deny' : 'approve');
      return sendJson(res, r.error ? 400 : 200, r);
    }
    const handler = routes[`${req.method} ${pathname}`];
    if (handler) {
      const out = await handler(req.method === 'POST' ? await readBody(req) : {});
      return Array.isArray(out) ? sendJson(res, out[0], out[1]) : sendJson(res, 200, out);
    }
    if (req.method === 'GET') return serveStatic(res, pathname);
    sendJson(res, 404, { error: 'not found' });
  } catch (e) {
    console.error(`[${req.method} ${pathname}]`, e.message);
    sendJson(res, 500, { error: e.message.replace(/Bearer\s+\S+/g, 'Bearer [redacted]') });
  }
});

server.listen(PORT, () => {
  console.log(`GuardClaus on http://localhost:${PORT} · safeguard ${enforceOn() ? 'ON' : 'OFF'} · agent ${agentMode()}${TEST_MODE ? ' · test mode' : ''}`);
});

