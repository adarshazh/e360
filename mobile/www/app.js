/* Exxplainer 360 — Native-feeling Android App (Capacitor)
   Matches the approved prototype UI and runs on the real e360 repo data,
   Supabase Auth/sync, tutor audio, and /api/mark AI second opinion. */

const REMOTE_ORIGIN = 'https://exxplainer360.pages.dev';
const SB_URL = 'https://jvyguspplasdmgwpiyri.supabase.co';
const SB_KEY = 'sb_publishable_gv4DILSMKl9JaObZku-etw_cbeqVfM0';
const AKEYS = ['e360done', 'e360pos', 'e360rev', 'e360days', 'e360set', 'e360case'];
const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

const COURSES = [
  { id: 'nebosh', title: 'NEBOSH International Diploma', desc: '3 books, tutor per chapter, exercises & exam practice.', col: '#1934CF', live: true },
  { id: 'igc', title: 'NEBOSH IGC', desc: 'Practical management & workplace hazards guide.', col: '#1f6f64', live: false },
  { id: 'fire', title: 'Fire safety', desc: 'Prevention, detection, evacuation & legal duties.', col: '#a24f33', live: false },
  { id: 'const', title: 'Construction safety', desc: 'Site hazards, lifting, excavations & CDM control.', col: '#b7791f', live: false },
  { id: 'risk', title: 'Risk assessment essentials', desc: 'Hands-on templates and real scoring walkthroughs.', col: '#5b4bb7', live: false },
  { id: 'env', title: 'Environmental management', desc: 'Pollution control, waste duties & ISO 14001.', col: '#2f7d3a', live: false },
];

const C = window.COURSE || { units: [] };
const L = window.LESSONS || [];
const U = Object.fromEntries(C.units.map(u => [u.id, u]));

const readJSON = (k, fb) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fb; } catch { return fb; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));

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
  cardIdx: 0,
  cardFlipped: false,
  caseId: L[0]?.id || 'd1',
  caseOpenDoc: -1,
  quizAnswers: {},
  tabsActive: {},
  thinkOpen: {},
  audioPlaying: false,
  audioSpeed: 1,
  audioSrc: '',
  audioTime: 0,
  audioDur: 0,
  done: readJSON('e360done', {}),
  pos: readJSON('e360pos', {}),
  rev: readJSON('e360rev', {}),
  days: readJSON('e360days', []),
  cs: readJSON('e360case', {}),
  set: Object.assign({ theme: 'light', paper: 'default', font: 'book', size: 'md' }, readJSON('e360set', {})),
  aiBusy: {},
  sbUser: null,
  sbc: null,
  lastSent: '',
  authMsg: '',
  authMode: 'in',
};

const audioEl = new Audio();
audioEl.preload = 'metadata';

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

function applySettings() {
  const r = document.documentElement;
  r.dataset.theme = STATE.set.theme || 'light';
  r.dataset.paper = STATE.set.paper || 'default';
  r.dataset.readerFont = STATE.set.font || 'book';
  r.dataset.readerSize = STATE.set.size || 'md';
  writeJSON('e360set', STATE.set);
  $$('[data-set-theme]').forEach(b => b.classList.toggle('active', b.dataset.setTheme === STATE.set.theme));
  $$('[data-set-paper]').forEach(b => b.classList.toggle('active', b.dataset.setPaper === STATE.set.paper));
  $$('[data-set-size]').forEach(b => b.classList.toggle('active', b.dataset.setSize === STATE.set.size));
  $$('[data-set-font]').forEach(b => b.classList.toggle('active', b.dataset.setFont === STATE.set.font));
}

function openSheet(id) {
  document.getElementById(id).classList.add('open');
  if (id === 'searchSheet') {
    loadSearchIndex().then(() => renderSearch($('#searchInput').value));
    setTimeout(() => $('#searchInput').focus(), 180);
  }
}
function closeSheet(id) { document.getElementById(id).classList.remove('open'); }

function showExplain(badge, title, bodyHtml) {
  $('#explainBadge').textContent = badge;
  $('#explainTitle').textContent = title;
  $('#explainBody').innerHTML = bodyHtml;
  openSheet('explainSheet');
}

const EXPLAIN_LABELS = { e: 'EXAMPLE', s: 'IN PLAIN WORDS', w: 'WHY IT MATTERS' };
const EXPLAIN_ICONS = {
  e: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2v.3h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/></svg>',
  s: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>',
  w: '<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/></svg>',
};

function clearExplainPop() {
  $$('.x-hl').forEach(n => n.classList.remove('x-hl'));
  $$('.xpl-pop').forEach(n => n.remove());
  const bar = $('#xbarFloat');
  if (bar) bar.remove();
}

function openExplainPop(el, ex, mode) {
  clearExplainPop();
  el.classList.add('x-hl');
  const m = (ex && ex[mode]) ? mode : (ex.e ? 'e' : (ex.s ? 's' : 'w'));
  const text = (ex && ex[m]) || '';

  const pop = document.createElement('div');
  pop.className = 'xpl-pop';
  pop.innerHTML = `<div class="xpl-pop-hd"><span class="xpl-kind">${EXPLAIN_LABELS[m]}</span><button class="xpl-x" aria-label="Close">×</button></div><p class="xpl-note">${esc(text)}</p><div class="xpl-lab">e360 author notes</div>`;
  pop.querySelector('.xpl-x').addEventListener('click', (ev) => { ev.stopPropagation(); clearExplainPop(); });
  el.parentNode.insertBefore(pop, el);

  const bar = document.createElement('div');
  bar.id = 'xbarFloat';
  bar.className = 'xbar-float';
  bar.innerHTML = ['e', 's', 'w'].filter(k => ex && ex[k]).map(k =>
    `<button class="xbar-btn ${k === m ? 'active' : ''}" data-xm="${k}" aria-label="${EXPLAIN_LABELS[k]}">${EXPLAIN_ICONS[k]}</button>`
  ).join('') + `<button class="xbar-tu" data-xm="tu"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg><span>Explain this section</span></button>`;
  bar.querySelectorAll('[data-xm]').forEach(btn => btn.addEventListener('click', (ev) => {
    ev.stopPropagation();
    const xm = btn.dataset.xm;
    if (xm === 'tu') {
      clearExplainPop();
      const lesson = STATE.lessonsCache[STATE.lessonId];
      if (lesson) loadPageAudio(lesson, STATE.pageIdx, true);
    } else {
      openExplainPop(el, ex, xm);
    }
  }));
  document.body.appendChild(bar);
  pop.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}

