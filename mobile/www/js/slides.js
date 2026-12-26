/* ---------- Classroom Animated SVG Slide Board ---------- */
const FC = { blue:'#2b4c9b', teal:'#1f6f64', terr:'#a24f33', gold:'#c98f00', ink:'#1e2328', mute:'#6b7177' };
const ICO = {
  coins:'<ellipse cx="50" cy="74" rx="30" ry="10"/><path d="M20 74V62M80 74V62"/><ellipse cx="50" cy="62" rx="30" ry="10"/><path d="M20 62V50M80 62V50"/><ellipse cx="50" cy="50" rx="30" ry="10"/><path d="M24 30h52M50 18v24"/>',
  eyeoff:'<path d="M10 50s15-26 40-26 40 26 40 26-15 26-40 26-40-26-40-26z"/><circle cx="50" cy="50" r="11"/><path d="M18 18l64 64"/>',
  gavel:'<rect x="34" y="14" width="40" height="22" rx="4" transform="rotate(35 54 25)"/><path d="M44 42L18 78"/><path d="M50 84h36"/>',
  warn:'<path d="M50 10L94 88H6z" fill="currentColor" stroke="none"/><path d="M50 38v24" stroke="#fff" stroke-width="9"/><circle cx="50" cy="74" r="5" fill="#fff" stroke="none"/>',
  target:'<circle cx="46" cy="54" r="34"/><circle cx="46" cy="54" r="20"/><circle cx="46" cy="54" r="5" fill="currentColor"/><path d="M46 54L86 14M74 14h12v12"/>',
  ruler:'<rect x="8" y="36" width="84" height="28" rx="4"/><path d="M20 36v12M32 36v8M44 36v12M56 36v8M68 36v12M80 36v8"/>',
  check:'<circle cx="50" cy="50" r="36"/><path d="M32 51l12 12 24-26"/>',
  building:'<rect x="22" y="14" width="56" height="74"/><path d="M34 28h8M58 28h8M34 44h8M58 44h8M34 60h8M58 60h8M44 88V74h12v14"/>',
  flag:'<path d="M24 90V12"/><path d="M24 16h52l-10 16 10 16H24"/>',
  book:'<path d="M50 24c-10-8-26-8-36-4v62c10-4 26-4 36 4 10-8 26-8 36-4V20c-10-4-26-4-36 4zM50 24v62"/>',
  receipt:'<path d="M26 10h48v80l-8-6-8 6-8-6-8 6-8-6-8 6z"/><path d="M36 30h28M36 44h28M36 58h18"/>',
  clock:'<circle cx="50" cy="50" r="36"/><path d="M50 28v24l16 10"/>',
};
const wrapT = (txt, max) => {
  const w = String(txt || '').split(' '), out = [];
  let l = '';
  w.forEach(x => { if ((l + ' ' + x).trim().length > max) { out.push(l); l = x; } else l = (l + ' ' + x).trim(); });
  if (l) out.push(l);
  return out;
};
// Same drawing code as the website, so slides look the same in both.
function feHTML(e,child){const cls=child?'':`fe ${e.k==='arrow'?'arrow':e.k==='group'?'grp':e.k==='check'?'check':''}`,idA=child?'':` data-fe="${e.id}"`,col=FC[e.color]||e.color||FC.ink;
  switch(e.k){
  case 'text':{const lines=e.w?wrapT(e.txt,e.w):[e.txt];return`<text class="${cls}"${idA} x="${e.x}" y="${e.y}" text-anchor="${e.anchor||'middle'}" font-size="${e.size||40}" font-weight="${e.weight||700}" font-family="${e.font==='sans'?'Inter,system-ui,sans-serif':'Source Serif 4,Georgia,serif'}" fill="${col}">${lines.map((l,i)=>`<tspan x="${e.x}" dy="${i?1.25:0}em">${esc(l)}</tspan>`).join('')}</text>`}
  case 'box':{const ic=e.icon&&ICO[e.icon]?`<g transform="translate(${e.x+22},${e.y+20}) scale(.6)" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" color="${col}">${ICO[e.icon]}</g>`:'';
    const avail=e.w-(e.icon?118:36);let fs=28,tl=[e.title];if(e.title.length*fs*0.58>avail){fs=Math.max(22,Math.min(28,Math.floor(avail/(e.title.length*0.58))));if(e.title.length*fs*0.58>avail){fs=26;tl=wrapT(e.title,Math.floor(avail/(fs*0.58)))}}
    const tx=e.icon?e.x+96:e.x+e.w/2,an=e.icon?'start':'middle';let sfs=21,sub=e.sub?wrapT(e.sub,Math.floor((e.w-44)/11.5)):[];
    const titleY=e.icon?e.y+60:(sub.length?e.y+46:e.y+e.h/2+10-(tl.length-1)*fs*0.6);const subY=(e.icon?e.y+110:e.y+82)+(tl.length-1)*fs*1.15;const sx=e.icon?e.x+24:e.x+e.w/2,san=e.icon?'start':'middle';
    if(e.sub){for(let f=30;f>=19;f--){const ln=wrapT(e.sub,Math.floor((e.w-48)/(f*0.55)));if((ln.length-1)*f*1.35+f<=e.h-(subY-e.y)-14){sfs=f;sub=ln;break}}}
    return`<g class="${cls}"${idA}><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="18" fill="${col}" fill-opacity=".09" stroke="${col}" stroke-width="2.5"/>${ic}<text x="${tx}" y="${titleY}" text-anchor="${an}" font-size="${fs}" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="${col}">${tl.map((l,i)=>`<tspan x="${tx}" dy="${i?1.15:0}em">${esc(l)}</tspan>`).join('')}</text>${sub.length?`<text x="${sx}" y="${subY}" text-anchor="${san}" font-size="${sfs}" font-family="Inter,system-ui,sans-serif" fill="#3b4148">${sub.map((l,i)=>`<tspan x="${sx}" dy="${i?1.35:0}em">${esc(l)}</tspan>`).join('')}</text>`:''}</g>`}
  case 'pill':return`<g class="${cls}"${idA}><rect x="${e.x-e.w/2}" y="${e.y-34}" width="${e.w}" height="68" rx="34" fill="${col}"/><text x="${e.x}" y="${e.y+9}" text-anchor="middle" font-size="25" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="#fff">${esc(e.txt)}</text></g>`;
  case 'panel':return`<g><rect x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.h/2}" fill="${col}"/><text x="${e.x+e.w/2}" y="${e.y+e.h/2+9}" text-anchor="middle" font-size="25" font-weight="700" font-family="Inter,system-ui,sans-serif" fill="#fff">${esc(e.txt)}</text></g>`;
  case 'rect':return`<rect class="${cls}"${idA} x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.rx||0}" fill="${col}"/>`;
  case 'line':return`<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" stroke="${col}" stroke-width="3"/>`;
  case 'dot':return`<circle class="${cls}"${idA} cx="${e.x}" cy="${e.y}" r="${e.r}" fill="#fff" stroke="${col}" stroke-width="7"/>`;
  case 'grad':return`<rect class="${cls}"${idA} x="${e.x}" y="${e.y}" width="${e.w}" height="${e.h}" rx="${e.h/2}" fill="url(#fg)"/>`;
  case 'arrow':return`<path class="${cls}"${idA} d="${e.d}" fill="none" stroke="${col}" stroke-width="4" stroke-linecap="round" marker-end="url(#fa)"/>`;
  case 'icon':return`<g class="${cls}"${idA}><g transform="translate(${e.x-e.s/2},${e.y-e.s/2}) scale(${e.s/100})" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round" color="${col}">${ICO[e.name]}</g></g>`;
  case 'group':return`<g class="${cls}"${idA} style="transform-origin:${e.ox}px ${e.oy}px">${e.items.map(c=>feHTML(c,true)).join('')}</g>`;
  case 'check':return`<g class="${cls}"${idA}><circle cx="${e.x}" cy="${e.y}" r="26" fill="${FC.teal}" fill-opacity=".12" stroke="${FC.teal}" stroke-width="3"/><path class="tick" d="M${e.x-12} ${e.y}l9 9 16-18" fill="none" stroke="${FC.teal}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><text x="${e.x+50}" y="${e.y+10}" font-size="29" font-weight="600" font-family="Inter,system-ui,sans-serif" fill="${FC.ink}">${esc(e.txt)}</text></g>`;
  }return''}
