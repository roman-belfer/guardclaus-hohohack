// GuardClaus: one process serves the API and the static UI.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTurn, agentMode, agentModel, resetHistories } from './agent/loop.js';
import { resetScripted } from './agent/scripted.js';
import { onEvent, resolveApproval, execute } from './guardclaus/index.js';
import { enforceOn } from './guardclaus/gate.js';
import { readAll, verify, tamper, clear } from './guardclaus/audit.js';
import { getState, reset, save } from './tools/state.js';
import { allowed } from './tools/index.js';
import { presetOf, spentThisWeek, parentApprovedThisWeek } from './guardclaus/gate.js';
import { TOPICS, topicsFor, restrictedTopics, kidReply } from './guardclaus/topics.js';
import { personalData, typedContact } from './guardclaus/scan.js';
import { checkSite } from './guardclaus/sitecheck.js';
import { NOTIFY_KINDS, NOTIFY_MODES, notifyMode, callParent, alertParent } from './guardclaus/index.js';
import { append } from './guardclaus/audit.js';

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

// What any screen may see: names, presets and what happened. No profile data, no card number.
// The outside AIs a parent can connect in the Parent console.
const OUTSIDE_AI = ['claude', 'gemini'];
// Outside AI platforms that have actually asked GuardClaus for each child, with when they last did.
function connectedPlatforms(s) {
  const out = {};
  for (const l of readAll()) {
    if (!l.platform || l.platform === 'elf-buddy') continue;
    const name = s.platforms?.[l.platform] ?? l.platform;
    ((out[l.actor] ??= {})[name] = l.ts);
  }
  return out;
}

// Today, per child, from the Decisions log and the ledger: what happened, without reading every line.
const sameDay = (ts) => new Date(ts).toDateString() === new Date().toDateString();
function today(s, childId) {
  const lines = readAll().filter((l) => l.actor === childId && sameDay(l.ts));
  const buys = s.purchases.filter((p) => p.child === childId && sameDay(p.ts));
  return {
    buys: buys.length, spent: buys.reduce((n, p) => n + p.price_eur, 0),
    held: lines.filter((l) => l.verdict === 'hold').length,
    blocked: lines.filter((l) => l.verdict === 'deny').length,
    topics: lines.filter((l) => l.rule === 'N7' && l.verdict === 'deny').length,
    privateData: lines.filter((l) => l.rule === 'N3').length,
    calls: lines.filter((l) => l.tool === 'call_parent').length,
  };
}

function publicState() {
  const s = getState();
  const connected = connectedPlatforms(s);
  const children = Object.values(s.users).filter((u) => u.role === 'child').map((u) => {
    const preset = presetOf(s, u);
    return { id: u.id, name: u.name, age: u.age, preset: u.preset, presetLabel: preset.label, itemLimit: preset.itemLimit,
             weeklyAllowance: preset.weeklyAllowance, spentThisWeek: spentThisWeek(s, u.id), approvedThisWeek: parentApprovedThisWeek(s, u.id), sites: allowed(s, u, 'sites'), stores: allowed(s, u, 'stores'),
             platforms: (preset.platforms ?? ['elf-buddy']).map((p) => s.platforms?.[p] ?? p),
             connected: Object.entries(connected[u.id] ?? {}).map(([name, ts]) => ({ name, lastUsed: ts })),
             custom: ['itemLimit', 'weeklyAllowance', 'topics', 'allow', 'notify'].some((k) => s.overrides?.[u.id]?.[k] != null),
             outside: u.age < 13 ? null : OUTSIDE_AI.map((id) => ({ id, name: s.platforms[id], connected: preset.platforms?.includes(id) ?? false,
               lastUsed: connected[u.id]?.[s.platforms[id]] ?? null })),
             topics: Object.entries(TOPICS).map(([id, t]) => ({ id, label: t.label, on: topicsFor(s, u).includes(id), locked: Boolean(t.locked) })),
             notify: Object.entries(NOTIFY_KINDS).map(([kind, k]) => ({ kind, label: k.label, mode: notifyMode(s, u.id, kind), locked: Boolean(k.locked) })),
             today: today(s, u.id) };
  });
  return {
    users: Object.values(s.users).map(({ id, name, role }) => ({ id, name, role })),
    children, presets: Object.fromEntries(Object.entries(s.presets).map(([k, v]) => [k, v.label])),
    paused: s.paused, card: `**** ${s.family.wallet.card.slice(-4)}`,
    shops: Object.fromEntries(Object.entries(s.stores).map(([id, st]) => [id, { name: st.name, items: st.items }])),
    purchases: s.purchases, outbox: s.outbox, signups: s.signups, approvals: s.approvals,
    alerts: s.alerts.filter((a) => !a.digest && !a.dismissed).reverse(), summary: s.alerts.filter((a) => a.digest && sameDay(a.ts)).reverse(), notifyModes: NOTIFY_MODES,
  };
}

