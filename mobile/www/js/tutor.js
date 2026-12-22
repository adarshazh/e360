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
        items.push({ mode: sg.x ? 'explain' : 'talk', ti: lesson.tutor.indexOf(sg), k, x: sg.x || null, t: sg.t || '', s: sg.s, u: sg.u, pull: sg.pull ? k : null, ex: isEx, kind: b.type });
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
    const way = pgIdx > STATE.pageIdx ? 'next' : 'prev';
    STATE.pageIdx = pgIdx;
    STATE.pos[lesson.id] = { p: pgIdx, n: STATE.pages.length, t: Date.now() };
    writeJSON('e360pos', STATE.pos);
    render(false, way);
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

/* Find where the tutor explains the sentence that was tapped. lesson.jump lists, for each paragraph, which spoken sentence
   covers each written one; the recording's `s` holds the start of every spoken sentence. */
const plainKey = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 60);
function spokenSpot(lesson, items, key, sentence) {
  const rows = lesson.jump?.[key], want = plainKey(sentence);
  if (!rows || !want) return null;
  const hit = rows.find(r => r[0] === want) || rows.find(r => r[0].startsWith(want.slice(0, 28)) || want.startsWith(r[0].slice(0, 28)));
  const idx = hit ? items.findIndex(it => it.ti === hit[1]) : -1;
  if (idx < 0) return null;
  const track = getRecTrack(lesson, STATE.pageIdx);
  return { idx, sec: (track?.c?.[idx] || 0) + (track?.s?.[idx]?.[hit[2]] || 0) };
}
function explainHere(key, sentence) {
  const lesson = STATE.lessonsCache[STATE.lessonId];
  if (!lesson) return;
  if (STATE.set.style === 'read') { STATE.set.style = 'tutor'; applySettings(); }
  if (!STATE.set.slides) { STATE.set.slides = true; applySettings(); }
  const items = buildTutorItems(lesson, STATE.pageIdx);
  const spot = spokenSpot(lesson, items, key, sentence);
  if (spot) { playPage(STATE.pageIdx, spot.idx, false, spot.sec || null); return; }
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
