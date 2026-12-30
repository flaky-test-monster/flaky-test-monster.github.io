/**
 * Keeps the site on the device: registers the service worker (public/sw.js), which has a copy of
 * the pages for being offline, and asks it to keep a song as well. Songs are large, so it only
 * keeps the one of the page that asks for it.
 */

// The service worker answers only for its own folder and below, so it is at the site's root.
const SERVICE_WORKER = new URL('../../sw.js', import.meta.url);

/**
 * Registers the service worker. Missing in some private windows and on plain http; the page works without it.
 * @returns {Promise<ServiceWorkerRegistration | undefined>}
 */
export async function keepPages() {
  try {
    return await navigator.serviceWorker?.register(SERVICE_WORKER);
  } catch (err) {
    console.warn('No offline copy:', err);
    return undefined;
  }
}

/** Waits until a worker is in one of these states. */
const until = (worker, ...states) => new Promise((resolve) => {
  const check = () => { if (states.includes(worker.state)) resolve(); };
  worker.addEventListener('statechange', check);
  check();
});

/** Asks a worker to keep the song. @returns {Promise<boolean>} whether the page and the song are kept */
async function askFor(address, worker) {
  // Before that it does not have the pages.
  await until(worker, 'installed', 'activating', 'activated');
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise((resolve) => { port1.onmessage = ({ data }) => resolve(data); });
  worker.postMessage({ keep: address, download: !navigator.connection?.saveData }, [port2]);
  if (!await answer) return false;
  // A new one waits while the last one still answers, which may not know the song.
  await until(worker, 'activated');
  return true;
}

/**
 * Keeps the pages and a song. Where the visitor saves data, a song that is not here yet stays away.
 * @param {string} address of the song, one that sw.js keeps (KEPT_SONG)
 * @param {() => void} onKept called once the page and the song are on the device
 */
export async function keepSong(address, onKept) {
  const registration = await keepPages();
  if (!registration) return;
  const ask = async (worker) => { if (await askFor(address, worker)) onKept(); };
  // A worker from before the song was kept does not answer, but the one that comes after it does.
  registration.addEventListener('updatefound', () => { if (registration.installing) ask(registration.installing); });
  const newest = registration.installing ?? registration.waiting ?? registration.active;
  if (newest) ask(newest);
  // By itself Chrome looks for a new one only once the last one has nothing to do, which can take long here.
  if (newest === registration.active) registration.update().catch(() => { /* offline */ });
}
