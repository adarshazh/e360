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
        <div class="stat-num" style="color:var(--acc)">${allCards().length || '—'}</div>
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

const LOCK = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';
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
            ${canOpen(l.id) ? `<span class="pill ${isDone ? 'ok' : 'live'}">${isDone ? 'Done ✓' : 'Open'}</span>` : `<span class="pill lock">${LOCK} Free account</span>`}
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

function renderReader() {
  const lesson = STATE.lessonsCache[STATE.lessonId];
  if (!lesson) return skeleton('reader');
  const ks = STATE.pages[STATE.pageIdx] || [];
  const isLast = STATE.pageIdx >= STATE.pages.length - 1, nextUp = L[L.findIndex(l => l.id === lesson.id) + 1];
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
      ${nextUp ? `<button class="btn-secondary" data-open-lesson="${nextUp.id}" data-open-page="0">${canOpen(nextUp.id) ? '' : `${LOCK} `}Next: ${esc(nextUp.topic)} ${esc(nextUp.topicTitle)}</button>` : ''}
    </div>` : ''}
  </div>`;
}

function renderReview() {
  if (!STATE.cards.length) return skeleton('exam');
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
          <div class="serif" style="font-size:${card.q.length > 110 ? 15 : 20}px;font-weight:700;text-align:center;line-height:1.35">${rich(card.q)}</div>
          <div style="text-align:center;font-size:12px;color:var(--acc)">Show answer →</div>
        </div>
        <div class="flip-face flip-back">
          <div class="reader-kicker">${esc(card.ch)}</div>
          <div class="serif" style="font-size:15px;line-height:1.5;text-align:center;white-space:pre-line;overflow-y:auto">${rich(card.a)}</div>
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
          <div style="font-size:16px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(STATE.profile.name || (user ? 'Exxplainer learner' : 'Guest'))}</div>
          <div style="font-size:12px;color:var(--mute);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${user ? esc(user.email) : `Guests can read chapter ${esc(L[0]?.topic || '1.1')}. Sign in for every chapter.`}</div>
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
  if (!canOpen(targetId)) { askToJoin(targetId, () => jumpToTerm(chId, queryTerm, glossObj)); return; }
  let lesson;
  try { lesson = await loadLesson(targetId); } catch { toast('This chapter needs an internet connection the first time'); return; }
  const pages = splitPages(lesson);
  const plain = (v) => String(v || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').toLowerCase();
  // Look for the term itself, then its other names, then the term without its bracketed part.
  const names = [queryTerm, ...(glossObj?.al || []), String(queryTerm || '').replace(/\s*\([^)]*\)/g, '')].map(x => plain(x).trim()).filter(Boolean);
  const pageTxt = pages.map(ks => ks.map(k => { const b = lesson.blocks[k] || {}; return [b.h, b.html, b.svg ? '' : JSON.stringify(b)].map(plain).join(' '); }).join(' '));
  const marked = glossObj ? pages.findIndex(ks => ks.some(k => JSON.stringify(lesson.blocks[k]).includes('<dfn') && dfnFor(lesson.blocks[k], glossObj))) : -1;
  let foundPg = marked;
  for (const n of names) { if (foundPg >= 0) break; foundPg = pageTxt.findIndex(t => t.includes(n)); }
  if (!await openLesson(targetId, Math.max(0, foundPg), false)) return;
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
  }, 380); // after the page has finished moving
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
