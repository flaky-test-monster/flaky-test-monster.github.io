/**
 * The service worker of the installed app (start.html) and of the ASCII garden, both through
 * js/offline.js, served from the site's root so that it covers every page. The network comes first
 * for what can change, so a visitor does not see an old page; the copies kept here are for being
 * offline, or for a network too slow to wait for.
 *
 * The Pages build (scripts/build-pages.sh) fills in VERSION and SHELL: every page, script and
 * stylesheet, with the ?v= they are linked with, is then kept from the first visit of the start
 * page on. With `npm start` it is the start page alone, and what else was opened once.
 * Songs and videos are left alone, as they are large. Only the garden's song is kept, once its page
 * asks for it, and is then played from here. Also left alone are the API, other sites, and the caches of other code (Transformers.js).
 */

const VERSION = 'dev';
/** What start.html loads, for `npm start`: on a first visit it is loaded before this worker runs. */
const START_PAGE = [
  'start.html',
  'public/css/start.css',
  'public/js/start.js',
  'public/js/install.js',
  'public/js/offline.js',
  'public/js/terminal.js',
  'public/js/site-search.js',
  'public/js/ascii-monster.js',
  'public/media/monster/flaky.mesh',
  'public/monster.jpg',
  'public/start.webmanifest',
  'public/media/monster/icon-192.png',
];
/** @type {string[]} addresses relative to this file */
const SHELL = START_PAGE;
/** Whether this is a Pages build, whose files all carry the version of their deploy. */
const DEPLOYED = VERSION !== 'dev';

const SCOPE = new URL(self.registration.scope);
// All of <owner>.github.io shares one set of caches, PR previews included: the scope in the
// name keeps this site's apart. The ":" ends it, as a preview's scope starts with the site's.
const CACHE_PREFIX = `flakifier ${SCOPE.pathname}:`;
const SHELL_CACHE = `${CACHE_PREFIX}shell-${VERSION}`;
// Without the version: photos seen once stay through a deploy.
const VISITED_CACHE = `${CACHE_PREFIX}visited`;
/** Never answered here: the API, and PR previews, which are sites of their own below this one. */
const SKIPPED_PATHS = ['api/', 'pr-preview/'].map((path) => SCOPE.pathname + path);
const SKIPPED_FILES = /\.(mp3|mp4|aac)$/;
/** The song of the garden. The Pages build links it with a ?v= of its content, so a copy is good until there is a new mix. */
const KEPT_SONG = `${SCOPE.pathname}public/migration-v1/media/elias2-1.mp3`;
// Without the version of the deploy: 10 MB are not loaded again for a change elsewhere.
const SONG_CACHE = `${CACHE_PREFIX}songs`;
/** How long the network may take to answer before a copy does (ms). */
const PATIENCE = 3000;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const responses = await Promise.all(SHELL.map(download));
    const cache = await caches.open(SHELL_CACHE);
    await Promise.all(SHELL.map((url, i) => cache.put(url, responses[i])));
    // No skipWaiting: a tab still open from the last deploy may need that deploy's scripts, which
    // go when this worker takes over. Online, pages are new all the same.
  })());
});

/** Fetches a file of the shell. A failure gives up the installation, which the browser tries
 * again on a later visit. */
async function download(url) {
  // "reload": not the copy of the last deploy that the browser may still hold.
  const response = await fetch(url, { cache: 'reload' });
  if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
  // Right after a deploy the web server may still send old pages, whose scripts are not in here.
  if (DEPLOYED && response.headers.get('Content-Type')?.startsWith('text/html')
    && !(await response.clone().text()).includes(`?v=${VERSION}"`)) throw new Error(`${url} is not of ${VERSION} yet`);
  return response;
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const old = (await caches.keys())
      .filter((name) => name.startsWith(CACHE_PREFIX) && ![SHELL_CACHE, VISITED_CACHE, SONG_CACHE].includes(name));
    await Promise.all(old.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== SCOPE.origin) return;
  if (url.pathname === KEPT_SONG) {
    event.respondWith(answerSong(request, url));
    return;
  }
  if (request.headers.has('range')) return;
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
  const fromNetwork = fetch(request).then((response) => {
    // A page is kept once, without its ?qr= and the like; other files only by their plain address.
    if (response.status === 200 && (!url.search || request.mode === 'navigate')) {
      const copy = response.clone();
      return { response, kept: keep(url.origin + url.pathname, copy, shell) };
    }
    return { response };
  });
  // Also when a copy has answered before the network does.
  event.waitUntil(fromNetwork.then(({ kept }) => kept, () => {}));
  const first = await inTime(fromNetwork);
  if (first) return first.response;
  // A page is the same page whatever is after the "?" (?filled, ?qr=).
  const options = { ignoreSearch: request.mode === 'navigate' };
  const kept = await shell.match(request, options) ?? await (await caches.open(VISITED_CACHE)).match(request, options);
  return kept ?? (await fromNetwork).response;
}

