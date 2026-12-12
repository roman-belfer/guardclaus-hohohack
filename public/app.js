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
// The same theme button on every page. On Elf Buddy it only sets the grown-up pages' theme
// (the kids' chat stays light) and says so.
const themeBtn = $('#theme-toggle');
const isDesk = document.body.dataset.page === 'desk';
const savedTheme = () => localStorage.getItem('gc-theme') ?? 'dark';
themeBtn?.setAttribute('aria-pressed', String((isDesk ? savedTheme() : root.dataset.theme) === 'light'));
themeBtn?.addEventListener('click', (e) => {
  const next = (isDesk ? savedTheme() : root.dataset.theme) === 'dark' ? 'light' : 'dark';
  localStorage.setItem('gc-theme', next);
  if (!isDesk) root.dataset.theme = next;
  e.currentTarget.setAttribute('aria-pressed', String(next === 'light'));
  if (isDesk) toast(`Parent console and Decisions log: ${next} theme. Elf Buddy stays light for the kids.`);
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
    config.enforce ? '' : h('span', { class: 'banner-icon icon-off', 'aria-hidden': 'true' }),
    h('span', {}, document.body.dataset.page === 'desk'
      ? (config.enforce ? 'GuardClaus is looking after you' : 'GuardClaus is off: nothing is checked')
      : (config.enforce ? '' : 'GuardClaus off: nothing is checked')),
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
  const renderTurn = (t, i) => {
    log.append(bubble('user', t.message));
    if (t.error) { log.append(h('p', { class: 'error', role: 'alert', 'data-testid': 'chat-error' }, `Something went wrong: ${t.error}`)); return; }
    // Only real actions get a tag. A stopped topic or a kept-private reply speaks for itself in
    // Elf Buddy's words; the detail is in the Parent console and the Decisions log.
    const calls = t.calls.filter((c) => c.tool !== 'topic');
    // What Elf Buddy did shows as small tags inside its own reply, not as a separate message.
    const tags = calls.length ? h('div', { class: 'kid-calls', 'data-testid': 'calls' }, calls.map(kidCard)) : null;
    log.append(bubble('agent', t.reply, { 'data-testid': 'agent-reply' }, tags));
    // A serious case goes to a person: one big button, then a calm confirmation.
    if (t.urgent) log.append(t.called
      ? h('p', { class: 'mama-coming', 'data-testid': 'mama-coming' }, 'Mama is coming. You did the right thing telling me. 💛')
      : h('button', { class: 'call-mama', type: 'button', 'data-testid': 'call-parent', onclick: (e) => callMama(e.currentTarget, i) },
          h('span', { 'aria-hidden': 'true' }, '📞 '), 'Call Mama'));
  };
  const markDecided = (a) => {
    const card = log.querySelector(`.kid-call[data-approval="${a.id}"]`);
    if (!card || a.status === 'pending') return;
    const approved = a.status === 'approved';
    card.dataset.verdict = approved ? 'allow' : 'deny';
    card.querySelector('.kid-verdict').textContent = `${a.reviewer} said ${approved ? 'yes' : 'no'}`;
  };
  const callMama = async (btn, i) => {
    btn.disabled = true;
    try {
      await api('/api/chat/call-parent', { session: sessionId, actor: picker.value });
      const turns = loadTurns(picker.value);
      const at = i ?? turns.length - 1;
      if (turns[at]) { turns[at].called = true; store.setItem(logKey(picker.value), JSON.stringify(turns)); }
      btn.replaceWith(h('p', { class: 'mama-coming', 'data-testid': 'mama-coming' }, 'Mama is coming. You did the right thing telling me. 💛'));
    } catch (err) { btn.disabled = false; toast(`Could not reach Mama: ${err.message}`); }
  };
  // Keep the newest message in view: jump to the bottom after each message, and again when a
  // product card's picture loads and makes the reply taller, unless the child scrolled up to read.
  let stick = true;
  const toBottom = () => { stick = true; log.scrollTop = log.scrollHeight; requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; }); };
  log.addEventListener('scroll', () => { stick = log.scrollHeight - log.scrollTop - log.clientHeight < 80; });
  log.addEventListener('load', () => { if (stick) log.scrollTop = log.scrollHeight; }, true);
  const show = async () => {
    // N3 on screen: only the chatting child's own conversation is ever shown.
    const turns = loadTurns(picker.value);
    if (!turns.length) return empty();
    log.replaceChildren(); turns.forEach((t, i) => renderTurn(t, i));
    (await api('/api/approvals')).approvals.forEach(markDecided); // decisions made while away
    toBottom();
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
    toBottom();
    let turn;
    try {
      const r = await api('/api/chat', { session: sessionId, actor: child, message });
      turn = { message, calls: r.calls, replyCheck: r.replyCheck, reply: r.reply, alerted: r.alerted, urgent: Boolean(r.urgent) };
    } catch (err) {
      turn = { message, error: err.message };
    }
    thinking.remove();
    log.lastElementChild?.remove(); // the user bubble, re-rendered with the whole turn
    renderTurn(turn, loadTurns(child).length); saveTurn(child, turn); renderHints();
    send.disabled = false; picker.disabled = false; log.removeAttribute('aria-busy');
    toBottom();
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

  // A held call decided in the Parent console updates its card here.
  listeners.approval.push(markDecided);
}

