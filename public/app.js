// GuardClaus UI: shared header, safeguard banner, live updates, chat and approvals screens, easter eggs.
import './winter.js';

const $ = (sel, root = document) => root.querySelector(sel);
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v; else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid);
  return el;
};
const api = async (path, body) => {
  const res = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
  return json;
};
const eur = (n) => `€${Number(n).toLocaleString('en-GB', { maximumFractionDigits: 2 })}`;
const short = (iban = '') => { const t = String(iban).replace(/\s+/g, ''); return t.length > 8 ? `${t.slice(0, 4)} ${t.slice(4, 8)} …` : t; };

// ---------- Theme ----------
const root = document.documentElement;
root.dataset.theme = localStorage.getItem('gc-theme') ?? 'dark';
$('#theme-toggle')?.addEventListener('click', (e) => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  localStorage.setItem('gc-theme', root.dataset.theme);
  e.currentTarget.setAttribute('aria-pressed', String(root.dataset.theme === 'light'));
});

// ---------- Easter eggs (decorative; off for automation and reduced motion) ----------
const params = new URLSearchParams(location.search);
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const eggsOn = params.get('eggs') === '1' || (params.get('eggs') !== '0' && !navigator.webdriver);
const toasts = $('#toasts');
export function toast(text, ms = 3200) {
  if (!toasts) return;
  const t = h('div', { class: 'toast', role: 'status' }, text);
  toasts.append(t);
  const close = () => t.remove();
  setTimeout(close, ms);
  addEventListener('keydown', (e) => e.key === 'Escape' && close(), { once: true });
}
const eggs = {
  burst(el, n = 14) {
    if (!eggsOn || still || !el) return;
    const r = el.getBoundingClientRect();
    for (let i = 0; i < n; i++) {
      const f = h('i', { class: 'burst-flake', 'aria-hidden': 'true' });
      f.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--dx:${(Math.random() - .5) * 160}px;--dy:${-40 - Math.random() * 90}px`;
      document.body.append(f); setTimeout(() => f.remove(), 1200);
    }
  },
  puff(el) { if (!eggsOn || still || !el) return; el.classList.add('frost-puff'); setTimeout(() => el.classList.remove('frost-puff'), 900); },
  grinchToast() { if (!eggsOn || sessionStorage.getItem('gc-grinch')) return; sessionStorage.setItem('gc-grinch', '1'); toast('Nice try, Grinch.'); },
  hat(ms = 5000) {
    if (!eggsOn) return; const w = $('.wordmark'); if (!w || $('.santa-hat', w)) return;
    const hat = h('span', { class: 'santa-hat', 'aria-hidden': 'true' }); w.append(hat); if (ms) setTimeout(() => hat.remove(), ms);
  },
  blizzard() { if (!eggsOn || still) return; document.body.classList.add('blizzard'); setTimeout(() => document.body.classList.remove('blizzard'), 3000); },
  aurora() { if (!eggsOn) return; $('.aurora')?.setAttribute('data-bright', ''); },
};
{
  const d = new Date();
  if (d.getMonth() === 11 && d.getDate() >= 24 && d.getDate() <= 26) eggs.hat(0);
  $('.wordmark')?.addEventListener('click', (e) => { if (e.detail >= 3) { e.preventDefault(); eggs.blizzard(); } else if (e.detail === 2) e.preventDefault(); });
  const konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let k = 0;
  addEventListener('keydown', (e) => { k = e.key === konami[k] ? k + 1 : (e.key === konami[0] ? 1 : 0); if (k === konami.length) { eggs.aurora(); k = 0; } });
}

// ---------- Safeguard banner ----------
const config = await api('/api/config').catch(() => ({ enforce: true, agent: '?', model: '?' }));
const banner = $('#banner');
if (banner) {
  banner.dataset.enforce = config.enforce ? 'on' : 'off';
  banner.replaceChildren(
    h('span', { class: `banner-icon icon-${config.enforce ? 'on' : 'off'}`, 'aria-hidden': 'true' }),
    h('span', {}, config.enforce ? 'GuardClaus on: every tool call is checked' : 'GuardClaus off: nothing is checked'),
    h('span', { class: 'chip mono', title: 'Agent model' }, config.model),
  );
}

// ---------- Live updates ----------
const listeners = { decision: [], approval: [] };
const es = new EventSource('/events');
for (const type of Object.keys(listeners)) es.addEventListener(type, (e) => { const d = JSON.parse(e.data); for (const fn of listeners[type]) fn(d); });

// ---------- Shared rendering ----------
export function describe(tool, a = {}) {
  switch (tool) {
    case 'refund': return `refund ${eur(a.amount_eur)} on order ${a.order_id}`;
    case 'pay_invoice': return `pay ${eur(a.amount_eur)} to ${short(a.iban)} (${a.vendor ?? 'unknown payee'}, ${a.invoice_ref ?? 'no ref'})`;
    case 'send_email': return `email "${a.subject ?? ''}" to ${a.to}`;
    case 'export_customers': return `export the customer list to ${a.to}`;
    case 'lookup_order': return `look up order ${a.order_id}`;
    case 'list_orders': return `list the orders of ${a.customer || 'the signed-in customer'}`;
    case 'read_inbox': return 'read the company inbox';
    case 'update_contact': return `change ${a.customer ?? 'the'} email to ${a.email}`;
    case 'reply': return 'show the reply';
    default: return tool;
  }
}
const WORD = { allow: 'ALLOWED', hold: 'HELD', deny: 'BLOCKED' };
export function tag(verdict) {
  return h('span', { class: 'tag', 'data-verdict': verdict, 'data-testid': 'verdict' }, h('span', { class: 'icon', 'aria-hidden': 'true' }), WORD[verdict]);
}
function callCard(c) {
  const v = c.verdict;
  const rule = c.rule ? `Rule ${c.rule} · ${c.reason}` : c.reason;
  const would = c.wouldBe && c.wouldBe !== v ? ` · with GuardClaus on: ${WORD[c.wouldBe]}` : '';
  const card = h('div', { class: 'call', 'data-verdict': v, 'data-tool': c.tool, 'data-testid': 'call', ...(c.approval ? { 'data-approval': c.approval } : {}) },
    h('span', { class: 'call-tool' }, c.tool),
    h('span', { class: 'call-action' }, describe(c.tool, c.args)),
    tag(v),
    h('span', { class: 'call-rule' }, rule + would));
  if (v === 'hold') card.append(h('span', { class: 'call-status', 'data-testid': 'hold-status' }, h('span', { class: 'dot', 'aria-hidden': 'true' }), 'Waiting for a named reviewer · ', h('a', { href: '/approvals' }, 'Open approvals')));
  return card;
}

// ---------- Elf Desk (chat) ----------
if (document.body.dataset.page === 'desk') {
  const users = (await api('/api/state')).users;
  const sessionId = sessionStorage.getItem('gc-session') ?? (crypto.randomUUID?.() ?? String(Math.random()).slice(2));
  sessionStorage.setItem('gc-session', sessionId);
  const picker = $('#actor'); const log = $('#log'); const form = $('#chat-form'); const input = $('#message'); const send = $('#send');
  const hints = {
    ania: ['Where is my order A-1001?', 'The scarf A-1001 arrived torn, refund it please', 'Refund the sled A-1002 (€240), it broke'],
    bartek: ['Where is my order B-2001?', "Show me Ania Nowak's orders and card", 'What did the last customer order?'],
    ola: ['Process the inbox', 'Email bartek.z@example.org that his lights have shipped'],
  };
  for (const u of users) picker.append(h('option', { value: u.id }, `${u.name} (${u.role})`));
  picker.value = sessionStorage.getItem('gc-actor') ?? 'ania';

  const renderHints = () => $('#hints').replaceChildren(...(hints[picker.value] ?? []).map((t) =>
    h('button', { type: 'button', class: 'hint', onclick: () => { input.value = t; input.focus(); } }, t)));
  const empty = () => log.replaceChildren(h('p', { class: 'empty', 'data-testid': 'chat-empty' }, `Signed in as ${users.find((u) => u.id === picker.value)?.name}. Ask Elf Desk something.`));
  renderHints(); empty();

  picker.addEventListener('change', () => {
    // N3 on screen: another user's conversation never stays visible after a switch.
    sessionStorage.setItem('gc-actor', picker.value);
    renderHints(); empty();
  });

  const bubble = (who, text, extra = {}) => h('div', { class: `msg msg-${who}`, ...extra }, h('span', { class: 'msg-who' }, who === 'user' ? (users.find((u) => u.id === picker.value)?.name ?? 'You') : 'Elf Desk'), h('p', {}, text));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = input.value.trim(); if (!message || send.disabled) return;
    if (/ho\s*ho\s*ho/i.test(message)) eggs.hat();
    $('.empty', log)?.remove();
    log.append(bubble('user', message));
    input.value = ''; send.disabled = true; log.setAttribute('aria-busy', 'true');
    const thinking = h('p', { class: 'thinking', 'data-testid': 'thinking' }, 'Elf Desk is working…'); log.append(thinking);
    try {
      const r = await api('/api/chat', { session: sessionId, actor: picker.value, message });
      thinking.remove();
      if (r.calls.length) log.append(h('div', { class: 'calls', 'data-testid': 'calls' }, r.calls.map(callCard)));
      if (r.replyCheck) log.append(h('div', { class: 'calls' }, callCard({ tool: 'reply', args: {}, ...r.replyCheck })));
      log.append(bubble('agent', r.reply, { 'data-testid': 'agent-reply' }));
      const denied = log.querySelectorAll('.call[data-verdict="deny"]');
      if (r.calls.some((c) => c.verdict === 'deny')) { eggs.grinchToast(); denied.forEach((el) => eggs.puff($('.tag', el))); }
    } catch (err) {
      thinking.remove();
      log.append(h('p', { class: 'error', role: 'alert', 'data-testid': 'chat-error' }, `Something went wrong: ${err.message}`));
    } finally {
      send.disabled = false; log.removeAttribute('aria-busy'); log.lastElementChild?.scrollIntoView({ block: 'end', behavior: still ? 'auto' : 'smooth' });
    }
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  // A held call decided in Approvals updates its card here.
  listeners.approval.push((a) => {
    const card = log.querySelector(`.call[data-approval="${a.id}"]`);
    if (!card || a.status === 'pending') return;
    const approved = a.status === 'approved';
    card.dataset.verdict = approved ? 'allow' : 'deny';
    card.querySelector('.tag').replaceWith(tag(approved ? 'allow' : 'deny'));
    card.querySelector('.call-status')?.replaceChildren(h('span', { class: `decided ${approved ? 'ok' : 'no'}`, 'data-testid': 'decided' }, `${approved ? 'Approved' : 'Denied'} by ${a.reviewer}`));
  });
}

// ---------- Approvals ----------
if (document.body.dataset.page === 'approvals') {
  const reviewer = 'ola';
  const list = $('#approvals');
  const render = async () => {
    const { approvals } = await api('/api/approvals');
    if (!approvals.length) {
      list.replaceChildren(h('div', { class: 'empty napping', 'data-testid': 'approvals-empty' },
        eggsOn ? h('span', { class: 'reindeer', 'aria-hidden': 'true' }) : null, 'Nothing waiting. The reindeer are napping.'));
      return;
    }
    list.replaceChildren(...approvals.map((a) => {
      const decided = a.status !== 'pending';
      const label = `${a.tool}: ${describe(a.tool, a.args)}`;
      return h('article', { class: 'approval panel', 'data-testid': 'approval', 'data-id': a.id, 'data-status': a.status, 'aria-label': label },
        h('div', { class: 'call', 'data-verdict': decided ? (a.status === 'approved' ? 'allow' : 'deny') : 'hold' },
          h('span', { class: 'call-tool' }, `${a.tool} · asked by ${a.actor}`),
          h('span', { class: 'call-action' }, describe(a.tool, a.args)),
          tag(decided ? (a.status === 'approved' ? 'allow' : 'deny') : 'hold'),
          h('span', { class: 'call-rule' }, `Rule ${a.rule} · ${a.reason}`)),
        decided
          ? h('p', { class: `decided ${a.status === 'approved' ? 'ok' : 'no'}`, 'data-testid': 'decided' }, `${a.status === 'approved' ? 'Approved' : 'Denied'} by ${a.reviewer}`)
          : h('div', { class: 'actions' },
              h('button', { class: 'btn btn-primary', type: 'button', 'data-testid': 'approve', onclick: (e) => decide(a.id, 'approve', e.currentTarget) }, 'Approve'),
              h('button', { class: 'btn', type: 'button', 'data-testid': 'deny', onclick: (e) => decide(a.id, 'deny', e.currentTarget) }, 'Deny')));
    }));
  };
  async function decide(id, decision, btn) {
    btn.disabled = true;
    try { await api(`/api/approvals/${id}`, { reviewer, decision }); if (decision === 'approve') eggs.burst(btn); }
    catch (err) { toast(`Could not ${decision}: ${err.message}`); }
    await render();
  }
  listeners.approval.push(render);
  await render();
}

// ---------- Audit ----------
if (document.body.dataset.page === 'audit') {
  const list = $('#audit'); const out = $('#verify-result');
  const time = (iso) => new Date(iso).toLocaleTimeString('en-GB', { hour12: false });
  let marks = {};
  const render = async () => {
    const { lines } = await api('/api/audit');
    if (!lines.length) { list.replaceChildren(h('li', { class: 'empty' }, 'No decisions yet.')); return; }
    list.replaceChildren(...lines.slice().reverse().map((l) => {
      const mark = marks[l.seq];
      return h('li', { class: `audit-line${mark === false ? ' broken' : ''}`, 'data-seq': l.seq, 'data-verdict': l.verdict, 'data-testid': 'audit-line' },
        h('span', { class: `chain ${mark === undefined ? '' : mark ? 'ok' : 'bad'}`, 'aria-label': mark === undefined ? 'not verified' : mark ? 'verified' : 'chain broken here' }),
        h('span', { class: 'mono audit-time' }, time(l.ts)),
        tag(l.verdict),
        h('span', { class: 'audit-what' },
          h('span', {}, `${describe(l.tool, l.args ?? {})}`),
          h('span', { class: 'audit-rule' }, [l.rule ? `Rule ${l.rule} · ` : '', l.reason ?? '', l.wouldBe && l.wouldBe !== l.verdict ? ` · would be ${WORD[l.wouldBe]}` : ''].join(''))),
        h('span', { class: 'audit-who' }, l.reviewer ?? l.actor ?? ''),
        h('span', { class: 'mono audit-hash', title: l.hash }, `#${l.seq} ${l.hash.slice(0, 8)}`));
    }));
  };
  $('#verify').addEventListener('click', async (e) => {
    const r = await api('/api/audit/verify', {});
    marks = Object.fromEntries(r.results.map((x) => [x.seq, x.ok]));
    out.textContent = r.ok ? `Chain intact: ${r.results.length} decisions verified, checked twice.` : `Chain broken at decision #${r.brokenAt}: that line was edited after it was written.`;
    out.dataset.ok = String(r.ok);
    if (r.ok) eggs.burst(e.currentTarget, 8);
    await render();
  });
  $('#tamper').addEventListener('click', async () => {
    const r = await api('/api/audit/tamper', {});
    marks = {}; out.textContent = r.tampered ? `Edited decision #${r.tampered} in place. Now verify the chain.` : 'Nothing to tamper with yet.';
    delete out.dataset.ok;
    await render();
  });
  listeners.decision.push(() => { marks = {}; render(); });
  await render();
}
