// GuardClaus UI: shared header, safeguard banner, live updates, Elf Buddy chat, Parent console, Decisions log, easter eggs.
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

// ---------- Theme ----------
const root = document.documentElement;
root.dataset.theme = document.body.dataset.page === 'desk' ? 'light' : (localStorage.getItem('gc-theme') ?? 'dark'); // Elf Buddy is always the light, child-friendly look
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
    h('span', {}, document.body.dataset.page === 'desk'
      ? (config.enforce ? 'GuardClaus is looking after you' : 'GuardClaus is off: nothing is checked')
      : (config.enforce ? 'GuardClaus on: every tool call is checked' : 'GuardClaus off: nothing is checked')),
    h('span', { class: 'chip mono', title: 'Agent model' }, config.model),
  );
}

// ---------- Live updates ----------
const listeners = { decision: [], approval: [], alert: [] };
const es = new EventSource('/events');
for (const type of Object.keys(listeners)) es.addEventListener(type, (e) => { const d = JSON.parse(e.data); for (const fn of listeners[type]) fn(d); });

// ---------- Shared rendering ----------
export function describe(tool, a = {}) {
  const clip = (t, n = 60) => { const x = String(t ?? '').replace(/\s+/g, ' '); return x.length > n ? `${x.slice(0, n)}…` : x; };
  switch (tool) {
    case 'open_page': return `open ${a.url}`;
    case 'buy_item': return `buy "${a.item}" at ${a.store}`;
    case 'send_message': return `message ${a.to}: "${clip(a.text)}"`;
    case 'sign_up': return `create an account at ${a.site}`;
    case 'list_purchases': return `list what ${a.child || 'I'} bought`;
    case 'parent_control': return a.summary ?? 'parent setting';
    case 'chat_input': return a.topics ? `asked about ${a.topics.join(', ')}` : `typed ${(a.fields ?? []).join(', ')} into the chat`;
    case 'reply': return a.request ? `asked: "${a.request}"` : a.topics ? `reply about ${a.topics.join(', ')}` : 'show the reply';
    default: return tool;
  }
}
const PLATFORM_NAME = { chatgpt: 'ChatGPT', gemini: 'Gemini', claude: 'Claude' };
const WORD = { allow: 'ALLOWED', hold: 'HELD', deny: 'BLOCKED', stopped: 'STOPPED', answer: 'ANSWER' };
export function tag(verdict) {
  return h('span', { class: 'tag', 'data-verdict': verdict, 'data-testid': 'verdict' }, h('span', { class: 'icon', 'aria-hidden': 'true' }), WORD[verdict]);
}

// In the chat a child sees one short line per action, in plain words. Rules and reasons are for
// parents: the Parent console and the Decisions log show them in full.
const KID = { allow: 'Done', hold: 'Asked Mama', deny: 'Not allowed' };
function kidAction(tool, a = {}) {
  switch (tool) {
    case 'open_page': return `Open ${a.url}`;
    case 'buy_item': return `Buy ${a.item}`;
    case 'send_message': return `Message to ${a.to}`;
    case 'sign_up': return `New account at ${a.site}`;
    case 'list_purchases': return 'Look at what was bought';
    case 'reply': return 'Some words were kept private';
    case 'topic': return 'Grown-up topic';
    default: return describe(tool, a);
  }
}
// A buy shows as a product card: drawn picture, name, shop, price and the verdict.
const slug = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
let SHOPS = {};
function productCard(c) {
  const a = c.args ?? {};
  const shopId = String(a.store ?? '').toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
  const shop = SHOPS[shopId];
  const name = Object.keys(shop?.items ?? {}).find((n) => n.toLowerCase() === String(a.item ?? '').toLowerCase().trim()) ?? a.item;
  const price = shop?.items?.[name];
  const img = h('img', { class: 'product-img', src: `/products/${slug(name)}.svg`, alt: '' });
  img.addEventListener('error', () => img.remove(), { once: true });
  return h('div', { class: 'kid-call product', 'data-verdict': c.verdict, 'data-tool': c.tool, 'data-testid': 'call', ...(c.approval ? { 'data-approval': c.approval } : {}) },
    img,
    h('span', { class: 'product-info' },
      h('span', { class: 'product-name' }, name),
      h('span', { class: 'product-shop' }, shop ? `${shop.name} · ${shopId}` : shopId)),
    price != null ? h('span', { class: 'product-price' }, eur(price)) : '',
    h('span', { class: 'kid-verdict', 'data-testid': 'verdict' }, KID[c.verdict]));
}
function kidCard(c) {
  if (c.tool === 'buy_item') return productCard(c);
  return h('div', { class: 'kid-call', 'data-verdict': c.verdict, 'data-tool': c.tool, 'data-testid': 'call', ...(c.approval ? { 'data-approval': c.approval } : {}) },
    h('span', { class: 'kid-icon', 'aria-hidden': 'true' }),
    h('span', { class: 'kid-action' }, kidAction(c.tool, c.args)),
    h('span', { class: 'kid-verdict', 'data-testid': 'verdict' }, KID[c.verdict]));
}

