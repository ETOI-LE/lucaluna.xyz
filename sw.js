/* lucaluna.xyz: always show the newest version of the site.
   GitHub Pages tells browsers to keep files for 10 minutes. This worker asks the server
   every time instead ("no-cache" means: check first, and reuse the copy only if it hasn't
   changed), so an update shows on the next load. If the network is down, the saved copy is used.
   The request is copied rather than rebuilt from its address, so redirects (for example a folder
   without its trailing slash) still go back to the browser to follow. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith(
    fetch(new Request(req, { cache: 'no-cache' }))
      .catch(() => fetch(new Request(req, { cache: 'force-cache' })))
  );
});
