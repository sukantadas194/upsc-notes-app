'use strict';
/* Reader extras: Obsidian-style callouts, image carousel + zoom viewer, section pill, settings, theme. */

// ---------- settings ----------
const PREFS_KEY = 'prefs';
const Prefs = Object.assign({ theme: 'system', pillSize: 48, pillAlpha: 0.9, pillY: 0.45 }, (() => { try { return JSON.parse(localStorage.getItem(PREFS_KEY)) || {}; } catch { return {}; } })());
function savePrefs() { try { localStorage.setItem(PREFS_KEY, JSON.stringify(Prefs)); } catch {} }
function applyTheme() {
  const dark = Prefs.theme === 'dark' || (Prefs.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#000000' : '#F3F5FA');
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
applyTheme();

// ---------- Obsidian callouts ----------
const CALLOUT = {
  note: ['8,109,221', 'pencil'], info: ['8,109,221', 'info'], todo: ['8,109,221', 'check-circle'],
  abstract: ['0,191,188', 'clipboard'], summary: ['0,191,188', 'clipboard'], tldr: ['0,191,188', 'clipboard'],
  tip: ['0,191,188', 'flame'], hint: ['0,191,188', 'flame'], important: ['0,191,188', 'flame'],
  success: ['8,185,78', 'check'], check: ['8,185,78', 'check'], done: ['8,185,78', 'check'],
  question: ['236,117,0', 'help'], help: ['236,117,0', 'help'], faq: ['236,117,0', 'help'],
  warning: ['236,117,0', 'alert'], caution: ['236,117,0', 'alert'], attention: ['236,117,0', 'alert'],
  failure: ['233,49,71', 'x'], fail: ['233,49,71', 'x'], missing: ['233,49,71', 'x'],
  danger: ['233,49,71', 'zap'], error: ['233,49,71', 'zap'], bug: ['233,49,71', 'bug'],
  example: ['120,82,238', 'list'], quote: ['158,158,158', 'quote'], cite: ['158,158,158', 'quote']
};
const CI = { // lucide icons, as in Obsidian
  pencil: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  'check-circle': '<path d="M22 11.1V12a10 10 0 1 1-5.9-9.1"/><path d="M22 4 12 14l-3-3"/>',
  clipboard: '<rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.2.4-2.3 1-3.4.3 1.6 1.2 2.9 2.5 2.9z"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  alert: '<path d="m21.7 18-8-14a2 2 0 0 0-3.4 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3z"/><path d="M12 9v4M12 17h.01"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>', zap: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  bug: '<rect x="8" y="6" width="8" height="14" rx="4"/><path d="M19 7l-3 2M5 7l3 2M19 19l-3-2M5 19l3-2M20 13h-4M4 13h4M10 4l1 2M14 4l-1 2"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  quote: '<path d="M3 21c3 0 7-1 7-8V5c0-1.3-.8-2-2-2H4c-1.3 0-2 .8-2 2v6c0 1.3.8 2 2 2h2c0 4-2 5-3 5zM15 21c3 0 7-1 7-8V5c0-1.3-.8-2-2-2h-4c-1.3 0-2 .8-2 2v6c0 1.3.8 2 2 2h2c0 4-2 5-3 5z"/>'
};
const svg = (p, c = '') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${p}</svg>`;

// Close <div>s a snippet opens, so its content stays inside its own box.
function balance(html) {
  const open = (html.match(/<div\b/gi) || []).length, shut = (html.match(/<\/div>/gi) || []).length;
  return open > shut ? html + '</div>'.repeat(open - shut) : html;
}
// Markdown -> HTML with "> [!type]- Title" blocks as Obsidian callouts (nested ones too).
function mdToHtml(md) {
  const lines = md.split('\n'), out = [], parts = [];
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*>\s*\[!(\w+)\]([+-]?)\s*(.*)$/);
    if (!m) { out.push(lines[i]); continue; }
    const body = [];
    while (i + 1 < lines.length && /^\s*>/.test(lines[i + 1])) body.push(lines[++i].replace(/^\s*> ?/, ''));
    const type = m[1].toLowerCase(), [rgb, icon] = CALLOUT[type] || CALLOUT.note, fold = m[2];
    const title = m[3].trim() ? marked.parseInline(m[3].trim()) : type[0].toUpperCase() + type.slice(1);
    const inner = balance(mdToHtml(body.join('\n')));
    const head = `${svg(CI[icon], 'ci')}<span class="callout-title-inner">${title}</span>${fold ? svg('<path d="m6 9 6 6 6-6"/>', 'fold') : ''}`;
    parts.push(fold
      ? `<details class="callout" style="--c:${rgb}" ${fold === '+' ? 'open' : ''}><summary class="callout-title">${head}</summary><div class="callout-content">${inner}</div></details>`
      : `<div class="callout" style="--c:${rgb}"><div class="callout-title">${head}</div><div class="callout-content">${inner}</div></div>`);
    out.push('', `<!--CALLOUT${parts.length - 1}-->`, '');
  }
  return marked.parse(out.join('\n')).replace(/<!--CALLOUT(\d+)-->/g, (_, k) => parts[k]);
}

// ---------- rendering a topic ----------
const SECTION_NAMES = [
  [/^why in news/i, 'Why in News?'], [/^key highlights/i, 'Key Highlights'], [/^key details/i, 'Key Details / Background'],
  [/^challenges/i, 'Challenges'], [/^way forward/i, 'Way Forward'], [/^📌?\s*upsc relevance/i, 'UPSC Relevance'],
  [/^upsc one-liner/i, 'UPSC One-Liner'], [/^upsc pyqs/i, 'UPSC PYQs'], [/^sources consulted/i, 'Sources']
];
function renderTopic(md, { hero } = {}) {
  md = md.replace(/^(\s{4,})(?=<)/gm, '').replace(/End of Notes for .*/g, '');
  const html = DOMPurify.sanitize(balance(mdToHtml(md)), { FORBID_TAGS: ['style', 'form', 'input', 'iframe', 'script'], ADD_ATTR: ['open'], RETURN_DOM_FRAGMENT: true });
  const box = document.createElement('div'); box.append(html);
  box.querySelectorAll('[style]').forEach(e => { if (/fixed|sticky/.test(e.style.position)) e.style.position = 'static'; });
  box.querySelectorAll('a[href^=http]').forEach(a => { a.target = '_blank'; a.rel = 'noopener noreferrer'; });
  box.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => e.preventDefault()));
  // hero image (date banner) keeps its full-width layout
  if (hero) box.querySelectorAll('img[alt="Daily Study Motivation"]').forEach(i => i.closest('div')?.classList.add('hero-banner'));
  // images: main image + gallery -> one carousel
  const gallery = box.querySelector('.topic-gallery');
  const imgs = [...box.querySelectorAll('img')].filter(i => !i.closest('.hero-banner') && !i.closest('.callout'));
  const set = gallery ? [imgs.find(i => !gallery.contains(i)), ...gallery.querySelectorAll('img')].filter(Boolean) : imgs.slice(0, 1);
  if (set.length) {
    const first = set[0], car = carousel(set.map(i => ({ src: i.getAttribute('src'), alt: i.getAttribute('alt') || '' })));
    first.replaceWith(car); gallery?.remove();
    set.slice(1).forEach(i => i.isConnected && i.remove());
  }
  box.querySelectorAll('img').forEach(prepImg);
  // section anchors for the pill
  const secs = [];
  box.querySelectorAll('p, h1, h2, h3, h4, strong').forEach(el => {
    const t = el.textContent.replace(/^[^\p{L}📌]+/u, '').trim();
    if (t.length > 40 || el.closest('.callout, li')) return;
    const hit = SECTION_NAMES.find(([re]) => re.test(t));
    if (!hit || secs.some(s => s.name === hit[1])) return;
    const target = el.closest('p, h1, h2, h3, h4, div') || el;
    target.id = 'sec-' + secs.length; target.classList.add('sec'); secs.push({ name: hit[1], id: target.id });
  });
  markSubheads(box);
  return { node: box, sections: secs };
}
// Every sub heading of a topic gets one look: same size, serif, underlined (as "Key Highlights").
function markSubheads(box) {
  const out = el => !el.closest('.callout, li, blockquote, table, .hero-banner, [style*="position:absolute"]');
  box.querySelectorAll('p').forEach(p => {
    const sp = p.querySelector(':scope > span[style*="border-bottom"]');
    const t = p.textContent.trim();
    if (out(p) && (sp && t.length < 60 || /^✅?\s*UPSC One-Liner$|^Sources Consulted:?$/.test(t))) {
      p.classList.add('subhead');
      if (!sp) wrapUl(p);
    }
  });
  box.querySelectorAll('h2, h3, h4, h5').forEach(h => { if (out(h)) { h.classList.add('subhead'); wrapUl(h); } });
}
function wrapUl(el) {
  if (el.querySelector('.ul')) return;
  const span = document.createElement('span'); span.className = 'ul';
  const nodes = [...el.childNodes]; let lead = '';
  if (nodes[0]?.nodeType === 3) { const m = nodes[0].textContent.match(/^[^\p{L}\p{N}]+/u); if (m && m[0].trim()) { lead = m[0]; nodes[0].textContent = nodes[0].textContent.slice(m[0].length); } }
  nodes.forEach(n => span.append(n)); el.textContent = lead; el.append(span);
}
function prepImg(i) {
  i.loading = 'lazy'; i.decoding = 'async'; i.referrerPolicy = 'no-referrer';
  i.onerror = () => { const s = i.closest('.slide'); (s || i).remove(); s && refreshCarousels(); };
  if (!i.closest('.hero-banner, .slide')) { i.classList.add('zoomable'); i.onclick = () => viewer([{ src: i.src, alt: i.alt }], 0); }
}

// ---------- carousel ----------
function carousel(list) {
  const el = document.createElement('div'); el.className = 'carousel'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Images');
  el.innerHTML = `<div class="track">${list.map((x, k) => `<figure class="slide"><img src="${esc(x.src)}" alt="${esc(x.alt)}" data-k="${k}"></figure>`).join('')}</div><div class="cdots"></div>`;
  const track = el.querySelector('.track');
  track.addEventListener('click', e => { const im = e.target.closest('img'); if (im) viewer([...track.querySelectorAll('img')].map(x => ({ src: x.src, alt: x.alt })), [...track.querySelectorAll('img')].indexOf(im)); });
  track.addEventListener('scroll', () => markDot(el), { passive: true });
  requestAnimationFrame(() => refreshCarousels());
  return el;
}
function markDot(el) {
  const t = el.querySelector('.track'), n = t.children.length, k = Math.round(t.scrollLeft / Math.max(1, t.clientWidth));
  el.querySelectorAll('.cd').forEach((d, j) => d.classList.toggle('on', j === Math.min(k, n - 1)));
}
function refreshCarousels() {
  document.querySelectorAll('.carousel').forEach(el => {
    const t = el.querySelector('.track'), n = t.children.length;
    if (!n) return el.remove();
    el.querySelector('.cdots').innerHTML = n > 1 ? Array.from({ length: n }, (_, k) => `<button class="cd" aria-label="Image ${k + 1} of ${n}"></button>`).join('') : '';
    el.querySelectorAll('.cd').forEach((b, k) => b.onclick = () => t.scrollTo({ left: k * t.clientWidth, behavior: 'smooth' }));
    el.classList.toggle('single', n < 2); markDot(el);
  });
}

// ---------- full-screen viewer: swipe, pinch / double-tap zoom, pan ----------
function viewer(list, start) {
  const v = document.createElement('div'); v.className = 'viewer'; v.setAttribute('role', 'dialog'); v.setAttribute('aria-label', 'Image viewer');
  v.innerHTML = `<button class="vclose" aria-label="Close">${svg('<path d="M18 6 6 18M6 6l12 12"/>')}</button><div class="vcount"></div><div class="vstage"><img alt=""></div>
    ${list.length > 1 ? `<button class="vnav prev" aria-label="Previous image">${svg('<path d="M14.5 6l-6 6 6 6"/>')}</button><button class="vnav next" aria-label="Next image">${svg('<path d="M9.5 6l6 6-6 6"/>')}</button>` : ''}`;
  document.body.append(v); document.body.classList.add('noscroll');
  const img = v.querySelector('img'), stage = v.querySelector('.vstage');
  let k = start, s = 1, x = 0, y = 0;
  const set = () => { img.style.transform = `translate(${x}px,${y}px) scale(${s})`; };
  const show = (j, dir = 0) => {
    k = (j + list.length) % list.length; s = 1; x = y = 0; set();
    img.classList.remove('in-l', 'in-r'); void img.offsetWidth; if (dir) img.classList.add(dir > 0 ? 'in-r' : 'in-l');
    img.src = list[k].src; img.alt = list[k].alt; v.querySelector('.vcount').textContent = list.length > 1 ? `${k + 1} / ${list.length}` : '';
  };
  const close = () => { v.classList.add('out'); document.body.classList.remove('noscroll'); setTimeout(() => v.remove(), 200); removeEventListener('keydown', key); };
  const key = e => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') show(k + 1, 1); if (e.key === 'ArrowLeft') show(k - 1, -1); };
  addEventListener('keydown', key);
  v.querySelector('.vclose').onclick = close;
  v.querySelector('.prev')?.addEventListener('click', () => show(k - 1, -1));
  v.querySelector('.next')?.addEventListener('click', () => show(k + 1, 1));
  const pts = new Map(); let base = null, lastTap = 0;
  stage.addEventListener('pointerdown', e => { stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); base = { pts: new Map([...pts].map(([i, p]) => [i, { ...p }])), s, x, y }; img.style.transition = 'none'; });
  stage.addEventListener('pointermove', e => {
    if (!pts.has(e.pointerId) || !base) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const a = [...pts.values()], b = [...base.pts.values()];
    if (a.length >= 2 && b.length >= 2) {
      const d = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
      s = Math.min(5, Math.max(1, base.s * d(a[0], a[1]) / d(b[0], b[1]))); set();
    } else if (a.length === 1 && b.length) {
      const dx = a[0].x - b[0].x, dy = a[0].y - b[0].y;
      if (s > 1) { x = base.x + dx; y = base.y + dy; } else { x = dx; y = Math.max(0, dy) * .6; v.style.setProperty('--fade', 1 - Math.min(.6, Math.max(0, dy) / 400)); }
      set();
    }
  });
  const end = e => {
    const was = pts.get(e.pointerId), b0 = base?.pts.get(e.pointerId); pts.delete(e.pointerId);
    img.style.transition = '';
    if (pts.size) { base = { pts: new Map([...pts].map(([i, p]) => [i, { ...p }])), s, x, y }; return; }
    const dx = was && b0 ? was.x - b0.x : 0, dy = was && b0 ? was.y - b0.y : 0;
    v.style.removeProperty('--fade');
    if (s <= 1.02) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) {                         // tap
        if (Date.now() - lastTap < 300) { s = 2.5; x = y = 0; set(); lastTap = 0; return; }
        lastTap = Date.now(); if (e.target === stage) setTimeout(() => lastTap && Date.now() - lastTap >= 290 && close(), 300); x = y = 0; set(); return;
      }
      if (dy > 120 && Math.abs(dy) > Math.abs(dx)) return close();
      if (Math.abs(dx) > 60 && list.length > 1) return show(k + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      s = 1; x = y = 0; set();
    } else if (Math.abs(dx) < 8 && Math.abs(dy) < 8 && Date.now() - lastTap < 300) { s = 1; x = y = 0; set(); lastTap = 0; }
    else lastTap = Date.now();
  };
  stage.addEventListener('pointerup', end); stage.addEventListener('pointercancel', end);
  stage.addEventListener('wheel', e => { e.preventDefault(); s = Math.min(5, Math.max(1, s * (e.deltaY < 0 ? 1.15 : .87))); if (s === 1) x = y = 0; set(); }, { passive: false });
  show(start);
  v.querySelector('.vclose').focus();
}

// ---------- section pill ----------
let pillEl;
function pill(sections) {
  pillEl?.remove(); pillEl = null;
  if (!sections.length) return;
  const p = document.createElement('div'); p.className = 'pill'; pillEl = p;
  p.innerHTML = `<button class="pill-handle" aria-label="Jump to a section" aria-expanded="false"><i></i><i></i><i></i></button>
    <div class="pill-card" role="menu"><p class="pill-h">Jump to</p>${sections.map(s => `<button role="menuitem" data-id="${s.id}">${esc(s.name)}</button>`).join('')}</div>`;
  document.body.append(p); stylePill();
  const h = p.querySelector('.pill-handle');
  let drag = null, moved = false;
  h.addEventListener('pointerdown', e => { h.setPointerCapture(e.pointerId); drag = { y: e.clientY, top: p.getBoundingClientRect().top }; moved = false; });
  h.addEventListener('pointermove', e => {
    if (!drag) return; const dy = e.clientY - drag.y; if (Math.abs(dy) > 6) moved = true;
    if (moved) { const top = Math.min(innerHeight - p.offsetHeight - 90, Math.max(60, drag.top + dy)); Prefs.pillY = top / innerHeight; p.style.top = top + 'px'; p.classList.add('dragging'); }
  });
  h.addEventListener('pointerup', () => { p.classList.remove('dragging'); if (moved) savePrefs(); else toggle(); drag = null; });
  const toggle = force => { const on = force ?? !p.classList.contains('open'); p.classList.toggle('open', on); h.setAttribute('aria-expanded', on); };
  p.querySelector('.pill-card').addEventListener('click', e => {
    const id = e.target.closest('[data-id]')?.dataset.id; if (!id) return;
    const t = document.getElementById(id), d = t?.closest('details'); if (d) d.open = true;
    t?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    t?.classList.remove('flash'); void t?.offsetWidth; t?.classList.add('flash'); toggle(false);
  });
  document.addEventListener('pointerdown', e => { if (pillEl === p && !p.contains(e.target)) toggle(false); });
}
function stylePill() {
  if (!pillEl) return;
  pillEl.style.setProperty('--ps', Prefs.pillSize + 'px'); pillEl.style.setProperty('--pa', Prefs.pillAlpha);
  pillEl.style.top = Math.min(innerHeight - Prefs.pillSize * 2.2 - 90, Math.max(60, Prefs.pillY * innerHeight)) + 'px';
}
function dropPill() { pillEl?.remove(); pillEl = null; }
addEventListener('resize', stylePill);

// ---------- settings sheet ----------
function openSettings() {
  const d = document.getElementById('dlg');
  const seg = (v, l) => `<button class="seg ${Prefs.theme === v ? 'on' : ''}" data-theme="${v}" aria-pressed="${Prefs.theme === v}">${l}</button>`;
  d.innerHTML = `<h2>Settings</h2>
   <p class="lbl">Theme</p><div class="segs">${seg('system', 'Auto')}${seg('light', 'Light')}${seg('dark', 'AMOLED')}</div>
   <p class="lbl">Section pill</p>
   <div class="pill-preview" aria-hidden="true"><div class="pill demo"><span class="pill-handle"><i></i><i></i><i></i></span></div><span class="mute small">Live preview. Drag the pill up or down on a topic page to move it.</span></div>
   <label class="rng">Size <input type="range" min="32" max="72" step="2" value="${Prefs.pillSize}" data-k="pillSize"><output>${Prefs.pillSize}px</output></label>
   <label class="rng">Visibility <input type="range" min="0.25" max="1" step="0.05" value="${Prefs.pillAlpha}" data-k="pillAlpha"><output>${Math.round(Prefs.pillAlpha * 100)}%</output></label>
   <div class="row" style="margin-top:16px"><button class="btn" data-done>Done</button></div>`;
  const demo = d.querySelector('.pill.demo');
  const paint = () => { demo.style.setProperty('--ps', Prefs.pillSize + 'px'); demo.style.setProperty('--pa', Prefs.pillAlpha); stylePill(); };
  paint();
  d.oninput = e => { const k = e.target.dataset.k; if (!k) return; Prefs[k] = +e.target.value; e.target.nextElementSibling.textContent = k === 'pillSize' ? Prefs[k] + 'px' : Math.round(Prefs[k] * 100) + '%'; paint(); savePrefs(); };
  d.onclick = e => {
    const t = e.target.closest('[data-theme]'); if (t) { Prefs.theme = t.dataset.theme; savePrefs(); applyTheme(); d.querySelectorAll('.seg').forEach(b => { b.classList.toggle('on', b === t); b.setAttribute('aria-pressed', b === t); }); }
    if (e.target.closest('[data-done]') || e.target === d) { d.close(); d.onclick = d.oninput = null; }
  };
  d.showModal();
}
