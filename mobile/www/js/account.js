/* ---------- Supabase Auth & Sync ---------- */
function localBundle() {
  const o = {};
  AKEYS.forEach(k => { try { const v = localStorage.getItem(k); if (v) o[k] = JSON.parse(v); } catch {} });
  return o;
}
function mergeBundles(a, b) {
  const o = { ...b, ...a };
  if (o.e360set && typeof o.e360set.size === 'string') delete o.e360set; // written by an earlier app build
  o.e360done = { ...(a.e360done || {}), ...(b.e360done || {}) };
  const pa = a.e360pos || {}, pb = b.e360pos || {};
  o.e360pos = { ...pa };
  Object.keys(pb).forEach(k => { if (!pa[k] || (pb[k].t || 0) > (pa[k].t || 0)) o.e360pos[k] = pb[k]; });
  if (a.e360days || b.e360days) o.e360days = [...new Set([...(Array.isArray(a.e360days) ? a.e360days : []), ...(Array.isArray(b.e360days) ? b.e360days : [])])];
  // Review cards: keep whichever copy is scheduled furthest ahead (the latest successful review).
  const ra = a.e360rev || {}, rb = b.e360rev || {};
  o.e360rev = { ...ra };
  Object.keys(rb).forEach(k => { if (!ra[k] || (rb[k].due || 0) > (ra[k].due || 0)) o.e360rev[k] = rb[k]; });
  const fa = a.e360profile || {}, fb = b.e360profile || {};
  const [newer, older] = (fb.t || 0) > (fa.t || 0) ? [fb, fa] : [fa, fb]; // the latest change wins on every phone
  o.e360profile = newer.t ? newer : { name: newer.name || older.name || '', photo: newer.photo || older.photo || '' };
  // Case answers: newest edit of each question wins.
  const ca = a.e360case || {}, cb = b.e360case || {};
  o.e360case = {};
  new Set([...Object.keys(ca), ...Object.keys(cb)]).forEach(c => {
    const m = o.e360case[c] = { ...(ca[c] || {}) };
    Object.entries(cb[c] || {}).forEach(([q, v]) => { if (!m[q] || (v?.t || 0) > (m[q].t || 0)) m[q] = v; });
  });
  return o;
}
async function pushProgress(force) {
  if (!STATE.sbc || !STATE.sbUser || !STATE.pulled) return true;
  const data = localBundle(), j = JSON.stringify(data);
  if (!force && j === STATE.lastSent) return true;
  try {
    const { error } = await STATE.sbc.from('progress').upsert({ user_id: STATE.sbUser.id, data, updated_at: new Date().toISOString() });
    if (!error) STATE.lastSent = j;
    return !error;
  } catch { return false; }
}
async function pullProgress() {
  if (!STATE.sbc || !STATE.sbUser) return false;
  let row;
  try {
    const res = await STATE.sbc.from('progress').select('data').eq('user_id', STATE.sbUser.id).maybeSingle();
    if (res.error) return false;
    row = res.data;
  } catch { return false; }
  const local = localBundle();
  const merged = row?.data ? mergeBundles(local, row.data) : local;
  Object.entries(merged).forEach(([k, v]) => writeJSON(k, v));
  STATE.done = merged.e360done || {};
  STATE.pos = merged.e360pos || {};
  STATE.days = merged.e360days || [];
  STATE.cs = merged.e360case || {};
  STATE.rev = merged.e360rev || {};
  STATE.queue = null;
  if (merged.e360profile) STATE.profile = { ...STATE.profile, ...merged.e360profile };
  if (merged.e360app) { Object.assign(STATE.set, merged.e360app); applySettings(); }
  STATE.pulled = true;
  const sent = await pushProgress(true);
  // Never redraw under someone who is reading or typing.
  const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '');
  if (STATE.screen === 'reader' || typing) updateChrome(); else render(true);
  return sent;
}
/* Who can open what: guests get the first chapter, everything else needs a free account. */
const freeId = () => L[0]?.id;
const canOpen = (id) => !!STATE.sbUser || hasSavedSession() || id === freeId();
const chapterName = (id) => { const l = L.find(x => x.id === id); return l ? `${l.topic} ${l.topicTitle}` : 'this chapter'; };
function showAuthGateIfNeeded() {
  const show = !STATE.sbUser && !STATE.guest;
  if (show && AU.on) stopTutor();
  if (show) openGate(); else closeGate();
}
function openGate(reason = '', want = null) {
  STATE.want = want;
  $('#gateWhy').textContent = reason || 'Complex topics, simply explained. Interactive courses, tutor audio and practice.';
  $('#gateGuestBtn').textContent = STATE.guest ? 'Not now' : `Try chapter ${L[0]?.topic || '1.1'} as a guest`;
  $('#gateMsg').textContent = '';
  $('#authGate').classList.remove('hidden');
}
const closeGate = () => $('#authGate').classList.add('hidden');
function askToJoin(id, want) {
  if (AU.on) stopTutor();
  openGate(`Create a free account to open ${chapterName(id)}. Guests can read chapter ${L[0]?.topic || '1.1'}.`, want);
}
// A saved sign-in counts until Supabase says otherwise, so signed-in learners never see the gate flash (or get locked out offline).
const hasSavedSession = () => { try { return !!localStorage.getItem(SB_TOKEN); } catch { return false; } };
// Someone else signing in on this phone starts clean; the last person's progress is already in their own account.
function keepAccountsApart(id) {
  let owner = null;
  try { owner = localStorage.getItem('e360owner'); } catch {}
  if (owner && owner !== id) {
    try {
      AKEYS.filter(k => k !== 'e360app').forEach(k => localStorage.removeItem(k));
      Object.keys(localStorage).filter(k => /^e360(eq|rf)-/.test(k)).forEach(k => localStorage.removeItem(k));
    } catch {}
    Object.assign(STATE, { done: {}, pos: {}, rev: {}, days: [], cs: {}, profile: { name: '', photo: '' }, lastSent: '', reviewedToday: 0 });
  }
  try { localStorage.setItem('e360owner', id); } catch {}
}
function saveProfile(change) {
  Object.assign(STATE.profile, change, { t: Date.now() });
  writeJSON('e360profile', STATE.profile);
}
function setUser(user) {
  const was = STATE.sbUser?.id;
  STATE.sbUser = user || null;
  if (user && user.id !== was) {
    keepAccountsApart(user.id);
    STATE.pulled = false;
    STATE.queue = null;
    const nm = user.user_metadata?.full_name;
    if (nm && !STATE.profile.name) saveProfile({ name: nm });
    pullProgress();
  }
  if (user || !hasSavedSession()) showAuthGateIfNeeded();
  if (user && user.id !== was) {
    const want = STATE.want;
    STATE.want = null;
    if (want) want(); else if (STATE.screen !== 'reader') render(true);
  }
  updateChrome();
}
function initSupabase() {
  const sc = document.createElement('script');
  sc.src = 'vendor/supabase.js';
  sc.onload = async () => {
    try {
      STATE.sbc = window.supabase.createClient(SB_URL, SB_KEY, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true }
      });
      // Fires again every time the app returns to the front, so setUser only acts when the account changes.
      STATE.sbc.auth.onAuthStateChange((ev, ses) => setTimeout(() => setUser(ses?.user), 0));
      const { data } = await STATE.sbc.auth.getSession();
      setUser(data?.session?.user);
    } catch {}
  };
  document.head.appendChild(sc);
}
