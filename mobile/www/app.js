/* Exxplainer 360 — Mobile App (matches real e360 classroom tutor & UI)
   - Exact 1-to-1 page split with index.html (d1: 24 pages, d2: 8 pages)
   - Classroom tutor audio (read first + explain) using audio/dX/k/h/tXX.mp3
   - Animated SVG presentation slides (lesson.film[s]) + pulled diagrams
   - Exact per-sentence speech-bubble pop-up with pointer arrow & 4-option bar
   - Collapsible bottom-middle Tutor Orb <-> Full frosted-glass player
   - Auto-hiding header & compact floating dock while reading
   - Welcome sign-in/up gate + Profile name & photo upload */

const REMOTE_ORIGIN = 'https://exxplainer360.pages.dev';
const SB_URL = 'https://jvyguspplasdmgwpiyri.supabase.co';
const SB_KEY = 'sb_publishable_gv4DILSMKl9JaObZku-etw_cbeqVfM0';
// e360set belongs to the website (different value formats); the app keeps its own settings in e360app.
const AKEYS = ['e360done', 'e360pos', 'e360rev', 'e360days', 'e360set', 'e360case', 'e360profile', 'e360app'];
const NATIVE = !!window.Capacitor?.isNativePlatform?.();
const BUILD = window.E360_BUILD || 0; // written by mobile/scripts/prepare-www.sh; 0 when run from source
const Updater = NATIVE ? window.Capacitor?.Plugins?.CapacitorUpdater : null;
const UPD = { busy: false, queued: 0, held: null };
const AUTH_RETURN = NATIVE ? 'dev.exxplainer360.app://login' : `${REMOTE_ORIGIN}/`;
const SB_TOKEN = 'sb-jvyguspplasdmgwpiyri-auth-token';
const EX = ['quiz','sort','dnd','order','cloze','hotspot','scenario','balance','costcalc','think','examq','flash','reflect','timeline','tabs'];
const PAUSE = ['quiz','sort','dnd','order','cloze','hotspot','scenario','think','balance','costcalc','examq','reflect'];
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];
const ABBR = /\b(etc|reg|regs|s|e\.g|i\.e|No|ss|para|cf|vs|Mr|Dr|St)\.$/i;

const COURSES = [
  { id: 'nebosh', title: 'NEBOSH International Diploma', desc: '3 books, classroom tutor per chapter, slides & exam practice.', col: '#1934CF', live: true },
  { id: 'igc', title: 'NEBOSH IGC', desc: 'Practical management & workplace hazards guide.', col: '#1f6f64', live: false },
  { id: 'fire', title: 'Fire safety', desc: 'Prevention, detection, evacuation & legal duties.', col: '#a24f33', live: false },
  { id: 'const', title: 'Construction safety', desc: 'Site hazards, lifting, excavations & CDM control.', col: '#b7791f', live: false },
  { id: 'risk', title: 'Risk assessment essentials', desc: 'Hands-on templates and real scoring walkthroughs.', col: '#5b4bb7', live: false },
  { id: 'env', title: 'Environmental management', desc: 'Pollution control, waste duties & ISO 14001.', col: '#2f7d3a', live: false },
];

const readJSON = (k, fb) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

// One-off clean-up: earlier builds saved app settings under the website's key, and chapters in localStorage.
{
  const old = readJSON('e360set', null);
  if (old && (typeof old.size === 'string' || old.font === 'book' || old.font === 'plain')) {
    if (!readJSON('e360app', null)) writeJSON('e360app', old);
    try { localStorage.removeItem('e360set'); } catch {}
  }
  try { Object.keys(localStorage).filter(k => /^e360live_(lesson_|refs|search)/.test(k)).forEach(k => localStorage.removeItem(k)); } catch {}
}

let C = readJSON('e360live_course', null) || window.COURSE || { units: [] };
let L = readJSON('e360live_lessons', null) || window.LESSONS || [];
let U = Object.fromEntries(C.units.map(u => [u.id, u]));

const STATE = {
  screen: 'home',
  unitTab: 'id1',
  lessonId: L[0]?.id || 'd1',
  pageIdx: 0,
  pages: [],
  lessonsCache: {},
  refs: null,
  searchIndex: null,
  cards: [],
  queue: null,
  cardFlipped: false,
  reviewedToday: 0,
  caseId: L[0]?.id || 'd1',
  caseOpenDoc: 0,
  casePick: null,
  caseErr: {},
  quizAnswers: {},
  tabsActive: {},
  thinkOpen: {},
  dndPick: null,
  dndPlaced: {},
  done: readJSON('e360done', {}),
  pos: readJSON('e360pos', {}),
  rev: readJSON('e360rev', {}),
  days: readJSON('e360days', []),
  cs: readJSON('e360case', {}),
  profile: Object.assign({ name: '', photo: '' }, readJSON('e360profile', {})),
  set: Object.assign({
    theme: 'light', paper: 'default', font: 'book', size: 'md',
    style: 'tutor', readfirst: true, slides: true, pauseEx: true, explain: true, rate: 1,
  }, readJSON('e360app', {})),
  aiBusy: {},
  sbUser: null,
  sbc: null,
  lastSent: '',
  gateMode: 'up',
  activeExplainEl: null,
  activeExplainKey: null,
  activeExplainRange: null,
};

/* Audio / Tutor runtime state */
const AU = {
  on: false, state: 'idle', page: 0, idx: 0, items: [], run: 0,
  exp: false, expT: null, ctx: null, raf: 0, lastCue: -1,
  boardKey: '', boardHidden: false, boardTimers: [],
};
const audioEl = new Audio();
audioEl.preload = 'auto';

const $ = (s) => document.querySelector(s);
const $$ = (s) => Array.from(document.querySelectorAll(s));

let toastTimer = null;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

