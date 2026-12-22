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
  } else if (isReader) {
    $('#headerTitle').textContent = chapterName(STATE.lessonId);
    $('#headerSub').textContent = 'Loading…';
    $('#pgLabel').textContent = '…';
    $('#readingBar').style.width = '0%';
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
