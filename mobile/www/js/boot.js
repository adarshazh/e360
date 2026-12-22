/* Boot */
applySettings();
if (!hasSavedSession()) showAuthGateIfNeeded();
render();
loadRefs();
ensureCards().then(() => updateChrome());
initSupabase();
refreshCourseManifest(false);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') { refreshCourseManifest(false); checkAppUpdate(false); }
  else pushProgress(false);
});
setInterval(() => pushProgress(false), 15000);