function fmtTime(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function streakCount() {
  if (!Array.isArray(STATE.days) || !STATE.days.length) return 0;
  const set = new Set(STATE.days);
  let d = new Date(), n = 0;
  for (let i = 0; i < 60; i++) {
    const k = d.toISOString().slice(0, 10);
    if (set.has(k)) { n++; d.setDate(d.getDate() - 1); }
    else if (i === 0) d.setDate(d.getDate() - 1);
    else break;
  }
  return n;
}
function markStudiedToday() {
  const k = new Date().toISOString().slice(0, 10);
  if (!Array.isArray(STATE.days)) STATE.days = [];
  if (!STATE.days.includes(k)) {
    STATE.days.push(k);
    writeJSON('e360days', STATE.days);
  }
}

function avatarInitial() {
  const src = (STATE.profile.name || STATE.sbUser?.email || 'E').trim();
  return src[0].toUpperCase();
}
function renderAvatarInner() {
  if (STATE.profile.photo) return `<img src="${STATE.profile.photo}" alt="Profile" />`;
  return esc(avatarInitial());
}

/* ---------- Settings ---------- */
function applySettings() {
  const r = document.documentElement;
  r.dataset.theme = STATE.set.theme || 'light';
  r.dataset.paper = STATE.set.paper || 'default';
  r.dataset.readerFont = STATE.set.font || 'book';
  r.dataset.readerSize = STATE.set.size || 'md';
  writeJSON('e360app', STATE.set);
  $$('[data-set-theme]').forEach(b => b.classList.toggle('active', b.dataset.setTheme === STATE.set.theme));
  $$('[data-set-paper]').forEach(b => b.classList.toggle('active', b.dataset.setPaper === STATE.set.paper));
  $$('[data-set-size]').forEach(b => b.classList.toggle('active', b.dataset.setSize === STATE.set.size));
  $$('[data-set-font]').forEach(b => b.classList.toggle('active', b.dataset.setFont === STATE.set.font));
  $$('[data-set-style]').forEach(b => b.classList.toggle('active', b.dataset.setStyle === (STATE.set.style || 'tutor')));
  $$('[data-sw]').forEach(b => b.classList.toggle('on', !!STATE.set[b.dataset.sw]));
}

function openSheet(id) {
  document.getElementById(id).classList.add('open');
  if (id === 'searchSheet') {
    Promise.all([loadSearchIndex(), loadRefs()]).then(() => renderSearch($('#searchInput').value));
    setTimeout(() => $('#searchInput').focus(), 160);
  }
}
function closeSheet(id) { document.getElementById(id).classList.remove('open'); }

/* ---------- Live-First Data Loading (GitHub -> Cloudflare -> App automatically) ---------- */
const DATA_CACHE = 'e360-data';
const cacheReq = (key) => new Request(`${location.origin}/__data/${key}`);
async function fetchJSONWithFallback(remoteUrl, cacheKey, localUrl) {
  try {
    const res = await fetch(remoteUrl, { cache: 'no-store', signal: AbortSignal.timeout?.(12000) });
    if (res.ok) {
      const txt = await res.text(), json = JSON.parse(txt);
      try { await (await caches.open(DATA_CACHE)).put(cacheReq(cacheKey), new Response(txt)); } catch {}
      return json;
    }
  } catch {}
  try {
    const hit = await (await caches.open(DATA_CACHE)).match(cacheReq(cacheKey));
    if (hit) return await hit.json();
  } catch {}
  const local = await fetch(localUrl);
  if (!local.ok) throw new Error('not available offline');
  return local.json();
}
async function refreshCourseManifest(manual = false) {
  try {
    const res = await fetch(`${REMOTE_ORIGIN}/lessons.js?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('offline');
    const txt = await res.text();
    if (!txt.includes('window.COURSE') || !txt.includes('window.LESSONS')) throw new Error('bad manifest');
    const sandbox = {};
    new Function('window', txt)(sandbox);
    if (sandbox.COURSE?.units?.length && Array.isArray(sandbox.LESSONS)) {
      const changed = JSON.stringify(sandbox.LESSONS) !== JSON.stringify(L) || JSON.stringify(sandbox.COURSE) !== JSON.stringify(C);
      C = sandbox.COURSE;
      L = sandbox.LESSONS;
      U = Object.fromEntries(C.units.map(u => [u.id, u]));
      writeJSON('e360live_course', C);
      writeJSON('e360live_lessons', L);
      if (changed) {
        // Keep the chapter that is open on screen; everything else reloads when next needed.
        const keep = STATE.screen === 'reader' ? STATE.lessonId : STATE.screen === 'exam' ? STATE.caseId : null;
        STATE.lessonsCache = keep && STATE.lessonsCache[keep] ? { [keep]: STATE.lessonsCache[keep] } : {};
        STATE.cards = [];
        STATE.queue = null;
        STATE.refs = null;
        STATE.searchIndex = null;
        loadRefs();
        ensureCards().then(() => { if (STATE.screen === 'review') render(true); else updateChrome(); });
        if (['home', 'library', 'profile'].includes(STATE.screen)) render(true);
        if (manual) toast(`Updated! ${L.length} chapters available ✓`);
      } else if (manual) {
        toast('Already up to date ✓');
      }
      return true;
    }
  } catch {
    if (manual) toast('Could not check updates (offline)');
  }
  return false;
}
async function loadLesson(id, forceFresh = false) {
  if (!forceFresh && STATE.lessonsCache[id]) return STATE.lessonsCache[id];
  const meta = L.find(x => x.id === id);
  const ver = encodeURIComponent(meta?.v || meta?.date || Date.now());
  const data = await fetchJSONWithFallback(
    `${REMOTE_ORIGIN}/lessons/${id}.json?v=${ver}`,
    `lesson_${id}`,
    `data/lessons/${id}.json`
  );
  STATE.lessonsCache[id] = data;
  return data;
}
async function loadRefs() {
  if (STATE.refs) return STATE.refs;
  try {
    STATE.refs = await fetchJSONWithFallback(
      `${REMOTE_ORIGIN}/refs.json?v=${L.length}`,
      'refs',
      'data/refs.json'
    );
  } catch { STATE.refs = { gloss: [], cmdw: [] }; }
  return STATE.refs;
}
async function loadSearchIndex() {
  if (STATE.searchIndex) return STATE.searchIndex;
  try {
    STATE.searchIndex = await fetchJSONWithFallback(
      `${REMOTE_ORIGIN}/search.json?v=${L.length}`,
      'search',
      'data/search.json'
    );
  } catch { STATE.searchIndex = []; }
  return STATE.searchIndex;
}
async function ensureCards() {
  if (STATE.cards.length) return STATE.cards;
  const out = [];
  for (const l of L) {
    try {
      const data = await loadLesson(l.id);
      (data.blocks || []).forEach((b, k) => {
        // Same card ids as the website, so review progress is shared through the account.
        if (b.type === 'flash' && Array.isArray(b.items)) {
          b.items.forEach(([q, a], j) => out.push({ q, a, ch: `Chapter ${l.topic}`, id: `${l.id}-${k}-${j}` }));
        }
      });
    } catch {}
  }
  if (!out.length) {
    const refs = await loadRefs();
    (refs.gloss || []).slice(0, 12).forEach(g => out.push({ q: g.t, a: g.d, ch: 'Glossary', id: `g:${g.k}` }));
  }
  STATE.cards = out;
  STATE.queue = null;
  return out;
}

/* ---------- Spaced review (same e360rev format as the website: {cardId:{box,due}}) ---------- */
const DAY_MS = 864e5, REV_GAPS = [1, 3, 7, 14, 30];
const today0 = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime(); };
function allCards() {
  const extra = [];
  Object.entries(STATE.cs || {}).forEach(([cid, qs]) => Object.entries(qs || {}).forEach(([qid, S]) => {
    const l = L.find(x => x.id === cid);
    if (l && S?.rq?.f) extra.push({ id: `${cid}-case-${qid}`, q: `Case study: ${S.rq.f}`, a: (S.rq.a || []).map(p => `• ${p}`).join('\n'), ch: `Chapter ${l.topic}` });
  }));
  return STATE.cards.concat(extra);
}
const dueCards = () => allCards().filter(c => !STATE.rev[c.id] || STATE.rev[c.id].due <= today0());
function reviewQueue() {
  if (!STATE.queue) STATE.queue = dueCards();
  return STATE.queue;
}
function nextReview(card, rate) {
  const box = STATE.rev[card.id]?.box || 0;
  if (rate === 'Again') return { box: 0, days: 0 };
  if (rate === 'Hard') return { box, days: 1 };
  const nb = Math.min(5, box + (rate === 'Easy' ? 2 : 1));
  return { box: nb, days: REV_GAPS[nb - 1] };
}
function rateCard(rate) {
  const q = reviewQueue(), card = q.shift();
  if (!card) return;
  const n = nextReview(card, rate);
  STATE.rev[card.id] = { box: n.box, due: today0() + n.days * DAY_MS };
  writeJSON('e360rev', STATE.rev);
  if (!n.days) q.push(card);
  else STATE.reviewedToday++;
  STATE.cardFlipped = false;
  markStudiedToday();
  toast(n.days ? `Next review in ${n.days} day${n.days > 1 ? 's' : ''}` : 'You will see this card again shortly');
}

/* Exact 1-to-1 page split from index.html (d1 -> 24 pages, d2 -> 8 pages) */
function splitPages(lesson) {
  const pages = [];
  const blocks = lesson.blocks || [];
  blocks.forEach((b, k) => {
    const ex = EX.includes(b.type);
    const prev = k > 0 ? blocks[k - 1].type : null;
    const prevEx = prev && EX.includes(prev);
    const afterSec = prev === 'section';
    if (!pages.length || b.type === 'section' || ((ex || prevEx) && !afterSec)) pages.push([]);
    pages[pages.length - 1].push(k);
  });
  return pages;
}

/* ---------- Exact Sentence Detection + Speech-Bubble Pop-Up ---------- */
function sentenceAt(el, x, y) {
  let node = null, off = 0;
  if (document.caretPositionFromPoint) {
    const cp = document.caretPositionFromPoint(x, y);
    if (cp) { node = cp.offsetNode; off = cp.offset; }
  } else if (document.caretRangeFromPoint) {
    const cr = document.caretRangeFromPoint(x, y);
    if (cr) { node = cr.startContainer; off = cr.startOffset; }
  }
  if (!node || !el.contains(node) || node.nodeType !== 3) {
    const txt = (el.textContent || '').trim();
    const r = document.createRange();
    r.selectNodeContents(el);
    return { txt, range: r };
  }
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let full = '', base = 0, n;
  const nodes = [];
  while ((n = w.nextNode())) {
    if (n === node) base = full.length;
    nodes.push([n, full.length]);
    full += n.data;
  }
  const idx = base + off;
  // Find sentence boundaries
  let start = 0, end = full.length;
  for (let i = idx - 1; i >= 0; i--) {
    if (/[.!?]/.test(full[i]) && /\s/.test(full[i + 1] || '')) {
      const before = full.slice(Math.max(0, i - 6), i + 1);
      if (!ABBR.test(before)) { start = i + 1; break; }
    }
  }
  while (start < full.length && /\s/.test(full[start])) start++;
  for (let i = idx; i < full.length; i++) {
    if (/[.!?]/.test(full[i]) && (i === full.length - 1 || /\s/.test(full[i + 1]))) {
      const before = full.slice(Math.max(0, i - 6), i + 1);
      if (!ABBR.test(before)) { end = i + 1; break; }
    }
  }
  const locate = (pos) => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      if (pos >= nodes[i][1]) return [nodes[i][0], Math.min(pos - nodes[i][1], nodes[i][0].data.length)];
    }
    return [nodes[0][0], 0];
  };
  const range = document.createRange();
  const [sn, so] = locate(start);
  const [en, eo] = locate(end);
  range.setStart(sn, so);
  range.setEnd(en, eo);
  return { txt: full.slice(start, end).trim(), range };
}

function clearExplainPop() {
  try { window.CSS?.highlights?.delete('sent'); } catch {}
  $$('.para-on').forEach(x => x.classList.remove('para-on'));
  $$('.xw, .xbar').forEach(x => x.remove());
  document.body.classList.remove('xopen');
  STATE.activeExplainEl = null;
  STATE.activeExplainKey = null;
  STATE.activeExplainRange = null;
  STATE.activeExplainTxt = null;
}

function placeSpeechBubble(wrap, range, fallbackEl) {
  const rects = range ? [...range.getClientRects()].filter(r => r.width > 2) : [];
  const first = rects[0] || fallbackEl.getBoundingClientRect();
  const last = rects[rects.length - 1] || first;
  const ww = wrap.offsetWidth || 340;
  const wh = wrap.offsetHeight || 140;
  const headSafe = document.body.classList.contains('hide-chrome') ? 10 : 60;
  const below = (first.top - headSafe) < wh + 14;
  // Point arrow directly at the tapped sentence start word (like "Legislation" in screenshot!)
  const anchorX = below
    ? (last.left + Math.min(last.right, last.left + 120)) / 2
    : first.left + Math.min(48, first.width / 2);
  const left = Math.min(Math.max(12, anchorX - ww / 2), window.innerWidth - ww - 12);
  const top = below
    ? Math.min(window.innerHeight - wh - 90, last.bottom + 12)
    : Math.max(headSafe, first.top - wh - 12);
  const tx = Math.min(Math.max(24, anchorX - left), ww - 24);
  wrap.style.left = `${Math.round(left)}px`;
  wrap.style.top = `${Math.round(top)}px`;
  wrap.style.setProperty('--tx', `${Math.round(tx)}px`);
  wrap.classList.toggle('below', below);
}

const EX_KIND = { e: 'EXAMPLE', s: 'IN PLAIN WORDS', w: 'WHY IT MATTERS' };
const EX_ICONS = {
  e: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2V16h5v-.1c0-.8.4-1.5 1-2A6 6 0 0 0 12 3z"/></svg>',
  s: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/></svg>',
  w: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".8" fill="currentColor"/></svg>',
  tu: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13v-1a9 9 0 0 1 18 0v1"/><rect x="3" y="13" width="4.5" height="7" rx="1.6"/><rect x="16.5" y="13" width="4.5" height="7" rx="1.6"/></svg>',
};

function openExplainPop(el, hit, pre, mode = 'e') {
  if ($('.xw') && STATE.activeExplainTxt && STATE.activeExplainTxt === hit.txt) {
    clearExplainPop();
    return;
  }
  clearExplainPop();
  STATE.activeExplainEl = el;
  STATE.popScroll = $('#screen').scrollTop;
  STATE.activeExplainKey = el.closest('[data-x]')?.dataset.x || null;
  STATE.activeExplainRange = hit.range;
  STATE.activeExplainTxt = hit.txt;

  if (hit.range && window.Highlight && window.CSS?.highlights) {
    try { CSS.highlights.set('sent', new Highlight(hit.range)); } catch { el.classList.add('para-on'); }
  } else {
    el.classList.add('para-on');
  }

  const m = pre[mode] ? mode : (pre.e ? 'e' : (pre.s ? 's' : 'w'));
  const wrap = document.createElement('div');
  wrap.className = 'xw';
  wrap.innerHTML = `<div class="xpl"><button class="x-close" aria-label="Close">×</button><div class="kind">${EX_KIND[m]}</div><p></p><div class="lab">e360 author notes</div></div>`;
  wrap.querySelector('p').textContent = pre[m];
  wrap.querySelector('.x-close').onclick = (ev) => { ev.stopPropagation(); clearExplainPop(); };
  document.body.appendChild(wrap);
  placeSpeechBubble(wrap, hit.range, el);

  const bar = document.createElement('div');
  bar.className = 'xbar';
  const modes = ['e', 's', 'w'].filter(k => pre[k]);
  bar.innerHTML = modes.map(k => `<button data-xm="${k}" class="${k === m ? 'on' : ''}" aria-label="${EX_KIND[k]}">${EX_ICONS[k]}</button>`).join('')
    + `<span class="xsep"></span><button class="xtu" data-xm="tu">${EX_ICONS.tu}<span>Explain this section</span></button>`;
  bar.querySelectorAll('[data-xm]').forEach(btn => btn.onclick = (ev) => {
    ev.stopPropagation();
    const xm = btn.dataset.xm;
    if (xm === 'tu') {
      const key = STATE.activeExplainKey;
      clearExplainPop();
      explainHere(key);
    } else {
      bar.querySelectorAll('[data-xm]').forEach(b => b.classList.toggle('on', b.dataset.xm === xm));
      wrap.querySelector('.kind').textContent = EX_KIND[xm];
      wrap.querySelector('p').textContent = pre[xm];
      requestAnimationFrame(() => placeSpeechBubble(wrap, hit.range, el));
    }
  });
  document.body.appendChild(bar);
  document.body.classList.add('xopen');
}

function openTermPop(df, term) {
  const def = term?.d || df.dataset.d;
  if (!def) return;
  clearExplainPop();
  let range = null;
  try {
    range = document.createRange();
    range.selectNodeContents(df);
    if (window.Highlight && window.CSS?.highlights) CSS.highlights.set('sent', new Highlight(range));
  } catch {}
  STATE.activeExplainEl = df;
  STATE.activeExplainRange = range;
  STATE.popScroll = $('#screen').scrollTop;
  const nm = (term?.t || df.textContent).trim();
  const wrap = document.createElement('div');
  wrap.className = 'xw';
  wrap.innerHTML = `<div class="xpl"><button class="x-close" aria-label="Close">×</button><div class="kind">Glossary</div><p class="xt">${esc(nm.charAt(0).toUpperCase() + nm.slice(1))}</p><p>${esc(def)}</p></div>`;
  wrap.querySelector('.x-close').onclick = (ev) => { ev.stopPropagation(); clearExplainPop(); };
  document.body.appendChild(wrap);
  placeSpeechBubble(wrap, range, df);
  document.body.classList.add('xopen');
}

/* ---------- Classroom Animated SVG Slide Board ---------- */
const FC = { blue:'#2b4c9b', teal:'#1f6f64', terr:'#a24f33', gold:'#c98f00', ink:'#1e2328', mute:'#6b7177' };
const ICO = {
  coins:'<ellipse cx="50" cy="74" rx="30" ry="10"/><path d="M20 74V62M80 74V62"/><ellipse cx="50" cy="62" rx="30" ry="10"/><path d="M20 62V50M80 62V50"/><ellipse cx="50" cy="50" rx="30" ry="10"/><path d="M24 30h52M50 18v24"/>',
  eyeoff:'<path d="M10 50s15-26 40-26 40 26 40 26-15 26-40 26-40-26-40-26z"/><circle cx="50" cy="50" r="11"/><path d="M18 18l64 64"/>',
  gavel:'<rect x="34" y="14" width="40" height="22" rx="4" transform="rotate(35 54 25)"/><path d="M44 42L18 78"/><path d="M50 84h36"/>',
  warn:'<path d="M50 10L94 88H6z" fill="currentColor" stroke="none"/><path d="M50 38v24" stroke="#fff" stroke-width="9"/><circle cx="50" cy="74" r="5" fill="#fff" stroke="none"/>',
  target:'<circle cx="46" cy="54" r="34"/><circle cx="46" cy="54" r="20"/><circle cx="46" cy="54" r="5" fill="currentColor"/><path d="M46 54L86 14M74 14h12v12"/>',
  ruler:'<rect x="8" y="36" width="84" height="28" rx="4"/><path d="M20 36v12M32 36v8M44 36v12M56 36v8M68 36v12M80 36v8"/>',
  check:'<circle cx="50" cy="50" r="36"/><path d="M32 51l12 12 24-26"/>',
  building:'<rect x="22" y="14" width="56" height="74"/><path d="M34 28h8M58 28h8M34 44h8M58 44h8M34 60h8M58 60h8M44 88V74h12v14"/>',
  flag:'<path d="M24 90V12"/><path d="M24 16h52l-10 16 10 16H24"/>',
  book:'<path d="M50 24c-10-8-26-8-36-4v62c10-4 26-4 36 4 10-8 26-8 36-4V20c-10-4-26-4-36 4zM50 24v62"/>',
  receipt:'<path d="M26 10h48v80l-8-6-8 6-8-6-8 6-8-6-8 6z"/><path d="M36 30h28M36 44h28M36 58h18"/>',
  clock:'<circle cx="50" cy="50" r="36"/><path d="M50 28v24l16 10"/>',
};
const wrapT = (txt, max) => {
  const w = String(txt || '').split(' '), out = [];
  let l = '';
  w.forEach(x => { if ((l + ' ' + x).trim().length > max) { out.push(l); l = x; } else l = (l + ' ' + x).trim(); });
  if (l) out.push(l);
  return out;
};
function feHTML(e, child) {
  const cls = child ? '' : 'fe';
  const idA = child ? '' : ` data-fe="${esc(e.id)}"`;
  const col = FC[e.color] || e.color || FC.ink;
  switch (e.k) {
    case 'text': {
      const lines = e.w ? wrapT(e.txt, e.w) : [e.txt];
      return `<text class="${cls}"${idA} x="${e.x}" y="${e.y}" text-anchor="${e.anchor || 'middle'}" font-size="${e.size || 40}" font-weight="${e.weight || 700}" font-family="${e.font === 'sans' ? 'Inter,system-ui,sans-serif' : 'Source Serif 4,Georgia,serif'}" fill="${col}">${lines.map((l, i) => `<tspan x="${e.x}" dy="${i ? 1.25 : 0}em">${esc(l)}</tspan>`).join('')}</text>`;
    }
    case 'box': {
      const ic = e.icon && ICO[e.icon] ? `<g transform="translate(${e.x + 22},${e.y + 20}) scale(.6)" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" color="${col}">${ICO[e.icon]}</g>` : '';
      const avail = e.w - (e.icon ? 118 : 36);
      let fs = 28, tl = [e.title || ''];
      if (tl[0].length * fs * 0.58 > avail) { fs = Math.max(22, Math.min(28, Math.floor(avail / (tl[0].length * 0.58)))); if (tl[0].length * fs * 0.58 > avail) { fs = 26; tl = wrapT(e.title, Math.floor(avail / (fs * 0.58))); } }
      const tx = e.icon ? e.x + 96 : e.x + e.w / 2, an = e.icon ? 'start' : 'middle';
      const sub = e.sub ? wrapT(e.sub, Math.max(12, Math.floor((e.w - 44) / 11.5))) : [];
      const titleY = e.icon ? e.y + 60 : (sub.length ? e.y + 46 : e.y + e.h / 2 + 10 - (tl.length - 1) * fs * 0.6);
      const subY = (e.icon ? e.y + 110 : e.y + 82) + (tl.length - 1) * fs * 1.15;
      const sx = e.icon ? e.x + 24 : e.x + e.w / 2, san = e.icon ? 'start' : 'middle';
      return `<g class="${cls}"${idA}><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="18" fill="${col}" fill-opacity=".09" stroke="${col}" stroke-width="2.5"/>${ic}<text x="${tx}" y="${titleY}" text-anchor="${an}" font-size="${fs}" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="${col}">${tl.map((l, i) => `<tspan x="${tx}" dy="${i ? 1.15 : 0}em">${esc(l)}</tspan>`).join('')}</text>${sub.length ? `<text x="${sx}" y="${subY}" text-anchor="${san}" font-size="21" font-family="Inter,system-ui,sans-serif" fill="#3b4148">${sub.map((l, i) => `<tspan x="${sx}" dy="${i ? 1.35 : 0}em">${esc(l)}</tspan>`).join('')}</text>` : ''}</g>`;
    }
    case 'pill': return `<g class="${cls}"${idA}><rect x="${e.x - e.w / 2}" y="${e.y - 34}" width="${e.w}" height="68" rx="34" fill="${col}"/><text x="${e.x}" y="${e.y + 9}" text-anchor="middle" font-size="25" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="#fff">${esc(e.txt)}</text></g>`;
    case 'panel': return `<g><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.h / 2}" fill="${col}"/><text x="${e.x + e.w / 2}" y="${e.y + e.h / 2 + 9}" text-anchor="middle" font-size="25" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="#fff">${esc(e.txt)}</text></g>`;
    case 'rect': return `<rect class="${cls}"${idA} x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.rx || 0}" fill="${col}"/>`;
    case 'line': return `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="${col}" stroke-width="3"/>`;
    case 'dot': return `<circle class="${cls}"${idA} cx="${e.x}" cy="${e.y}" r="${e.r}" fill="#fff" stroke="${col}" stroke-width="7"/>`;
    case 'grad': return `<rect class="${cls}"${idA} x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.h / 2}" fill="url(#fg)"/>`;
    case 'arrow': return `<path class="${cls}"${idA} d="${e.d}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" marker-end="url(#fa)"/>`;
    case 'icon': return `<g class="${cls}"${idA}><g transform="translate(${e.x - e.s / 2},${e.y - e.s / 2}) scale(${e.s / 100})" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" color="${col}">${ICO[e.name] || ''}</g></g>`;
    case 'group': return `<g class="${cls}"${idA} style="transform-origin:${e.ox}px ${e.oy}px">${(e.items || []).map(c => feHTML(c, true)).join('')}</g>`;
    case 'check': return `<g class="${cls}"${idA}><circle cx="${e.x}" cy="${e.y}" r="26" fill="${FC.teal}" fill-opacity=".12" stroke="${FC.teal}" stroke-width="3"/><path d="M${e.x - 12} ${e.y}l9 9 16-18" fill="none" stroke="${FC.teal}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><text x="${e.x + 50}" y="${e.y + 10}" font-size="29" font-weight="600" font-family="Inter,system-ui,sans-serif" fill="${FC.ink}">${esc(e.txt)}</text></g>`;
  }
  return '';
}
function sceneSVG(sc) {
  return `<svg viewBox="0 0 1280 720" role="img" aria-label="${esc(sc.title || '')}"><defs><linearGradient id="fg" x1="0" x2="1"><stop offset="0" stop-color="${FC.teal}"/><stop offset=".5" stop-color="${FC.gold}"/><stop offset="1" stop-color="${FC.blue}"/></linearGradient><marker id="fa" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="${FC.mute}"/></marker></defs>${(sc.els || []).map(e => feHTML(e)).join('')}</svg>`;
}

function hideBoard() {
  AU.boardTimers.forEach(clearTimeout);
  AU.boardTimers = [];
  AU.boardKey = '';
  $('#tutorBoard').classList.add('hidden');
  document.body.classList.remove('has-board');
}
function showBoard(item) {
  if (!STATE.set.slides || AU.boardHidden || !item || (item.s == null && item.pull == null)) {
    hideBoard();
    return;
  }
  const lesson = STATE.lessonsCache[STATE.lessonId];
  const board = $('#tutorBoard');
  const content = $('#boardContent');
  const label = $('#boardLabel');

  if (item.pull != null) {
    const key = `p${item.pull}`;
    if (AU.boardKey === key) return;
    const src = document.getElementById(`b${item.pull}`);
    if (!src) return;
    const clone = src.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    clone.querySelector('figcaption')?.remove();
    content.innerHTML = '';
    content.appendChild(clone);
    label.textContent = 'From the chapter';
    board.classList.remove('hidden');
    document.body.classList.add('has-board');
    AU.boardKey = key;
    return;
  }

  const sc = lesson?.film?.[item.s];
  if (!sc) { hideBoard(); return; }
  const key = `s${item.s}`;
  if (AU.boardKey !== key) {
    AU.boardTimers.forEach(clearTimeout);
    AU.boardTimers = [];
    content.innerHTML = sceneSVG(sc);
    label.textContent = `Slide · ${sc.title}`;
    board.classList.remove('hidden');
    document.body.classList.add('has-board');
    AU.boardKey = key;
  }
  const svg = content.querySelector('svg');
  if (!svg || !Array.isArray(sc.lines)) return;
  sc.lines.forEach((line, i) => {
    const t = setTimeout(() => {
      (line.show || []).forEach(id => svg.querySelector(`[data-fe="${id}"]`)?.classList.add('in'));
      (line.dim || []).forEach(id => svg.querySelector(`[data-fe="${id}"]`)?.classList.add('dim'));
      (line.undim || []).forEach(id => svg.querySelector(`[data-fe="${id}"]`)?.classList.remove('dim'));
    }, 120 + i * 520);
    AU.boardTimers.push(t);
  });
}

/* ---------- True Classroom Tutor Audio Engine (1-to-1 with index.html) ---------- */
function buildTutorItems(lesson, pgIdx) {
  const ks = STATE.pages[pgIdx] || [];
  const items = [];
  const readFirst = STATE.set.readfirst !== false;
  for (const k of ks) {
    const b = lesson.blocks[k];
    if (!b) continue;
    const isEx = PAUSE.includes(b.type);
    const segs = (lesson.tutor || []).filter(x => x.k === k);
    if (segs.length && STATE.set.style !== 'read') {
      segs.forEach(sg => {
        if (sg.x && readFirst) {
          items.push({ mode: 'read', k, x: sg.x, ex: false, kind: b.type });
        }
        items.push({ mode: sg.x ? 'explain' : 'talk', k, x: sg.x || null, t: sg.t || '', s: sg.s, u: sg.u, pull: sg.pull ? k : null, ex: isEx, kind: b.type });
      });
    } else if (EX.includes(b.type)) {
      items.push({ mode: 'ex', k, ex: isEx, kind: b.type });
    }
  }
  return items;
}

function getRecTrack(lesson, pgIdx) {
  const a = lesson?.audio;
  if (!a) return null;
  const v = a.voices?.[a.def] || Object.values(a.voices || {})[0];
  if (!v) return null;
  if (STATE.set.style === 'read') return v.pages?.[pgIdx] || null;
  return (STATE.set.readfirst !== false ? v.tutor : v.tutor0)?.[pgIdx] || v.pages?.[pgIdx] || null;
}
function getRecList(lesson) {
  const a = lesson?.audio;
  const v = a?.voices?.[a.def] || Object.values(a?.voices || {})[0];
  if (!v) return null;
  if (STATE.set.style === 'read') return v.pages;
  return STATE.set.readfirst !== false ? v.tutor : v.tutor0;
}

function highlightItem(item) {
  try { CSS.highlights?.delete('tts'); CSS.highlights?.delete('ttsx'); } catch {}
  $$('.tutor-hl').forEach(x => x.classList.remove('tutor-hl'));
  if (!item) return;
  const box = document.getElementById(`b${item.k}`);
  if (!box) return;
  const target = (item.x && box.querySelector(`[data-x="${item.x}"]`)) || box.querySelector('h2') || box;
  if (target) {
    if (window.Highlight && window.CSS?.highlights && item.x) {
      const els = [...box.querySelectorAll(`[data-x="${item.x}"]`)];
      if (els.length) {
        const r = document.createRange();
        r.setStartBefore(els[0]);
        r.setEndAfter(els[els.length - 1]);
        try { CSS.highlights.set(item.mode === 'explain' ? 'ttsx' : 'tts', new Highlight(r)); } catch { target.classList.add('tutor-hl'); }
      }
    } else {
      target.classList.add('tutor-hl');
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }
}

function setPlayerExpanded(on) {
  AU.exp = !!on && AU.on;
  document.body.classList.toggle('pexp', AU.exp);
  clearTimeout(AU.expT);
  if (AU.exp && AU.state === 'playing') armAutoCollapse();
}
function armAutoCollapse() {
  clearTimeout(AU.expT);
  AU.expT = setTimeout(() => {
    if (AU.exp && AU.state === 'playing') setPlayerExpanded(false);
  }, 8000);
}

let fbAudioEl = null;
function playFeedback(kind) {
  try { if (fbAudioEl) fbAudioEl.pause(); } catch {}
  const localSrc = `audio/fb/h/${kind}.mp3`;
  const fb = new Audio(localSrc);
  fbAudioEl = fb;
  fb.playbackRate = STATE.set.rate || 1;
  fb.play().catch(() => {
    const remote = new Audio(`${REMOTE_ORIGIN}/audio/fb/h/${kind}.mp3`);
    fbAudioEl = remote;
    remote.playbackRate = STATE.set.rate || 1;
    remote.play().catch(() => {});
  });
}
const pickOkFeedback = () => ['ok1', 'ok2', 'ok3'][Math.floor(Math.random() * 3)];

function stopTutor() {
  AU.run++;
  cancelAnimationFrame(AU.raf);
  audioEl.pause();
  AU.on = false;
  AU.state = 'idle';
  AU.exp = false;
  clearTimeout(AU.expT);
  highlightItem(null);
  hideBoard();
  document.body.classList.remove('playing', 'pexp');
  updateOrbUI();
}

function pauseTutor() {
  AU.run++;
  cancelAnimationFrame(AU.raf);
  audioEl.pause();
  AU.state = 'paused';
  updateOrbUI();
}

function startTutorCueTick(run) {
  cancelAnimationFrame(AU.raf);
  const tick = () => {
    if (run !== AU.run || AU.state !== 'playing') return;
    const t = audioEl.currentTime;
    const cues = AU.ctx?.c || [];
    let ci = 0;
    for (let i = 0; i < cues.length; i++) {
      if (cues[i] <= t + 0.08) ci = i;
      else break;
    }
    if (ci !== AU.lastCue) {
      AU.lastCue = ci;
      AU.idx = ci;
      const item = AU.items[ci];
      if (item) {
        highlightItem(item);
        if (STATE.set.style !== 'read') showBoard(item);
      }
      updateOrbUI();
    }
    updateAudioTimes();
    if (!audioEl.paused) AU.raf = requestAnimationFrame(tick);
  };
  AU.raf = requestAnimationFrame(tick);
}

/* The website sends audio only from the beginning, so jumping into a file that is still arriving lands at the start.
   To start part-way through, fetch the whole file first. Keeps the last few pages in memory. */
const AUDIO_FILES = new Map();
async function wholeAudio(url) {
  if (AUDIO_FILES.has(url)) return AUDIO_FILES.get(url);
  const res = await fetch(url);
  if (!res.ok) throw new Error('audio');
  const src = URL.createObjectURL(await res.blob());
  AUDIO_FILES.set(url, src);
  if (AUDIO_FILES.size > 6) {
    const old = [...AUDIO_FILES.keys()].find(k => k !== url && k !== AU.srcFor);
    URL.revokeObjectURL(AUDIO_FILES.get(old));
    AUDIO_FILES.delete(old);
  }
  return src;
}

async function playPage(pgIdx, startIdx = 0, autoExpand = false, overrideSec = null) {
  const lesson = STATE.lessonsCache[STATE.lessonId];
  if (!lesson) return;
  if (pgIdx !== STATE.pageIdx) {
    STATE.pageIdx = pgIdx;
    STATE.pos[lesson.id] = { p: pgIdx, n: STATE.pages.length, t: Date.now() };
    writeJSON('e360pos', STATE.pos);
    render();
  }
  const track = getRecTrack(lesson, pgIdx);
  if (!track || !track.f) {
    toast('No audio track for this page');
    return;
  }
  const run = ++AU.run;
  AU.on = true;
  AU.page = pgIdx;
  AU.idx = startIdx;
  AU.lastCue = -1;
  AU.boardHidden = false;
  AU.ctx = track;
  AU.items = buildTutorItems(lesson, pgIdx);
  AU.state = 'playing';
  document.body.classList.add('playing');
  setPlayerExpanded(autoExpand);

  const url = `${REMOTE_ORIGIN}/${track.f}`;
  const startAt = overrideSec != null ? overrideSec : ((track.c && track.c[startIdx]) || 0);
  const applySeek = () => {
    if (run !== AU.run) return;
    if (startAt > 0.05) {
      try { audioEl.currentTime = startAt; } catch {}
    }
    audioEl.playbackRate = STATE.set.rate || 1;
  };
  const go = () => {
    if (run !== AU.run) return;
    applySeek();
    audioEl.play().then(() => {
      // Double-check seek after play starts (some Android WebViews reset to 0 on first play)
      if (startAt > 0.05 && Math.abs((audioEl.currentTime || 0) - startAt) > 1.2) {
        try { audioEl.currentTime = startAt; } catch {}
      }
      updateOrbUI();
      startTutorCueTick(run);
    }).catch(() => {
      AU.state = 'paused';
      toast('Audio needs internet connection');
      updateOrbUI();
    });
  };
  const same = AU.srcFor === url && !audioEl.error;
  if (same && (AU.srcFull || startAt <= 0.05 || Math.abs(audioEl.currentTime - startAt) < 0.05)) {
    if (audioEl.readyState >= 1) go(); else audioEl.onloadedmetadata = go;
  } else {
    audioEl.pause();
    const load = (src, full) => {
      if (run !== AU.run) return;
      AU.srcFor = url;
      AU.srcFull = full;
      audioEl.onloadedmetadata = go;
      audioEl.src = src;
      audioEl.load();
    };
    if (startAt <= 0.05 && !AUDIO_FILES.has(url)) load(url, false);
    else wholeAudio(url).then(src => load(src, true)).catch(() => load(url, false));
  }
  audioEl.onerror = () => {
    if (run !== AU.run) return;
    cancelAnimationFrame(AU.raf);
    AU.state = 'paused';
    toast('Audio needs an internet connection');
    updateOrbUI();
  };
  audioEl.onended = () => {
    if (run !== AU.run) return;
    const hasEx = (STATE.pages[pgIdx] || []).some(k => PAUSE.includes(lesson.blocks[k]?.type));
    if (hasEx && STATE.set.pauseEx) {
      AU.state = 'turn';
      highlightItem(null);
      updateOrbUI();
      return;
    }
    if (pgIdx < STATE.pages.length - 1) playPage(pgIdx + 1, 0, false);
    else stopTutor();
  };
}

function explainHere(key) {
  const lesson = STATE.lessonsCache[STATE.lessonId];
  if (!lesson) return;
  if (STATE.set.style === 'read') { STATE.set.style = 'tutor'; applySettings(); }
  if (!STATE.set.slides) { STATE.set.slides = true; applySettings(); }
  const items = buildTutorItems(lesson, STATE.pageIdx);
  let idx = items.findIndex(it => it.mode === 'explain' && it.x === key);
  if (idx < 0 && key) idx = items.findIndex(it => it.x === key);
  if (idx < 0) idx = 0;
  playPage(STATE.pageIdx, idx, false);
}

function updateAudioTimes() {
  if (AU.scrubbing) return;
  const lesson = STATE.lessonsCache[STATE.lessonId];
  const list = lesson && getRecList(lesson);
  if (list && list.every(x => x && x.d)) {
    const tot = list.reduce((a, x) => a + x.d, 0);
    const done = list.slice(0, AU.page).reduce((a, x) => a + x.d, 0) + Math.min(audioEl.currentTime || 0, list[AU.page]?.d || 0);
    const frac = Math.min(1, done / Math.max(1, tot));
    const rem = `-${fmtTime((tot - done) / (STATE.set.rate || 1))}`;
    $('#seekFill').style.width = `${(frac * 100).toFixed(2)}%`;
    const thumb = $('#seekThumb');
    if (thumb) thumb.style.left = `${(frac * 100).toFixed(2)}%`;
    $('#auElapsed').textContent = fmtTime(done);
    $('#auRemain').textContent = rem;
    $('#orbBar').style.strokeDashoffset = (100 - frac * 100).toFixed(2);
    $('#orbRemain').textContent = AU.on ? rem : 'Tutor';
  }
}

function updateOrbUI() {
  holdUpdateWhilePlaying();
  const orb = $('#tutorOrb');
  const ico = $('#orbIcon');
  const playing = AU.on && AU.state === 'playing';
  if (playing) {
    ico.innerHTML = '<svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z"/></svg>';
  } else if (AU.on) {
    ico.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  } else {
    ico.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="7" rx="1.5"/><rect x="17" y="14" width="4" height="7" rx="1.5"/></svg>';
  }
  orb.classList.toggle('pulse', AU.on && AU.state === 'turn');
  $('#auPlayIcon').innerHTML = playing ? '<path d="M6 5h4v14H6zM14 5h4v14h-4z"/>' : '<path d="M8 5v14l11-7z"/>';
  $('#speedBtn').textContent = `${STATE.set.rate || 1}×`;
  $('#auSlidesBtn').classList.toggle('on', !!STATE.set.slides);

  const curItem = AU.items[AU.idx];
  const lesson = STATE.lessonsCache[STATE.lessonId];
  const prefix = curItem?.mode === 'read' ? 'Reading · ' : curItem?.mode === 'explain' ? 'Explaining · ' : '';
  $('#auTitle').textContent = lesson ? `${prefix}${lesson.topic} ${lesson.topicTitle}` : 'Tutor';
  $('#auPage').textContent = `${AU.page + 1}/${STATE.pages.length || 1}`;
  const turnText = AU.state === 'turn' ? 'Exercise complete? Tap ▶ to continue to the next page.' : '';
  $('#auTurn').textContent = turnText;
  $('#auTurn').classList.toggle('hidden', !turnText);
  const tip = $('#orbTip');
  if (AU.on && AU.state === 'turn' && !AU.exp) {
    tip.textContent = 'Done? Next page ▶';
    tip.classList.remove('hidden');
  } else {
    tip.classList.add('hidden');
  }
  updateAudioTimes();
}

/* ---------- Supabase Auth & Sync ---------- */
function localBundle() {
  const o = {};
  AKEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v) o[k] = JSON.parse(v); } catch {} });
  return o;
}
function mergeBundles(a, b) {
  const o = { ...b, ...a };
  if (o.e360set && typeof o.e360set.size === 'string') delete o.e360set; // written by an earlier app build
  o.e360done = { ...(a.e360done || {}), ...(b.e360done || {}) };
  const pa = a.e360pos || {}, pb = b.e360pos || {};
  o.e360pos = { ...pa };
  Object.keys(pb).forEach(k => { if (!pa[k] || (pb[k].t || 0) > (pa[k].t || 0)) o.e360pos[k] = pb[k]; });
  if (a.e360days || b.e360days) o.e360days = [...new Set([...(Array.isArray(a.e360days) ? a.e360days : []), ...(Array.isArray(b.e360days) ? b.e360days : [])])];
  // Review cards: keep whichever copy is scheduled furthest ahead (the latest successful review).
  const ra = a.e360rev || {}, rb = b.e360rev || {};
  o.e360rev = { ...ra };
  Object.keys(rb).forEach(k => { if (!ra[k] || (rb[k].due || 0) > (ra[k].due || 0)) o.e360rev[k] = rb[k]; });
  const fa = a.e360profile || {}, fb = b.e360profile || {};
  o.e360profile = { name: fa.name || fb.name || '', photo: fa.photo || fb.photo || '' };
  // Case answers: newest edit of each question wins.
  const ca = a.e360case || {}, cb = b.e360case || {};
  o.e360case = {};
  new Set([...Object.keys(ca), ...Object.keys(cb)]).forEach(c => {
    const m = o.e360case[c] = { ...(ca[c] || {}) };
    Object.entries(cb[c] || {}).forEach(([q, v]) => { if (!m[q] || (v?.t || 0) > (m[q].t || 0)) m[q] = v; });
  });
  return o;
}
async function pushProgress(force) {
  if (!STATE.sbc || !STATE.sbUser || !STATE.pulled) return true;
  const data = localBundle(), j = JSON.stringify(data);
  if (!force && j === STATE.lastSent) return true;
  try {
    const { error } = await STATE.sbc.from('progress').upsert({ user_id: STATE.sbUser.id, data, updated_at: new Date().toISOString() });
    if (!error) STATE.lastSent = j;
    return !error;
  } catch { return false; }
}
async function pullProgress() {
  if (!STATE.sbc || !STATE.sbUser) return false;
  let row;
  try {
    const res = await STATE.sbc.from('progress').select('data').eq('user_id', STATE.sbUser.id).maybeSingle();
    if (res.error) return false;
    row = res.data;
  } catch { return false; }
  const local = localBundle();
  const merged = row?.data ? mergeBundles(local, row.data) : local;
  Object.entries(merged).forEach(([k, v]) => writeJSON(k, v));
  STATE.done = merged.e360done || {};
  STATE.pos = merged.e360pos || {};
  STATE.days = merged.e360days || [];
  STATE.cs = merged.e360case || {};
  STATE.rev = merged.e360rev || {};
  STATE.queue = null;
  if (merged.e360profile) STATE.profile = { ...STATE.profile, ...merged.e360profile };
  if (merged.e360app) { Object.assign(STATE.set, merged.e360app); applySettings(); }
  STATE.pulled = true;
  const sent = await pushProgress(true);
  // Never redraw under someone who is reading or typing.
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
  if (STATE.screen === 'reader' || typing) updateChrome(); else render(true);
  return sent;
}
function showAuthGateIfNeeded() {
  const show = !STATE.sbUser;
  if (show && AU.on) stopTutor();
  $('#authGate').classList.toggle('hidden', !show);
}
// A saved sign-in counts until Supabase says otherwise, so signed-in learners never see the gate flash (or get locked out offline).
const hasSavedSession = () => { try { return !!localStorage.getItem(SB_TOKEN); } catch { return false; } };
function setUser(user) {
  const was = STATE.sbUser?.id;
  STATE.sbUser = user || null;
  if (user && user.id !== was) {
    STATE.pulled = false;
    const nm = user.user_metadata?.full_name;
    if (nm && !STATE.profile.name) { STATE.profile.name = nm; writeJSON('e360profile', STATE.profile); }
    pullProgress();
  }
  if (user || !hasSavedSession()) showAuthGateIfNeeded();
  updateChrome();
}
function initSupabase() {
  const sc = document.createElement('script');
  sc.src = 'vendor/supabase.js';
  sc.onload = async () => {
    try {
      STATE.sbc = window.supabase.createClient(SB_URL, SB_KEY, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true }
      });
      // Fires again every time the app returns to the front, so setUser only acts when the account changes.
      STATE.sbc.auth.onAuthStateChange((ev, ses) => setTimeout(() => setUser(ses?.user), 0));
      const { data } = await STATE.sbc.auth.getSession();
      setUser(data?.session?.user);
    } catch {}
  };
  document.head.appendChild(sc);
}