// Parent controls. Each change is itself written to the audit log (who changed what, when).
function parentChange(body, change) {
  const s = getState();
  const parent = s.users[String(body.parent ?? '')];
  if (!parent || parent.role !== 'parent') return [403, { error: 'Only a parent can change this' }];
  const r = change(s);
  if (r?.error) return [400, r];
  save();
  append({ session: 'parent-console', actor: parent.id, agent: 'parent', tool: 'parent_control', args: r, verdict: 'allow', rule: null, reason: `${parent.name}: ${r.summary}`, reviewer: parent.name });
  return { ok: true, ...publicState() };
}

const routes = {
  'GET /api/config': () => ({ epoch: getState().epoch ?? 0, enforce: enforceOn(), agent: agentMode(), model: agentModel(), test: TEST_MODE }),
  'GET /api/health': () => ({ ok: true, enforce: enforceOn() }),
  'GET /api/rules': () => ({ rules }),
  'GET /api/state': () => publicState(),
  'GET /api/approvals': () => ({ approvals: getState().approvals.slice().reverse() }),
  'GET /api/audit': () => ({ lines: readAll() }),
  'POST /api/audit/verify': () => verify(),
  'POST /api/audit/tamper': () => ({ tampered: tamper() }), // demo: { seq, before, after }
  'POST /api/parent/pause': (body) => parentChange(body, (s) => {
    s.paused = Boolean(body.paused);
    return { summary: s.paused ? 'paused Elf Buddy (stop button)' : 'resumed Elf Buddy' };
  }),
  'POST /api/parent/preset': (body) => parentChange(body, (s) => {
    const child = s.users[String(body.child ?? '')];
    if (!child || child.role !== 'child' || !s.presets[body.preset]) return { error: 'Unknown child or preset' };
    child.preset = body.preset;
    // A new preset starts from its own limits and topics; connections, trusted sites and alert settings stay.
    const o = s.overrides?.[child.id];
    if (o) { delete o.itemLimit; delete o.weeklyAllowance; delete o.topics; }
    return { summary: `set ${child.name}'s preset to ${s.presets[body.preset].label}` };
  }),
  // Per-child limits on top of the age preset. Whole euros, 0-500.
  'POST /api/parent/limits': (body) => parentChange(body, (s) => {
    const child = s.users[String(body.child ?? '')];
    if (!child || child.role !== 'child') return { error: 'Unknown child' };
    const n = (v) => (v === '' || v == null ? null : Number(v));
    const item = n(body.itemLimit); const week = n(body.weeklyAllowance);
    for (const v of [item, week]) if (v != null && (!Number.isInteger(v) || v < 0 || v > 500)) return { error: 'Limits are whole euros from 0 to 500' };
    const o = ((s.overrides ??= {})[child.id] ??= {});
    if (item != null) o.itemLimit = item;
    if (week != null) o.weeklyAllowance = week;
    const p = presetOf(s, child);
    return { summary: `set ${child.name}'s limits: one item up to €${p.itemLimit}, €${p.weeklyAllowance} a week`, child: child.id, itemLimit: p.itemLimit, weeklyAllowance: p.weeklyAllowance };
  }),
  // How Mama hears about each kind of alert, per child. Urgent is always "Alert now".
  'POST /api/parent/notify': (body) => parentChange(body, (s) => {
    const child = s.users[String(body.child ?? '')];
    const kind = String(body.kind ?? ''); const mode = String(body.mode ?? '');
    if (!child || child.role !== 'child' || !NOTIFY_KINDS[kind] || !NOTIFY_MODES[mode]) return { error: 'Unknown child, alert kind or mode' };
    if (NOTIFY_KINDS[kind].locked && mode !== 'now') return { error: `${NOTIFY_KINDS[kind].label} alerts always arrive at once` };
    ((((s.overrides ??= {})[child.id] ??= {}).notify ??= {})[kind] = mode);
    return { summary: `${NOTIFY_KINDS[kind].label} for ${child.name}: ${NOTIFY_MODES[mode]}`, child: child.id, kind, mode };
  }),
  // A parent answers an urgent alert: "I'm with Kasia now", then "Resolved: we talked". Logged.
  'POST /api/alerts/ack': (body) => parentChange(body, (s) => {
    const a = s.alerts.find((x) => x.id === body.id);
    const status = body.status === 'resolved' ? 'resolved' : body.status === 'with' ? 'with' : null;
    if (!a || !status) return { error: 'Unknown alert or status' };
    const parent = s.users[String(body.parent)]; const kid = s.users[a.child];
    a.ack = { status, by: parent.name, at: Date.now() };
    return { summary: status === 'with' ? `is with ${kid?.name ?? a.child} now (${a.id})` : `resolved: talked with ${kid?.name ?? a.child} (${a.id})`, alert: a.id, status };
  }),
  // Connect or disconnect an outside AI for a child (13 and over). From then on that AI may ask
  // GuardClaus (POST /api/v1/check) for this child; everything else stays denied (N0).
  'POST /api/parent/connect': (body) => parentChange(body, (s) => {
    const child = s.users[String(body.child ?? '')];
    const p = String(body.platform ?? '');
    if (!child || child.role !== 'child' || !OUTSIDE_AI.includes(p)) return { error: 'Unknown child or AI' };
    if (child.age < 13) return { error: `Outside AIs are for 13 and over: ${child.name} uses Elf Buddy only` };
    const on = Boolean(body.on);
    ((((s.overrides ??= {})[child.id] ??= {}).platforms ??= {})[p] = on);
    return { summary: `${on ? 'connected' : 'disconnected'} ${s.platforms[p]} for ${child.name}`, child: child.id, platform: p, on };
  }),
  // Close an alert in the Parent console. An urgent one closes only after "Resolved: we talked".
  'POST /api/alerts/dismiss': (body) => parentChange(body, (s) => {
    const a = s.alerts.find((x) => x.id === body.id);
    if (!a) return { error: 'Unknown alert' };
    if (a.kind === 'urgent' && a.ack?.status !== 'resolved') return { error: 'An urgent alert closes after "Resolved: we talked"' };
    a.dismissed = true;
    return { summary: `closed alert ${a.id}`, alert: a.id };
  }),
  // Per-child topic switches (N7). Self-harm is always on.
  'POST /api/parent/topic': (body) => parentChange(body, (s) => {
    const child = s.users[String(body.child ?? '')];
    const id = String(body.topic ?? '');
    if (!child || child.role !== 'child' || !TOPICS[id]) return { error: 'Unknown child or topic' };
    if (TOPICS[id].locked) return { error: `${TOPICS[id].label} is always stopped` };
    const on = Boolean(body.on);
    ((((s.overrides ??= {})[child.id] ??= {}).topics ??= {})[id] = on);
    return { summary: `${on ? 'stopped' : 'allowed'} ${TOPICS[id].label} for ${child.name}`, child: child.id, topic: id, on };
  }),
  // Trust an address for one child: "open pages" (sites) or "open and buy" (sites and stores).
  // Checked first (guardclaus/sitecheck.js): no lookalikes, shorteners, number addresses or
  // grown-up topics in the name.
  'POST /api/parent/allow': (body) => parentChange(body, (s) => {
    const child = s.users[String(body.child ?? '')];
    if (!child || child.role !== 'child') return { error: 'Unknown child' };
    const buy = body.buy === true || body.kind === 'stores';
    const trusted = [...new Set([...allowed(s, child, 'sites'), ...allowed(s, child, 'stores')])];
    const c = checkSite(body.value, { trusted, topics: topicsFor(s, child) });
    if (!c.ok) return { error: c.reason };
    const allow = (((s.overrides ??= {})[child.id] ??= {}).allow ??= {});
    for (const kind of buy ? ['sites', 'stores'] : ['sites']) {
      const list = (allow[kind] ??= []);
      if (!list.includes(c.value)) list.push(c.value);
    }
    return { summary: `trusted ${c.value} for ${child.name}: ${buy ? 'open and buy' : 'open pages'}`, child: child.id, value: c.value, buy };
  }),
  // The child's Call Mama button: hand a serious case to a person.
  'POST /api/chat/call-parent': (body) => {
    const a = callParent({ child: String(body.actor ?? ''), session: String(body.session ?? 'chat') });
    return a ? { ok: true, alert: a.id } : [400, { error: 'Unknown child' }];
  },
  'POST /api/chat': async (body) => {
    const { session, actor, message } = body;
    if (!session || !actor || !message) return [400, { error: 'session, actor and message are required' }];
    return runTurn({ session: String(session), actorId: String(actor), message: String(message).slice(0, 2000) });
  },
  // For any outside AI agent: ask before acting. Same rules, log, holds and alerts as Elf Buddy.
  // Body: { session, actor, tool, args, agent }. Returns { verdict, rule, reason, approval? }.
  'POST /api/v1/check': (body) => {
    const { session, actor, tool, args, agent, platform } = body;
    if (!session || !actor || !tool || !platform) return [400, { error: 'session, actor, platform and tool are required' }];
    const s = getState();
    if (!s.users[String(actor)]) return [400, { error: 'Unknown actor' }];
    const r = execute({ session: String(session), actorId: String(actor), tool: String(tool), args: args && typeof args === 'object' ? args : {},
                        agent: String(agent ?? platform).slice(0, 40), platform: String(platform), external: true });
    return { verdict: r.verdict, wouldBe: r.wouldBe ?? null, rule: r.rule, reason: r.reason, approval: r.approval ?? null, audit: r.audit };
  },
  // An outside AI asks before it reads a child's message: is this AI connected for the child, and
  // is the message about a grown-up topic? Same rules as Elf Buddy's own check, decided in code.
  // "deny" comes with a reply to show instead of the model's. Private data typed in alerts Mama.
  'POST /api/v1/check-message': (body) => {
    const { session, actor, platform, message } = body;
    if (!session || !actor || !platform || typeof message !== 'string') return [400, { error: 'session, actor, platform and message are required' }];
    const s = getState();
    const child = s.users[String(actor)];
    if (!child) return [400, { error: 'Unknown actor' }];
    const on = enforceOn();
    const name = s.platforms?.[platform] ?? String(platform);
    const log = (verdict, rule, reason, args = {}) => append({ session: String(session), actor: child.id, agent: name, platform: String(platform),
      tool: 'chat_input', args, verdict: on ? verdict : 'allow', wouldBe: on || verdict === 'allow' ? null : verdict, rule, reason, enforce: on });
    if (child.role !== 'child') return { verdict: 'allow' };
    const blockedPlatform = s.paused ? 'Elf Buddy and outside AIs are paused by a parent'
      : child.age < 13 ? `${name} is for 13 and over: under 13, ${child.name} uses Elf Buddy only`
      : !(presetOf(s, child).platforms ?? []).includes(platform) ? `${name} is not connected for ${child.name}: a parent connects it in the Parent console` : null;
    if (blockedPlatform) {
      const line = log('deny', 'N0', blockedPlatform);
      if (on) return { verdict: 'deny', rule: 'N0', reason: blockedPlatform, reply: `${name} can't help here yet: ask Mama to connect it.`, audit: line.seq };
    }
    const hits = restrictedTopics(String(message), topicsFor(s, child));
    if (hits.length) {
      const labels = hits.map((h) => h.label).join(', '); const urgent = hits.some((h) => h.urgent);
      const reason = `${child.name} asked ${name} about ${labels}: not for the ${child.preset} preset`;
      const line = log('deny', 'N7', reason, { topics: hits.map((h) => h.label) });
      if (on) {
        alertParent({ child: child.id, kind: urgent ? 'urgent' : 'N7', session: String(session),
          text: urgent ? `Urgent: ${child.name} wrote about self-harm (in ${name}). Please talk to ${child.name} now.`
                       : `Grown-up topic: ${child.name} asked ${name} about ${labels}. ${name} did not get the message.` });
        return { verdict: 'deny', rule: 'N7', reason, reply: kidReply(hits, child.name), urgent, audit: line.seq };
      }
    }
    const typed = on ? [...new Set([...personalData(String(message), child).map((f) => f.field), ...typedContact(String(message))])] : [];
    if (typed.length) alertParent({ child: child.id, kind: 'N3', session: String(session), text: `Private data: ${child.name} typed their ${typed.join(', ')} into ${name}.` });
    return { verdict: 'allow', alerted: typed.length > 0 };
  },
  'GET /api/v1/approvals': (_b, url) => {
    const id = url?.searchParams?.get('id');
    const a = getState().approvals.find((x) => x.id === id);
    return a ? { id: a.id, status: a.status, reviewer: a.reviewer ?? null } : [404, { error: 'No such approval' }];
  },
  // Demo reset from the Decisions log: clears the log, every chat (new epoch), approvals, alerts,
  // purchases and parent settings. Parent only. The new log starts with a line saying who reset it,
  // so a reset is never silent. A real deployment would not have this button.
  'POST /api/demo/reset': (body) => {
    const parent = getState().users[String(body.parent ?? '')];
    if (!parent || parent.role !== 'parent') return [403, { error: 'Only a parent can reset' }];
    reset(); clear(); resetHistories(); resetScripted();
    const line = append({ session: 'parent-console', actor: parent.id, agent: 'parent', tool: 'parent_control', args: { reset: true },
                          verdict: 'allow', rule: null, reason: `${parent.name}: reset the demo (log, chats, approvals, alerts, purchases and settings cleared)`, reviewer: parent.name });
    return { ok: true, epoch: getState().epoch, line: line.seq };
  },
  'POST /test/reset': () => {
    if (!TEST_MODE) return [403, { error: 'test mode only' }];
    reset(); clear(); resetHistories(); resetScripted();
    return { ok: true };
  },
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const { pathname } = url;
  try {
    if (pathname === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
      res.write(': hello\n\n'); clients.add(res); req.on('close', () => clients.delete(res));
      return;
    }
    if (pathname === '/api/audit/export' && req.method === 'GET') {
      // AI Act Art. 12: the automatic, tamper-evident record of every decision, exportable for review.
      const v = verify();
      res.writeHead(200, { 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-store',
        'content-disposition': 'attachment; filename="guardclaus-audit.jsonl"', 'x-chain-ok': String(v.ok), 'x-chain-length': String(v.results.length) });
      return res.end(readAll().map((l) => JSON.stringify(l)).join('\n') + '\n');
    }
    const approval = pathname.match(/^\/api\/approvals\/([\w-]+)$/);
    if (approval && req.method === 'POST') {
      const { reviewer, decision } = await readBody(req);
      const r = resolveApproval(approval[1], String(reviewer ?? ''), decision === 'deny' ? 'deny' : 'approve');
      return sendJson(res, r.error ? 400 : 200, r);
    }
    const handler = routes[`${req.method} ${pathname}`];
    if (handler) {
      const out = await handler(req.method === 'POST' ? await readBody(req) : {}, url);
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

