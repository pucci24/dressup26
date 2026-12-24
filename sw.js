// The app moved to /vdressup/. This replaces the old offline copy here and then removes itself.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => /^dressup26-/.test(x)).map(x => caches.delete(x)))).then(() => self.registration.unregister())));
