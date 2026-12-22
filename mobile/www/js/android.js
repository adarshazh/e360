/* ---------- Android: back button and sign-in links ---------- */
function goBack() {
  if ($('.xw')) { clearExplainPop(); return true; }
  const sheet = $('.sheet-backdrop.open');
  if (sheet) { closeSheet(sheet.id); return true; }
  if (AU.exp) { setPlayerExpanded(false); return true; }
  if (!$('#authGate').classList.contains('hidden')) return false;
  if (STATE.screen === 'reader') { $('#backBtn').click(); return true; }
  if (STATE.screen !== 'home') { STATE.screen = 'home'; render(); return true; }
  return false;
}
async function openAuthLink(url) {
  if (!/^dev\.exxplainer360\.app:\/\/login/.test(url || '')) return;
  const code = new URL(url).searchParams.get('code');
  for (let i = 0; i < 40 && !STATE.sbc; i++) await new Promise(r => setTimeout(r, 100));
  if (!code || !STATE.sbc) { toast('That sign-in link did not work. Please ask for a new one.'); return; }
  const { error } = await STATE.sbc.auth.exchangeCodeForSession(code);
  toast(error ? 'That sign-in link has expired. Please ask for a new one.' : 'Signed in ✓');
}
{
  const app = window.Capacitor?.Plugins?.App;
  if (NATIVE && app) {
    app.addListener('backButton', () => { if (!goBack()) app.exitApp(); });
    app.addListener('appUrlOpen', (e) => openAuthLink(e?.url));
    app.getLaunchUrl?.().then(r => openAuthLink(r?.url)).catch(() => {});
  }
}