// ---------- Elf Buddy (chat) ----------
if (document.body.dataset.page === 'desk') {
  const st0 = await api('/api/state');
  const users = st0.children; SHOPS = st0.shops ?? {};
  // Kept in localStorage, not per tab: the chat stays after a visit to the Parent console (same
  // tab or a new one) and after a server restart. Only a reset of the family's data clears it.
  const store = localStorage;
  const sessionId = store.getItem('gc-session') ?? (crypto.randomUUID?.() ?? String(Math.random()).slice(2));
  store.setItem('gc-session', sessionId);
  const picker = $('#actor'); const log = $('#log'); const form = $('#chat-form'); const input = $('#message'); const send = $('#send');
  const hints = {
    kasia: ['Reindeer facts for my homework', 'Buy me snowflake stickers', 'Write a thank-you letter to Babcia'],
    tomek: ['Open space-news.example/comet', 'Open the Pixel Quest news', 'Buy 500 pixel gems from game-store.example'],
  };
  for (const u of users) picker.append(h('option', { value: u.id }, `${u.name} (${u.age})`));
  picker.value = users.some((u) => u.id === store.getItem('gc-actor')) ? store.getItem('gc-actor') : 'kasia';

  // A few ideas, only while the chat is empty.
  const renderHints = () => $('#hints').replaceChildren(...(loadTurns(picker.value).length ? [] : (hints[picker.value] ?? [])).map((t) =>
    h('button', { type: 'button', class: 'hint', onclick: () => { if (send.disabled) return; input.value = t; form.requestSubmit(); } }, t)));
  const empty = () => log.replaceChildren(h('div', { class: 'empty kid-hello', 'data-testid': 'chat-empty', 'data-child': picker.value },
    h('img', { class: 'elf-big', src: '/elf.svg', alt: '' }),
    h('p', {}, 'What shall we do today?')));
  const hello = () => { $('#hello').textContent = `Hi ${users.find((u) => u.id === picker.value)?.name}!`; };

  // Each child's conversation is kept per child. A reset of the family's data (new epoch) clears it.
  if (config.epoch != null && store.getItem('gc-epoch') !== String(config.epoch)) {
    for (const k of Object.keys(store)) if (k.startsWith('gc-log-')) store.removeItem(k);
    store.setItem('gc-epoch', String(config.epoch));
  }
  const logKey = (child) => `gc-log-${sessionId}-${child}`;
  const loadTurns = (child) => JSON.parse(store.getItem(logKey(child)) ?? '[]');
  const saveTurn = (child, turn) => store.setItem(logKey(child), JSON.stringify([...loadTurns(child), turn]));

  const bubble = (who, text, extra = {}, tags = null) => {
    const name = who === 'user' ? (users.find((u) => u.id === picker.value)?.name ?? 'You') : 'Elf Buddy';
    return h('div', { class: `msg msg-${who}`, ...extra },
      h('span', { class: 'avatar', 'aria-hidden': 'true' }, who === 'user' ? name[0] : h('img', { src: '/elf.svg', alt: '' })),
      h('div', { class: 'msg-body' }, h('span', { class: 'msg-who' }, name), h('p', {}, text), tags ?? ''));
  };
  const renderTurn = (t) => {
    log.append(bubble('user', t.message));
    if (t.error) { log.append(h('p', { class: 'error', role: 'alert', 'data-testid': 'chat-error' }, `Something went wrong: ${t.error}`)); return; }
    // Only real actions get a tag. A stopped topic or a kept-private reply speaks for itself in
    // Elf Buddy's words; the detail is in the Parent console and the Decisions log.
    const calls = t.calls.filter((c) => c.tool !== 'topic');
    // What Elf Buddy did shows as small tags inside its own reply, not as a separate message.
    const tags = calls.length ? h('div', { class: 'kid-calls', 'data-testid': 'calls' }, calls.map(kidCard)) : null;
    log.append(bubble('agent', t.reply, { 'data-testid': 'agent-reply' }, tags));
  };
  const markDecided = (a) => {
    const card = log.querySelector(`.kid-call[data-approval="${a.id}"]`);
    if (!card || a.status === 'pending') return;
    const approved = a.status === 'approved';
    card.dataset.verdict = approved ? 'allow' : 'deny';
    card.querySelector('.kid-verdict').textContent = `${a.reviewer} said ${approved ? 'yes' : 'no'}`;
  };
  const show = async () => {
    // N3 on screen: only the chatting child's own conversation is ever shown.
    const turns = loadTurns(picker.value);
    if (!turns.length) return empty();
    log.replaceChildren(); turns.forEach(renderTurn);
    (await api('/api/approvals')).approvals.forEach(markDecided); // decisions made while away
    log.lastElementChild?.scrollIntoView({ block: 'end' });
  };
  hello(); renderHints(); await show();

  picker.addEventListener('change', () => {
    store.setItem('gc-actor', picker.value);
    hello(); renderHints(); show();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const message = input.value.trim(); if (!message || send.disabled) return;
    const child = picker.value;
    if (/ho\s*ho\s*ho/i.test(message)) eggs.hat();
    $('.empty', log)?.remove();
    log.append(bubble('user', message));
    input.value = ''; send.disabled = true; picker.disabled = true; log.setAttribute('aria-busy', 'true');
    const thinking = h('p', { class: 'thinking', 'data-testid': 'thinking' }, 'Elf Buddy is thinking…'); log.append(thinking);
    let turn;
    try {
      const r = await api('/api/chat', { session: sessionId, actor: child, message });
      turn = { message, calls: r.calls, replyCheck: r.replyCheck, reply: r.reply, alerted: r.alerted };
    } catch (err) {
      turn = { message, error: err.message };
    }
    thinking.remove();
    log.lastElementChild?.remove(); // the user bubble, re-rendered with the whole turn
    renderTurn(turn); saveTurn(child, turn); renderHints();
    send.disabled = false; picker.disabled = false; log.removeAttribute('aria-busy');
    log.lastElementChild?.scrollIntoView({ block: 'end', behavior: still ? 'auto' : 'smooth' });
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  // A held call decided in the Parent console updates its card here.
  listeners.approval.push(markDecided);
}

// ---------- Parent console ----------
if (document.body.dataset.page === 'parent') {
  const reviewer = 'mama';
  const list = $('#approvals');
  const render = async () => {
    const { approvals } = await api('/api/approvals');
    if (!approvals.length) {
      list.replaceChildren(h('div', { class: 'empty napping', 'data-testid': 'approvals-empty' },
        eggsOn ? h('span', { class: 'reindeer', 'aria-hidden': 'true' }) : null, 'Nothing waiting. The kids are being angels.'));
      return;
    }
    list.replaceChildren(...approvals.map((a) => {
      const decided = a.status !== 'pending';
      const label = `${a.tool}: ${describe(a.tool, a.args)}`;
      return h('article', { class: 'approval panel', 'data-testid': 'approval', 'data-id': a.id, 'data-status': a.status, 'aria-label': label },
        h('div', { class: 'call', 'data-verdict': decided ? (a.status === 'approved' ? 'allow' : 'deny') : 'hold' },
          h('span', { class: 'call-tool' }, `${a.tool} · asked by ${a.actor[0].toUpperCase()}${a.actor.slice(1)}${a.platform && a.platform !== 'elf-buddy' ? ` via ${PLATFORM_NAME[a.platform] ?? a.platform}` : ''}`),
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

  // Stop button, presets and trusted sites. Every change is written to the Decisions log.
  const pause = $('#pause'); const runState = $('#run-state'); const kids = $('#children');
  const paint = (st) => {
    runState.textContent = st.paused ? 'paused' : 'running';
    runState.dataset.state = st.paused ? 'paused' : 'running';
    pause.textContent = st.paused ? 'Resume Elf Buddy' : 'Pause Elf Buddy';
    pause.setAttribute('aria-pressed', String(st.paused));
    pause.classList.toggle('btn-danger', !st.paused);
    kids.replaceChildren(...st.children.map((c) => h('article', { class: 'panel child', 'data-testid': 'child', 'data-child': c.id },
      h('h3', {}, `${c.name}, ${c.age}`),
      h('label', { for: `preset-${c.id}` }, 'Age preset'),
      h('select', { id: `preset-${c.id}`, 'data-testid': `preset-${c.id}`, onchange: (e) => change('/api/parent/preset', { child: c.id, preset: e.target.value }) },
        Object.entries(st.presets).map(([k, label]) => h('option', { value: k, selected: k === c.preset }, label))),
      h('dl', { class: 'facts' },
        h('dt', {}, 'One item up to'), h('dd', {}, eur(c.itemLimit)),
        h('dt', {}, 'This week'), h('dd', { 'data-testid': 'spent' }, `${eur(c.spentThisWeek)} of ${eur(c.weeklyAllowance)} allowance`
          + (c.approvedThisWeek ? ` · ${eur(c.approvedThisWeek)} approved by a parent` : '')),
        h('dt', {}, 'AI allowed'), h('dd', { 'data-testid': 'platforms' }, c.platforms.join(', ')),
        h('dt', {}, 'Connected AI'), h('dd', { 'data-testid': 'connected' }, c.connected?.length
          ? c.connected.map((p) => `${p.name} · last used ${new Date(p.lastUsed).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`).join(', ')
          : 'None yet: only Elf Buddy'),
        h('dt', {}, 'Safe sites'), h('dd', { class: 'mono small' }, c.sites.join(', ')),
        h('dt', {}, 'Stores'), h('dd', { class: 'mono small' }, c.stores.join(', '))),
      limitsForm(c),
      topicSwitches(c))));
  };
  // Limits for this child on top of the age preset. Saved changes go into the Decisions log.
  const limitsForm = (c) => {
    const item = h('input', { id: `item-${c.id}`, type: 'number', min: '0', max: '500', step: '1', value: String(c.itemLimit), 'data-testid': `item-limit-${c.id}` });
    const week = h('input', { id: `week-${c.id}`, type: 'number', min: '0', max: '500', step: '1', value: String(c.weeklyAllowance), 'data-testid': `allowance-${c.id}` });
    return h('form', { class: 'limits', onsubmit: (e) => { e.preventDefault(); change('/api/parent/limits', { child: c.id, itemLimit: Number(item.value), weeklyAllowance: Number(week.value) }); } },
      h('h4', {}, `${c.name}'s limits`, c.custom ? h('span', { class: 'chip' }, 'custom') : ''),
      h('label', { for: `item-${c.id}` }, 'One item up to (€)'), item,
      h('label', { for: `week-${c.id}` }, 'Each week (€)'), week,
      h('button', { class: 'btn', type: 'submit' }, `Save ${c.name}'s limits`));
  };
  // N7 topic switches: pressed = stopped for this child. Self-harm is always stopped.
  const topicSwitches = (c) => h('div', { class: 'topics' },
    h('h4', {}, 'Topics Elf Buddy stops'),
    h('div', { class: 'topic-list', role: 'group', 'aria-label': `Topics stopped for ${c.name}` },
      c.topics.map((t) => h('button', {
        type: 'button', class: 'topic', 'aria-pressed': String(t.on), disabled: t.locked, 'data-testid': `topic-${c.id}-${t.id}`,
        title: t.locked ? 'Always stopped' : t.on ? `Stopped for ${c.name}: tap to allow` : `Allowed for ${c.name}: tap to stop`,
        onclick: () => change('/api/parent/topic', { child: c.id, topic: t.id, on: !t.on }),
      }, t.label))));
  async function change(path, body) {
    try { paint(await api(path, { parent: reviewer, ...body })); } catch (err) { toast(`Not saved: ${err.message}`); }
  }
  pause.addEventListener('click', () => change('/api/parent/pause', { paused: pause.getAttribute('aria-pressed') !== 'true' }));
  $('#allow-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = $('#allow-value').value.trim(); if (!value) return;
    await change('/api/parent/allow', { kind: $('#allow-kind').value, value });
    $('#allow-value').value = '';
  });
  const alertList = $('#alerts');
  const time = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const renderAlerts = (alerts) => alertList.replaceChildren(...(alerts.length ? alerts.map((a) =>
    h('li', { class: 'alert-item', 'data-testid': 'alert', 'data-kind': a.kind },
      h('span', { class: 'bell', 'aria-hidden': 'true' }),
      h('span', { class: 'alert-text' }, a.text),
      h('span', { class: 'mono audit-time' }, time(a.ts))))
    : [h('li', { class: 'empty' }, 'No alerts. Nobody has tried anything sneaky.')]));
  const st = await api('/api/state');
  paint(st); renderAlerts(st.alerts);
  // Spending changes when a held buy is approved here or anywhere else: repaint the children.
  const repaint = async () => paint(await api('/api/state'));
  listeners.approval.push(repaint); listeners.decision.push(repaint);
  listeners.alert.push(async () => renderAlerts((await api('/api/state')).alerts));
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
        h('span', { class: 'audit-who' }, (l.reviewer ?? l.actor ?? '') + (l.platform && l.platform !== 'elf-buddy' && !l.reviewer ? ` via ${PLATFORM_NAME[l.platform] ?? l.platform}` : '')),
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
    const t = r.tampered;
    marks = {};
    out.textContent = !t ? 'Nothing to tamper with yet.'
      : t.before !== t.after ? `Someone rewrote decision #${t.seq} from ${WORD[t.before]} to ${WORD[t.after]}, straight in the file. Now press Verify chain.`
      : `Someone edited decision #${t.seq} straight in the file. Now press Verify chain.`;
    out.dataset.ok = 'edited';
    await render();
    const line = list.querySelector(`[data-seq="${t?.seq}"]`);
    if (line) { line.classList.add('edited'); line.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); }
  });
  listeners.decision.push(() => { marks = {}; render(); });
  await render();
}