/* ---------- Chrome ---------- */
function updateChrome() {
  const isReader = STATE.screen === 'reader';
  const curLesson = STATE.lessonsCache[STATE.lessonId];
  document.body.classList.toggle('in-reader', isReader);
  if (!isReader) {
    document.body.classList.remove('hide-chrome');
    hideBoard();
  }
  $('#pgDock').classList.toggle('hidden', !isReader);
  $('#backBtn').classList.toggle('hidden', !isReader);
  $('#brandBtn').disabled = isReader;
  $('#headerAvatarBtn').classList.toggle('hidden', isReader);
  $('#headerAvatarBtn').innerHTML = renderAvatarInner();

  if (isReader && curLesson) {
    $('#headerTitle').textContent = `${curLesson.topic} ${curLesson.topicTitle}`;
    $('#headerSub').textContent = `${U[curLesson.unit]?.code || 'DI1'} · Page ${STATE.pageIdx + 1} of ${STATE.pages.length || 1}`;
    $('#readingBar').style.width = `${Math.round(((STATE.pageIdx + 1) / Math.max(1, STATE.pages.length)) * 100)}%`;
    $('#pgLabel').textContent = `${STATE.pageIdx + 1}/${STATE.pages.length || 1}`;
    $('#prevPgBtn').disabled = STATE.pageIdx === 0;
    $('#nextPgBtn').textContent = STATE.pageIdx >= STATE.pages.length - 1 ? '✓' : '›';
  } else {
    $('#headerTitle').textContent = 'Exxplainer 360';
    $('#headerSub').textContent = 'Interactive learning platform';
    $('#readingBar').style.width = '0%';
  }

  $$('.nav-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === STATE.screen));
  const due = STATE.cards.length ? dueCards().length : 0;
  const badge = $('#reviewBadge');
  badge.classList.toggle('hidden', due === 0);
  badge.textContent = due;
  updateOrbUI();
}

/* ---------- Screen Renderers ---------- */
function renderHome() {
  const doneCount = L.filter(l => STATE.done[l.id]).length;
  const pct = L.length ? Math.round((doneCount / L.length) * 100) : 0;
  const resumeLesson = L.find(l => !STATE.done[l.id] && STATE.pos[l.id]?.p > 0) || L.find(l => !STATE.done[l.id]) || L[0];
  const resumePos = resumeLesson ? (STATE.pos[resumeLesson.id]?.p || 0) : 0;
  const streak = streakCount();
  const firstName = (STATE.profile.name || '').trim().split(' ')[0];

  return `<div class="stack">
    <section class="hero-card">
      <div class="hero-top">
        <span>${firstName ? `Welcome back, ${esc(firstName)}` : 'Continue learning'}</span>
        <span>${streak ? `${streak}-day streak` : `${L.length} chapters live`}</span>
      </div>
      <div>
        <div class="hero-kicker">${esc(U[resumeLesson.unit]?.code || 'DI1')} · Chapter ${esc(resumeLesson.topic)}</div>
        <h2 class="hero-title">${esc(resumeLesson.topicTitle)}</h2>
        <p class="hero-sub">${esc(resumeLesson.dek || resumeLesson.title)}</p>
      </div>
      <div>
        <div class="hero-meta">
          <span>NEBOSH Diploma · ${doneCount}/${L.length} completed</span>
          <span>${pct}%</span>
        </div>
        <div class="hero-bar"><div style="width:${Math.max(pct, 6)}%"></div></div>
      </div>
      <div class="hero-btns">
        <button class="btn-white" data-open-lesson="${resumeLesson.id}" data-open-page="${resumePos}">Resume chapter</button>
        <button class="btn-glass" data-listen-lesson="${resumeLesson.id}" data-open-page="${resumePos}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          Tutor
        </button>
      </div>
    </section>

    <section class="stat-row">
      <button class="stat-tile" data-goto="review">
        <div class="stat-num" style="color:var(--acc)">${STATE.cards.length || '—'}</div>
        <div class="stat-lbl">Recall cards</div>
      </button>
      <button class="stat-tile" data-goto="library">
        <div class="stat-num" style="color:var(--ok)">${L.length}</div>
        <div class="stat-lbl">Chapters live</div>
      </button>
      <button class="stat-tile" data-goto="exam">
        <div class="stat-num">${L.filter(l => l.hasCase || l.case).length}</div>
        <div class="stat-lbl">Case studies</div>
      </button>
    </section>

    <div class="section-hd">
      <h3>Catalogue</h3>
      <span>6 learning paths</span>
    </div>

    <div class="stack" style="gap:9px">
      ${COURSES.map(c => `
        <button class="course-card ${c.live ? '' : 'soon'}" ${c.live ? 'data-goto="library"' : ''}>
          <span class="badge-sq" style="background:${c.col}">${c.title.slice(0,2).toUpperCase()}</span>
          <div class="course-body">
            <p class="course-title">${esc(c.title)}</p>
            <p class="course-desc">${esc(c.desc)}</p>
            <span class="pill ${c.live ? 'live' : ''}">${c.live ? `${L.length} chapters out now` : 'Coming soon'}</span>
          </div>
        </button>
      `).join('')}
    </div>
  </div>`;
}

function renderLibrary() {
  const unit = U[STATE.unitTab] || C.units[0];
  const byTopic = Object.fromEntries(L.map(l => [l.topic, l]));
  const allTopics = (unit.los || []).flatMap(lo => lo.topics.map(t => ({ ...t, lo })));

  return `<div class="stack">
    <div>
      <div class="reader-kicker">NEBOSH International Diploma</div>
      <h2 class="serif" style="margin:3px 0 0;font-size:22px">Study books</h2>
    </div>
    <div class="seg">
      ${C.units.map(u => `<button class="${u.id === unit.id ? 'active' : ''}" data-unit="${u.id}">${esc(u.code)}</button>`).join('')}
    </div>
    <div class="aside-box">
      <div class="aside-lbl">${esc(unit.code)}</div>
      <div class="serif" style="font-size:15px;font-weight:700;margin-bottom:3px">${esc(unit.title)}</div>
      <div style="font-size:12px;color:var(--mute)">${esc(unit.blurb)}</div>
    </div>
    <div class="stack" style="gap:9px">
      ${allTopics.map(t => {
        const l = byTopic[t.n];
        const isDone = l && STATE.done[l.id];
        if (l) {
          const pInfo = STATE.pos[l.id];
          return `<div class="ch-card">
            <button class="ch-btn" data-open-lesson="${l.id}" data-open-page="${pInfo?.p || 0}">
              <div><span class="ch-code">${esc(t.n)}</span><span class="ch-title">${esc(t.t)}</span></div>
              <div class="ch-meta">${l.mins} min read · Classroom tutor &amp; slides</div>
            </button>
            <span class="pill ${isDone ? 'ok' : 'live'}">${isDone ? 'Done ✓' : 'Open'}</span>
          </div>`;
        }
        return `<div class="ch-card" style="opacity:0.65">
          <div class="ch-btn">
            <div><span class="ch-code">${esc(t.n)}</span><span class="ch-title">${esc(t.t)}</span></div>
            <div class="ch-meta">LO ${t.lo.n} · Coming soon</div>
          </div>
          <span class="pill">Soon</span>
        </div>`;
      }).join('')}
    </div>
  </div>`;
}

// Same test as the website: the measure is required unless the cost is grossly disproportionate to the risk.
const balanceVerdict = (st) => st.cost <= st.risk * 2.5
  ? { cls: 'ok', txt: 'Required. The cost is not grossly disproportionate to the risk, so the measure must be taken.' }
  : { cls: 'bad', txt: 'Probably not required. The cost is grossly disproportionate to a small risk. Record the judgement and look for a cheaper control.' };
// Same sums as the website: the policy excess is paid by the business, not the insurer.
const costSplit = (v) => {
  const n = (x) => Math.max(0, +v[x] || 0);
  return {
    insured: n('comp') + Math.max(0, n('dmg') - n('ex')),
    uninsured: n('days') * (n('wage') + n('cover') + n('prod')) + n('hrs') * n('rate') + Math.min(n('ex'), n('dmg')) + n('fine') + n('prem'),
  };
};

function renderBlock(b, k, lesson) {
  if (b.type === 'section') {
    return `<div class="reader-head">
      <div class="reader-kicker">${esc(lesson.topic)} · Page ${STATE.pageIdx + 1} of ${STATE.pages.length}</div>
      <h2>${esc(b.h)}</h2>
      <p class="reader-hint"><i>?</i>Stuck on a sentence? Tap it for a speech-bubble example and worked notes.</p>
    </div>`;
  }
  if (b.type === 'text') return b.html || '';
  if (b.type === 'aside') return `<div class="aside-box"><div class="aside-lbl">${esc(b.label || 'Note')}</div>${b.html || ''}</div>`;
  if (b.type === 'case') return `<div class="aside-box"><div class="aside-lbl">${esc(b.label || 'Case')}</div>${b.html || ''}</div>`;
  if (b.type === 'figure') return `<figure class="fig-box">${b.svg || ''}${b.cap ? `<figcaption>${esc(b.cap)}</figcaption>` : ''}</figure>`;
  if (b.type === 'stats') return `<div class="stat-row">${(b.items || []).map(i => `<div class="stat-tile"><div class="stat-num" style="color:var(--acc)">${esc(i[0])}</div><div class="stat-lbl">${esc(i[1])}</div></div>`).join('')}</div>`;
  if (b.type === 'steps') return `<div class="step-list">${(b.items || []).map((it, i) => `<div class="step-item"><span class="step-n">${i + 1}</span><div><b>${esc(it.h)}</b><div style="color:var(--mute);margin-top:2px">${esc(it.p)}</div></div></div>`).join('')}</div>`;
  if (b.type === 'table') return `<div class="tbl-wrap"><table>${b.head ? `<thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${(b.rows || []).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  if (b.type === 'tabs') {
    const key = `${lesson.id}:${k}`, act = STATE.tabsActive[key] || 0, item = b.items[act] || b.items[0];
    return `<div class="ex-card">${b.h ? `<div class="ex-kicker">${esc(b.h)}</div>` : ''}<div class="tab-strip">${b.items.map((it, i) => `<button class="tab-chip ${i === act ? 'active' : ''}" data-btab="${key}:${i}">${esc(it.label)}</button>`).join('')}</div><div style="font-size:13.5px;line-height:1.55">${item?.html || ''}</div></div>`;
  }
  if (b.type === 'think') {
    const key = `${lesson.id}:${k}`, open = !!STATE.thinkOpen[key];
    return `<div class="ex-card"><div class="ex-kicker">Pause &amp; think</div><div style="font-size:14px;font-weight:700">${esc(b.h || '')}</div><div style="font-size:13px;color:var(--mute)">${esc(b.q || '')}</div><button class="btn-secondary" data-think="${key}">${open ? 'Hide model points' : 'Show model points'}</button>${open ? `<div class="ex-fb">${b.model || ''}</div>` : ''}</div>`;
  }
  if (b.type === 'quiz') {
    return (b.qs || []).map((q, qi) => {
      const key = `${lesson.id}:${k}:${qi}`, pick = STATE.quizAnswers[key], okIdx = q.a;
      return `<div class="ex-card" data-qcard="${key}"><div class="ex-kicker">${esc(b.h || 'Quick check')}</div><div style="font-size:13.5px;font-weight:700">${esc(q.q)}</div><div class="stack" style="gap:7px">${(q.o || []).map((opt, oi) => `<button class="ex-opt ${pick == null ? '' : (oi === okIdx ? 'ok' : (oi === pick ? 'bad' : ''))}" data-quiz="${key}:${oi}">${esc(opt)}</button>`).join('')}</div>${pick != null && q.why ? `<div class="ex-fb ${pick === okIdx ? 'ok' : 'bad'}"><b>${pick === okIdx ? 'Correct.' : 'Not quite.'}</b> ${esc(q.why)}</div>` : ''}</div>`;
    }).join('');
  }
  if (b.type === 'dnd') {
    const items = b.items || [];
    const bins = b.bins || ['Option A', 'Option B'];
    const mapKey = `${lesson.id}:${k}`;
    STATE.dndChecked = STATE.dndChecked || {};
    const placed = (STATE.dndPlaced[mapKey] = STATE.dndPlaced[mapKey] || {});
    const checked = !!STATE.dndChecked[mapKey];
    const unplaced = items.map((it, idx) => ({ it, idx })).filter(x => placed[x.idx] == null);
    const placedCount = Object.keys(placed).length;
    const correctCount = items.filter((it, idx) => placed[idx] === it.b).length;
    return `<div class="ex-card">
      <div class="ex-kicker">${esc(b.h || 'Sort exercise')}</div>
      <div style="font-size:12.5px;color:var(--mute)">${b.intro || 'Drag each item to its box, or tap an item and then a box.'}</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${unplaced.map(x => `<button class="sort-chip ${STATE.dndPick === `${k}:${x.idx}` ? 'sel' : ''}" data-dpick="${k}:${x.idx}">${esc(x.it.t || x.it)}</button>`).join('') || `<span class="pill ok">All ${items.length} placed — tap Check answers!</span>`}</div>
      <div class="sort-bins ${bins.length >= 3 ? 'bins-3' : ''}">
        ${bins.map((c, ci) => `<div class="sort-bin ${STATE.dndPick ? 'ready' : ''}" data-dbin="${k}:${ci}">
          <b style="font-size:11.5px;color:var(--acc)">${esc(c.l || c)}</b>
          ${items.map((it, idx) => {
            if (placed[idx] !== ci) return '';
            const ok = it.b === ci;
            const cls = checked ? (ok ? 'ok' : 'bad') : '';
            return `<button class="sort-chip ${cls}" data-dunplace="${k}:${idx}">
              <div>${esc(it.t || it)}${checked ? (ok ? ' ✓' : ' ×') : ' ×'}</div>
              ${checked && it.why ? `<div class="sort-why">${esc(it.why)}</div>` : ''}
            </button>`;
          }).join('')}
        </div>`).join('')}
      </div>
      ${checked ? `<div class="ex-fb ${correctCount === items.length ? 'ok' : (correctCount > 0 ? '' : 'bad')}"><b>${correctCount} of ${items.length} correct</b>${correctCount === items.length ? ' — great job!' : ' — check the explanations above, tap wrong items to move them, and check again.'}</div>` : ''}
      <div class="dnd-actions">
        <button class="btn-primary" data-dcheck="${k}" ${placedCount === 0 ? 'disabled style="opacity:0.45"' : ''}>Check answers</button>
        <button class="btn-secondary" style="width:auto;padding:0 14px" data-dreset="${k}">Reset</button>
      </div>
    </div>`;
  }
  if (b.type === 'sort') {
    const items = b.items || [];
    const cats = b.cats || ['Met', 'Not met'];
    const mapKey = `${lesson.id}:${k}`;
    STATE.sortAns = STATE.sortAns || {};
    const ans = (STATE.sortAns[mapKey] = STATE.sortAns[mapKey] || {});
    const allDone = items.every((_, i) => ans[i] != null);
    return `<div class="ex-card">
      <div class="ex-kicker">${esc(b.h || 'Case file')}</div>
      <div style="font-size:12.5px;color:var(--mute)">${b.intro || ''}</div>
      <div class="stack" style="gap:8px">
        ${items.map((it, i) => {
          const pk = ans[i];
          return `<div class="sort-item-card">
            <div style="font-size:13px;font-weight:700">${esc(it.q)}</div>
            <div class="sort-item-btns">
              ${cats.map((c, ci) => `<button class="${pk == null ? '' : (ci === it.a ? 'ok' : (ci === pk ? 'bad' : ''))}" data-sorta="${k}:${i}:${ci}">${esc(c)}</button>`).join('')}
            </div>
            ${pk != null && it.why ? `<div class="ex-fb ${pk === it.a ? 'ok' : 'bad'}" style="padding:7px 9px">${esc(it.why)}</div>` : ''}
          </div>`;
        }).join('')}
      </div>
      ${allDone && b.verdict ? `<div class="aside-box" style="margin:0"><div class="aside-lbl">Verdict</div>${b.verdict}</div>` : ''}
    </div>`;
  }
  if (b.type === 'balance') {
    const key = `${lesson.id}:${k}`;
    STATE.balState = STATE.balState || {};
    const st = (STATE.balState[key] = STATE.balState[key] || { risk: b.presets?.[0]?.risk ?? 7, cost: b.presets?.[0]?.cost ?? 3, note: b.presets?.[0]?.note || '' });
    const tilt = Math.max(-14, Math.min(14, (st.cost - st.risk) * 2.5));
    const verdict = balanceVerdict(st);
    return `<div class="ex-card" data-balcard="${key}">
      <div class="ex-kicker">${esc(b.h || 'Balance scale')}</div>
      <div style="font-size:12.5px;color:var(--mute)">${b.intro || ''}</div>
      <div class="tab-strip">${(b.presets || []).map((p, i) => `<button class="tab-chip" data-balp="${key}:${i}">${esc(p.label)}</button>`).join('')}</div>
      <svg class="bal-svg" viewBox="0 0 360 155" aria-label="Risk vs cost balance scale">
        <polygon points="164,142 196,142 180,86" fill="var(--mute)" opacity="0.55"/>
        <g class="bal-beam" style="transform:rotate(${tilt}deg)">
          <rect x="46" y="79" width="268" height="10" rx="5" fill="var(--ink)"/>
          <circle data-balrc cx="72" cy="60" r="${12 + st.risk * 1.4}" fill="var(--bad)" opacity="0.88"/>
          <text x="72" y="64" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">Risk</text>
          <circle data-balcc cx="288" cy="60" r="${12 + st.cost * 1.4}" fill="var(--acc)" opacity="0.88"/>
          <text x="288" y="64" text-anchor="middle" font-size="11" font-weight="700" fill="#fff">Cost</text>
        </g>
        <circle cx="180" cy="84" r="7" fill="var(--page)" stroke="var(--ink)" stroke-width="3"/>
      </svg>
      <label class="bal-slider-row"><div><span>Risk severity</span><span data-balrv>${st.risk}/10</span></div><input type="range" min="1" max="10" value="${st.risk}" data-balr="${key}:risk" /></label>
      <label class="bal-slider-row"><div><span>Cost, time &amp; trouble</span><span data-balcv>${st.cost}/10</span></div><input type="range" min="1" max="10" value="${st.cost}" data-balr="${key}:cost" /></label>
      <div data-balv class="ex-fb ${verdict.cls}"><b>${verdict.txt}</b>${st.note ? `<div style="margin-top:4px">${esc(st.note)}</div>` : ''}</div>
    </div>`;
  }
  if (b.type === 'costcalc') {
    const key = `${lesson.id}:${k}`;
    STATE.calcState = STATE.calcState || {};
    const defV = b.presets?.[0]?.v || {};
    const v = (STATE.calcState[key] = STATE.calcState[key] || { ...defV });
    const { insured, uninsured } = costSplit(v);
    return `<div class="ex-card" data-calccard="${key}">
      <div class="ex-kicker">${esc(b.h || 'Cost calculator')}</div>
      <div style="font-size:12.5px;color:var(--mute)">${b.intro || ''}</div>
      <div class="tab-strip">${(b.presets || []).map((p, i) => `<button class="tab-chip" data-calcp="${key}:${i}">${esc(p.label)}</button>`).join('')}</div>
      <div class="calc-grid">
        ${(b.fields || []).map(f => `<label class="field-lbl" style="font-size:11px">${esc(f.label)}<input class="field-input" style="padding:7px 9px;font-size:13px" type="number" inputmode="decimal" value="${+v[f.id] || 0}" data-calcf="${key}:${f.id}" /></label>`).join('')}
      </div>
      <div class="calc-out">
        <div><b data-calc-u style="color:var(--bad)">£${Math.round(uninsured).toLocaleString()}</b><span>Hidden / uninsured cost</span></div>
        <div><b data-calc-i>£${Math.round(insured).toLocaleString()}</b><span>Insured claim cost</span></div>
      </div>
    </div>`;
  }
  if (b.type === 'hotspot') {
    const key = `${lesson.id}:${k}`;
    STATE.hsState = STATE.hsState || {};
    const st = (STATE.hsState[key] = STATE.hsState[key] || { sel: 0, ans: {} });
    const spots = b.spots || [];
    const curS = spots[st.sel] || spots[0];
    const picked = st.ans[st.sel];
    return `<div class="ex-card">
      <div class="ex-kicker">${esc(b.h || 'Interactive diagram')}</div>
      <div style="font-size:12.5px;color:var(--mute)">${b.intro || ''}</div>
      <div class="hs-wrap">
        ${b.svg || ''}
        ${spots.map((s, i) => {
          const a = st.ans[i];
          const cls = a == null ? '' : (a === s.a ? 'ok' : 'bad');
          return `<button class="hs-pin ${cls} ${i === st.sel ? 'active' : ''}" style="left:${s.x}%;top:${s.y}%" data-hs="${key}:${i}">${i + 1}</button>`;
        }).join('')}
      </div>
      ${curS ? `<div class="aside-box" style="margin:0"><div class="aside-lbl">Point ${st.sel + 1} · ${esc(curS.h)}</div><div style="font-size:13px">${esc(curS.rule)}</div></div>
      <div class="stack" style="gap:6px">${(b.cats || []).map((c, ci) => `<button class="ex-opt ${picked == null ? '' : (ci === curS.a ? 'ok' : (ci === picked ? 'bad' : ''))}" data-hsa="${key}:${st.sel}:${ci}">${esc(c)}</button>`).join('')}</div>
      ${picked != null ? `<div class="ex-fb ${picked === curS.a ? 'ok' : 'bad'}">${esc(curS.why || '')}</div>` : ''}` : ''}
    </div>`;
  }
  if (b.type === 'scenario') {
    const key = `${lesson.id}:${k}`;
    STATE.scnState = STATE.scnState || {};
    const st = (STATE.scnState[key] = STATE.scnState[key] || { picks: {} });
    const steps = b.steps || [];
    const allDone = steps.every((_, i) => st.picks[i] != null);
    return `<div class="ex-card">
      <div class="ex-kicker">${esc(b.h || 'Scenario')}</div>
      <div style="font-size:12.5px;color:var(--mute)">${b.intro || ''}</div>
      ${steps.map((s, si) => {
        const pk = st.picks[si];
        return `<div style="padding-top:8px;border-top:1px solid var(--rule)" class="stack">
          <div style="font-size:13px;font-weight:700">Step ${si + 1}: ${esc(s.q)}</div>
          ${(s.opts || []).map((o, oi) => `<button class="ex-opt ${pk == null ? '' : (oi === pk ? (o.good ? 'ok' : 'bad') : '')}" data-scn="${key}:${si}:${oi}">${esc(o.t)}</button>`).join('')}
          ${pk != null ? `<div class="ex-fb ${s.opts[pk]?.good ? 'ok' : 'bad'}">${esc(s.opts[pk]?.out || '')}</div>` : ''}
        </div>`;
      }).join('')}
      ${allDone && b.debrief ? `<div class="aside-box"><div class="aside-lbl">Debrief</div>${b.debrief}</div>` : ''}
    </div>`;
  }
  if (b.type === 'examq') {
    const key = `${lesson.id}:${k}`;
    const draft = readJSON(`e360eq-${key}`, '');
    const open = !!STATE.thinkOpen[key];
    return `<div class="ex-card">
      <div class="ex-kicker">${esc(b.h || 'Study question')}${b.marks ? ` · ${b.marks} marks` : ''}${b.time ? ` · ${esc(b.time)}` : ''}</div>
      <div style="font-size:14px;font-weight:700;line-height:1.45">${esc(b.q || '')}</div>
      ${b.guide ? `<div class="aside-box" style="margin:0;font-size:12.5px">${esc(b.guide)}</div>` : ''}
      <textarea class="textarea-box" rows="5" placeholder="Draft your answer here (saved automatically)…" data-eqdraft="${key}">${esc(draft)}</textarea>
      <button class="btn-secondary" data-think="${key}">${open ? 'Hide marking points & model answer' : 'Show marking points & model answer'}</button>
      ${open ? `<div class="ex-fb ok">${Array.isArray(b.points) ? `<b>Marking points:</b><ul style="margin:6px 0 8px;padding-left:18px">${b.points.map(p => `<li style="margin-bottom:4px">${esc(p)}</li>`).join('')}</ul>` : ''}${b.model ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--rule);color:var(--ink)"><b>Model answer:</b>${b.model}</div>` : ''}</div>` : ''}
    </div>`;
  }
  if (b.type === 'reflect') {
    const key = `${lesson.id}:${k}`;
    const val = readJSON(`e360rf-${key}`, '');
    return `<div class="ex-card">
      <div class="ex-kicker">${esc(b.h || 'Reflect')}</div>
      <div style="font-size:13px;line-height:1.5">${esc(b.prompt || '')}</div>
      <textarea class="textarea-box" rows="4" placeholder="${esc(b.placeholder || 'Write your notes here…')}" data-rfdraft="${key}">${esc(val)}</textarea>
    </div>`;
  }
  if (b.type === 'summary') return `<div class="summary-box">${b.html || ''}</div>`;
  if (b.type === 'terms') return `<div class="ex-card"><div class="ex-kicker">Key terms</div>${(b.items || []).map(([t, d]) => `<div class="term-row"><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('')}</div>`;
  if (b.type === 'flash') return `<div class="ex-card"><div class="ex-kicker">${esc(b.h || 'Recall cards')}</div><div style="font-size:13px;color:var(--mute)">${(b.items || []).length} cards ready in your Review tab.</div><button class="btn-secondary" data-goto="review">Open Spaced Review</button></div>`;
  return '';
}

function renderReader() {
  const lesson = STATE.lessonsCache[STATE.lessonId];
  if (!lesson) return `<div class="card">Loading chapter…</div>`;
  const ks = STATE.pages[STATE.pageIdx] || [];
  const isLast = STATE.pageIdx >= STATE.pages.length - 1;
  return `<div class="reader-body">
    ${STATE.pageIdx === 0 && !AU.on ? `
      <div class="reader-start-bar">
        <button class="btn-tutor-start" id="startTutorHeroBtn">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          <span><b>Listen to the classroom tutor</b><small>Reads the text, explains it &amp; shows slides</small></span>
        </button>
      </div>
    ` : ''}
    ${ks.map(k => `<div class="blk" id="b${k}">${renderBlock(lesson.blocks[k], k, lesson)}</div>`).join('')}
    ${isLast ? `<div class="ex-card">
      <div style="font-size:14px;font-weight:700">End of Chapter ${esc(lesson.topic)}</div>
      <div style="font-size:12.5px;color:var(--mute)">Mark as read to save your progress.</div>
      <button class="btn-primary ${STATE.done[lesson.id] ? 'ok' : ''}" id="finishChapterBtn">${STATE.done[lesson.id] ? 'Completed ✓ · Review cards' : `Mark Chapter ${esc(lesson.topic)} complete`}</button>
    </div>` : ''}
  </div>`;
}

function renderReview() {
  if (!STATE.cards.length) return `<div class="card">Loading recall cards…</div>`;
  const q = reviewQueue(), left = q.length, total = left + STATE.reviewedToday;
  const donePct = Math.round((STATE.reviewedToday / Math.max(1, total)) * 100);
  const upcoming = q.slice(1, 4);

  if (left <= 0) {
    const next = Math.min(...allCards().map(c => STATE.rev[c.id]?.due || Infinity));
    const when = Number.isFinite(next) ? new Date(next).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) : '';
    return `<div class="stack" style="text-align:center;padding:30px 16px">
      <div style="width:52px;height:52px;border-radius:16px;background:var(--ok);color:#fff;font-size:24px;display:grid;place-items:center;margin:0 auto">✓</div>
      <h2 class="serif" style="margin:6px 0 0">All done for today</h2>
      <p style="font-size:13px;color:var(--mute);margin:0">No cards are due${when ? `. Next review: ${when}` : ''}.</p>
      <button class="btn-primary" id="restartCardsBtn">Practise the full deck anyway</button>
    </div>`;
  }

  const card = q[0];
  const gap = (r) => { const d = nextReview(card, r).days; return d ? `${d} day${d > 1 ? 's' : ''}` : 'soon'; };
  return `<div class="stack" style="gap:11px">
    <div class="section-hd">
      <h3 style="font-size:20px">Spaced review</h3>
      <span class="pill live">${esc(card.ch)}</span>
    </div>

    <div class="rev-stats">
      <div class="rev-stat"><b style="color:var(--acc)">${left}</b><span>Due left</span></div>
      <div class="rev-stat"><b style="color:var(--ok)">${STATE.reviewedToday}</b><span>Done today</span></div>
      <div class="rev-stat"><b>${streakCount()}</b><span>Day streak</span></div>
    </div>
    <div class="rev-progress"><div style="width:${donePct}%"></div></div>

    <div class="flip-wrap">
      <div id="flashcard" class="flip-inner ${STATE.cardFlipped ? 'is-flipped' : ''}">
        <div class="flip-face">
          <div class="reader-kicker">Prompt · Tap to flip</div>
          <div class="serif" style="font-size:${card.q.length > 110 ? 15 : 20}px;font-weight:700;text-align:center;line-height:1.35">${esc(card.q)}</div>
          <div style="text-align:center;font-size:12px;color:var(--acc)">Show answer →</div>
        </div>
        <div class="flip-face flip-back">
          <div class="reader-kicker">${esc(card.ch)}</div>
          <div class="serif" style="font-size:15px;line-height:1.5;text-align:center;white-space:pre-line;overflow-y:auto">${esc(card.a)}</div>
          <div style="text-align:center;font-size:11.5px;color:var(--mute)">Rate your recall below</div>
        </div>
      </div>
    </div>

    <div class="rate-grid">
      <button class="rate-btn" data-rate="Again" style="background:var(--badbg);color:var(--bad)">Again<small>${gap('Again')}</small></button>
      <button class="rate-btn" data-rate="Hard" style="background:rgba(224,161,0,0.16);color:${STATE.set.theme === 'dark' ? '#e8b84a' : '#8a5d00'}">Hard<small>${gap('Hard')}</small></button>
      <button class="rate-btn" data-rate="Good" style="background:var(--okbg);color:var(--ok)">Good<small>${gap('Good')}</small></button>
      <button class="rate-btn" data-rate="Easy" style="background:var(--tint);color:var(--acc)">Easy<small>${gap('Easy')}</small></button>
    </div>

    ${upcoming.length ? `<div class="stack" style="gap:6px;margin-top:4px">
      <div class="reader-kicker">Up next in your deck</div>
      <div class="up-next-list">
        ${upcoming.map(u => `<div class="up-next-item"><span style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(u.q)}</span><span class="pill" style="flex:none">${esc(u.ch)}</span></div>`).join('')}
      </div>
    </div>` : ''}
  </div>`;
}

/* ---------- Case studies: same steps and same saved format as the website ---------- */
const wordCount = (t) => (String(t || '').trim().match(/\S+/g) || []).length;
const splitSentences = (t) => String(t || '').split(/\n+/)
  .flatMap(p => p.match(/[^.!?]+[.!?]+["'’”)\]]*|[^.!?]+$/g) || []).map(x => x.trim()).filter(Boolean);
const caseQ = (qid) => STATE.lessonsCache[STATE.caseId]?.case?.qs?.find(q => q.id === qid);
function caseState(qid) {
  const c = (STATE.cs[STATE.caseId] = STATE.cs[STATE.caseId] || {});
  const S = (c[qid] = c[qid] || { st: 'write', a: '' });
  if (!S.st) { S.st = 'write'; delete S.reveal; delete S.ai; } // answers typed in earlier app builds
  return S;
}
const saveCase = () => writeJSON('e360case', STATE.cs);
const cmdWord = (k) => (STATE.refs?.cmdw || []).find(c => c.k === k) || { w: String(k || '').replace(/-/g, ' '), m: '', n: '', c: 'Does your answer do what the question asks?' };
const AI_MSG = {
  signin: 'Sign in again to use AI feedback.',
  limit: "You have used today's AI checks. They reset at midnight UTC.",
  busy: "AI feedback is busy or has reached today's limit. Try again later. Your own marking still counts.",
  ai_off: 'AI feedback is not switched on yet.',
  ai: 'The AI could not check this answer just now. Try again in a minute.',
  bad: 'This answer is too long for an AI check.',
  net: 'Could not reach the AI marker. Check your connection and try again.',
};

function renderAI(q, S) {
  if (!STATE.sbUser) return `<div class="aside-box" style="margin:0;font-size:12.5px"><div class="aside-lbl">AI second opinion</div>Sign in on the Profile tab to compare your marking with an AI marker.</div>`;
  const ai = S.ai && S.ai.for === S.a && Array.isArray(S.ai.points) ? S.ai : null;
  if (!ai) {
    const busy = STATE.aiBusy[q.id], err = STATE.caseErr[q.id];
    return `<div class="aside-box stack" style="margin:0;gap:8px"><div class="aside-lbl" style="margin:0">AI second opinion</div><div style="font-size:12.5px;color:var(--mute)">Compare your own marking with an AI marker. A guide only, not a NEBOSH mark.</div>${err ? `<div class="ex-fb bad">${esc(err)}</div>` : ''}<button class="btn-secondary" data-cai="${q.id}" ${busy ? 'disabled' : ''}>${busy ? 'Checking your answer…' : 'Get a second opinion from AI'}</button></div>`;
  }
  const est = Math.min(q.marks, ai.points.filter(p => p.covered).length);
  const mine = (j) => S.links?.[j] >= 0;
  const agree = q.pts.filter((p, j) => !!ai.points[j]?.covered === mine(j)).length;
  return `<div class="aside-box stack" style="margin:0;gap:8px"><div class="aside-lbl" style="margin:0">AI second opinion · a guide only</div>
    <div style="font-size:13px"><b>AI estimate: ${est}/${q.marks}.</b> It agrees with your marking on ${agree} of ${q.pts.length} points.</div>
    ${q.pts.map((p, j) => { const a = ai.points[j] || {}; return `<div class="case-ai ${!!a.covered === mine(j) ? 'same' : 'diff'}"><b>${j + 1}. ${esc(p)}</b><span>${a.covered ? `AI found this in sentence ${a.sentence}` : 'AI did not find this'}${!!a.covered === mine(j) ? '' : mine(j) ? '. You marked it as found' : '. You marked it as missing'}. ${esc(a.note || '')}</span></div>`; }).join('')}
    ${ai.cw_note ? `<div style="font-size:12.5px"><b>Command word:</b> ${esc(ai.cw_note)}</div>` : ''}${ai.tip ? `<div style="font-size:12.5px"><b>Tip:</b> ${esc(ai.tip)}</div>` : ''}${ai.remaining != null ? `<div style="font-size:12px;color:var(--mute)">${ai.remaining} AI checks left today.</div>` : ''}
  </div>`;
}

function renderCaseQ(q, n) {
  const S = caseState(q.id), cw = cmdWord(q.cw);
  const head = `<div class="ex-kicker">Question ${n} · ${esc(cw.w)} · ${q.marks} mark${q.marks > 1 ? 's' : ''}${S.st === 'done' ? ` · scored ${S.score}/${q.marks}` : ''}</div><div style="font-size:13.5px;font-weight:700;line-height:1.45">${esc(q.q)}</div>`;
  if (S.st === 'write') {
    return `<div class="ex-card" id="cq-${q.id}">${head}
      <textarea class="textarea-box" rows="5" data-ca="${q.id}" aria-label="Your answer to question ${n}" placeholder="Write your answer here. Aim for one point per sentence.">${esc(S.a || '')}</textarea>
      <button class="btn-primary" data-ccheck="${q.id}">Check my answer</button>
      <div style="font-size:12px;color:var(--mute)"><span data-cwc="${q.id}">${wordCount(S.a)}</span> words · marking points stay hidden until you have written your answer.</div>
    </div>`;
  }
  const links = (S.links = S.links || {});
  if (S.st === 'mark') {
    const pick = STATE.casePick?.q === q.id ? STATE.casePick : null;
    const by = {};
    Object.entries(links).forEach(([j, si]) => { if (si >= 0) (by[si] = by[si] || []).push(+j + 1); });
    const ready = q.pts.every((p, j) => links[j] !== undefined) && S.cwok != null;
    return `<div class="ex-card" id="cq-${q.id}">${head}
      <div class="case-ans ${pick ? 'picking' : ''}">${pick ? `<div class="case-pick"><b>Point ${pick.j + 1}:</b> ${esc(q.pts[pick.j])}<br>Tap the sentence that makes this point.</div>` : ''}${splitSentences(S.a).map((x, i) => `<span class="case-snt ${by[i] ? 'lk' : ''}" data-csnt="${q.id}:${i}">${esc(x)}${by[i] ? `<sup>${by[i].join(',')}</sup>` : ''}</span>`).join(' ')}</div>
      <div style="font-size:12.5px;color:var(--mute)">For each marking point, tap <b>Find it</b>, then tap the sentence in your answer that makes the point.</div>
      ${q.pts.map((p, j) => { const v = links[j]; return `<div class="case-pt ${v === undefined ? '' : v >= 0 ? 'yes' : 'no'}"><div>${j + 1}. ${esc(p)}</div><div class="case-row"><button data-cfind="${q.id}:${j}" class="${v >= 0 ? 'on' : ''}">${pick?.j === j ? 'Tap a sentence above' : v >= 0 ? 'Found · change' : 'Find it'}</button><button data-cno="${q.id}:${j}" class="${v === -1 ? 'on' : ''}">Not in my answer</button></div></div>`; }).join('')}
      <div class="case-pt"><div><b>Command word check: ${esc(cw.w)}.</b> ${esc(cw.c)}</div><div class="case-row"><button data-ccw="${q.id}:1" class="${S.cwok === true ? 'on' : ''}">Yes</button><button data-ccw="${q.id}:0" class="${S.cwok === false ? 'on' : ''}">Not really</button></div></div>
      <button class="btn-primary" data-cscore="${q.id}" ${ready ? '' : 'disabled style="opacity:0.45"'}>See my score</button>
      <button class="btn-secondary" data-cedit="${q.id}">Edit my answer</button>
    </div>`;
  }
  const missed = q.pts.filter((p, j) => !(links[j] >= 0));
  return `<div class="ex-card" id="cq-${q.id}">${head}
    <div class="ex-fb ${missed.length ? '' : 'ok'}"><b>${S.score}/${q.marks}.</b> ${q.pts.length - missed.length} of ${q.pts.length} marking points found in your answer.</div>
    ${S.cwok === false ? `<div class="ex-fb">You said your answer doesn't fully do what <b>${esc(cw.w)}</b> asks. ${esc(cw.n)}</div>` : ''}
    ${missed.length ? `<div style="font-size:13px"><b>Points to add</b><ul style="margin:6px 0 0;padding-left:18px">${missed.map(p => `<li style="margin-bottom:4px">${esc(p)}</li>`).join('')}</ul></div>` : ''}
    ${renderAI(q, S)}
    <div class="aside-box" style="margin:0;font-size:13px"><div class="aside-lbl">Model answer</div>${esc(q.model || '')}</div>
    <label style="font-size:12.5px;font-weight:700">Improve your answer<textarea class="textarea-box" style="margin-top:6px;font-weight:400" rows="5" data-ca2="${q.id}">${esc(S.a2 || S.a)}</textarea></label>
    <button class="btn-primary" data-cremark="${q.id}">Check the improved answer</button>
    <button class="btn-secondary" data-creset="${q.id}">Start this question again</button>
  </div>`;
}

function renderExam() {
  const lesson = STATE.lessonsCache[STATE.caseId];
  const csList = L.filter(l => l.hasCase || l.case);
  if (!lesson) return `<div class="card">Loading case study…</div>`;
  const tabs = `<div class="tab-strip">${csList.map(l => `<button class="tab-chip ${l.id === STATE.caseId ? 'active' : ''}" data-case="${l.id}">Chapter ${esc(l.topic)}</button>`).join('')}</div>`;
  const kase = lesson.case;
  if (!kase) return `<div class="stack">${tabs}<div class="card">There is no case study for this chapter yet.</div></div>`;
  const done = kase.qs.filter(q => STATE.cs[STATE.caseId]?.[q.id]?.st === 'done');
  const got = done.reduce((a, q) => a + STATE.cs[STATE.caseId][q.id].score, 0);
  return `<div class="stack">
    <div><div class="reader-kicker">Exam practice · Case studies</div><h2 class="serif" style="margin:3px 0 0;font-size:21px">${esc(kase.title)}</h2></div>
    ${tabs}
    <div class="aside-box" style="font-size:13px">${esc(kase.intro || '')}</div>
    ${(kase.docs || []).map((doc, i) => `<div class="card" style="padding:0;overflow:hidden"><button data-doc="${i}" aria-expanded="${STATE.caseOpenDoc === i}" style="width:100%;padding:12px 14px;border:0;background:none;display:flex;justify-content:space-between;gap:10px;align-items:center;font-size:13px;font-weight:600;text-align:left;color:var(--ink)"><span>${esc(doc.t || `Document ${i + 1}`)}${doc.kind ? `<small style="display:block;font-weight:500;color:var(--mute)">${esc(doc.kind)}</small>` : ''}</span><span style="color:var(--acc);font-size:12px;flex:none">${STATE.caseOpenDoc === i ? 'Hide ▲' : 'Read ▼'}</span></button>${STATE.caseOpenDoc === i ? `<div class="case-doc">${doc.html || ''}</div>` : ''}</div>`).join('')}
    <div class="section-hd"><h3>Questions</h3><span>${done.length ? `${done.length} of ${kase.qs.length} checked · ${got} marks` : `${kase.qs.length} questions · ${kase.qs.reduce((a, q) => a + q.marks, 0)} marks`}</span></div>
    ${kase.qs.map((q, i) => renderCaseQ(q, i + 1)).join('')}
  </div>`;
}

async function askAI(qid) {
  const q = caseQ(qid), S = caseState(qid), cw = cmdWord(q?.cw);
  if (!q || STATE.aiBusy[qid]) return;
  STATE.aiBusy[qid] = true;
  STATE.caseErr[qid] = '';
  render(true);
  let err = '';
  try {
    const { data } = await STATE.sbc.auth.getSession();
    const tok = data?.session?.access_token;
    if (!tok) err = AI_MSG.signin;
    else {
      const res = await fetch(`${REMOTE_ORIGIN}/api/mark`, {
        method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` },
        body: JSON.stringify({ q: q.q, cw: cw.w, cwdef: `${cw.m} ${cw.n}`.trim(), pts: q.pts, sents: splitSentences(S.a) }),
      });
      const j = await res.json().catch(() => ({ error: 'ai' }));
      if (j.ok) { const { usage, ok, ...keep } = j; S.ai = { ...keep, for: S.a, t: Date.now() }; S.t = Date.now(); saveCase(); }
      else err = AI_MSG[j.error] || AI_MSG.ai;
    }
  } catch { err = AI_MSG.net; }
  STATE.aiBusy[qid] = false;
  STATE.caseErr[qid] = err;
  if (STATE.screen === 'exam') render(true);
}

function renderProfile() {
  const user = STATE.sbUser;
  const doneCount = L.filter(l => STATE.done[l.id]).length;
  return `<div class="stack">
    <div class="card stack" style="gap:12px">
      <div style="display:flex;align-items:center;gap:14px">
        <div class="ava-big-wrap">
          <div class="ava-big">${renderAvatarInner()}</div>
          <label class="ava-edit-btn" title="Change photo">
            <input id="photoFileInput" type="file" accept="image/*" hidden />
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
          </label>
        </div>
        <div style="min-width:0;flex:1">
          <div style="font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(STATE.profile.name || (user ? 'Exxplainer learner' : 'Learner'))}</div>
          <div style="font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${user ? esc(user.email) : 'Tap Sign in to sync across devices'}</div>
        </div>
      </div>

      <label class="field-lbl">Display name
        <div style="display:flex;gap:8px">
          <input id="profileNameInput" class="field-input" type="text" value="${esc(STATE.profile.name)}" placeholder="Add your name" />
          <button id="saveNameBtn" class="btn-secondary" style="width:auto;padding:0 14px">Save</button>
        </div>
      </label>

      ${user ? `
        <div class="opt-grid-2">
          <button class="btn-secondary" id="syncNowBtn">Sync now</button>
          <button class="btn-secondary" id="signOutBtn">Sign out</button>
        </div>
      ` : `
        <button class="btn-primary" id="openGateBtn">Sign in / Create free account</button>
      `}
    </div>

    <div class="card" style="padding:0;overflow:hidden">
      <div class="toggle-row"><div><div class="tg-t">Chapters completed</div><div class="tg-s">Saved on device &amp; synced</div></div><span class="pill ok">${doneCount}/${L.length}</span></div>
      <div class="toggle-row"><div><div class="tg-t">Dark appearance</div><div class="tg-s">Night reading theme</div></div><button class="switch ${STATE.set.theme === 'dark' ? 'on' : ''}" id="profileDarkSwitch"><span></span></button></div>
      <div class="toggle-row"><div><div class="tg-t">Classroom tutor mode</div><div class="tg-s">Read text first, then explain with slides</div></div><button class="switch ${STATE.set.style !== 'read' ? 'on' : ''}" id="profileTutorSwitch"><span></span></button></div>
    </div>

    <button class="btn-secondary" id="checkUpdatesBtn">Check for updates</button>
    <button class="btn-secondary" id="openSettingsProfileBtn">Open reading &amp; tutor settings</button>
    ${BUILD ? `<div style="text-align:center;font-size:11.5px;color:var(--mute)">App version ${BUILD}</div>` : ''}
  </div>`;
}

async function jumpToTerm(chId, queryTerm, glossObj) {
  const targetId = chId || L[0]?.id || 'd1';
  const lesson = await loadLesson(targetId);
  const pages = splitPages(lesson);
  const plain = (v) => String(v || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').toLowerCase();
  // Look for the term itself, then its other names, then the term without its bracketed part.
  const names = [queryTerm, ...(glossObj?.al || []), String(queryTerm || '').replace(/\s*\([^)]*\)/g, '')].map(x => plain(x).trim()).filter(Boolean);
  const pageTxt = pages.map(ks => ks.map(k => { const b = lesson.blocks[k] || {}; return [b.h, b.html, b.svg ? '' : JSON.stringify(b)].map(plain).join(' '); }).join(' '));
  const marked = glossObj ? pages.findIndex(ks => ks.some(k => JSON.stringify(lesson.blocks[k]).includes('<dfn') && dfnFor(lesson.blocks[k], glossObj))) : -1;
  let foundPg = marked;
  for (const n of names) { if (foundPg >= 0) break; foundPg = pageTxt.findIndex(t => t.includes(n)); }
  await openLesson(targetId, Math.max(0, foundPg), false);
  setTimeout(() => {
    STATE.skipScrollClose = true;
    const has = (el) => names.some(n => plain(el.textContent).includes(n));
    const df = $$('.reader-body dfn').find(el => glossObj ? el.dataset.d === glossObj.d : has(el));
    const para = df || $$('.reader-body [data-x]').find(has) || (glossObj && $('.reader-body h2, .reader-body .blk'));
    if (para) {
      para.scrollIntoView({ behavior: 'auto', block: 'center' });
      requestAnimationFrame(() => {
        const pre = lesson.explain?.[para.dataset.x];
        if (df) openTermPop(df);
        else if (glossObj) openTermPop(para, glossObj);
        else if (pre) {
          const range = document.createRange();
          range.selectNodeContents(para);
          openExplainPop(para, { txt: para.textContent.trim(), range }, pre, 'e');
        }
      });
    }
    setTimeout(() => { STATE.skipScrollClose = false; }, 450);
  }, 180);
}
function dfnFor(block, term) {
  const d = document.createElement('div');
  d.innerHTML = block.html || '';
  return [...d.querySelectorAll('dfn')].some(x => x.dataset.d === term.d);
}

function snippet(txt, term) {
  const i = Math.max(0, txt.toLowerCase().indexOf(term) - 45);
  return `${i ? '…' : ''}${txt.slice(i, i + 130).trim()}${i + 130 < txt.length ? '…' : ''}`;
}
function renderSearch(q) {
  const term = (q || '').trim().toLowerCase();
  const box = $('#searchResults');
  const rows = [];
  L.forEach(l => rows.push({ type: 'Chapter', title: `${l.topic} ${l.topicTitle}`, sub: l.dek || l.title, go: () => openLesson(l.id, 0) }));
  (STATE.refs?.gloss || []).forEach(g => rows.push({
    type: 'Glossary',
    title: g.t,
    sub: g.d,
    go: () => jumpToTerm(g.ch || 'd1', g.t, g),
  }));
  if (term && STATE.searchIndex && typeof STATE.searchIndex === 'object') {
    Object.entries(STATE.searchIndex).forEach(([cid, entries]) => {
      if (!Array.isArray(entries)) return;
      entries.forEach(e => {
        const hay = `${e.t || ''} ${e.d || ''} ${e.k || ''}`.toLowerCase();
        if (hay.includes(term)) {
          rows.push({
            type: e.k?.includes('Section') ? 'Section' : 'In text',
            title: e.t || e.k || cid,
            sub: snippet(e.d || '', term),
            hit: true,
            go: () => jumpToTerm(cid, term),
          });
        }
      });
    });
  }
  const hits = term ? rows.filter(r => r.hit || (r.title + ' ' + r.sub).toLowerCase().includes(term)).slice(0, 24) : rows.slice(0, 14);
  box.innerHTML = hits.map((h, i) => `<button data-sr="${i}" class="course-card" style="padding:11px 12px"><div class="course-body"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><span class="course-title" style="font-size:13px">${esc(h.title)}</span><span class="pill live" style="flex:none">${esc(h.type)}</span></div><p class="course-desc" style="margin-bottom:0">${esc(h.sub)}</p></div></button>`).join('') || `<div style="text-align:center;padding:30px 0;font-size:13px;color:var(--mute)">No matches</div>`;
  $$('[data-sr]').forEach(btn => btn.addEventListener('click', () => { closeSheet('searchSheet'); hits[Number(btn.dataset.sr)].go(); }));
}

/* ---------- Navigation & Event Binding ---------- */
async function openLesson(id, pageIdx = 0, autoPlayTutor = false, dir = 'fade') {
  STATE.lessonId = id;
  const lesson = await loadLesson(id);
  STATE.pages = splitPages(lesson);
  STATE.pageIdx = Math.max(0, Math.min(pageIdx, STATE.pages.length - 1));
  STATE.screen = 'reader';
  STATE.pos[id] = { p: STATE.pageIdx, n: STATE.pages.length, t: Date.now() };
  writeJSON('e360pos', STATE.pos);
  markStudiedToday();
  document.body.classList.remove('hide-chrome');
  render(false, dir);
  if (autoPlayTutor) playPage(STATE.pageIdx, 0, false);
  else if (AU.on) stopTutor();
  pushProgress(false);
}

async function openExam(id) {
  STATE.caseId = id || L[0]?.id || 'd1';
  await Promise.all([loadLesson(STATE.caseId), loadRefs()]);
  STATE.casePick = null;
  STATE.screen = 'exam';
  render();
}

function bindEvents() {
  $$('[data-goto]').forEach(b => b.addEventListener('click', () => {
    const t = b.dataset.goto;
    if (t === 'exam') openExam(STATE.caseId);
    else if (t === 'review') ensureCards().then(() => { STATE.screen = 'review'; render(); });
    else { STATE.screen = t; render(); }
  }));
  $$('[data-unit]').forEach(b => b.addEventListener('click', () => { STATE.unitTab = b.dataset.unit; render(); }));
  $$('[data-open-lesson]').forEach(b => b.addEventListener('click', () => openLesson(b.dataset.openLesson, Number(b.dataset.openPage || 0), false)));
  $$('[data-listen-lesson]').forEach(b => b.addEventListener('click', () => openLesson(b.dataset.listenLesson, Number(b.dataset.openPage || 0), true)));
  $('#startTutorHeroBtn')?.addEventListener('click', () => playPage(STATE.pageIdx, 0, false));

  // Reader dotted glossary terms -> speech bubble with arrow!
  $$('dfn[data-d]').forEach(el => el.addEventListener('click', (e) => {
    e.stopPropagation();
    openTermPop(el);
  }));

  // Exact per-sentence click -> speech bubble with pointer arrow pointing at the tapped word!
  $$('.reader-body [data-x]').forEach(el => el.addEventListener('click', (e) => {
    if (!STATE.set.explain || e.target.closest('dfn,a,button')) return;
    e.stopPropagation();
    const lesson = STATE.lessonsCache[STATE.lessonId];
    const pre = lesson?.explain?.[el.dataset.x];
    if (!pre) return;
    const hit = sentenceAt(el, e.clientX, e.clientY);
    openExplainPop(el, hit, pre, 'e');
  }));

  $$('[data-btab]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.btab.split(':'), idx = Number(parts.pop());
    STATE.tabsActive[parts.join(':')] = idx; render(true);
  }));
  $$('[data-think]').forEach(b => b.addEventListener('click', () => {
    STATE.thinkOpen[b.dataset.think] = !STATE.thinkOpen[b.dataset.think]; render(true);
  }));
  $$('[data-quiz]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.quiz.split(':'), oi = Number(parts.pop()), key = parts.join(':');
    if (STATE.quizAnswers[key] != null) return; // first answer counts, as on the website
    STATE.quizAnswers[key] = oi;
    const lesson = STATE.lessonsCache[STATE.lessonId];
    const [, bk, qi] = key.split(':');
    const qObj = lesson?.blocks?.[Number(bk)]?.qs?.[Number(qi)];
    const correct = qObj?.a === oi;
    playFeedback(correct ? pickOkFeedback() : 'no');
    // Update only this quiz card in place — ZERO scroll jump to top!
    render(true);
  }));
  $$('[data-dpick]').forEach(b => b.addEventListener('click', () => {
    STATE.dndPick = STATE.dndPick === b.dataset.dpick ? null : b.dataset.dpick; render(true);
  }));
  $$('[data-dbin]').forEach(b => b.addEventListener('click', () => {
    if (!STATE.dndPick) return;
    const [pk, pi] = STATE.dndPick.split(':');
    const [bk, ci] = b.dataset.dbin.split(':');
    if (pk !== bk) return;
    const mapKey = `${STATE.lessonId}:${bk}`;
    STATE.dndPlaced[mapKey] = STATE.dndPlaced[mapKey] || {};
    STATE.dndPlaced[mapKey][Number(pi)] = Number(ci);
    STATE.dndChecked = STATE.dndChecked || {};
    STATE.dndChecked[mapKey] = false;
    STATE.dndPick = null;
    render(true);
  }));
  $$('[data-dunplace]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const [bk, pi] = b.dataset.dunplace.split(':');
    const mapKey = `${STATE.lessonId}:${bk}`;
    if (STATE.dndPlaced[mapKey]) delete STATE.dndPlaced[mapKey][Number(pi)];
    if (STATE.dndChecked) STATE.dndChecked[mapKey] = false;
    render(true);
  }));
  $$('[data-dcheck]').forEach(b => b.addEventListener('click', () => {
    const bk = Number(b.dataset.dcheck);
    const mapKey = `${STATE.lessonId}:${bk}`;
    STATE.dndChecked = STATE.dndChecked || {};
    STATE.dndChecked[mapKey] = true;
    const block = STATE.lessonsCache[STATE.lessonId]?.blocks?.[bk];
    const items = block?.items || [];
    const placed = STATE.dndPlaced[mapKey] || {};
    const ok = items.filter((it, idx) => placed[idx] === it.b).length;
    if (ok === items.length) playFeedback(pickOkFeedback());
    else if (ok > 0) playFeedback('part');
    else playFeedback('no');
    render(true);
  }));
  $$('[data-dreset]').forEach(b => b.addEventListener('click', () => {
    const mapKey = `${STATE.lessonId}:${b.dataset.dreset}`;
    STATE.dndPlaced[mapKey] = {};
    if (STATE.dndChecked) STATE.dndChecked[mapKey] = false;
    STATE.dndPick = null;
    render(true);
  }));
  $$('[data-sorta]').forEach(b => b.addEventListener('click', () => {
    const [bk, ii, ci] = b.dataset.sorta.split(':').map(Number);
    const mapKey = `${STATE.lessonId}:${bk}`;
    STATE.sortAns = STATE.sortAns || {};
    STATE.sortAns[mapKey] = STATE.sortAns[mapKey] || {};
    STATE.sortAns[mapKey][ii] = ci;
    const item = STATE.lessonsCache[STATE.lessonId]?.blocks?.[bk]?.items?.[ii];
    if (item) playFeedback(ci === item.a ? pickOkFeedback() : 'no');
    render(true);
  }));
  // Balance scale (100% smooth in-place DOM update — ZERO glitching mid-drag!)
  const syncBalanceCard = (key) => {
    const card = $(`[data-balcard="${key}"]`);
    const st = STATE.balState?.[key];
    if (!card || !st) return;
    const tilt = Math.max(-14, Math.min(14, (st.cost - st.risk) * 2.5));
    const beam = card.querySelector('.bal-beam');
    if (beam) beam.style.transform = `rotate(${tilt}deg)`;
    card.querySelector('[data-balrc]')?.setAttribute('r', String(12 + st.risk * 1.4));
    card.querySelector('[data-balcc]')?.setAttribute('r', String(12 + st.cost * 1.4));
    const rv = card.querySelector('[data-balrv]'); if (rv) rv.textContent = `${st.risk}/10`;
    const cv = card.querySelector('[data-balcv]'); if (cv) cv.textContent = `${st.cost}/10`;
    const vb = card.querySelector('[data-balv]');
    if (vb) {
      const verdict = balanceVerdict(st);
      vb.className = `ex-fb ${verdict.cls}`;
      vb.innerHTML = `<b>${verdict.txt}</b>${st.note ? `<div style="margin-top:4px">${esc(st.note)}</div>` : ''}`;
    }
  };
  $$('[data-balp]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.balp.split(':'), pi = Number(parts.pop()), key = parts.join(':');
    const bk = Number(key.split(':')[1]);
    const p = STATE.lessonsCache[STATE.lessonId]?.blocks?.[bk]?.presets?.[pi];
    if (!p) return;
    STATE.balState[key] = { risk: p.risk, cost: p.cost, note: p.note || '' };
    const card = $(`[data-balcard="${key}"]`);
    if (card) {
      const ri = card.querySelector(`[data-balr="${key}:risk"]`); if (ri) ri.value = p.risk;
      const ci = card.querySelector(`[data-balr="${key}:cost"]`); if (ci) ci.value = p.cost;
    }
    syncBalanceCard(key);
  }));
  $$('[data-balr]').forEach(inp => inp.addEventListener('input', () => {
    const parts = inp.dataset.balr.split(':'), field = parts.pop(), key = parts.join(':');
    STATE.balState = STATE.balState || {};
    STATE.balState[key] = STATE.balState[key] || { risk: 5, cost: 5, note: '' };
    STATE.balState[key][field] = Number(inp.value);
    STATE.balState[key].note = '';
    syncBalanceCard(key);
  }));
  // Cost calculator (smooth in-place updates — keeps focus while typing!)
  const syncCalcCard = (key) => {
    const card = $(`[data-calccard="${key}"]`);
    const v = STATE.calcState?.[key];
    if (!card || !v) return;
    const { insured, uninsured } = costSplit(v);
    const uEl = card.querySelector('[data-calc-u]'); if (uEl) uEl.textContent = `£${Math.round(uninsured).toLocaleString()}`;
    const iEl = card.querySelector('[data-calc-i]'); if (iEl) iEl.textContent = `£${Math.round(insured).toLocaleString()}`;
  };
  $$('[data-calcp]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.calcp.split(':'), pi = Number(parts.pop()), key = parts.join(':');
    const bk = Number(key.split(':')[1]);
    const p = STATE.lessonsCache[STATE.lessonId]?.blocks?.[bk]?.presets?.[pi];
    if (!p) return;
    STATE.calcState[key] = { ...p.v };
    const card = $(`[data-calccard="${key}"]`);
    if (card) Object.entries(p.v).forEach(([fid, val]) => {
      const inp = card.querySelector(`[data-calcf="${key}:${fid}"]`);
      if (inp) inp.value = val;
    });
    syncCalcCard(key);
  }));
  $$('[data-calcf]').forEach(inp => inp.addEventListener('input', () => {
    const parts = inp.dataset.calcf.split(':'), fid = parts.pop(), key = parts.join(':');
    STATE.calcState[key][fid] = Math.max(0, Number(inp.value) || 0);
    syncCalcCard(key);
  }));
  // Hotspot
  $$('[data-hs]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.hs.split(':'), si = Number(parts.pop()), key = parts.join(':');
    STATE.hsState[key].sel = si;
    render(true);
  }));
  $$('[data-hsa]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.hsa.split(':'), ci = Number(parts.pop()), si = Number(parts.pop()), key = parts.join(':');
    const bk = Number(key.split(':')[1]);
    STATE.hsState[key].ans[si] = ci;
    const spot = STATE.lessonsCache[STATE.lessonId]?.blocks?.[bk]?.spots?.[si];
    if (spot) playFeedback(ci === spot.a ? pickOkFeedback() : 'no');
    render(true);
  }));
  // Scenario
  $$('[data-scn]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.scn.split(':'), oi = Number(parts.pop()), si = Number(parts.pop()), key = parts.join(':');
    const bk = Number(key.split(':')[1]);
    STATE.scnState[key].picks[si] = oi;
    const opt = STATE.lessonsCache[STATE.lessonId]?.blocks?.[bk]?.steps?.[si]?.opts?.[oi];
    if (opt) playFeedback(opt.good ? pickOkFeedback() : 'no');
    render(true);
  }));
  // Study question & reflection drafts
  $$('[data-eqdraft]').forEach(t => t.addEventListener('input', () => writeJSON(`e360eq-${t.dataset.eqdraft}`, t.value)));
  $$('[data-rfdraft]').forEach(t => t.addEventListener('input', () => writeJSON(`e360rf-${t.dataset.rfdraft}`, t.value)));

  $('#finishChapterBtn')?.addEventListener('click', () => {
    if (STATE.done[STATE.lessonId]) ensureCards().then(() => { STATE.screen = 'review'; render(); });
    else { STATE.done[STATE.lessonId] = { t: Date.now() }; writeJSON('e360done', STATE.done); markStudiedToday(); pushProgress(true); toast('Chapter completed ✓'); render(); }
  });

  // Review
  $('#flashcard')?.addEventListener('click', () => { STATE.cardFlipped = !STATE.cardFlipped; $('#flashcard').classList.toggle('is-flipped', STATE.cardFlipped); });
  $$('[data-rate]').forEach(b => b.addEventListener('click', () => { rateCard(b.dataset.rate); render(); }));
  $('#restartCardsBtn')?.addEventListener('click', () => { STATE.queue = allCards().slice(); STATE.reviewedToday = 0; STATE.cardFlipped = false; render(); });

  // Exam
  $$('[data-case]').forEach(b => b.addEventListener('click', () => { STATE.caseOpenDoc = 0; openExam(b.dataset.case); }));
  $$('[data-doc]').forEach(b => b.addEventListener('click', () => { const i = Number(b.dataset.doc); STATE.caseOpenDoc = STATE.caseOpenDoc === i ? -1 : i; render(true); }));
  const onCase = (attr, fn) => $$(`[data-${attr}]`).forEach(b => b.addEventListener('click', () => {
    const [qid, n] = b.dataset[attr].split(':');
    const q = caseQ(qid);
    if (q && fn(q, caseState(qid), Number(n), b) !== false) { saveCase(); render(true); }
  }));
  $$('[data-ca],[data-ca2]').forEach(t => t.addEventListener('input', () => {
    const qid = t.dataset.ca || t.dataset.ca2, S = caseState(qid);
    if (t.dataset.ca) { S.a = t.value; const w = $(`[data-cwc="${qid}"]`); if (w) w.textContent = wordCount(t.value); } else S.a2 = t.value;
    S.t = Date.now();
    saveCase();
  }));
  const startMarking = (S, txt) => {
    if (wordCount(txt) < 15) { toast('Write at least 15 words before checking'); return false; }
    Object.assign(S, { a: txt, a2: '', st: 'mark', links: {}, cwok: null, score: null, t: Date.now() });
    STATE.casePick = null;
    return true;
  };
  onCase('ccheck', (q, S) => startMarking(S, S.a));
  onCase('cremark', (q, S) => startMarking(S, S.a2 || S.a));
  onCase('cfind', (q, S, j) => { STATE.casePick = { q: q.id, j }; setTimeout(() => $(`#cq-${q.id} .case-ans`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 30); });
  onCase('csnt', (q, S, i) => { if (STATE.casePick?.q !== q.id) return false; S.links[STATE.casePick.j] = i; STATE.casePick = null; });
  onCase('cno', (q, S, j) => { S.links[j] = -1; STATE.casePick = null; });
  onCase('ccw', (q, S, v) => { S.cwok = v === 1; });
  onCase('cscore', (q, S) => {
    S.score = Math.min(q.marks, q.pts.filter((p, j) => S.links[j] >= 0).length);
    S.st = 'done';
    S.t = Date.now();
    S.rq = S.score / q.marks < 0.6 ? { f: q.q, a: q.pts } : null; // weak answers come back as review cards
    STATE.queue = null;
    markStudiedToday();
  });
  onCase('cedit', (q, S) => { S.st = 'write'; STATE.casePick = null; });
  onCase('creset', (q, S, n, b) => {
    if (b.dataset.arm !== '1') {
      b.dataset.arm = '1';
      b.textContent = 'Tap again to clear your answer';
      setTimeout(() => { if (b.isConnected) { delete b.dataset.arm; b.textContent = 'Start this question again'; } }, 3500);
      return false;
    }
    STATE.cs[STATE.caseId][q.id] = { st: 'write', a: '', t: Date.now() };
  });
  $$('[data-cai]').forEach(b => b.addEventListener('click', () => askAI(b.dataset.cai)));

  // Profile name & photo upload
  $('#saveNameBtn')?.addEventListener('click', () => {
    const val = ($('#profileNameInput')?.value || '').trim();
    STATE.profile.name = val;
    writeJSON('e360profile', STATE.profile);
    pushProgress(true);
    updateChrome();
    toast(val ? `Saved name: ${val}` : 'Name cleared');
    render();
  });
  $('#photoFileInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const cv = document.createElement('canvas');
        const sz = 160; cv.width = sz; cv.height = sz;
        const ctx = cv.getContext('2d');
        const m = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - m) / 2, (img.height - m) / 2, m, m, 0, 0, sz, sz);
        STATE.profile.photo = cv.toDataURL('image/jpeg', 0.82);
        writeJSON('e360profile', STATE.profile);
        pushProgress(true);
        updateChrome();
        toast('Profile photo updated ✓');
        render();
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  $('#openGateBtn')?.addEventListener('click', showAuthGateIfNeeded);
  $('#syncNowBtn')?.addEventListener('click', async () => { toast(await pullProgress() ? 'Synced ✓' : 'Could not sync. Check your connection.'); });
  $('#signOutBtn')?.addEventListener('click', async () => { await pushProgress(false); await STATE.sbc?.auth.signOut(); STATE.sbUser = null; toast('Signed out'); render(); });
  $('#profileDarkSwitch')?.addEventListener('click', () => { STATE.set.theme = STATE.set.theme === 'dark' ? 'light' : 'dark'; applySettings(); render(); });
  $('#profileTutorSwitch')?.addEventListener('click', () => { STATE.set.style = STATE.set.style === 'read' ? 'tutor' : 'read'; applySettings(); render(); });
  $('#checkUpdatesBtn')?.addEventListener('click', () => { toast('Checking for updates…'); refreshCourseManifest(true); checkAppUpdate(true); });
  $('#openSettingsProfileBtn')?.addEventListener('click', () => openSheet('settingsSheet'));
}