function streakCount() {
  if (!Array.isArray(STATE.days) || !STATE.days.length) return 0;
  const set = new Set(STATE.days);
  let d = new Date();
  let n = 0;
  for (let i = 0; i < 60; i++) {
    const k = d.toISOString().slice(0, 10);
    if (set.has(k)) { n++; d.setDate(d.getDate() - 1); }
    else if (i === 0) { d.setDate(d.getDate() - 1); }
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

/* ---------- Data Loading (bundled offline) ---------- */
async function loadLesson(id) {
  if (STATE.lessonsCache[id]) return STATE.lessonsCache[id];
  const res = await fetch(`data/lessons/${id}.json`);
  const data = await res.json();
  STATE.lessonsCache[id] = data;
  return data;
}
async function loadRefs() {
  if (STATE.refs) return STATE.refs;
  try {
    const res = await fetch('data/refs.json');
    STATE.refs = await res.json();
  } catch { STATE.refs = { gloss: [], cmdw: [] }; }
  return STATE.refs;
}
async function loadSearchIndex() {
  if (STATE.searchIndex) return STATE.searchIndex;
  try {
    const res = await fetch('data/search.json');
    STATE.searchIndex = await res.json();
  } catch { STATE.searchIndex = []; }
  return STATE.searchIndex;
}

async function ensureCards() {
  if (STATE.cards.length) return STATE.cards;
  const cards = [];
  for (const l of L) {
    try {
      const data = await loadLesson(l.id);
      (data.blocks || []).forEach(b => {
        if (b.type === 'flash' && Array.isArray(b.items)) {
          b.items.forEach(([q, a]) => cards.push({ q, a, ch: `Chapter ${l.topic}`, id: `${l.id}:${q}` }));
        }
      });
    } catch {}
  }
  if (!cards.length) {
    const refs = await loadRefs();
    (refs.gloss || []).slice(0, 12).forEach(g => cards.push({ q: g.t, a: g.d, ch: 'Glossary', id: `g:${g.k}` }));
  }
  STATE.cards = cards;
  return cards;
}

function splitPages(lesson) {
  const blocks = lesson.blocks || [];
  const pages = [];
  let cur = [];
  blocks.forEach(b => {
    if (b.type === 'section' && cur.length) {
      pages.push(cur);
      cur = [b];
    } else {
      cur.push(b);
    }
  });
  if (cur.length) pages.push(cur);
  return pages.length ? pages : [blocks];
}

/* ---------- Supabase Auth & Sync ---------- */
function localBundle() {
  const o = {};
  AKEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v) o[k] = JSON.parse(v); } catch {} });
  return o;
}
function mergeBundles(a, b) {
  const o = { ...a };
  o.e360done = { ...(a.e360done || {}), ...(b.e360done || {}) };
  const pa = a.e360pos || {}, pb = b.e360pos || {};
  o.e360pos = { ...pa };
  Object.keys(pb).forEach(k => { if (!pa[k] || (pb[k].t || 0) > (pa[k].t || 0)) o.e360pos[k] = pb[k]; });
  if (a.e360days || b.e360days) o.e360days = [...new Set([...(Array.isArray(a.e360days) ? a.e360days : []), ...(Array.isArray(b.e360days) ? b.e360days : [])])];
  if (a.e360rev || b.e360rev) o.e360rev = { ...(b.e360rev || {}), ...(a.e360rev || {}) };
  if (a.e360case || b.e360case) {
    const A = a.e360case || {}, B = b.e360case || {}, m = {};
    new Set([...Object.keys(A), ...Object.keys(B)]).forEach(c => {
      m[c] = { ...(A[c] || {}) };
      Object.entries(B[c] || {}).forEach(([q, v]) => {
        const x = m[c][q];
        if (!x || (v && (v.t || 0) > (x.t || 0))) m[c][q] = v;
      });
    });
    o.e360case = m;
  }
  o.e360set = a.e360set || b.e360set;
  return o;
}
async function pushProgress(force) {
  if (!STATE.sbc || !STATE.sbUser) return;
  const data = localBundle();
  const j = JSON.stringify(data);
  if (!force && j === STATE.lastSent) return;
  const { error } = await STATE.sbc.from('progress').upsert({
    user_id: STATE.sbUser.id, data, updated_at: new Date().toISOString()
  });
  if (!error) STATE.lastSent = j;
}
async function pullProgress() {
  if (!STATE.sbc || !STATE.sbUser) return;
  const { data: row } = await STATE.sbc.from('progress').select('data').eq('user_id', STATE.sbUser.id).maybeSingle();
  const local = localBundle();
  const merged = row && row.data ? mergeBundles(local, row.data) : local;
  Object.entries(merged).forEach(([k, v]) => writeJSON(k, v));
  STATE.done = merged.e360done || {};
  STATE.pos = merged.e360pos || {};
  STATE.rev = merged.e360rev || {};
  STATE.days = merged.e360days || [];
  STATE.cs = merged.e360case || {};
  await pushProgress(true);
  render();
}
function initSupabase() {
  const sc = document.createElement('script');
  sc.src = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js';
  sc.onload = async () => {
    try {
      STATE.sbc = window.supabase.createClient(SB_URL, SB_KEY, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true }
      });
      STATE.sbc.auth.onAuthStateChange((ev, ses) => {
        STATE.sbUser = ses?.user || null;
        if (STATE.sbUser && ev === 'SIGNED_IN') pullProgress();
        updateChrome();
        if (STATE.screen === 'profile') render();
      });
      const { data } = await STATE.sbc.auth.getSession();
      STATE.sbUser = data?.session?.user || null;
      if (STATE.sbUser) pullProgress();
      updateChrome();
    } catch {}
  };
  document.head.appendChild(sc);
}

