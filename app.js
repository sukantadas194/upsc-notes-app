'use strict';
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} } };
const app = $('#app'), dlg = $('#dlg');
const I = {
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>',
  run: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5C6.5 4 9.5 4 12 5.8 14.5 4 17.5 4 20 5.5V19c-2.5-1.4-5.5-1.4-8 .5-2.5-1.9-5.5-1.9-8-.5z"/><path d="M12 5.8v13.7"/></svg>',
  left: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 6l-6 6 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.5 6l6 6-6 6"/></svg>',
  gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h0a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v0a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
  list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/></svg>'
};
const STEPS = ['Collect from Vajiram, Insights and Drishti', 'Combine matching topics', 'Write the notes', 'Tidy the layout', 'Simplify the language', 'Set colours and fonts', 'Save to Google Drive'];
const S = { repo: store.get('repo'), token: store.get('token'), days: {}, live: null, daily: null, sel: null, month: null, view: 'make', pending: null, err: '', branch: 'main', book: null, at: 0 };

// ---------- dates (always India time) ----------
const ist = () => new Date(Date.now() + 5.5 * 36e5);
const iso = d => d.toISOString().slice(0, 10);
const today = () => iso(ist());
const nice = (d, y) => new Date(d + 'T00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'long', ...(y && { year: 'numeric' }), timeZone: 'UTC' });

// ---------- GitHub ----------
class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function api(path, { method = 'GET', body, raw } = {}) {
  let r;
  try {
    r = await fetch(`https://api.github.com/repos/${S.repo}${path}`, { method, cache: 'no-store', body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${S.token}`, Accept: raw ? 'application/vnd.github.raw+json' : 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' } });
  } catch { throw new ApiError(0, 'No internet connection.'); }
  if (!r.ok) throw new ApiError(r.status, { 401: 'The access token has expired or is wrong. Connect again with a new one.', 403: 'The token is not allowed to do this. It needs “Actions: Read and write” and “Contents: Read”.', 404: 'GitHub could not find this.' }[r.status] || `GitHub answered with error ${r.status}.`);
  return r.status === 204 ? null : raw ? r.text() : r.json().catch(() => null);
}
const file = (path, ref) => api(`/contents/${path.split('/').map(encodeURIComponent).join('/')}${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`, { raw: true });

async function loadDays() {
  try { const t = await file('index.json'); store.set('index', t); S.days = JSON.parse(t).days; }
  catch (e) { const c = store.get('index'); if (c && !e.status) S.days = JSON.parse(c).days; else throw e; }
}
async function loadLive() {
  let l = null;
  try { l = JSON.parse(await file('status.json', 'live')); } catch (e) { if (e.status !== 404) throw e; }
  if (l && l.state === 'running' && l.run && Date.now() / 1000 - l.updated > 180) {
    const r = await api(`/actions/runs/${l.run}`).catch(() => null);
    if (r && r.status === 'completed') { l.state = 'stopped'; l.message = 'The run ended unexpectedly. Finished topics are saved.'; }
  }
  if (S.pending && l && l.started >= S.pending.at - 30 && l.date === S.pending.date) S.pending = null;
  if (S.pending && Date.now() / 1000 - S.pending.at > 60) {
    const q = await api('/actions/workflows/notes.yml/runs?per_page=1&event=workflow_dispatch').catch(() => null), r = q?.workflow_runs?.[0];
    if (r && Date.parse(r.created_at) / 1000 > S.pending.at - 60) {
      S.pending.run = r.id;
      if (r.status === 'completed') { S.pending = null; if (r.conclusion !== 'success') S.err = 'The run could not start. Open the repository’s Actions page on GitHub to see why.'; }
    }
  }
  const was = S.live; S.live = l;
  if (was?.state === 'running' && l?.state !== 'running') { S.book = null; await loadDays().catch(() => {}); setTimeout(() => loadDays().then(draw).catch(() => {}), 45000); }
}
const running = () => S.live?.state === 'running';
const busy = () => running() || !!S.pending;

// ---------- actions ----------
async function guard(fn) { S.err = ''; try { await fn(); } catch (e) { S.err = e.message; } draw(); }
const start = (date, again) => guard(async () => {
  await api('/actions/workflows/notes.yml/dispatches', { method: 'POST', body: { ref: S.branch, inputs: { date, again: String(!!again) } } });
  S.pending = { date, at: Date.now() / 1000 }; go('progress'); tick();
});
const stop = () => ask('Stop this run?', 'Finished topics are saved, so you can continue later.', 'Stop', () => guard(async () => {
  await api(`/actions/runs/${S.pending?.run || S.live.run}/cancel`, { method: 'POST' }); S.stopping = true;
}));
const toggleDaily = () => guard(async () => { await api(`/actions/workflows/daily.yml/${S.daily ? 'disable' : 'enable'}`, { method: 'PUT' }); S.daily = !S.daily; });
function ask(title, text, yes, fn) {
  dlg.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row" style="margin-top:18px"><button class="btn two" data-x>Cancel</button><button class="btn" data-y>${esc(yes)}</button></div>`;
  $('[data-x]', dlg).onclick = () => dlg.close(); $('[data-y]', dlg).onclick = () => { dlg.close(); fn(); }; dlg.showModal();
}

// ---------- screens ----------
function go(v) { location.hash = v; }
function setup(msg) {
  document.body.removeAttribute('data-view');
  app.innerHTML = `<main class="setup stack"><span class="mark big" aria-hidden="true"></span><h1>Current affairs notes</h1><p>Connect this device once. The token stays in this browser only.</p>${msg ? `<p class="err" role="alert">${esc(msg)}</p>` : ''}
  <form class="stack"><label>Repository<input name="repo" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="yourname/upsc-notes" value="${esc(S.repo)}" required pattern="[\\w.\\-]+/[\\w.\\-]+"></label>
  <label>GitHub access token<input name="token" type="password" autocomplete="off" required></label><button class="btn">Connect</button></form>
  <details class="card"><summary style="min-height:44px;line-height:44px;font-weight:600">How to get a token</summary><ol class="small"><li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub’s new token page</a>.</li><li>Choose “Only select repositories” and pick your notes repository.</li><li>Under permissions, add Contents: Read-only and Actions: Read and write.</li><li>Create it, copy it and paste it here.</li></ol></details></main>`;
  $('form', app).onsubmit = async e => {
    e.preventDefault(); const f = e.target, b = $('button', f); b.disabled = true; b.textContent = 'Connecting';
    S.repo = f.repo.value.trim(); S.token = f.token.value.trim();
    try { const r = await api(''); S.branch = r.default_branch; store.set('repo', S.repo); store.set('token', S.token); boot(); }
    catch (x) { const m = x.status === 404 ? 'That repository was not found, or the token does not include it.' : x.message; S.token = null; setup(m); }
  };
}
function shell() {
  if ($('#shell')) return;
  app.innerHTML = `<header class="top"><span class="mark" aria-hidden="true"></span><span class="brand">Current affairs notes</span><button class="icon-btn" data-settings aria-label="Settings">${I.gear}</button></header><div id="shell"><aside id="make" class="stack"></aside><main id="main" class="stack"></main></div><nav aria-label="Main"><button data-go="make">${I.cal}<span>Make notes</span></button><button data-go="progress">${I.run}<span>Progress</span></button><button data-go="read">${I.book}<span>Read</span></button></nav>`;
  $('[data-settings]').onclick = openSettings;
  $('nav').onclick = e => { const v = e.target.closest('[data-go]')?.dataset.go; if (v) go(v === 'read' && S.book ? `read/${S.book.date}/${S.at}` : v); };
}
function drawMake() {
  const el = $('#make'), [y, m] = S.month.split('-').map(Number), n = new Date(Date.UTC(y, m, 0)).getUTCDate(), lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7, t = today();
  let g = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<span>${d}</span>`).join('') + '<b></b>'.repeat(lead);
  for (let i = 1; i <= n; i++) {
    const d = `${S.month}-${String(i).padStart(2, '0')}`, s = S.days[d]?.state, f = d > t;
    g += `<button class="day ${s === 'done' ? 'done' : s ? 'part' : ''}${d === t ? ' today' : ''}" data-day="${d}" ${f ? 'disabled' : ''} aria-pressed="${d === S.sel}" aria-label="${nice(d)}, ${f ? 'not yet' : s === 'done' ? 'notes made' : s ? 'unfinished' : 'no notes'}">${i}</button>`;
  }
  const d = S.sel, s = S.days[d]?.state, has = S.days[d]?.path, b = busy();
  const info = S.days[d], STEP_SHORT = ['collecting', 'combining', 'writing', 'tidying', 'simplifying', 'colours and fonts', 'saving to Drive'];
  const sub = s === 'done' ? `${info.topics} topics${info.drive === false ? ', not saved to Drive yet' : ''}` : s ? `Stopped while ${STEP_SHORT[info.at ?? 0]}` : d > t ? 'Not yet' : 'No notes yet';
  const act = s === 'done' ? `<button class="btn" data-read>Read ${nice(d)}</button>${info.drive === false ? `<button class="btn two" data-start ${b ? 'disabled' : ''}>Save to Google Drive</button>` : ''}<button class="btn two" data-again ${b ? 'disabled' : ''}>Make these notes again</button>`
    : `<button class="btn" data-start ${b ? 'disabled' : ''}>${s ? `Continue from ${STEP_SHORT[info.at ?? 0]}` : `Make notes for ${nice(d)}`}</button>${has ? '<button class="btn two" data-read>Read what is ready</button>' : ''}`;
  const hint = b ? 'A run is in progress. You can start another when it ends.' : d === t && ist().getUTCHours() < 17 && !s ? 'The websites usually post in the late afternoon, so today may still be empty.' : s === 'done' ? '' : 'Takes about 30 to 45 minutes. You can close the app.';
  el.innerHTML = `${S.err ? `<p class="err" role="alert">${esc(S.err)}</p>` : ''}
  <section class="cal card"><header><button data-m="-1" aria-label="Previous month">${I.left}</button><h2>${new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' })}</h2><button data-m="1" aria-label="Next month" ${S.month >= t.slice(0, 7) ? 'disabled' : ''}>${I.right}</button></header><div class="grid">${g}</div><div class="key"><span><i class="k1"></i>Made</span><span><i class="k2"></i>Unfinished</span><span><i></i>Missed</span></div></section>
  <section class="card pick-day"><p class="eyebrow">${new Date(d + 'T00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' })}</p><h2>${nice(d, true)}</h2><p class="mute">${sub}</p><div class="stack" style="gap:10px;margin-top:14px">${act}${hint ? `<p class="mute small" style="text-align:center">${hint}</p>` : ''}</div></section>
  ${S.daily == null ? '' : `<div class="card daily"><span><b>Every day at 9:15 pm</b><br><span class="mute small">${S.daily ? 'Starts by itself' : 'Off'}</span></span><button class="sw" role="switch" aria-checked="${S.daily}" aria-label="Make notes every day at 9:15 pm"><i></i></button></div>`}
  <button data-out class="link">Disconnect this device</button>`;
  el.onclick = e => {
    const q = e.target.closest('button'); if (!q) return;
    if (q.dataset.day) { S.sel = q.dataset.day; drawMake(); $(`[data-day="${S.sel}"]`, el).focus(); }
    else if (q.dataset.m) { S.month = iso(new Date(Date.UTC(y, m - 1 + +q.dataset.m, 1))).slice(0, 7); drawMake(); }
    else if ('read' in q.dataset) go(`read/${d}/0`);
    else if ('start' in q.dataset) start(d, false);
    else if ('again' in q.dataset) ask(`Make ${nice(d)} again?`, 'This replaces the notes you have for this day, here and in Google Drive.', 'Make again', () => start(d, true));
    else if (q.classList.contains('sw')) toggleDaily();
    else if ('out' in q.dataset) ask('Disconnect this device?', 'You will need the access token to connect again. Your notes stay in GitHub and Drive.', 'Disconnect', () => { store.set('token', null); store.set('index', null); caches?.delete('notes'); location.hash = ''; location.reload(); });
  };
}
function drawProgress() {
  const el = $('#main'), l = S.live, open = $('.log', el)?.open;
  const err = S.err ? `<p class="err" role="alert">${esc(S.err)}</p>` : '';
  if (S.pending) { el.innerHTML = `${err}<section class="card hero"><div class="ring" style="--p:2"><div><b>…</b><small>starting</small></div></div><div><p class="eyebrow">Starting</p><h1>${nice(S.pending.date)}</h1><p class="mute">This takes a minute or two.</p></div></section><section class="card"><ol class="list steps">${STEPS.map(s => `<li>${s}</li>`).join('')}</ol></section>`; return; }
  if (!l) { el.innerHTML = `${err}<section class="card empty"><h1>Progress</h1><p class="mute">No run yet. Pick a day on the calendar to make its notes.</p></section>`; return; }
  const st = l.state, on = st === 'running', bad = st === 'stopped', n = l.total || 0, c = Math.min(l.count || 0, n), verb = { 1: 'Combining', 2: 'Writing', 4: 'Simplifying' }[l.step];
  const sub = st === 'done' ? (l.message || 'All done.') : bad ? (n && verb ? `Stopped with ${n - c} topics left` : 'Stopped') : S.stopping ? 'Stopping' : verb && n ? `${verb} topic ${Math.min(c + 1, n)} of ${n}` : STEPS[l.step] || '';
  if (!on) S.stopping = false;
  const bar = n && verb && st !== 'done' ? `<div class="bar" role="img" aria-label="${c} of ${n} topics">${Array.from({ length: n }, (_, i) => `<i class="${i < c ? 'd' : i === c ? (bad ? 'x' : 'n') : ''}"></i>`).join('')}</div>` : '';
  const steps = STEPS.map((s, i) => `<li class="${i < l.step ? 'd' : i === l.step ? (bad ? 'x' : 'n') : ''}"><span>${s}${i === l.step && n && verb ? `<small>${c} done, ${n - c} to go</small>` : ''}</span></li>`).join('');
  const tp = l.topics || [], partial = (l.step > 2 || tp.some(x => x.s === 2));
  const pct = st === 'done' ? 1 : n && verb ? c / n : l.step / 7;
  const ring = `<div class="ring ${bad ? 'bad' : st === 'done' ? 'ok' : ''}" style="--p:${(pct * 100).toFixed(1)}" role="img" aria-label="${Math.round(pct * 100)} percent"><div><b>${st === 'done' ? '✓' : n && verb ? c : l.step + 1}</b><small>${st === 'done' ? 'done' : n && verb ? `of ${n} topics` : `step of 7`}</small></div></div>`;
  el.innerHTML = `${err}<section class="card hero">${ring}<div><p class="eyebrow">${st === 'done' ? 'Finished' : bad ? 'Stopped' : 'Running'}</p><h1>${nice(l.date)}</h1><p class="${bad ? 'red' : 'mute'}" role="status">${esc(sub)}</p></div></section>${bar}
  ${bad && l.message ? `<div class="card note">${esc(l.message)}</div>` : ''}
  ${on && l.current ? `<div class="now"><span class="small">${l.step === 0 ? 'Collecting from' : verb === 'Combining' ? 'Combining now' : 'Writing now'}</span><strong>${esc(l.current)}</strong></div>` : ''}
  ${(l.warnings || []).length ? `<div class="card small">${l.warnings.map(w => `<p style="padding:4px 0">${esc(w)}</p>`).join('')}</div>` : ''}
  <div class="cols"><section class="card" aria-label="Steps"><ol class="list steps">${steps}</ol></section>${tp.length ? `<section class="card" aria-label="Topics"><ol class="list topics">${tp.map(x => `<li class="${x.s === 2 ? 'd' : x.s === 1 && on ? 'n' : ''}"><span>${esc(x.t)}</span></li>`).join('')}</ol></section>` : ''}</div>
  <div class="row">${bad ? `<button class="btn" data-c>Continue</button>` : ''}${partial || st === 'done' ? `<button class="btn ${st === 'done' ? '' : 'two'}" data-r>${st === 'done' ? `Read ${nice(l.date)}` : 'Read what is ready'}</button>` : ''}${on ? `<button class="btn two stop" data-s ${S.stopping ? 'disabled' : ''}>Stop</button>` : ''}</div>
  <details class="card log" ${open ? 'open' : ''}><summary>Full log</summary><pre>${esc((l.log || []).join('\n'))}</pre></details>`;
  const on1 = (q, f) => { const b = $(q, el); if (b) b.onclick = f; };
  on1('[data-c]', () => start(l.date, false)); on1('[data-s]', stop); on1('[data-r]', () => { S.book = null; go(`read/${l.date}/0`); });
}

// ---------- reading ----------
async function openBook(date) {
  if (S.book?.date === date) return;
  const key = `https://notes.local/${S.repo}/${date}`, box = await globalThis.caches?.open('notes').catch(() => null);
  const live = S.live?.date === date && (S.live.state === 'running' || !S.days[date]?.path);
  let md;
  try {
    md = live ? await file('notes.md', 'live') : S.days[date]?.path ? await file(S.days[date].path) : null;
    if (md && !live) box?.put(key, new Response(md)).catch(() => {});
  } catch (e) { const c = !e.status && await box?.match(key); if (!c) throw e; md = await c.text(); }
  if (!md) throw new Error(`There are no notes for ${nice(date)} yet.`);
  const heads = [...md.matchAll(/^## \*\*(\d+)\.\s*(.*?)\*\*.*$/gm)];
  const topics = heads.map((h, i) => ({ t: h[2].trim(), md: md.slice(h.index + h[0].length, heads[i + 1]?.index ?? md.length) }));
  const day = md.slice(0, heads[0]?.index ?? md.length).split('<!-- GRADIENT TITLE')[0];
  if (/<!--\s*(HERO IMAGE|CALENDAR)/.test(day)) topics.unshift({ t: 'On this day', md: day, day: true });
  S.book = { date, topics };
}
async function drawRead(date, at) {
  const el = $('#main');
  if (!date) { date = Object.keys(S.days).filter(d => S.days[d].path).pop(); if (date) return location.replace(`#read/${date}/0`); el.innerHTML = '<h1>Read</h1><p>No notes yet. Pick a day on the calendar to make some.</p>'; return; }
  if (S.book?.date !== date) el.innerHTML = `<p class="mute" role="status">Opening ${nice(date)}</p>`;
  try { await openBook(date); } catch (e) { el.innerHTML = `<h1>${nice(date)}</h1><p class="err" role="alert">${esc(e.message)}</p>`; return; }
  if (!location.hash.startsWith(`#read/${date}/`)) return;
  const T = S.book.topics, i = S.at = Math.min(Math.max(at | 0, 0), T.length - 1), off = T[0]?.day ? 1 : 0, nt = T.length - off, num = k => T[k].day ? '' : k + 1 - off;
  const side = (k, w, ic) => T[k] ? `<button class="nextbtn ${w === 'Next' ? 'fwd' : ''}" data-at="${k}">${w === 'Back' ? ic : ''}<span><small>${w}</small>${esc(T[k].t)}</span>${w === 'Next' ? ic : ''}</button>` : '<span></span>';
  el.innerHTML = `<div class="rhead"><div><p class="eyebrow">${nice(date, true)}</p><p class="count">${T[i].day ? 'Before the topics' : `Topic ${num(i)} of ${nt}`}</p></div><button class="chip" data-all>${I.list}All topics</button></div><div class="dots" aria-hidden="true">${T.map((x, k) => `<i class="${k === i ? 'on' : ''}${x.day ? ' day' : ''}"></i>`).join('')}</div><article class="page ${T[i].day ? 'otd' : ''}"><div class="prose"><h1>${esc(T[i].t)}</h1></div></article><div class="pager">${side(i - 1, 'Back', I.left)}${side(i + 1, 'Next', I.right)}</div>`;
  const { node, sections } = renderTopic(T[i].md, { hero: T[i].day }); $('.prose', el).append(node); pill(sections); enter(el);
  const to = k => go(`read/${date}/${k}`);
  el.onclick = e => {
    const a = e.target.closest('a[href^="#"]'); if (a && el.contains(a)) return e.preventDefault();
    const b = e.target.closest('[data-at]'); if (b) to(+b.dataset.at);
    if (e.target.closest('[data-all]')) {
      dlg.innerHTML = `<h2>${nice(date)}</h2><p class="mute small" style="margin:-6px 0 10px">${nt} topics</p>${T.map((x, k) => `<button class="pick" data-k="${k}" ${k === i ? 'aria-current="true"' : ''}><span class="n">${x.day ? '★' : num(k)}</span>${esc(x.t)}</button>`).join('')}`;
      dlg.onclick = v => { const k = v.target.dataset?.k; if (k != null || v.target === dlg) { dlg.close(); dlg.onclick = null; if (k != null) to(+k); } }; dlg.showModal();
    }
  };
  scrollTo(0, 0);
}

// ---------- loop ----------
function enter(el) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
function draw() {
  if (!S.token) return; shell(); drawMake();
  if (S.view !== 'read') dropPill();
  document.body.dataset.view = S.view;
  document.querySelectorAll('nav button').forEach(b => b.dataset.go === S.view || (S.view === 'make' && b.dataset.go === 'progress' && innerWidth >= 900) ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'));
  if (S.view !== 'read') { $('#main').onclick = null; const was = S.shown; drawProgress(); if (was !== S.view) enter($('#main')); }
  S.shown = S.view;
}
function route() { const [v, d, i] = location.hash.slice(1).split('/'); S.view = ['progress', 'read'].includes(v) ? v : 'make'; draw(); if (S.view === 'read') drawRead(/^\d{4}-\d\d-\d\d$/.test(d) && d, i); }
let timer, inflight;
async function tick() {
  clearTimeout(timer); if (!S.token || inflight) return; inflight = true;
  if (!document.hidden) { const b = JSON.stringify([S.live, S.pending, S.days]); try { await loadLive(); } catch (e) { if (e.status === 401) { S.token = null; store.set('token', null); inflight = false; return setup(e.message); } } if (b !== JSON.stringify([S.live, S.pending, S.days])) draw(); }
  inflight = false; timer = setTimeout(tick, busy() ? 10000 : 60000);
}
async function boot() {
  S.sel = ist().getUTCHours() < 17 ? iso(new Date(ist() - 864e5)) : today(); S.month = S.sel.slice(0, 7);
  app.innerHTML = '<p class="setup" role="status">Opening your notes</p>';
  try { await loadDays(); } catch (e) { if (e.status === 401) { S.token = null; store.set('token', null); return setup(e.message); } S.err = e.message; }
  await Promise.all([api('').then(r => S.branch = r.default_branch).catch(() => {}), api('/actions/workflows/daily.yml').then(w => S.daily = w.state === 'active').catch(() => {}), loadLive().catch(() => {})]);
  route(); tick();
}
addEventListener('hashchange', () => { if (S.token) route(); });
addEventListener('visibilitychange', () => { if (!document.hidden) tick(); });
marked.use({ gfm: true, breaks: true });   // Obsidian shows single line breaks
navigator.serviceWorker?.register('sw.js').catch(() => {});
const preset = location.hash.match(/^#repo=([\w.-]+\/[\w.-]+)$/); if (preset) { S.repo = preset[1]; history.replaceState(null, '', location.pathname); }
S.token && S.repo ? boot() : setup();