function render(keepScroll = false, dir = 'fade') {
  clearExplainPop();
  const el = $('#screen');
  const prevTop = keepScroll ? el.scrollTop : 0;
  if (STATE.screen === 'home') el.innerHTML = renderHome();
  else if (STATE.screen === 'library') el.innerHTML = renderLibrary();
  else if (STATE.screen === 'reader') el.innerHTML = renderReader();
  else if (STATE.screen === 'review') el.innerHTML = renderReview();
  else if (STATE.screen === 'exam') el.innerHTML = renderExam();
  else if (STATE.screen === 'profile') el.innerHTML = renderProfile();
  if (!keepScroll) {
    el.scrollTop = 0;
    const first = el.firstElementChild;
    const cls = dir === 'next' ? 'anim-next' : (dir === 'prev' ? 'anim-prev' : 'anim-fade');
    if (first && dir !== 'none') {
      first.classList.remove('anim-fade', 'anim-next', 'anim-prev');
      void first.offsetWidth;
      first.classList.add(cls);
    }
  } else {
    el.scrollTop = prevTop;
  }
  bindEvents();
  updateChrome();
}

/* Auto-hide header & floating dock on scroll inside Reader */
let lastScrollY = 0;
$('#screen').addEventListener('scroll', () => {
  if (STATE.screen !== 'reader') return;
  if ($('.xw') && !STATE.skipScrollClose) {
    // The page can still be settling when a sentence is tapped: follow small movements, close on a real scroll.
    if (Math.abs($('#screen').scrollTop - STATE.popScroll) > 48) clearExplainPop();
    else placeSpeechBubble($('.xw'), STATE.activeExplainRange, STATE.activeExplainEl);
  }
  const y = $('#screen').scrollTop;
  const delta = y - lastScrollY;
  if (Math.abs(delta) > 8) {
    document.body.classList.toggle('hide-chrome', y > 48 && delta > 0 && !AU.exp);
    lastScrollY = y;
  }
}, { passive: true });