/* ---------- Audio Tutor ---------- */
function getPageAudioSrc(lesson, pgIdx) {
  const def = lesson.audio?.def;
  const voice = def && lesson.audio?.voices?.[def];
  const pg = voice?.pages?.[pgIdx];
  if (!pg || !pg.f) return null;
  return `${REMOTE_ORIGIN}/${pg.f}`;
}
function loadPageAudio(lesson, pgIdx, autoPlay) {
  const src = getPageAudioSrc(lesson, pgIdx);
  if (!src) {
    audioEl.pause();
    STATE.audioPlaying = false;
    STATE.audioSrc = '';
    STATE.audioTime = 0;
    STATE.audioDur = 0;
    updateAudioUI();
    return;
  }
  if (STATE.audioSrc !== src) {
    STATE.audioSrc = src;
    audioEl.src = src;
    audioEl.playbackRate = STATE.audioSpeed;
    STATE.audioTime = 0;
    STATE.audioDur = 0;
  }
  if (autoPlay) {
    audioEl.play().then(() => { STATE.audioPlaying = true; updateAudioUI(); })
      .catch(() => { STATE.audioPlaying = false; toast('Audio needs internet connection'); updateAudioUI(); });
  }
  updateAudioUI();
}
function toggleAudio() {
  if (!STATE.audioSrc) {
    const lesson = STATE.lessonsCache[STATE.lessonId];
    if (lesson) loadPageAudio(lesson, STATE.pageIdx, true);
    return;
  }
  if (audioEl.paused) {
    audioEl.play().then(() => { STATE.audioPlaying = true; updateAudioUI(); })
      .catch(() => toast('Could not play audio right now'));
  } else {
    audioEl.pause();
    STATE.audioPlaying = false;
    updateAudioUI();
  }
}
function updateAudioUI() {
  $('#audioIcon').innerHTML = STATE.audioPlaying
    ? '<rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/>'
    : '<path d="M8 5v14l11-7z"/>';
  $('#audioTime').textContent = `${fmtTime(STATE.audioTime)} / ${fmtTime(STATE.audioDur)}`;
  const pct = STATE.audioDur ? Math.min(100, (STATE.audioTime / STATE.audioDur) * 100) : 0;
  $('#seekFill').style.width = `${pct}%`;
  $('#speedBtn').textContent = `${STATE.audioSpeed}×`;
  const showPlayer = (STATE.screen === 'reader' && !!STATE.audioSrc) || STATE.audioPlaying;
  $('#miniPlayer').classList.toggle('hidden', !showPlayer);
}
function clearTutorCard() {
  $$('.tutor-hl').forEach(el => el.classList.remove('tutor-hl'));
  const card = $('#tutorSlideCard');
  if (card) card.remove();
}
function syncTutorCue() {
  if (STATE.screen !== 'reader' || !STATE.audioPlaying) return;
  const lesson = STATE.lessonsCache[STATE.lessonId];
  const def = lesson?.audio?.def;
  const pg = def && lesson?.audio?.voices?.[def]?.pages?.[STATE.pageIdx];
  const cues = pg?.c;
  const tutorArr = lesson?.tutor;
  if (!Array.isArray(cues) || !Array.isArray(tutorArr) || !cues.length) return;
  let ci = 0;
  for (let i = 0; i < cues.length; i++) {
    if (STATE.audioTime >= cues[i]) ci = i;
    else break;
  }
  const cue = tutorArr[ci] || tutorArr[0];
  if (!cue) return;
  // Highlight linked paragraph in green if present
  $$('.tutor-hl').forEach(el => el.classList.remove('tutor-hl'));
  if (cue.x) {
    const target = $(`[data-x="${cue.x}"]`);
    if (target) target.classList.add('tutor-hl');
  }
  // Show/update sticky tutor caption/slide card at top of reader
  const body = $('.reader-body');
  if (body && cue.t) {
    let card = $('#tutorSlideCard');
    if (!card) {
      card = document.createElement('div');
      card.id = 'tutorSlideCard';
      card.className = 'tutor-slide-card';
      body.prepend(card);
    }
    card.innerHTML = `<div class="tutor-slide-hd"><span class="tutor-slide-badge">Tutor · ${ci + 1}/${cues.length}</span><button class="xpl-x" id="closeTutorCard" aria-label="Close">×</button></div><p class="tutor-slide-text">${esc(cue.t)}</p>`;
    const cb = card.querySelector('#closeTutorCard');
    if (cb) cb.onclick = () => { audioEl.pause(); STATE.audioPlaying = false; clearTutorCard(); updateAudioUI(); };
  }
}

audioEl.addEventListener('timeupdate', () => {
  STATE.audioTime = audioEl.currentTime;
  STATE.audioDur = audioEl.duration || 0;
  updateAudioUI();
  syncTutorCue();
});
audioEl.addEventListener('loadedmetadata', () => {
  STATE.audioDur = audioEl.duration || 0;
  updateAudioUI();
});
audioEl.addEventListener('ended', () => {
  STATE.audioPlaying = false;
  clearTutorCard();
  updateAudioUI();
});

/* ---------- Chrome ---------- */
function updateChrome() {
  const isReader = STATE.screen === 'reader';
  const curLesson = STATE.lessonsCache[STATE.lessonId];
  $('#backBtn').classList.toggle('hidden', !isReader);
  $('#brandBtn').classList.toggle('hidden', isReader);
  if (isReader && curLesson) {
    $('#headerTitle').textContent = `${curLesson.topic} ${curLesson.topicTitle}`;
    $('#headerSub').textContent = `${U[curLesson.unit]?.code || 'DI1'} · Page ${STATE.pageIdx + 1} of ${STATE.pages.length || 1}`;
    $('#readingBar').style.width = `${Math.round(((STATE.pageIdx + 1) / Math.max(1, STATE.pages.length)) * 100)}%`;
  } else {
    $('#headerTitle').textContent = 'Exxplainer 360';
    $('#headerSub').textContent = STATE.sbUser ? `Synced · ${STATE.sbUser.email}` : 'Saved on this device';
    $('#readingBar').style.width = '0%';
  }

  $('#readerPager').classList.toggle('hidden', !isReader);
  if (isReader) {
    $('#pgLabel').textContent = `Page ${STATE.pageIdx + 1} of ${STATE.pages.length || 1}`;
    $('#prevPgBtn').disabled = STATE.pageIdx === 0;
    $('#prevPgBtn').style.opacity = STATE.pageIdx === 0 ? '0.4' : '1';
    const isLast = STATE.pageIdx >= STATE.pages.length - 1;
    $('#nextPgBtn').textContent = isLast ? (STATE.done[STATE.lessonId] ? 'Done ✓' : 'Finish ✓') : 'Next →';
  }

  $$('.nav-tab').forEach(t => {
    const active = t.dataset.tab === (isReader ? 'library' : STATE.screen);
    t.classList.toggle('active', active);
  });

  const due = STATE.cards.length ? Math.max(0, STATE.cards.length - STATE.cardIdx) : 0;
  const badge = $('#reviewBadge');
  badge.classList.toggle('hidden', due === 0);
  badge.textContent = due;

  updateAudioUI();
}

