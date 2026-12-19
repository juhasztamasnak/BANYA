const installButton = document.querySelector('#install-app');
const installDialog = document.querySelector('#install-dialog');
const updateButton = document.querySelector('#update-app');
const updateNotice = document.querySelector('#update-notice');
const offlineNotice = document.querySelector('#offline-notice');
const standalone = window.matchMedia('(display-mode: standalone)');
let installPrompt = null;
let registration = null;
let requestedUpdate = false;

function refreshInstallButton() {
  installButton.hidden = standalone.matches || navigator.standalone === true;
}
refreshInstallButton();
standalone.addEventListener?.('change', refreshInstallButton);
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  refreshInstallButton();
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  installButton.hidden = true;
});
installButton.addEventListener('click', async () => {
  if (installPrompt) {
    const prompt = installPrompt;
    installPrompt = null;
    try { await prompt.prompt(); return; } catch {}
  }
  installDialog.showModal();
});
installDialog.querySelector('button').addEventListener('click', () => installDialog.close());

function refreshOffline() { offlineNotice.hidden = navigator.onLine; }
refreshOffline();
window.addEventListener('online', refreshOffline);
window.addEventListener('offline', refreshOffline);

function showUpdate() {
  if (!registration?.waiting) return;
  updateNotice.hidden = false;
  updateButton.disabled = false;
}

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (requestedUpdate) window.location.reload();
  });
  updateButton.addEventListener('click', () => {
    if (!registration?.waiting) { window.location.reload(); return; }
    if (!window.confirm('Frissítsük most a BANYA-t? A még nem mentett módosítások elveszhetnek.')) return;
    requestedUpdate = true;
    updateButton.disabled = true;
    registration.waiting.postMessage({type: 'BANYA_ACTIVATE_UPDATE'});
  });
  navigator.serviceWorker.register('./sw.js', {scope: './', updateViaCache: 'none'})
    .then(reg => {
      registration = reg;
      showUpdate();
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
        });
      });
      let lastCheck = 0;
      const checkUpdate = () => {
        if (document.hidden || !navigator.onLine || Date.now() - lastCheck < 60000) return;
        lastCheck = Date.now();
        reg.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', checkUpdate);
      window.addEventListener('focus', checkUpdate);
      window.addEventListener('online', checkUpdate);
      setInterval(checkUpdate, 60000);
      checkUpdate();
    }).catch(error => console.warn('BANYA PWA:', error));
}