/* Drag and drop for sorting exercises. Tapping an item and then a box still works. */
{
  let d = null;
  const binAt = (x, y) => document.elementsFromPoint(x, y).map(n => n.closest?.('[data-dbin]')).find(b => b && b.dataset.dbin.split(':')[0] === d.k) || null;
  const move = () => {
    d.ghost.style.transform = `translate(${d.x - d.dx}px, ${d.y - d.dy}px)`;
    const b = binAt(d.x, d.y);
    if (b !== d.bin) { d.bin?.classList.remove('over'); b?.classList.add('over'); d.bin = b; }
  };
  const edgeScroll = () => {
    if (!d?.ghost) return;
    const el = $('#screen'), r = el.getBoundingClientRect(), top = d.y - r.top, bot = r.bottom - d.y;
    const by = top < 70 ? top - 70 : bot < 110 ? 110 - bot : 0;
    if (by) { el.scrollTop += Math.max(-12, Math.min(12, by / 5)); move(); }
    d.raf = requestAnimationFrame(edgeScroll);
  };
  const end = (drop) => {
    if (!d) return;
    const { chip, ghost, bin, k, i } = d;
    cancelAnimationFrame(d.raf);
    d = null;
    if (!ghost) return;
    ghost.remove();
    bin?.classList.remove('over');
    chip.classList.remove('dragging');
    // A drag must not also count as a tap.
    const eat = (e) => { e.stopPropagation(); e.preventDefault(); };
    addEventListener('click', eat, true);
    setTimeout(() => removeEventListener('click', eat, true), 60);
    if (!drop) return;
    const key = `${STATE.lessonId}:${k}`, placed = (STATE.dndPlaced[key] = STATE.dndPlaced[key] || {});
    if (bin) placed[i] = Number(bin.dataset.dbin.split(':')[1]);
    else delete placed[i];
    if (STATE.dndChecked) STATE.dndChecked[key] = false;
    STATE.dndPick = null;
    render(true);
  };
  document.addEventListener('pointerdown', (e) => {
    const chip = e.target.closest?.('[data-dpick],[data-dunplace]');
    if (!chip || e.button > 0 || !e.isPrimary) return;
    const [k, i] = (chip.dataset.dpick || chip.dataset.dunplace).split(':'), r = chip.getBoundingClientRect();
    d = { chip, k, i: Number(i), x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, id: e.pointerId, bin: null };
  });
  document.addEventListener('pointermove', (e) => {
    if (!d || e.pointerId !== d.id) return;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.ghost) {
      if (Math.hypot(d.x - d.x0, d.y - d.y0) < 8) return;
      d.ghost = d.chip.cloneNode(true);
      d.ghost.className = 'sort-chip drag-ghost';
      d.ghost.style.width = `${d.chip.offsetWidth}px`;
      d.chip.classList.add('dragging');
      document.body.appendChild(d.ghost);
      d.raf = requestAnimationFrame(edgeScroll);
    }
    move();
  });
  document.addEventListener('pointerup', (e) => { if (d && e.pointerId === d.id) end(true); });
  document.addEventListener('pointercancel', (e) => { if (d && e.pointerId === d.id) end(false); });
}