/* ---------- Screen Renderers ---------- */
function renderHome() {
  const doneCount = L.filter(l => STATE.done[l.id]).length;
  const pct = L.length ? Math.round((doneCount / L.length) * 100) : 0;
  const resumeLesson = L.find(l => !STATE.done[l.id] && STATE.pos[l.id]?.p > 0) || L.find(l => !STATE.done[l.id]) || L[0];
  const resumePos = resumeLesson ? (STATE.pos[resumeLesson.id]?.p || 0) : 0;
  const streak = streakCount();

  return `<div class="stack">
    <section class="hero-card">
      <div class="hero-top">
        <span><i class="dot-ok"></i>${STATE.sbUser ? 'Supabase synced' : 'Offline ready'}</span>
        <span>${streak ? `${streak}-day streak` : `${L.length} live chapters`}</span>
      </div>
      <div>
        <div class="hero-kicker">Continue learning</div>
        <h2 class="hero-title">${esc(U[resumeLesson.unit]?.code || 'DI1')} · ${esc(resumeLesson.topic)} ${esc(resumeLesson.topicTitle)}</h2>
        <p class="hero-sub">${esc(resumeLesson.dek || resumeLesson.title)}</p>
      </div>
      <div>
        <div class="hero-meta">
          <span>NEBOSH Diploma · ${doneCount}/${L.length} completed</span>
          <span>${pct}%</span>
        </div>
        <div class="hero-bar"><div style="width:${Math.max(pct, doneCount ? 10 : 6)}%"></div></div>
      </div>
      <div class="hero-btns">
        <button class="btn-white" data-open-lesson="${resumeLesson.id}" data-open-page="${resumePos}">Resume chapter</button>
        <button class="btn-glass" data-listen-lesson="${resumeLesson.id}" data-open-page="${resumePos}">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
          Listen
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
        <div class="stat-lbl">Offline ready</div>
      </button>
      <button class="stat-tile" data-goto="exam">
        <div class="stat-num">${L.filter(l => l.hasCase || l.case).length || 2}</div>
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
            <span class="pill ${c.live ? 'live' : ''}">${c.live ? `${L.length} chapters out now · offline ready` : 'Coming soon'}</span>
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
              <div class="ch-meta">${l.mins} min read · Audio tutor · ${isDone ? 'Completed' : 'Offline ready'}</div>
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

function renderBlock(b, bIdx, lesson) {
  if (b.type === 'section') {
    return `<div class="reader-head">
      <div class="reader-kicker">${esc(lesson.topic)} · Section ${STATE.pageIdx + 1} of ${STATE.pages.length}</div>
      <h2>${esc(b.h)}</h2>
      <p class="reader-hint">Tap dotted terms for definitions or paragraphs for tutor notes.</p>
    </div>`;
  }
  if (b.type === 'text') return b.html || '';
  if (b.type === 'aside') {
    return `<div class="aside-box"><div class="aside-lbl">${esc(b.label || 'Note')}</div>${b.html || ''}</div>`;
  }
  if (b.type === 'steps' && Array.isArray(b.items)) {
    return `<div class="step-list">${b.items.map((it, i) => `
      <div class="step-item"><span class="step-n">${i + 1}</span><div><b>${esc(it.h)}</b><div style="color:var(--mute);margin-top:2px">${esc(it.p)}</div></div></div>
    `).join('')}</div>`;
  }
  if (b.type === 'table') {
    return `<div class="tbl-wrap"><table>
      ${b.head ? `<thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>` : ''}
      <tbody>${(b.rows || []).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
  }
  if (b.type === 'tabs' && Array.isArray(b.items)) {
    const key = `${lesson.id}:${STATE.pageIdx}:${bIdx}`;
    const active = STATE.tabsActive[key] || 0;
    const item = b.items[active] || b.items[0];
    return `<div class="ex-card">
      ${b.h ? `<div class="ex-kicker">${esc(b.h)}</div>` : ''}
      <div class="tab-strip">${b.items.map((it, i) => `<button class="tab-chip ${i === active ? 'active' : ''}" data-btab="${key}:${i}">${esc(it.label)}</button>`).join('')}</div>
      <div style="font-size:13.5px;line-height:1.55">${item.html || ''}</div>
    </div>`;
  }
  if (b.type === 'think') {
    const key = `${lesson.id}:${STATE.pageIdx}:${bIdx}`;
    const open = !!STATE.thinkOpen[key];
    return `<div class="ex-card">
      <div class="ex-kicker">Pause &amp; think</div>
      <div style="font-size:14px;font-weight:700">${esc(b.h || '')}</div>
      <div style="font-size:13px;color:var(--mute)">${esc(b.q || '')}</div>
      <button class="btn-secondary" data-think="${key}">${open ? 'Hide model points' : 'Show model points'}</button>
      ${open ? `<div class="ex-fb">${b.model || ''}</div>` : ''}
    </div>`;
  }
  if (b.type === 'quiz' && Array.isArray(b.qs)) {
    return b.qs.map((q, qi) => {
      const key = `${lesson.id}:${STATE.pageIdx}:${bIdx}:${qi}`;
      const pick = STATE.quizAnswers[key];
      const okIdx = q.a;
      return `<div class="ex-card">
        <div class="ex-kicker">${esc(b.h || 'Quick check')}</div>
        <div style="font-size:13.5px;font-weight:700">${esc(q.q)}</div>
        <div class="stack" style="gap:7px">
          ${(q.o || []).map((opt, oi) => {
            const cls = pick == null ? '' : (oi === okIdx ? 'ok' : (oi === pick ? 'bad' : ''));
            return `<button class="ex-opt ${cls}" data-quiz="${key}:${oi}">${esc(opt)}</button>`;
          }).join('')}
        </div>
        ${pick != null && q.e ? `<div class="ex-fb ${pick === okIdx ? 'ok' : 'bad'}">${esc(q.e)}</div>` : ''}
      </div>`;
    }).join('');
  }
  if (b.type === 'summary') {
    return `<div class="summary-box">${b.html || ''}</div>`;
  }
  if (b.type === 'terms' && Array.isArray(b.items)) {
    return `<div class="ex-card"><div class="ex-kicker">Key terms</div>
      ${b.items.map(([t, d]) => `<div class="term-row"><b>${esc(t)}</b><span>${esc(d)}</span></div>`).join('')}
    </div>`;
  }
  if (b.type === 'flash' && Array.isArray(b.items)) {
    return `<div class="ex-card">
      <div class="ex-kicker">${esc(b.h || 'Recall cards')}</div>
      <div style="font-size:13px;color:var(--mute)">${b.items.length} flashcards from this chapter are ready in your Review tab.</div>
      <button class="btn-secondary" data-goto="review">Open Spaced Review</button>
    </div>`;
  }
  return '';
}

