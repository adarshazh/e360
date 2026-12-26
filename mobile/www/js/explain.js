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
  el = node.parentElement.closest('li') || el; // in a list, stay inside the item that was tapped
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
  $$('.xw, .xbar').forEach(x => Motion.leave(x));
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
      const key = STATE.activeExplainKey, sentence = STATE.activeExplainTxt;
      clearExplainPop();
      explainHere(key, sentence);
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