/* Persistent UI Controls */
$$('.nav-tab').forEach(b => b.addEventListener('click', () => {
  const tab = b.dataset.tab;
  if (tab === 'exam') openExam(STATE.caseId);
  else if (tab === 'review') ensureCards().then(() => { STATE.screen = 'review'; render(); });
  else { STATE.screen = tab; render(); }
}));
$('#brandBtn').addEventListener('click', () => { STATE.screen = 'home'; render(); });
$('#headerAvatarBtn').addEventListener('click', () => { STATE.screen = 'profile'; render(); });
$('#backBtn').addEventListener('click', () => { stopTutor(); STATE.screen = 'library'; render(); });
$('#openSettingsBtn').addEventListener('click', () => openSheet('settingsSheet'));
$('#openSearchBtn').addEventListener('click', () => openSheet('searchSheet'));
$('#searchInput').addEventListener('input', (e) => renderSearch(e.target.value));
$$('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet(b.dataset.close)));
$$('.sheet-backdrop').forEach(bd => bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); }));
$('#boardCloseBtn').addEventListener('click', () => { AU.boardHidden = true; hideBoard(); toast('Slides hidden. Expand player to show again.'); });

$('#prevPgBtn').addEventListener('click', () => { if (STATE.pageIdx > 0) openLesson(STATE.lessonId, STATE.pageIdx - 1, AU.on && AU.state === 'playing', 'prev'); });
$('#nextPgBtn').addEventListener('click', () => {
  if (STATE.pageIdx < STATE.pages.length - 1) openLesson(STATE.lessonId, STATE.pageIdx + 1, AU.on && AU.state === 'playing', 'next');
  else { STATE.done[STATE.lessonId] = { t: Date.now() }; writeJSON('e360done', STATE.done); pushProgress(true); toast('Chapter completed ✓'); STATE.screen = 'home'; render(); }
});