function renderReader() {
  const lesson = STATE.lessonsCache[STATE.lessonId];
  if (!lesson) return `<div class="card">Loading chapter…</div>`;
  const pg = STATE.pages[STATE.pageIdx] || [];
  const isLast = STATE.pageIdx >= STATE.pages.length - 1;
  return `<div class="reader-body">
    ${pg.map((b, i) => renderBlock(b, i, lesson)).join('')}
    ${isLast ? `<div class="ex-card">
      <div style="font-size:14px;font-weight:700">Finish Chapter ${esc(lesson.topic)}?</div>
      <div style="font-size:12.5px;color:var(--mute)">Updates your progress bar and syncs with your Supabase account.</div>
      <button class="btn-primary ${STATE.done[lesson.id] ? 'ok' : ''}" id="finishChapterBtn">
        ${STATE.done[lesson.id] ? 'Completed ✓ · Review flashcards' : `Mark Chapter ${esc(lesson.topic)} complete`}
      </button>
    </div>` : ''}
  </div>`;
}

function renderReview() {
  if (!STATE.cards.length) return `<div class="card">Loading recall cards…</div>`;
  if (STATE.cardIdx >= STATE.cards.length) {
    return `<div class="stack" style="text-align:center;padding:40px 16px">
      <div style="width:52px;height:52px;border-radius:16px;background:var(--ok);color:#fff;font-size:24px;display:grid;place-items:center;margin:0 auto">✓</div>
      <h2 class="serif" style="margin:6px 0 0">All caught up!</h2>
      <p style="font-size:13px;color:var(--mute);margin:0">You reviewed all ${STATE.cards.length} recall cards.</p>
      <button class="btn-primary" id="restartCardsBtn">Review deck again</button>
    </div>`;
  }
  const card = STATE.cards[STATE.cardIdx];
  const left = STATE.cards.length - STATE.cardIdx;
  return `<div class="stack">
    <div class="section-hd">
      <div><h3 style="font-size:20px">Spaced review</h3><span>${esc(card.ch)}</span></div>
      <span class="pill live">${left} left</span>
    </div>

    <div class="flip-wrap">
      <div id="flashcard" class="flip-inner ${STATE.cardFlipped ? 'is-flipped' : ''}">
        <div class="flip-face">
          <div class="reader-kicker">Term · Tap to flip</div>
          <div class="serif" style="font-size:21px;font-weight:700;text-align:center;line-height:1.3">${esc(card.q)}</div>
          <div style="text-align:center;font-size:12px;color:var(--acc)">Show answer →</div>
        </div>
        <div class="flip-face flip-back">
          <div class="reader-kicker">${esc(card.ch)}</div>
          <div class="serif" style="font-size:15.5px;line-height:1.55;text-align:center">${esc(card.a)}</div>
          <div style="text-align:center;font-size:11.5px;color:var(--mute)">Rate your recall below</div>
        </div>
      </div>
    </div>

    <div class="rate-grid">
      <button class="rate-btn" data-rate="Again" style="background:var(--badbg);color:var(--bad)">Again<small>10m</small></button>
      <button class="rate-btn" data-rate="Hard" style="background:rgba(224,161,0,0.16);color:#8a5d00">Hard<small>1d</small></button>
      <button class="rate-btn" data-rate="Good" style="background:var(--okbg);color:var(--ok)">Good<small>3d</small></button>
      <button class="rate-btn" data-rate="Easy" style="background:var(--tint);color:var(--acc)">Easy<small>7d</small></button>
    </div>
  </div>`;
}

