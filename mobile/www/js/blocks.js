// Chapter text may carry simple formatting; show it, but never anything else.
const rich = (v) => esc(v)
  .replace(/&lt;(\/?)(b|i|em|strong|sub|sup|u|br)\s*\/?&gt;/gi, '<$1$2>')
  .replace(/&amp;(#?\w{2,8};)/g, '&$1');
const shuffled = (n) => { const a = [...Array(n).keys()]; for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const clozeGaps = (b) => [...String(b.text || '').matchAll(/\[\[(.+?)\]\]/g)].map(m => m[1]);
function exState(b, key) {
  STATE.ex = STATE.ex || {};
  if (!STATE.ex[key]) {
    if (b.type === 'order') { let seq = shuffled(b.items.length); if (seq.length > 1 && seq.every((x, i) => x === i)) seq = seq.reverse(); STATE.ex[key] = { seq }; }
    else { const w = clozeGaps(b).concat(b.extra || []); STATE.ex[key] = { words: shuffled(w.length).map(i => w[i]) }; }
  }
  return STATE.ex[key];
}
// One place for every drag, tap and arrow: put item i of block k into box/gap/position `bin` (null = take it out).
function placeItem(k, i, bin) {
  const key = `${STATE.lessonId}:${k}`, b = STATE.lessonsCache[STATE.lessonId]?.blocks?.[k];
  if (!b) return;
  if (b.type === 'order') {
    if (bin == null) return;
    const seq = exState(b, key).seq;
    seq.splice(Math.max(0, Math.min(bin, seq.length - 1)), 0, seq.splice(seq.indexOf(i), 1)[0]);
  } else {
    const placed = (STATE.dndPlaced[key] = STATE.dndPlaced[key] || {});
    if (b.type === 'cloze' && bin != null) Object.keys(placed).forEach(w => { if (placed[w] === bin) delete placed[w]; });
    if (bin == null) delete placed[i]; else placed[i] = bin;
  }
  (STATE.dndChecked = STATE.dndChecked || {})[key] = false;
  STATE.dndPick = null;
  render(true);
}
function scoreItems(b, key) {
  const placed = STATE.dndPlaced[key] || {};
  if (b.type === 'order') { const q = exState(b, key).seq; return [q.filter((x, i) => x === i).length, q.length]; }
  if (b.type === 'cloze') { const g = clozeGaps(b), w = exState(b, key).words; return [g.filter((a, gi) => Object.keys(placed).some(x => placed[x] === gi && w[x] === a)).length, g.length]; }
  return [b.items.filter((it, i) => placed[i] === it.b).length, b.items.length];
}
const exActions = (k, off) => `<div class="dnd-actions"><button class="btn-primary" data-dcheck="${k}" ${off ? 'disabled style="opacity:0.45"' : ''}>Check answers</button><button class="btn-secondary" style="width:auto;padding:0 14px" data-dreset="${k}">Reset</button></div>`;

function renderBlock(b, k, lesson) {
  const html = blockHTML(b, k, lesson, rich);
  if (html) return html;
  return `<div class="aside-box"><div class="aside-lbl">Update needed</div>This activity needs a newer version of the app. Open Profile and tap Check for updates, or do it on <b>exxplainer360.pages.dev</b>.</div>`;
}
function blockHTML(b, k, lesson, esc) {
  if (b.type === 'timeline') {
    const key = `${lesson.id}:${k}`, act = STATE.tabsActive[key] || 0, it = b.items[act] || b.items[0];
    return `<div class="ex-card"><div class="ex-kicker">${esc(b.h || 'Timeline')}</div>${b.intro ? `<div style="font-size:12.5px;color:var(--mute)">${esc(b.intro)}</div>` : ''}<div class="tab-strip">${b.items.map((x, i) => `<button class="tab-chip ${i === act ? 'active' : ''}" data-btab="${key}:${i}">${esc(x.y)}</button>`).join('')}</div><div style="font-size:13.5px;line-height:1.55"><b>${esc(it.h)}</b><div style="margin-top:4px">${it.p || ''}</div></div></div>`;
  }
  if (b.type === 'order') {
    const key = `${lesson.id}:${k}`, seq = exState(b, key).seq, checked = !!STATE.dndChecked?.[key], [ok, n] = scoreItems(b, key);
    return `<div class="ex-card"><div class="ex-kicker">${esc(b.h || 'Put in order')}</div><div style="font-size:12.5px;color:var(--mute)">${esc(b.intro || '')} Drag a step to move it, or use the arrows.</div>
      <div class="ord-list">${seq.map((x, pos) => `<div class="ord-row" data-dbin="${k}:${pos}"><span class="step-n">${pos + 1}</span><button class="sort-chip ${STATE.dndPick === `${k}:${x}` ? 'sel' : ''} ${checked ? (x === pos ? 'ok' : 'bad') : ''}" data-dpick="${k}:${x}">${esc(b.items[x].t || b.items[x])}</button><span class="ord-mv"><button data-omv="${k}:${x}:${pos - 1}" aria-label="Move up" ${pos ? '' : 'disabled'}>↑</button><button data-omv="${k}:${x}:${pos + 1}" aria-label="Move down" ${pos < seq.length - 1 ? '' : 'disabled'}>↓</button></span></div>`).join('')}</div>
      ${checked ? `<div class="ex-fb ${ok === n ? 'ok' : 'bad'}"><b>${ok === n ? 'Correct order.' : `${ok} of ${n} in place.`}</b> ${ok === n ? (b.done || '') : `Move the red steps and check again.${seq.map((x, pos) => x === pos ? '' : `<div>“${esc(b.items[x].t || b.items[x])}” is step ${x + 1}.</div>`).join('')}`}</div>` : ''}
      ${exActions(k, false)}</div>`;
  }
  if (b.type === 'cloze') {
    const key = `${lesson.id}:${k}`, words = exState(b, key).words, placed = (STATE.dndPlaced[key] = STATE.dndPlaced[key] || {}), checked = !!STATE.dndChecked?.[key], [ok, n] = scoreItems(b, key);
    let g = -1;
    const text = String(b.text || '').replace(/\[\[(.+?)\]\]/g, (m, ans) => {
      g++;
      const w = Object.keys(placed).find(x => placed[x] === g);
      return `<span class="cz-gap ${STATE.dndPick ? 'ready' : ''}" data-dbin="${k}:${g}">${w != null ? `<button class="sort-chip ${checked ? (words[w] === ans ? 'ok' : 'bad') : ''}" data-dunplace="${k}:${w}">${esc(words[w])}</button>` : ''}</span>${checked && (w == null || words[w] !== ans) ? `<small class="cz-ans">${esc(ans)}</small>` : ''}`;
    });
    return `<div class="ex-card"><div class="ex-kicker">${esc(b.h || 'Fill in the gaps')}</div><div style="font-size:12.5px;color:var(--mute)">${esc(b.intro || '')} Drag a word into each gap, or tap a word and then a gap.</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px">${words.map((w, i) => placed[i] != null ? '' : `<button class="sort-chip ${STATE.dndPick === `${k}:${i}` ? 'sel' : ''}" data-dpick="${k}:${i}">${esc(w)}</button>`).join('')}</div>
      <div class="cz-text">${text}</div>
      ${checked ? `<div class="ex-fb ${ok === n ? 'ok' : 'bad'}"><b>${ok === n ? 'All correct.' : `${ok} of ${n} correct.`}</b></div>` : ''}
      ${exActions(k, !Object.keys(placed).length)}</div>`;
  }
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
  if (b.type === 'stats') return `<div class="stat-row">${(b.items || []).map(i => `<div class="stat-tile"><div class="stat-num" style="color:var(--acc)">${esc(i[0])}</div><div class="stat-lbl">${esc(i[1])}</div></div>`).join('')}</div>${b.src ? `<div class="tbl-cap">${esc(b.src)}</div>` : ''}`;
  if (b.type === 'steps') return `<div class="step-list">${(b.items || []).map((it, i) => `<div class="step-item"><span class="step-n">${i + 1}</span><div><b>${esc(it.h)}</b><div style="color:var(--mute);margin-top:2px">${esc(it.p)}</div></div></div>`).join('')}</div>`;
  if (b.type === 'table') return `${b.cap ? `<div class="tbl-cap">${esc(b.cap)}</div>` : ''}<div class="tbl-wrap"><table>${b.head ? `<thead><tr>${b.head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead>` : ''}<tbody>${(b.rows || []).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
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