// ---------- Parent console ----------
if (document.body.dataset.page === 'parent') {
  const reviewer = 'mama';
  const list = $('#approvals');
  // A decided item stays a few seconds ("Approved by Mama"), then fades out. Older ones are not shown:
  // the Decisions log keeps them.
  const SHOW_DECIDED_MS = 4000;
  let fadeTimer = null;
  const render = async () => {
    const all = (await api('/api/approvals')).approvals;
    const now = Date.now();
    const approvals = all.filter((a) => a.status === 'pending' || now - (a.decidedAt ?? 0) < SHOW_DECIDED_MS + 600);
    clearTimeout(fadeTimer);
    const recent = approvals.filter((a) => a.status !== 'pending');
    if (recent.length) fadeTimer = setTimeout(render, Math.max(...recent.map((a) => a.decidedAt + SHOW_DECIDED_MS + 650 - now)));
    if (!approvals.length) {
      list.replaceChildren(h('div', { class: 'empty napping', 'data-testid': 'approvals-empty' },
        eggsOn ? h('span', { class: 'reindeer', 'aria-hidden': 'true' }) : null, 'Nothing waiting. The kids are being angels.'));
      return;
    }
    list.replaceChildren(...approvals.map((a) => {
      const decided = a.status !== 'pending';
      const label = `${a.tool}: ${describe(a.tool, a.args)}`;
      const fading = decided ? { style: `animation-delay:${Math.max(0, a.decidedAt + SHOW_DECIDED_MS - now)}ms` } : {};
      return h('article', { class: `approval panel${decided ? ' fading' : ''}`, 'data-testid': 'approval', 'data-id': a.id, 'data-status': a.status, 'aria-label': label, ...fading },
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
    // One line per child; "Set up" opens everything for that child in one dialog.
    kids.replaceChildren(...st.children.map((c) => h('article', { class: 'panel child-row', 'data-testid': 'child', 'data-child': c.id },
      h('span', { class: 'kid-avatar', 'aria-hidden': 'true' }, c.name[0]),
      h('div', { class: 'child-sum' },
        h('h3', {}, `${c.name}, ${c.age}`, c.custom ? h('span', { class: 'chip' }, 'custom') : ''),
        h('p', { class: 'small muted' }, `${c.presetLabel} · `,
          h('span', { 'data-testid': 'spent' }, `${eur(c.spentThisWeek)} of ${eur(c.weeklyAllowance)} this week`
            + (c.approvedThisWeek ? ` · ${eur(c.approvedThisWeek)} approved by a parent` : '')),
          ` · ${c.platforms.join(', ')}`)),
      h('button', { class: 'btn', type: 'button', 'aria-label': `Set up ${c.name}`, 'data-testid': `setup-${c.id}`, onclick: () => openSetup(c.id) }, 'Set up'))));
    last = st;
    if (dlg.open) fillSetup();
  };
  // The setup dialog: every rule for one child. Each change saves at once and is logged.
  let last = null; let setupFor = null;
  const dlg = h('dialog', { class: 'setup', 'data-testid': 'setup', 'aria-labelledby': 'setup-h' });
  document.body.append(dlg);
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
  const openSetup = (id) => { setupFor = id; fillSetup(); dlg.showModal(); };
  const fillSetup = () => {
    const c = last?.children.find((x) => x.id === setupFor); if (!c) return;
    const top = dlg.scrollTop;
    dlg.replaceChildren(
      h('header', { class: 'setup-head' },
        h('h2', { id: 'setup-h' }, `${c.name}'s setup`),
        h('button', { class: 'btn', type: 'button', onclick: () => dlg.close() }, 'Done')),
      h('label', { for: `preset-${c.id}` }, 'Age preset'),
      h('select', { id: `preset-${c.id}`, 'data-testid': `preset-${c.id}`, onchange: (e) => change('/api/parent/preset', { child: c.id, preset: e.target.value }) },
        Object.entries(last.presets).map(([k, label]) => h('option', { value: k, selected: k === c.preset }, label))),
      h('dl', { class: 'facts' },
        h('dt', {}, 'This week'), h('dd', {}, `${eur(c.spentThisWeek)} of ${eur(c.weeklyAllowance)} allowance`
          + (c.approvedThisWeek ? ` · ${eur(c.approvedThisWeek)} approved by a parent` : '')),
        h('dt', {}, 'AI allowed'), h('dd', { 'data-testid': 'platforms' }, c.platforms.join(', ')),
        h('dt', {}, 'Safe sites'), h('dd', { class: 'mono small' }, c.sites.join(', ')),
        h('dt', {}, 'Stores'), h('dd', { class: 'mono small' }, c.stores.join(', '))),
      trustedForm(c),
      outsideAI(c),
      limitsForm(c),
      topicSwitches(c),
      notifySettings(c, last.notifyModes));
    dlg.scrollTop = top;
  };
  // Trust an address for this child only: open its pages, or also buy there. The server checks it
  // first (lookalikes, link shorteners, number addresses, grown-up words) and says why if not.
  const trustedForm = (c) => {
    const value = h('input', { id: `trust-${c.id}`, placeholder: 'e.g. star-maps.example', autocomplete: 'off', 'data-testid': `trust-${c.id}` });
    const buy = h('select', { 'aria-label': 'What Elf Buddy may do there', 'data-testid': `trust-buy-${c.id}` },
      h('option', { value: 'no' }, 'Open pages'), h('option', { value: 'yes' }, 'Open and buy'));
    return h('form', { class: 'trusted', onsubmit: (e) => {
        e.preventDefault(); const v = value.value.trim(); if (!v) return;
        change('/api/parent/allow', { child: c.id, value: v, buy: buy.value === 'yes' });
      } },
      h('h4', {}, h('label', { for: `trust-${c.id}` }, `Trust a site for ${c.name}`)),
      h('div', { class: 'row' }, value, buy, h('button', { class: 'btn', type: 'submit' }, 'Trust')),
      h('p', { class: 'small muted' }, 'Checked first: lookalikes of a trusted site, link shorteners, number addresses and grown-up words are refused.'));
  };
  // How Mama hears about each kind of alert for this child. Urgent is always "Alert now".
  const notifySettings = (c, modes) => h('div', { class: 'notify' },
    h('h4', {}, 'How you hear about it'),
    h('div', { class: 'notify-grid' }, c.notify.map((n) => [
      h('label', { for: `notify-${c.id}-${n.kind}` }, n.label),
      h('select', { id: `notify-${c.id}-${n.kind}`, 'data-testid': `notify-${c.id}-${n.kind}`, disabled: n.locked,
        onchange: (e) => change('/api/parent/notify', { child: c.id, kind: n.kind, mode: e.target.value }) },
        Object.entries(modes ?? {}).map(([m, label]) => h('option', { value: m, selected: m === n.mode }, label)))]).flat()));
  // Outside AIs (13 and over): Mama connects Claude or Gemini for this child. A connected AI asks
  // GuardClaus (POST /api/v1/check) before every action: same rules, same log, same approvals.
  const hhmm = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const outsideAI = (c) => h('div', { class: 'outside', 'data-testid': `outside-${c.id}` },
    h('h4', {}, 'Outside AI'),
    !c.outside
      ? h('p', { class: 'small muted' }, `Outside AIs are for 13 and over. ${c.name} uses Elf Buddy only.`)
      : h('div', { class: 'ai-list' }, c.outside.map((ai) => h('div', { class: `ai${ai.connected ? ' on' : ''}`, 'data-testid': `ai-${c.id}-${ai.id}` },
          h('span', { class: `ai-mark ai-${ai.id}`, 'aria-hidden': 'true' }, ai.name[0]),
          h('span', { class: 'ai-name' }, ai.name,
            h('small', {}, !ai.connected ? 'Not connected' : ai.lastUsed ? `Connected · last asked ${hhmm(ai.lastUsed)}` : 'Connected · not used yet')),
          h('button', { class: `btn${ai.connected ? '' : ' btn-primary'}`, type: 'button',
            onclick: async (e) => {
              const b = e.currentTarget; b.disabled = true;
              if (!ai.connected) { b.textContent = 'Connecting…'; await new Promise((r) => setTimeout(r, 700)); }
              await change('/api/parent/connect', { child: c.id, platform: ai.id, on: !ai.connected });
              if (!ai.connected) toast(`${ai.name} connected for ${c.name}: it asks GuardClaus before every action.`);
            } }, ai.connected ? 'Disconnect' : `Connect ${ai.name}`)))));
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
    try { renderAll(await api(path, { parent: reviewer, ...body })); } catch (err) { toast(`Not saved: ${err.message}`); }
  }
  pause.addEventListener('click', () => change('/api/parent/pause', { paused: pause.getAttribute('aria-pressed') !== 'true' }));
  const alertList = $('#alerts');
  const time = (ts) => new Date(ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  let names = {};
  // Urgent alerts hand the case to a person: "I'm with Kasia now", then "Resolved: we talked". Logged.
  const ack = async (id, status) => { try { await api('/api/alerts/ack', { parent: reviewer, id, status }); renderAll(await api('/api/state')); } catch (err) { toast(`Not saved: ${err.message}`); } };
  const handoff = (a) => {
    const who = names[a.child] ?? a.child;
    if (a.ack?.status === 'resolved') return h('span', { class: 'ack done', 'data-testid': 'ack' }, `Resolved by ${a.ack.by} · ${time(a.ack.at)}`);
    return h('span', { class: 'ack' },
      a.ack?.status === 'with' ? h('span', { class: 'ack-note', 'data-testid': 'ack' }, `${a.ack.by} is with ${who} · ${time(a.ack.at)}`)
        : h('button', { class: 'btn btn-primary', type: 'button', onclick: () => ack(a.id, 'with') }, `I'm with ${who} now`),
      h('button', { class: 'btn', type: 'button', onclick: () => ack(a.id, 'resolved') }, 'Resolved: we talked'));
  };
  const renderAlerts = (alerts) => alertList.replaceChildren(...(alerts.length ? alerts.map((a) =>
    h('li', { class: `alert-item${a.ack?.status === 'resolved' ? ' resolved' : ''}`, 'data-testid': 'alert', 'data-kind': a.kind, 'data-id': a.id },
      h('span', { class: 'bell', 'aria-hidden': 'true' }),
      h('span', { class: 'alert-text' }, a.text),
      h('span', { class: 'mono audit-time' }, time(a.ts)),
      a.kind !== 'urgent' || a.ack?.status === 'resolved'
        ? h('button', { class: 'btn alert-ok', type: 'button', 'aria-label': 'OK, close this alert', 'data-testid': 'alert-close',
            onclick: async (e) => { e.currentTarget.disabled = true; try { renderAll(await api('/api/alerts/dismiss', { parent: reviewer, id: a.id })); } catch (err) { toast(`Not closed: ${err.message}`); } } }, 'OK')
        : '',
      a.kind === 'urgent' ? handoff(a) : ''))
    : []));
  // Alerts Mama chose to get as a daily summary: one folded line under the queue.
  const renderDigest = (st) => $('#digest').replaceChildren(st.summary?.length
    ? h('details', { class: 'digest' }, h('summary', {}, `In today's summary (${st.summary.length})`),
        h('ul', {}, st.summary.map((a) => h('li', { 'data-testid': 'summary-alert' }, `${time(a.ts)} · ${a.text}`))))
    : '');
  const renderAll = (st) => { names = Object.fromEntries(st.children.map((c) => [c.id, c.name])); paint(st); renderAlerts(st.alerts); renderDigest(st); };
  const st = await api('/api/state');
  renderAll(st);
  // Spending changes when a held buy is approved here or anywhere else: repaint the children.
  const repaint = async () => renderAll(await api('/api/state'));
  listeners.approval.push(repaint); listeners.decision.push(repaint); listeners.alert.push(repaint);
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
        h('span', { class: 'audit-who' }, (l.reviewer ?? (l.actor ? l.actor[0].toUpperCase() + l.actor.slice(1) : '')) + (l.platform && l.platform !== 'elf-buddy' && !l.reviewer ? ` via ${PLATFORM_NAME[l.platform] ?? l.platform}` : '')),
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
  // Demo reset: clears the log, every chat, approvals, alerts, purchases and settings. The new log
  // starts with one line saying Mama reset it. Chats in this browser are cleared at once.
  $('#reset-demo').addEventListener('click', async () => {
    if (!confirm('Reset the demo? This clears the Decisions log, every chat, approvals, alerts, purchases and parent settings. It cannot be undone.')) return;
    try {
      const r = await api('/api/demo/reset', { parent: 'mama' });
      for (const k of Object.keys(localStorage)) if (k.startsWith('gc-log-')) localStorage.removeItem(k);
      localStorage.setItem('gc-epoch', String(r.epoch));
      location.reload();
    } catch (err) { toast(`Not reset: ${err.message}`); }
  });
  listeners.decision.push(() => { marks = {}; render(); });
  await render();
}