function renderExam() {
  const lesson = STATE.lessonsCache[STATE.caseId];
  const csList = L.filter(l => l.hasCase || l.case);
  if (!lesson || !lesson.case) {
    return `<div class="card">Loading case study…</div>`;
  }
  const kase = lesson.case;
  const saved = (STATE.cs[STATE.caseId] = STATE.cs[STATE.caseId] || {});
  const q = kase.qs?.[0];
  const qs = q ? (saved[q.id] = saved[q.id] || { a: '', reveal: false, ai: null }) : null;

  return `<div class="stack">
    <div>
      <div class="reader-kicker">Exam practice · Case studies</div>
      <h2 class="serif" style="margin:3px 0 0;font-size:21px">${esc(kase.title)}</h2>
    </div>

    <div class="tab-strip">
      ${csList.map(l => `<button class="tab-chip ${l.id === STATE.caseId ? 'active' : ''}" data-case="${l.id}">Chapter ${esc(l.topic)}</button>`).join('')}
    </div>

    <div class="aside-box" style="font-size:13px">${kase.intro || ''}</div>

    ${(kase.docs || []).map((doc, i) => `
      <div class="card" style="padding:0;overflow:hidden">
        <button data-doc="${i}" style="width:100%;padding:12px 14px;border:0;background:none;display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:600;text-align:left">
          <span>${esc(doc.title || doc.t || `Document ${i + 1}`)}</span>
          <span style="color:var(--acc);font-size:12px">${STATE.caseOpenDoc === i ? 'Hide ▲' : 'Read ▼'}</span>
        </button>
        ${STATE.caseOpenDoc === i ? `<div style="padding:0 14px 14px;border-top:1px solid var(--rule);padding-top:10px;font-size:12.5px;line-height:1.55;color:var(--mute)">${doc.html || doc.body || ''}</div>` : ''}
      </div>
    `).join('')}

    ${q ? `<div class="ex-card">
      <div class="ex-kicker">Question · ${q.marks} marks · ${esc(q.cw || 'Outline')}</div>
      <div style="font-size:13.5px;font-weight:700;line-height:1.45">${esc(q.q)}</div>
      <textarea id="caseAnswer" class="textarea-box" rows="5" placeholder="Draft your answer here (saved locally & synced)…">${esc(qs.a || '')}</textarea>
      <div class="stack" style="gap:8px">
        <button class="btn-primary" id="toggleRevealBtn">${qs.reveal ? 'Hide marking points' : 'Reveal marking points'}</button>
        <button class="btn-secondary" id="aiMarkBtn" ${STATE.aiBusy[q.id] ? 'disabled' : ''}>${STATE.aiBusy[q.id] ? 'Checking with AI…' : 'Get AI second opinion'}</button>
      </div>
      ${qs.reveal ? `<div class="ex-fb ok"><b>Marking points:</b><ul style="margin:6px 0 0;padding-left:18px">${(q.pts || []).map(p => `<li style="margin-bottom:4px">${esc(p)}</li>`).join('')}</ul></div>` : ''}
      ${qs.ai ? `<div class="ex-fb"><b>AI second opinion:</b> ${esc(qs.ai.tip || qs.ai.cw_note || 'Review complete.')}</div>` : ''}
    </div>` : ''}
  </div>`;
}

function renderProfile() {
  const user = STATE.sbUser;
  const doneCount = L.filter(l => STATE.done[l.id]).length;
  return `<div class="stack">
    <div class="card stack" style="gap:12px">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="width:44px;height:44px;border-radius:99px;background:${user ? 'var(--brand)' : '#6b7280'};color:#fff;font-weight:700;font-size:16px;display:grid;place-items:center;flex:none">
          ${user ? esc((user.email || '?')[0].toUpperCase()) : '?'}
        </div>
        <div style="min-width:0;flex:1">
          <div style="font-size:14.5px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${user ? esc(user.email) : 'Guest learner'}</div>
          <div style="font-size:12px;color:var(--mute)">${user ? 'Synced with Supabase' : 'Progress saved on this device'}</div>
        </div>
      </div>
      ${user ? `
        <div class="opt-grid-2">
          <button class="btn-secondary" id="syncNowBtn">Sync now</button>
          <button class="btn-secondary" id="signOutBtn">Sign out</button>
        </div>
      ` : `
        <form id="authForm" class="stack" style="gap:10px">
          <label class="field-lbl">Email<input class="field-input" type="email" name="em" required placeholder="you@example.com" /></label>
          <label class="field-lbl">Password<input class="field-input" type="password" name="pw" minlength="8" required placeholder="Minimum 8 characters" /></label>
          <button class="btn-primary" type="submit">${STATE.authMode === 'up' ? 'Create free account' : 'Sign in'}</button>
          <button type="button" class="btn-secondary" id="magicLinkBtn">Email me a sign-in link</button>
          ${STATE.authMsg ? `<div style="font-size:12px;color:var(--acc)">${esc(STATE.authMsg)}</div>` : ''}
        </form>
      `}
    </div>

    <div class="card" style="padding:0;overflow:hidden">
      <div class="toggle-row">
        <div><div style="font-size:13px;font-weight:600">Chapters completed</div><div style="font-size:11.5px;color:var(--mute)">Stored offline &amp; synced</div></div>
        <span class="pill ok">${doneCount}/${L.length}</span>
      </div>
      <div class="toggle-row">
        <div><div style="font-size:13px;font-weight:600">Dark appearance</div><div style="font-size:11.5px;color:var(--mute)">Easy on eyes at night</div></div>
        <button class="switch ${STATE.set.theme === 'dark' ? 'on' : ''}" id="profileDarkSwitch"><span></span></button>
      </div>
      <div class="toggle-row">
        <div><div style="font-size:13px;font-weight:600">Offline study bundle</div><div style="font-size:11.5px;color:var(--mute)">DI1 chapters, glossary &amp; search</div></div>
        <span class="pill live">Installed</span>
      </div>
    </div>

    <button class="btn-secondary" id="openSettingsProfileBtn">Open reading &amp; paper settings</button>
  </div>`;
}

function renderSearch(q) {
  const term = (q || '').trim().toLowerCase();
  const box = $('#searchResults');
  const rows = [];
  L.forEach(l => rows.push({ type: 'Chapter', title: `${l.topic} ${l.topicTitle}`, sub: l.dek || l.title, go: () => openLesson(l.id, 0) }));
  (STATE.refs?.gloss || []).forEach(g => rows.push({ type: 'Glossary', title: g.t, sub: g.d, go: () => showExplain('Glossary', g.t, `<p>${esc(g.d)}</p>`) }));
  const hits = term ? rows.filter(r => (r.title + ' ' + r.sub).toLowerCase().includes(term)).slice(0, 24) : rows.slice(0, 14);
  if (!hits.length) {
    box.innerHTML = `<div style="text-align:center;padding:30px 0;font-size:13px;color:var(--mute)">No matches for "${esc(q)}"</div>`;
    return;
  }
  box.innerHTML = hits.map((h, i) => `
    <button data-sr="${i}" class="course-card" style="padding:11px 12px">
      <div class="course-body">
        <div style="display:flex;justify-content:space-between;gap:8px;align-items:center">
          <span class="course-title" style="font-size:13px">${esc(h.title)}</span>
          <span class="pill live" style="flex:none">${h.type}</span>
        </div>
        <p class="course-desc" style="margin-bottom:0">${esc(h.sub)}</p>
      </div>
    </button>
  `).join('');
  $$('[data-sr]').forEach(btn => btn.addEventListener('click', () => {
    closeSheet('searchSheet');
    hits[Number(btn.dataset.sr)].go();
  }));
}

