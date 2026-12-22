/* ---------- App updates: new design, features and fixes without a new install ----------
   GitHub publishes app/version.json and a zip on the website. The app downloads a newer build in the background and
   switches to it the next time it leaves the screen. If a build fails to start, the updater returns to the last good one. */
async function nativeLevel() {
  try { return Number((await window.Capacitor.Plugins.App.getInfo()).version.split('.')[1]) || 0; } catch { return 0; }
}
function holdUpdateWhilePlaying() {
  // Installing reloads the app, so never do it while the tutor is talking with the screen off.
  const hold = AU.on && AU.state === 'playing';
  if (!UPD.queued || UPD.held === hold) return;
  UPD.held = hold;
  (hold ? Updater.setMultiDelay({ delayConditions: [{ kind: 'kill', value: '' }] }) : Updater.cancelDelay()).catch(() => { UPD.held = null; });
}
async function checkAppUpdate(manual) {
  if (!Updater || !BUILD || UPD.busy) return;
  UPD.busy = true;
  try {
    const res = await fetch(`${REMOTE_ORIGIN}/app/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) return;
    const v = await res.json();
    if (!(v.build > BUILD) || v.build === UPD.queued || readJSON('e360badbuilds', []).includes(v.build)) return;
    if (v.native > await nativeLevel()) {
      if (manual) toast('A new version of the app is available. Please install it to get the latest features.');
      return;
    }
    const b = await Updater.download({ url: `${REMOTE_ORIGIN}/app/${v.file}`, version: String(v.build), checksum: v.sha256 });
    await Updater.next({ id: b.id });
    UPD.queued = v.build;
    UPD.held = null;
    holdUpdateWhilePlaying();
    if (manual) toast('Update ready. It will be used next time you open the app.');
  } catch { /* offline or interrupted: try again next time */ } finally { UPD.busy = false; }
}
if (Updater) {
  const markBad = (r) => {
    const n = Number(r?.bundle?.version);
    if (n) writeJSON('e360badbuilds', [...new Set([...readJSON('e360badbuilds', []), n])].slice(-20));
  };
  Updater.addListener('updateFailed', markBad);
  // Reaching this line means the new build started properly, so keep it.
  Updater.notifyAppReady().then(() => Updater.getFailedUpdate?.()).then(markBad).catch(() => {}).then(() => checkAppUpdate(false));
}
console.log(`e360 build ${BUILD}`);