/** What the network answers, or nothing when it fails or takes too long. */
const inTime = (fromNetwork) => Promise.race([fromNetwork, new Promise((resolve) => { setTimeout(resolve, PATIENCE); })]).catch(() => undefined);

/** The song from the copy, or from the network while there is none. */
async function answerSong(request, url) {
  const songs = await caches.open(SONG_CACHE);
  if (url.searchParams.has('v')) {
    const kept = await songs.match(url.href);
    if (kept) return partOf(kept, request.headers.get('range'));
  }
  const fromNetwork = fetch(request);
  const first = await inTime(fromNetwork);
  if (first) return first;
  // The page may be a copy from before the last mix; that one is better than silence.
  const kept = await songs.match(url.href, { ignoreSearch: true });
  return kept ? partOf(kept, request.headers.get('range')) : fromNetwork;
}

/** The bytes a player asks for. A cache only holds whole files, and Safari plays nothing without ranges. */
async function partOf(response, range) {
  const [, from, to] = range?.match(/^bytes=(\d*)-(\d*)$/) ?? [];
  if (!from && !to) return response;
  const song = await response.blob();
  const start = from ? Number(from) : Math.max(0, song.size - Number(to));
  const end = from && to ? Math.min(Number(to), song.size - 1) : song.size - 1;
  if (start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${song.size}` } });
  return new Response(song.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': response.headers.get('Content-Type') ?? 'audio/mpeg',
      'Content-Length': String(end - start + 1),
      'Content-Range': `bytes ${start}-${end}/${song.size}`,
      'Accept-Ranges': 'bytes',
    },
  });
}

/** Songs are kept one after the other, or two tabs with different mixes could each delete that of the other. */
let keeping = Promise.resolve();

// keepSong() in js/offline.js asks for the song, and hears whether it is here, and its page as well: with
// `npm start` a page is only kept from its second visit on.
self.addEventListener('message', (event) => {
  const { keep: address, download: allowed } = event.data ?? {};
  if (!address || new URL(address, SCOPE).pathname !== KEPT_SONG) return;
  keeping = keeping.then(async () => {
    const kept = await keepSong(new URL(address, SCOPE).href, allowed) && await hasPage(event.source.url);
    event.ports[0]?.postMessage(kept);
  }).catch((err) => console.warn('Could not keep the song:', err));
  event.waitUntil(keeping);
});

/** Whether there is a copy of a page. */
async function hasPage(address) {
  const page = new URL(address);
  const caught = await Promise.all([SHELL_CACHE, VISITED_CACHE].map(async (name) => (await caches.open(name)).match(page.origin + page.pathname)));
  return caught.some(Boolean);
}

/** @returns {Promise<boolean>} whether the song is kept */
async function keepSong(address, allowed) {
  const songs = await caches.open(SONG_CACHE);
  if (await songs.match(address)) return true;
  if (!allowed) return false;
  // The page is loading as well, and goes first.
  const response = await fetch(address, { priority: 'low' });
  if (response.status !== 200) return false;
  await songs.put(address, response);
  // Older mixes are of no use now.
  const old = (await songs.keys()).filter(({ url }) => url !== address);
  await Promise.all(old.map((request) => songs.delete(request)));
  return true;
}

/** Keeps a copy of the response for an address, for being offline. The shell of a deploy stays as
 * it is: its pages and scripts belong together. */
async function keep(address, response, shell) {
  const inShell = Boolean(await shell.match(address));
  if (inShell && DEPLOYED) return;
  try {
    await (inShell ? shell : await caches.open(VISITED_CACHE)).put(address, response);
  } catch (err) {
    // The storage is full, say: the page has its answer all the same.
    console.warn(`Could not keep ${address}:`, err);
  }
}
