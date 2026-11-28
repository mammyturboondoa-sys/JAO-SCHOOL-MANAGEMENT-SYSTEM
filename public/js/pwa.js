// Registers the service worker and offers an "Install app" button when the browser allows it.
if ('serviceWorker' in navigator) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
let deferred = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); deferred = e;
  if (document.getElementById('jao-install-btn') || matchMedia('(display-mode: standalone)').matches) return;
  const b = document.createElement('button');
  b.id = 'jao-install-btn'; b.type = 'button'; b.textContent = (document.documentElement.lang === 'fr' ? 'Installer JAO School' : 'Install JAO School');
  b.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:60;background:#000;color:#f5b82e;border:2px solid #f5b82e;border-radius:999px;padding:10px 18px;font:700 14px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 20px #0006';
  b.onclick = async () => { b.remove(); deferred.prompt(); await deferred.userChoice.catch(() => {}); deferred = null; };
  document.body.appendChild(b);
});
window.addEventListener('appinstalled', () => { const b = document.getElementById('jao-install-btn'); if (b) b.remove(); });
