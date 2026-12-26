/**
 * The service worker of the installed app (start.html, js/install.js), served from the site's
 * root so that it covers every page. The network always comes first for what can change, so
 * a visitor never sees an old page; the copies kept here are for being offline.
 *
 * The Pages build (scripts/build-pages.sh) fills in VERSION and SHELL: every page, script and
 * stylesheet, with the ?v= they are linked with, is then kept from the first visit of the start
 * page on. With `npm start` both stay empty, and what was opened once is kept.
 * Songs and videos are left alone: they are large, and played in byte ranges, which a cache
 * cannot hold. So are the API, other sites, and the caches of other code (Transformers.js).
 */

const VERSION = 'dev';
/** @type {string[]} addresses relative to this file */
const SHELL = [];

const SCOPE = new URL(self.registration.scope);
// All of <owner>.github.io shares one set of caches, PR previews included: the scope in the
// name keeps this site's apart. The ":" ends it, as a preview's scope starts with the site's.
const CACHE_PREFIX = `flakifier ${SCOPE.pathname}:`;
const SHELL_CACHE = `${CACHE_PREFIX}shell-${VERSION}`;
const VISITED_CACHE = `${CACHE_PREFIX}visited-${VERSION}`;
/** Never answered here: the API, and PR previews, which are sites of their own below this one. */
const SKIPPED_PATHS = ['api/', 'pr-preview/'].map((path) => SCOPE.pathname + path);
const SKIPPED_FILES = /\.(mp3|mp4)$/;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // "reload": not the copies of the last deploy that the browser may still hold.
    await cache.addAll(SHELL.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys())
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== SHELL_CACHE && name !== VISITED_CACHE);
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== SCOPE.origin || request.headers.has('range')) return;
  if (SKIPPED_FILES.test(url.pathname) || SKIPPED_PATHS.some((path) => url.pathname.startsWith(path))) return;
  event.respondWith(answer(event, url));
});

/** Answers from the network, or from the copies kept when there is none. */
async function answer(event, url) {
  const { request } = event;
  const shell = await caches.open(SHELL_CACHE);
  // An address with a version never changes, so its copy is as good as the network's.
  if (url.searchParams.has('v')) {
    const kept = await shell.match(request);
    if (kept) return kept;
  }
  try {
    const response = await fetch(request);
    // A page is kept once, without its ?qr= and the like; other files only by their plain address.
    if (response.status === 200 && (!url.search || request.mode === 'navigate')) {
      event.waitUntil(keep(url.origin + url.pathname, response.clone(), shell));
    }
    return response;
  } catch (err) {
    // A page is the same page whatever is after the "?" (?filled, ?qr=).
    const options = { ignoreSearch: request.mode === 'navigate' };
    const kept = await shell.match(request, options) ?? await (await caches.open(VISITED_CACHE)).match(request, options);
    if (kept) return kept;
    throw err;
  }
}

/** Keeps a copy of the response for an address, for being offline. What is in the shell stays as it is there: its
 * pages and scripts belong to one deploy. */
async function keep(address, response, shell) {
  if (await shell.match(address)) return;
  try {
    await (await caches.open(VISITED_CACHE)).put(address, response);
  } catch (err) {
    // The storage is full, say: the page has its answer all the same.
    console.warn(`Could not keep ${address}:`, err);
  }
}