/* Center Tutor Orb & Full Player controls */
$('#tutorOrb').addEventListener('click', () => {
  if (!AU.on) playPage(STATE.pageIdx, 0, false);
  else if (AU.state === 'turn' && !AU.exp) {
    if (AU.page < STATE.pages.length - 1) playPage(AU.page + 1, 0, false);
    else stopTutor();
  } else setPlayerExpanded(!AU.exp);
});
$('#orbTip').addEventListener('click', () => {
  if (AU.page < STATE.pages.length - 1) playPage(AU.page + 1, 0, false);
  else stopTutor();
});
// Closing/collapsing player keeps the lesson playing smoothly!
$('#auMinBtn').addEventListener('click', () => setPlayerExpanded(false));
$('#auStopBtn').addEventListener('click', () => setPlayerExpanded(false));
$('#auPlayBtn').addEventListener('click', () => {
  if (AU.state === 'playing') {
    pauseTutor();
  } else if (AU.state === 'turn') {
    // After exercise finishes, Play advances straight to the next page!
    if (AU.page < STATE.pages.length - 1) playPage(AU.page + 1, 0, false);
    else stopTutor();
  } else {
    playPage(AU.page, AU.idx, true, audioEl.currentTime > 0.05 ? audioEl.currentTime : null); // carry on from the exact spot
  }
  armAutoCollapse();
});
$('#auPrevBtn').addEventListener('click', () => {
  if (AU.idx > 0) playPage(AU.page, AU.idx - 1, true);
  else if (AU.page > 0) playPage(AU.page - 1, 0, true);
  else playPage(0, 0, true);
  armAutoCollapse();
});
$('#auNextBtn').addEventListener('click', () => {
  if (AU.idx < AU.items.length - 1) playPage(AU.page, AU.idx + 1, true);
  else if (AU.page < STATE.pages.length - 1) playPage(AU.page + 1, 0, true);
  else stopTutor();
  armAutoCollapse();
});
$('#speedBtn').addEventListener('click', () => {
  STATE.set.rate = SPEEDS[(SPEEDS.indexOf(STATE.set.rate || 1) + 1) % SPEEDS.length];
  audioEl.playbackRate = STATE.set.rate;
  applySettings(); updateOrbUI(); armAutoCollapse();
});
$('#auSlidesBtn').addEventListener('click', () => {
  STATE.set.slides = !STATE.set.slides; AU.boardHidden = !STATE.set.slides;
  applySettings(); if (!STATE.set.slides) hideBoard(); else if (AU.items[AU.idx]) showBoard(AU.items[AU.idx]);
  updateOrbUI(); armAutoCollapse();
});

