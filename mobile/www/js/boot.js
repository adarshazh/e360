/* Boot */
applySettings();
if (!hasSavedSession()) showAuthGateIfNeeded();
render();
loadRefs();
ensureCards().then(() => updateChrome());
initSupabase();
/* Look for new chapters and app updates: at start, whenever the app comes back to the front, and every 15 minutes while open.
   A phone that has just woken up may have no connection yet, so a failed check is repeated after 3, 6, 12… seconds. */
let newsTimer = 0;
async function checkForNews(tries = 0) {
  clearTimeout(newsTimer);
  const ok = await refreshCourseManifest(false);
  if (ok) checkAppUpdate(false);
  clearTimeout(newsTimer);
  if (document.visibilityState === 'visible') newsTimer = setTimeout(() => checkForNews(ok ? 0 : tries + 1), ok ? 15 * 60e3 : Math.min(120e3, 3000 * 2 ** tries));
}
checkForNews();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') checkForNews();
  else { clearTimeout(newsTimer); pushProgress(false); }
});
setInterval(() => pushProgress(false), 15000);
