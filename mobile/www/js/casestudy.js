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
  if (!lesson) return skeleton('exam');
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
