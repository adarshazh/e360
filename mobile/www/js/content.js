/* ---------- Live-First Data Loading (GitHub -> Cloudflare -> App automatically) ---------- */
const DATA_CACHE = 'e360-data';
const cacheReq = (key) => new Request(`${location.origin}/__data/${key}`);
const BUNDLED = { lessons: window.LESSONS_V, refs: window.REFS_V, ch: Object.fromEntries((window.LESSONS || []).map(l => [l.id, l.v])) };
const LIVE = readJSON('e360live_vers', null) || { lessons: BUNDLED.lessons, refs: BUNDLED.refs };
/* Every content file has a version. Same version as the copy on the phone: open it at once. Otherwise fetch it, keep it, and
   drop the old copy. With no connection, use the newest copy there is. */
async function loadContent(name, version, bundledVersion, file) {
  const local = async () => { const res = await fetch(`data/${file}`); if (!res.ok) throw new Error('not on this phone'); return res.json(); };
  if (version && version === bundledVersion) { try { return await local(); } catch {} }
  const key = `${name}@${version || 'latest'}`;
  let box = null;
  try { box = await caches.open(DATA_CACHE); const hit = version && await box.match(cacheReq(key)); if (hit) return await hit.json(); } catch {}
  try {
    const res = await fetch(`${REMOTE_ORIGIN}/${file}?v=${encodeURIComponent(version || Date.now())}`, { cache: 'no-store', signal: AbortSignal.timeout?.(12000) });
    if (res.ok) {
      const txt = await res.text(), json = JSON.parse(txt);
      try {
        for (const old of await box.keys()) if (old.url.includes(`/__data/${name}@`)) await box.delete(old);
        await box.put(cacheReq(key), new Response(txt));
      } catch {}
      return json;
    }
  } catch {}
  try { for (const old of await box.keys()) if (old.url.includes(`/__data/${name}@`)) return await (await box.match(old)).json(); } catch {}
  return local();
}
async function refreshCourseManifest(manual = false) {
  try {
    const res = await fetch(`${REMOTE_ORIGIN}/lessons.js?v=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('offline');
    const txt = await res.text();
    if (!txt.includes('window.COURSE') || !txt.includes('window.LESSONS')) throw new Error('bad manifest');
    const sandbox = {};
    new Function('window', txt)(sandbox);
    if (sandbox.COURSE?.units?.length && Array.isArray(sandbox.LESSONS)) {
      const changed = JSON.stringify(sandbox.LESSONS) !== JSON.stringify(L) || JSON.stringify(sandbox.COURSE) !== JSON.stringify(C);
      C = sandbox.COURSE;
      L = sandbox.LESSONS;
      U = Object.fromEntries(C.units.map(u => [u.id, u]));
      writeJSON('e360live_course', C);
      writeJSON('e360live_lessons', L);
      LIVE.lessons = sandbox.LESSONS_V;
      LIVE.refs = sandbox.REFS_V;
      writeJSON('e360live_vers', LIVE);
      if (changed) {
        // Keep the chapter that is open on screen; everything else reloads when next needed.
        const keep = STATE.screen === 'reader' ? STATE.lessonId : STATE.screen === 'exam' ? STATE.caseId : null;
        STATE.lessonsCache = keep && STATE.lessonsCache[keep] ? { [keep]: STATE.lessonsCache[keep] } : {};
        STATE.cards = [];
        STATE.queue = null;
        STATE.refs = null;
        STATE.searchIndex = null;
        loadRefs();
        ensureCards().then(() => { if (STATE.screen === 'review') render(true); else updateChrome(); });
        if (['home', 'library', 'profile'].includes(STATE.screen)) render(true);
        if (manual) toast(`Updated! ${L.length} chapters available ✓`);
      } else if (manual) {
        toast('Already up to date ✓');
      }
      return true;
    }
  } catch {
    if (manual) toast('Could not check updates (offline)');
  }
  return false;
}
async function loadLesson(id) {
  if (!STATE.lessonsCache[id]) STATE.lessonsCache[id] = await loadContent(`lesson_${id}`, L.find(x => x.id === id)?.v, BUNDLED.ch[id], `lessons/${id}.json`);
  return STATE.lessonsCache[id];
}
async function loadRefs() {
  if (!STATE.refs) try { STATE.refs = await loadContent('refs', LIVE.refs, BUNDLED.refs, 'refs.json'); } catch { return { gloss: [], cmdw: [] }; }
  return STATE.refs;
}
async function loadSearchIndex() {
  if (!STATE.searchIndex) try { STATE.searchIndex = await loadContent('search', LIVE.lessons, BUNDLED.lessons, 'search.json'); } catch { return {}; }
  return STATE.searchIndex;
}
/* Review cards come from the chapter list itself, so the app never has to download every chapter. */
async function ensureCards() {
  if (STATE.cards.length) return STATE.cards;
  let out = L.flatMap(l => (l.fc || []).map(([k, j, q, a]) => ({ q, a, ch: `Chapter ${l.topic}`, lid: l.id, id: `${l.id}-${k}-${j}` })));
  if (!out.length) out = ((await loadRefs()).gloss || []).slice(0, 12).map(g => ({ q: g.t, a: g.d, ch: 'Glossary', id: `g:${g.k}` }));
  STATE.cards = out;
  STATE.queue = null;
  return out;
}