function sceneSVG(sc) {
  return `<svg viewBox="0 0 1280 720" role="img" aria-label="${esc(sc.title || '')}"><defs><linearGradient id="fg" x1="0" x2="1"><stop offset="0" stop-color="${FC.teal}"/><stop offset=".5" stop-color="${FC.gold}"/><stop offset="1" stop-color="${FC.blue}"/></linearGradient><marker id="fa" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L10 5L0 10z" fill="${FC.mute}"/></marker></defs>${(sc.els || []).map(e => feHTML(e)).join('')}</svg>`;
}

function hideBoard() {
  AU.boardTimers.forEach(clearTimeout);
  AU.boardTimers = [];
  AU.boardKey = '';
  $('#tutorBoard').classList.add('hidden');
  document.body.classList.remove('has-board');
}
function showBoard(item) {
  if (!STATE.set.slides || AU.boardHidden || !item || (item.s == null && item.pull == null)) {
    hideBoard();
    return;
  }
  const lesson = STATE.lessonsCache[STATE.lessonId];
  const board = $('#tutorBoard');
  const content = $('#boardContent');
  const label = $('#boardLabel');

  if (item.pull != null) {
    const key = `p${item.pull}`;
    if (AU.boardKey === key) return;
    const src = document.getElementById(`b${item.pull}`);
    if (!src) return;
    const clone = src.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
    clone.querySelector('figcaption')?.remove();
    content.innerHTML = '';
    content.appendChild(clone);
    label.textContent = 'From the chapter';
    board.classList.remove('hidden');
    document.body.classList.add('has-board');
    AU.boardKey = key;
    return;
  }

  const sc = lesson?.film?.[item.s];
  if (!sc) { hideBoard(); return; }
  const key = `s${item.s}`;
  if (AU.boardKey !== key) {
    AU.boardTimers.forEach(clearTimeout);
    AU.boardTimers = [];
    content.innerHTML = sceneSVG(sc);
    label.textContent = `Slide · ${sc.title}`;
    board.classList.remove('hidden');
    document.body.classList.add('has-board');
    AU.boardKey = key;
  }
  const svg = content.querySelector('svg');
  if (!svg || !Array.isArray(sc.lines)) return;
  sc.lines.forEach((line, i) => {
    const t = setTimeout(() => {
      (line.show || []).forEach(id => svg.querySelector(`[data-fe="${id}"]`)?.classList.add('in'));
      (line.dim || []).forEach(id => svg.querySelector(`[data-fe="${id}"]`)?.classList.add('dim'));
      (line.undim || []).forEach(id => svg.querySelector(`[data-fe="${id}"]`)?.classList.remove('dim'));
    }, 120 + i * 520);
    AU.boardTimers.push(t);
  });
}
