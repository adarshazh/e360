/* ---------- Navigation & Event Binding ---------- */
async function openLesson(id, pageIdx = 0, autoPlayTutor = false, dir = '') {
  if (!canOpen(id)) { askToJoin(id, () => openLesson(id, pageIdx, autoPlayTutor)); return false; }
  const nav = ++STATE.nav, from = STATE.screen;
  let how = dir || (from === 'reader' ? 'fade' : 'push');
  STATE.lessonId = id;
  document.body.classList.remove('hide-chrome');
  if (!STATE.lessonsCache[id]) {
    // Not on the phone yet: go to the page straight away and show its outline while it loads.
    STATE.pages = [];
    STATE.pageIdx = 0;
    STATE.screen = 'reader';
    render(false, how);
    how = 'soft';
  }
  let lesson;
  try { lesson = await loadLesson(id); } catch {
    if (nav !== STATE.nav) return false;
    STATE.screen = from === 'reader' ? 'library' : from;
    render(false, 'pop');
    toast('This chapter needs an internet connection the first time');
    return false;
  }
  if (nav !== STATE.nav) return false; // something else was opened meanwhile
  STATE.pages = splitPages(lesson);
  STATE.pageIdx = Math.max(0, Math.min(pageIdx, STATE.pages.length - 1));
  STATE.screen = 'reader';
  STATE.pos[id] = { p: STATE.pageIdx, n: STATE.pages.length, t: Date.now() };
  writeJSON('e360pos', STATE.pos);
  markStudiedToday();
  render(false, how);
  if (autoPlayTutor) playPage(STATE.pageIdx, 0, false);
  else if (AU.on) stopTutor();
  pushProgress(false);
  return true;
}

async function goTab(tab) {
  if (tab === 'exam') return openExam(canOpen(STATE.caseId) ? STATE.caseId : freeId());
  const nav = ++STATE.nav;
  if (tab === 'review') { await ensureCards(); if (nav !== STATE.nav) return; }
  if (STATE.screen === tab) { $('#screen').scrollTo({ top: 0, behavior: 'smooth' }); return; }
  STATE.screen = tab;
  render();
}

async function openExam(id) {
  const cid = id || freeId() || 'd1';
  if (!canOpen(cid)) { askToJoin(cid, () => openExam(cid)); return; }
  const nav = ++STATE.nav, same = STATE.screen === 'exam';
  STATE.caseId = cid;
  STATE.casePick = null;
  if (!STATE.lessonsCache[cid]) { STATE.screen = 'exam'; render(false, 'fade'); }
  try { await Promise.all([loadLesson(cid), loadRefs()]); } catch { if (nav === STATE.nav) toast('This case study needs an internet connection the first time'); return; }
  if (nav !== STATE.nav) return;
  STATE.screen = 'exam';
  render(false, same ? 'soft' : 'fade');
}

function bindEvents() {
  $$('[data-goto]').forEach(b => b.addEventListener('click', () => goTab(b.dataset.goto)));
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
  $$('[data-dpick]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const row = b.closest('[data-dbin]'), was = STATE.dndPick, [k] = b.dataset.dpick.split(':');
    // In an ordering exercise, tapping a second step moves the first one there.
    if (row && was && was !== b.dataset.dpick && was.split(':')[0] === k) { placeItem(Number(k), Number(was.split(':')[1]), Number(row.dataset.dbin.split(':')[1])); return; }
    STATE.dndPick = was === b.dataset.dpick ? null : b.dataset.dpick; render(true);
  }));
  $$('[data-dbin]').forEach(b => b.addEventListener('click', () => {
    if (!STATE.dndPick) return;
    const [pk, pi] = STATE.dndPick.split(':'), [bk, ci] = b.dataset.dbin.split(':');
    if (pk === bk) placeItem(Number(bk), Number(pi), Number(ci));
  }));
  $$('[data-dunplace]').forEach(b => b.addEventListener('click', (e) => {
    e.stopPropagation();
    const [bk, pi] = b.dataset.dunplace.split(':').map(Number);
    const bin = Number(b.closest('[data-dbin]')?.dataset.dbin.split(':')[1]);
    if (STATE.dndPick && STATE.dndPick.split(':')[0] === String(bk)) placeItem(bk, Number(STATE.dndPick.split(':')[1]), bin);
    else placeItem(bk, pi, null);
  }));
  $$('[data-omv]').forEach(b => b.addEventListener('click', (e) => { e.stopPropagation(); placeItem(...b.dataset.omv.split(':').map(Number)); }));
  $$('[data-dcheck]').forEach(b => b.addEventListener('click', () => {
    const bk = Number(b.dataset.dcheck), key = `${STATE.lessonId}:${bk}`;
    (STATE.dndChecked = STATE.dndChecked || {})[key] = true;
    const [ok, n] = scoreItems(STATE.lessonsCache[STATE.lessonId].blocks[bk], key);
    playFeedback(ok === n ? pickOkFeedback() : ok > 0 ? 'part' : 'no');
    render(true);
  }));
  $$('[data-dreset]').forEach(b => b.addEventListener('click', () => {
    const key = `${STATE.lessonId}:${b.dataset.dreset}`;
    STATE.dndPlaced[key] = {};
    if (STATE.ex) delete STATE.ex[key];
    if (STATE.dndChecked) STATE.dndChecked[key] = false;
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
  $('#openGateBtn')?.addEventListener('click', () => openGate());
  $('#syncNowBtn')?.addEventListener('click', async () => { toast(await pullProgress() ? 'Synced ✓' : 'Could not sync. Check your connection.'); });
  $('#signOutBtn')?.addEventListener('click', async () => { await pushProgress(false); await STATE.sbc?.auth.signOut(); STATE.sbUser = null; STATE.guest = false; STATE.queue = null; STATE.screen = 'home'; showAuthGateIfNeeded(); toast('Signed out'); render(); });
  $('#profileDarkSwitch')?.addEventListener('click', () => { STATE.set.theme = STATE.set.theme === 'dark' ? 'light' : 'dark'; applySettings(); render(); });
  $('#profileTutorSwitch')?.addEventListener('click', () => { STATE.set.style = STATE.set.style === 'read' ? 'tutor' : 'read'; applySettings(); render(); });
  $('#checkUpdatesBtn')?.addEventListener('click', () => { toast('Checking for updates…'); refreshCourseManifest(true); checkAppUpdate(true); });
  $('#openSettingsProfileBtn')?.addEventListener('click', () => openSheet('settingsSheet'));
}

const SCREENS = { home: renderHome, library: renderLibrary, reader: renderReader, review: renderReview, exam: renderExam, profile: renderProfile };
/* render(true) refreshes the screen in place; render(false, dir) moves to it: push, pop, next, prev, fade or soft. */
function render(inPlace = false, dir = 'fade') {
  clearExplainPop();
  const el = $('#screen'), html = SCREENS[STATE.screen]();
  if (inPlace) {
    const top = el.scrollTop, before = Motion.remember(el);
    el.innerHTML = html;
    el.scrollTop = top;
    Motion.settle(el, before);
  } else Motion.swap(el, html, dir);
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