/* Smooth drag/tap seek slider */
{
  const barHit = $('#seekBar');
  const getFrac = (e) => {
    const rect = barHit.getBoundingClientRect();
    return Math.max(0, Math.min(0.999, (e.clientX - rect.left) / Math.max(1, rect.width)));
  };
  const previewFrac = (f) => {
    $('#seekFill').style.width = `${(f * 100).toFixed(2)}%`;
    const thumb = $('#seekThumb');
    if (thumb) thumb.style.left = `${(f * 100).toFixed(2)}%`;
    const lesson = STATE.lessonsCache[STATE.lessonId], list = lesson && getRecList(lesson);
    if (list && list.every(x => x && x.d)) {
      const tot = list.reduce((a, x) => a + x.d, 0);
      $('#auElapsed').textContent = fmtTime(f * tot);
      $('#auRemain').textContent = `-${fmtTime((tot - f * tot) / (STATE.set.rate || 1))}`;
    }
  };
  const commitSeek = (f) => {
    const lesson = STATE.lessonsCache[STATE.lessonId], list = lesson && getRecList(lesson);
    if (!list || !list.every(x => x && x.d)) return;
    let t = f * list.reduce((a, x) => a + x.d, 0), p = 0;
    while (p < list.length - 1 && t > list[p].d) { t -= list[p].d; p++; }
    let ci = 0; const c = list[p].c || [];
    while (ci + 1 < c.length && c[ci + 1] <= t) ci++;
    playPage(p, ci, true, t);
  };
  barHit.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    AU.scrubbing = true;
    barHit.classList.add('dragging');
    try { barHit.setPointerCapture(e.pointerId); } catch {}
    previewFrac(getFrac(e));
    armAutoCollapse();
  });
  barHit.addEventListener('pointermove', (e) => {
    if (!AU.scrubbing) return;
    previewFrac(getFrac(e));
  });
  const endScrub = (e) => {
    if (!AU.scrubbing) return;
    const f = getFrac(e);
    AU.scrubbing = false;
    barHit.classList.remove('dragging');
    commitSeek(f);
    armAutoCollapse();
  };
  barHit.addEventListener('pointerup', endScrub);
  barHit.addEventListener('pointercancel', () => { AU.scrubbing = false; barHit.classList.remove('dragging'); });
}

/* Settings sheet */
$$('[data-set-theme]').forEach(b => b.addEventListener('click', () => { STATE.set.theme = b.dataset.setTheme; applySettings(); }));
$$('[data-set-paper]').forEach(b => b.addEventListener('click', () => { STATE.set.paper = b.dataset.setPaper; applySettings(); }));
$$('[data-set-size]').forEach(b => b.addEventListener('click', () => { STATE.set.size = b.dataset.setSize; applySettings(); }));
$$('[data-set-font]').forEach(b => b.addEventListener('click', () => { STATE.set.font = b.dataset.setFont; applySettings(); }));
$$('[data-set-style]').forEach(b => b.addEventListener('click', () => { STATE.set.style = b.dataset.setStyle; applySettings(); if (AU.on) playPage(AU.page, 0, true); }));
$$('[data-sw]').forEach(b => b.addEventListener('click', () => {
  const k = b.dataset.sw; STATE.set[k] = !STATE.set[k]; applySettings();
  if (k === 'slides' && !STATE.set.slides) hideBoard();
  if (k === 'readfirst' && AU.on) playPage(AU.page, 0, true);
  if (k === 'explain' && !STATE.set.explain) clearExplainPop();
}));

/* Dismiss speech bubble when tapping outside */
document.addEventListener('click', (e) => {
  if ($('.xw') && !e.target.closest('.xw, .xbar, [data-x], dfn')) clearExplainPop();
});

/* Welcome Auth Gate with smooth sliding pill & collapsible Name field */
$('#gateTabUp').addEventListener('click', () => {
  STATE.gateMode = 'up';
  $('#gateSeg')?.setAttribute('data-pos', '0');
  $('#gateTabUp').classList.add('active'); $('#gateTabIn').classList.remove('active');
  $('#gateNameWrap').classList.remove('is-collapsed');
  $('#gateSubmitBtn').textContent = 'Create free account';
  $('#gateMsg').textContent = '';
});
$('#gateTabIn').addEventListener('click', () => {
  STATE.gateMode = 'in';
  $('#gateSeg')?.setAttribute('data-pos', '1');
  $('#gateTabIn').classList.add('active'); $('#gateTabUp').classList.remove('active');
  $('#gateNameWrap').classList.add('is-collapsed');
  $('#gateSubmitBtn').textContent = 'Sign in';
  $('#gateMsg').textContent = '';
});
$('#gateMagicBtn').addEventListener('click', async () => {
  const em = $('#gateForm input[name=em]').value.trim();
  if (!em) { $('#gateMsg').textContent = 'Enter your email address first.'; return; }
  if (!STATE.sbc) { $('#gateMsg').textContent = 'Connect to internet to sign in.'; return; }
  const { error } = await STATE.sbc.auth.signInWithOtp({ email: em, options: { emailRedirectTo: AUTH_RETURN } });
  $('#gateMsg').textContent = error ? error.message : 'Check your email for a sign-in link.';
});
$('#gateForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!STATE.sbc) { $('#gateMsg').textContent = 'Connect to internet to sign in.'; return; }
  const f = e.target, em = f.em.value.trim(), pw = f.pw.value, nm = f.name?.value.trim();
  $('#gateMsg').textContent = 'Please wait…';
  if (STATE.gateMode === 'up') {
    const { data, error } = await STATE.sbc.auth.signUp({ email: em, password: pw, options: { data: nm ? { full_name: nm } : undefined, emailRedirectTo: AUTH_RETURN } });
    if (error) { $('#gateMsg').textContent = error.message; return; }
    if (nm) { STATE.profile.name = nm; writeJSON('e360profile', STATE.profile); }
    $('#gateMsg').textContent = data?.session ? 'Account created!' : 'Check your email to confirm your account.';
    if (data?.session) { setUser(data.session.user); render(true); }
  } else {
    const { data, error } = await STATE.sbc.auth.signInWithPassword({ email: em, password: pw });
    if (error) { $('#gateMsg').textContent = error.message; return; }
    $('#gateMsg').textContent = '';
    setUser(data.user);
    render(true);
  }
});

/* Boot */
applySettings();
if (!hasSavedSession()) showAuthGateIfNeeded();
render();
loadRefs();
ensureCards().then(() => updateChrome());
initSupabase();
refreshCourseManifest(false);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { refreshCourseManifest(false); checkAppUpdate(false); }
  else pushProgress(false);
});
setInterval(() => pushProgress(false), 15000);

/* ---------- App updates: new design, features and fixes without a new install ----------
   GitHub publishes app/version.json and a zip on the website. The app downloads a newer build in the background and
   switches to it the next time it leaves the screen. If a build fails to start, the updater returns to the last good one. */
async function nativeLevel() {
  try { return Number((await window.Capacitor.Plugins.App.getInfo()).version.split('.')[1]) || 0; } catch { return 0; }
}
function holdUpdateWhilePlaying() {
  // Installing reloads the app, so never do it while the tutor is talking with the screen off.
  const hold = AU.on && AU.state === 'playing';
  if (!UPD.queued || UPD.held === hold) return;
  UPD.held = hold;
  (hold ? Updater.setMultiDelay({ delayConditions: [{ kind: 'kill', value: '' }] }) : Updater.cancelDelay()).catch(() => { UPD.held = null; });
}
async function checkAppUpdate(manual) {
  if (!Updater || !BUILD || UPD.busy) return;
  UPD.busy = true;
  try {
    const res = await fetch(`${REMOTE_ORIGIN}/app/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const v = await res.json();
    if (!(v.build > BUILD) || v.build === UPD.queued || readJSON('e360badbuilds', []).includes(v.build)) return;
    if (v.native > await nativeLevel()) {
      if (manual) toast('A new version of the app is available. Please install it to get the latest features.');
      return;
    }
    const b = await Updater.download({ url: `${REMOTE_ORIGIN}/app/${v.file}`, version: String(v.build), checksum: v.sha256 });
    await Updater.next({ id: b.id });
    UPD.queued = v.build;
    UPD.held = null;
    holdUpdateWhilePlaying();
    if (manual) toast('Update ready. It will be used next time you open the app.');
  } catch { /* offline or interrupted: try again next time */ } finally { UPD.busy = false; }
}
if (Updater) {
  const markBad = (r) => {
    const n = Number(r?.bundle?.version);
    if (n) writeJSON('e360badbuilds', [...new Set([...readJSON('e360badbuilds', []), n])].slice(-20));
  };
  Updater.addListener('updateFailed', markBad);
  // Reaching this line means the new build started properly, so keep it.
  Updater.notifyAppReady().then(() => Updater.getFailedUpdate?.()).then(markBad).catch(() => {}).then(() => checkAppUpdate(false));
}
console.log(`e360 build ${BUILD}`);

/* ---------- Android: back button and sign-in links ---------- */
function goBack() {
  if ($('.xw')) { clearExplainPop(); return true; }
  const sheet = $('.sheet-backdrop.open');
  if (sheet) { closeSheet(sheet.id); return true; }
  if (AU.exp) { setPlayerExpanded(false); return true; }
  if (!$('#authGate').classList.contains('hidden')) return false;
  if (STATE.screen === 'reader') { $('#backBtn').click(); return true; }
  if (STATE.screen !== 'home') { STATE.screen = 'home'; render(); return true; }
  return false;
}
async function openAuthLink(url) {
  if (!/^dev\.exxplainer360\.app:\/\/login/.test(url || '')) return;
  const code = new URL(url).searchParams.get('code');
  for (let i = 0; i < 40 && !STATE.sbc; i++) await new Promise(r => setTimeout(r, 100));
  if (!code || !STATE.sbc) { toast('That sign-in link did not work. Please ask for a new one.'); return; }
  const { error } = await STATE.sbc.auth.exchangeCodeForSession(code);
  toast(error ? 'That sign-in link has expired. Please ask for a new one.' : 'Signed in ✓');
}
{
  const app = window.Capacitor?.Plugins?.App;
  if (NATIVE && app) {
    app.addListener('backButton', () => { if (!goBack()) app.exitApp(); });
    app.addListener('appUrlOpen', (e) => openAuthLink(e?.url));
    app.getLaunchUrl?.().then(r => openAuthLink(r?.url)).catch(() => {});
  }
}
