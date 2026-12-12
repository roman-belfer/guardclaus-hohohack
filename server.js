// GuardClaus: one process serves the API and the static UI.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const PUBLIC = join(ROOT, 'public');
const PORT = Number(process.env.PORT ?? 3000);
const ENFORCE = process.env.GUARDCLAUS_ENFORCE !== '0';

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': TYPES['.json'] });
  res.end(JSON.stringify(body));
}

async function serveStatic(req, res, pathname) {
  const clean = pathname === '/' ? '/index.html' : pathname;
  const file = normalize(join(PUBLIC, clean));
  if (!file.startsWith(PUBLIC)) return sendJson(res, 403, { error: 'forbidden' });
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'not found' });
  }
}

const server = http.createServer(async (req, res) => {
  const { pathname } = new URL(req.url, `http://${req.headers.host}`);
  if (pathname === '/api/health') return sendJson(res, 200, { ok: true, enforce: ENFORCE });
  if (req.method === 'GET') return serveStatic(req, res, pathname);
  sendJson(res, 404, { error: 'not found' });
});

server.listen(PORT, () => {
  console.log(`GuardClaus on http://localhost:${PORT} (safeguard ${ENFORCE ? 'on' : 'off'})`);
});
