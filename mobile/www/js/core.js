/* Core: constants, saved state, small helpers and settings. See ../../STRUCTURE.md for what lives where. */

// On a Cloudflare preview link, use that preview's own chapters, so a branch can be tried before it goes live.
const REMOTE_ORIGIN = /\.exxplainer360\.pages\.dev$/.test(location.hostname) ? location.origin : 'https://exxplainer360.pages.dev';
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
  guest: (() => { try { return sessionStorage.getItem('e360guest') === '1'; } catch { return false; } })(),
  want: null, // what to open after signing in
  nav: 0,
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