/* ---------- Navigation & Events ---------- */
async function openLesson(id, pageIdx = 0, autoPlay = false) {
  STATE.lessonId = id;
  const lesson = await loadLesson(id);
  STATE.pages = splitPages(lesson);
  STATE.pageIdx = Math.max(0, Math.min(pageIdx, STATE.pages.length - 1));
  STATE.screen = 'reader';
  STATE.pos[id] = { p: STATE.pageIdx, n: STATE.pages.length, t: Date.now() };
  writeJSON('e360pos', STATE.pos);
  markStudiedToday();
  loadPageAudio(lesson, STATE.pageIdx, autoPlay);
  render();
  pushProgress(false);
}

async function openExam(id) {
  STATE.caseId = id || L[0]?.id || 'd1';
  await loadLesson(STATE.caseId);
  STATE.screen = 'exam';
  render();
}

function bindEvents() {
  $$('[data-goto]').forEach(b => b.addEventListener('click', () => {
    const target = b.dataset.goto;
    if (target === 'exam') openExam(STATE.caseId);
    else if (target === 'review') { ensureCards().then(() => { STATE.screen = 'review'; render(); }); }
    else { STATE.screen = target; render(); }
  }));
  $$('[data-unit]').forEach(b => b.addEventListener('click', () => { STATE.unitTab = b.dataset.unit; render(); }));
  $$('[data-open-lesson]').forEach(b => b.addEventListener('click', () => openLesson(b.dataset.openLesson, Number(b.dataset.openPage || 0), false)));
  $$('[data-listen-lesson]').forEach(b => b.addEventListener('click', () => openLesson(b.dataset.listenLesson, Number(b.dataset.openPage || 0), true)));

  // Reader inline interactions
  $$('dfn[data-d]').forEach(el => el.addEventListener('click', (e) => {
    e.stopPropagation();
    showExplain('Glossary', el.textContent.trim(), `<p>${esc(el.dataset.d)}</p>`);
  }));
  $$('[data-x]').forEach(el => el.addEventListener('click', (e) => {
    e.stopPropagation();
    const lesson = STATE.lessonsCache[STATE.lessonId];
    const ex = lesson?.explain?.[el.dataset.x];
    if (!ex) return;
    openExplainPop(el, ex, 'e');
  }));
  $$('[data-btab]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.btab.split(':');
    const idx = Number(parts.pop());
    STATE.tabsActive[parts.join(':')] = idx;
    render();
  }));
  $$('[data-think]').forEach(b => b.addEventListener('click', () => {
    STATE.thinkOpen[b.dataset.think] = !STATE.thinkOpen[b.dataset.think];
    render();
  }));
  $$('[data-quiz]').forEach(b => b.addEventListener('click', () => {
    const parts = b.dataset.quiz.split(':');
    const oi = Number(parts.pop());
    STATE.quizAnswers[parts.join(':')] = oi;
    render();
  }));
  const finishBtn = $('#finishChapterBtn');
  if (finishBtn) finishBtn.addEventListener('click', () => {
    if (STATE.done[STATE.lessonId]) {
      ensureCards().then(() => { STATE.screen = 'review'; render(); });
    } else {
      STATE.done[STATE.lessonId] = { t: Date.now() };
      writeJSON('e360done', STATE.done);
      markStudiedToday();
      pushProgress(true);
      toast('Chapter completed & saved ✓');
      render();
    }
  });

  // Review
  const fc = $('#flashcard');
  if (fc) fc.addEventListener('click', () => { STATE.cardFlipped = !STATE.cardFlipped; fc.classList.toggle('is-flipped', STATE.cardFlipped); });
  $$('[data-rate]').forEach(b => b.addEventListener('click', () => {
    STATE.cardIdx++;
    STATE.cardFlipped = false;
    markStudiedToday();
    toast(`Scheduled (${b.dataset.rate})`);
    render();
  }));
  const restart = $('#restartCardsBtn');
  if (restart) restart.addEventListener('click', () => { STATE.cardIdx = 0; STATE.cardFlipped = false; render(); });

  // Exam
  $$('[data-case]').forEach(b => b.addEventListener('click', () => openExam(b.dataset.case)));
  $$('[data-doc]').forEach(b => b.addEventListener('click', () => {
    const i = Number(b.dataset.doc);
    STATE.caseOpenDoc = STATE.caseOpenDoc === i ? -1 : i;
    render();
  }));
  const ca = $('#caseAnswer');
  if (ca) ca.addEventListener('input', () => {
    const q = STATE.lessonsCache[STATE.caseId]?.case?.qs?.[0];
    if (!q) return;
    STATE.cs[STATE.caseId][q.id].a = ca.value;
    STATE.cs[STATE.caseId][q.id].t = Date.now();
    writeJSON('e360case', STATE.cs);
  });
  const tr = $('#toggleRevealBtn');
  if (tr) tr.addEventListener('click', () => {
    const q = STATE.lessonsCache[STATE.caseId]?.case?.qs?.[0];
    if (!q) return;
    STATE.cs[STATE.caseId][q.id].reveal = !STATE.cs[STATE.caseId][q.id].reveal;
    writeJSON('e360case', STATE.cs);
    render();
  });
  const aiBtn = $('#aiMarkBtn');
  if (aiBtn) aiBtn.addEventListener('click', async () => {
    const q = STATE.lessonsCache[STATE.caseId]?.case?.qs?.[0];
    if (!q) return;
    if (!STATE.sbUser || !STATE.sbc) { toast('Sign in on the Profile tab for AI feedback'); return; }
    const ans = (STATE.cs[STATE.caseId][q.id].a || '').trim();
    if (ans.split(/\s+/).length < 10) { toast('Write at least 10 words first'); return; }
    STATE.aiBusy[q.id] = true; render();
    try {
      const { data } = await STATE.sbc.auth.getSession();
      const tok = data?.session?.access_token;
      const r = await fetch(`${REMOTE_ORIGIN}/api/mark`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` },
        body: JSON.stringify({ q: q.q, cw: q.cw || 'Outline', cwdef: '', pts: q.pts || [], sents: ans.split(/(?<=[.!?])\s+/).filter(Boolean) })
      });
      const j = await r.json();
      if (j.ok) { STATE.cs[STATE.caseId][q.id].ai = j; writeJSON('e360case', STATE.cs); toast('AI feedback ready ✓'); }
      else toast('AI check unavailable right now');
    } catch { toast('Could not reach AI marking service'); }
    STATE.aiBusy[q.id] = false; render();
  });

  // Profile
  const syncBtn = $('#syncNowBtn');
  if (syncBtn) syncBtn.addEventListener('click', async () => { await pushProgress(true); toast('Progress synced ✓'); });
  const outBtn = $('#signOutBtn');
  if (outBtn) outBtn.addEventListener('click', async () => { if (STATE.sbc) await STATE.sbc.auth.signOut(); STATE.sbUser = null; toast('Signed out'); render(); });
  const darkSw = $('#profileDarkSwitch');
  if (darkSw) darkSw.addEventListener('click', () => { STATE.set.theme = STATE.set.theme === 'dark' ? 'light' : 'dark'; applySettings(); render(); });
  const osp = $('#openSettingsProfileBtn');
  if (osp) osp.addEventListener('click', () => openSheet('settingsSheet'));

  const af = $('#authForm');
  if (af) af.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!STATE.sbc) { STATE.authMsg = 'Connect to internet to sign in.'; render(); return; }
    const em = af.em.value.trim(), pw = af.pw.value;
    STATE.authMsg = 'Signing in…'; render();
    const { error } = await STATE.sbc.auth.signInWithPassword({ email: em, password: pw });
    STATE.authMsg = error ? error.message : 'Signed in!';
    if (!error) toast('Signed in & syncing ✓');
    render();
  });
  const ml = $('#magicLinkBtn');
  if (ml) ml.addEventListener('click', async () => {
    const em = $('#authForm input[name=em]')?.value.trim();
    if (!em) { toast('Enter your email first'); return; }
    if (!STATE.sbc) { toast('Connect to internet first'); return; }
    const { error } = await STATE.sbc.auth.signInWithOtp({ email: em, options: { emailRedirectTo: `${REMOTE_ORIGIN}/` } });
    STATE.authMsg = error ? error.message : 'Check your email for a sign-in link.';
    render();
  });
}

function render() {
  clearExplainPop();
  if (STATE.screen !== 'reader') clearTutorCard();
  const el = $('#screen');
  if (STATE.screen === 'home') el.innerHTML = renderHome();
  else if (STATE.screen === 'library') el.innerHTML = renderLibrary();
  else if (STATE.screen === 'reader') el.innerHTML = renderReader();
  else if (STATE.screen === 'review') el.innerHTML = renderReview();
  else if (STATE.screen === 'exam') el.innerHTML = renderExam();
  else if (STATE.screen === 'profile') el.innerHTML = renderProfile();
  el.scrollTop = 0;
  bindEvents();
  updateChrome();
}

// Persistent controls
$$('.nav-tab').forEach(b => b.addEventListener('click', () => {
  const tab = b.dataset.tab;
  if (tab === 'exam') openExam(STATE.caseId);
  else if (tab === 'review') ensureCards().then(() => { STATE.screen = 'review'; render(); });
  else { STATE.screen = tab; render(); }
}));
$('#brandBtn').addEventListener('click', () => { STATE.screen = 'home'; render(); });
$('#backBtn').addEventListener('click', () => { STATE.screen = 'library'; render(); });
$('#openSettingsBtn').addEventListener('click', () => openSheet('settingsSheet'));
$('#openSearchBtn').addEventListener('click', () => openSheet('searchSheet'));
$('#searchInput').addEventListener('input', (e) => renderSearch(e.target.value));
$$('[data-close]').forEach(b => b.addEventListener('click', () => closeSheet(b.dataset.close)));
$$('.sheet-backdrop').forEach(bd => bd.addEventListener('click', (e) => { if (e.target === bd) bd.classList.remove('open'); }));

$('#prevPgBtn').addEventListener('click', () => { if (STATE.pageIdx > 0) openLesson(STATE.lessonId, STATE.pageIdx - 1, false); });
$('#nextPgBtn').addEventListener('click', () => {
  if (STATE.pageIdx < STATE.pages.length - 1) openLesson(STATE.lessonId, STATE.pageIdx + 1, false);
  else {
    STATE.done[STATE.lessonId] = { t: Date.now() };
    writeJSON('e360done', STATE.done);
    pushProgress(true);
    toast('Chapter completed ✓');
    STATE.screen = 'home';
    render();
  }
});
$('#audioPlayBtn').addEventListener('click', toggleAudio);
$('#speedBtn').addEventListener('click', () => {
  STATE.audioSpeed = SPEEDS[(SPEEDS.indexOf(STATE.audioSpeed) + 1) % SPEEDS.length];
  audioEl.playbackRate = STATE.audioSpeed;
  updateAudioUI();
});
$('#seekBar').addEventListener('click', (e) => {
  if (!STATE.audioDur) return;
  const rect = e.currentTarget.getBoundingClientRect();
  audioEl.currentTime = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)) * STATE.audioDur;
});

$$('[data-set-theme]').forEach(b => b.addEventListener('click', () => { STATE.set.theme = b.dataset.setTheme; applySettings(); pushProgress(false); }));
$$('[data-set-paper]').forEach(b => b.addEventListener('click', () => { STATE.set.paper = b.dataset.setPaper; applySettings(); pushProgress(false); }));
$$('[data-set-size]').forEach(b => b.addEventListener('click', () => { STATE.set.size = b.dataset.setSize; applySettings(); pushProgress(false); }));
$$('[data-set-font]').forEach(b => b.addEventListener('click', () => { STATE.set.font = b.dataset.setFont; applySettings(); pushProgress(false); }));

// Boot
applySettings();
render();
loadRefs();
ensureCards().then(() => updateChrome());
initSupabase();
