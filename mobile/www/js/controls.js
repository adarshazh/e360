/* Persistent UI Controls */
$$('.nav-tab').forEach(b => b.addEventListener('click', () => goTab(b.dataset.tab)));
$('#brandBtn').addEventListener('click', () => goTab('home'));
$('#headerAvatarBtn').addEventListener('click', () => goTab('profile'));
$('#backBtn').addEventListener('click', () => { STATE.nav++; stopTutor(); STATE.unitTab = L.find(l => l.id === STATE.lessonId)?.unit || STATE.unitTab; STATE.screen = 'library'; render(false, 'pop'); });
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
$('#gateGuestBtn').addEventListener('click', () => {
  STATE.guest = true;
  STATE.want = null;
  try { sessionStorage.setItem('e360guest', '1'); } catch {}
  closeGate();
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
