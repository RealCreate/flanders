// The game offline: a home-screen app that is opened without a network still starts, with the build it ran last (audit: no service worker).
// What it does, and what it does not:
//  - The page itself is fetched from the network first, every time it is opened, so a new build is picked up exactly as before (src/update.ts reloads to it);
//    only when the network fails is the copy kept from the last visit used.
//  - Files under assets/ carry a hash of their contents in their name and never change: they come from the cache once fetched, and only the newest are kept.
//  - `version.json` (which build is deployed) always goes to the network, and so do other sites (the relays players meet through): nothing stale is ever served for them.
const PAGES = 'flanders-pages-v1';
const ASSETS = 'flanders-assets-v1';
const KEEP = [PAGES, ASSETS];
/** The most asset files kept: a few builds' worth (the game is about a dozen files); the oldest go first. */
const MAX_ASSETS = 80;

self.addEventListener('install', () => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (!KEEP.includes(k)) await caches.delete(k);
    await self.clients.claim();
  })());
});

// the page tells which hashed files it loaded before this worker was there (its first visit): they are kept too
self.addEventListener('message', e => {
  const keep = e.data && Array.isArray(e.data.keep) ? e.data.keep : [];
  const root = new URL('./', self.registration.scope).href;
  e.waitUntil(Promise.all([
    // the page itself, which was loaded before this worker either
    caches.open(PAGES).then(async c => { if (!(await c.match(root))) { const res = await fetch(root); if (res.ok) await c.put(root, res); } }).catch(() => {}),
    ...keep.filter(u => typeof u === 'string' && u.startsWith(self.location.origin) && u.includes('/assets/')).slice(0, MAX_ASSETS).map(u => asset(new Request(u)).catch(() => {})),
  ]));
});

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  if (u.pathname.endsWith('/version.json')) return;
  if (r.mode === 'navigate') { e.respondWith(page(r)); return; }
  if (u.pathname.includes('/assets/')) { e.respondWith(asset(r)); return; }
  e.respondWith(fresh(r));
});

/** The page: always the network; the last good copy when there is none. Every address in scope is the same page (the world name is in the query). */
async function page(r) {
  const key = new URL('./', self.registration.scope).href;
  try {
    const res = await fetch(r);
    if (res.ok) { const c = await caches.open(PAGES); await c.put(key, res.clone()); }
    return res;
  } catch (err) {
    const hit = await (await caches.open(PAGES)).match(key);
    if (hit) return hit;
    throw err;
  }
}

/** A file named by its contents: the cache, else the network (and kept). */
async function asset(r) {
  const c = await caches.open(ASSETS);
  const hit = await c.match(r, { ignoreVary: true });   // (a file named by its contents is the same whoever asks: a module script's request carries an Origin the kept copy did not)
  if (hit) return hit;
  const res = await fetch(r);
  if (res.ok && res.type === 'basic') {
    await c.put(r, res.clone());
    const keys = await c.keys();
    for (let i = 0; i < keys.length - MAX_ASSETS; i++) await c.delete(keys[i]);
  }
  return res;
}

/** Anything else of this site (icons, the manifest, launch images): the network, the kept copy when offline. */
async function fresh(r) {
  const c = await caches.open(PAGES);
  try {
    const res = await fetch(r);
    if (res.ok && res.type === 'basic') await c.put(r, res.clone());
    return res;
  } catch (err) {
    const hit = await c.match(r, { ignoreSearch: true, ignoreVary: true });
    if (hit) return hit;
    throw err;
  }
}
