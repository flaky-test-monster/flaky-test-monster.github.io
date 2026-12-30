/**
 * Keeps the site on the device: registers the service worker (public/sw.js), which has a copy of
 * the pages for being offline, and asks it to keep a song as well. Songs are large, so it only
 * keeps the one of the page that asks for it.
 */

// The service worker answers only for its own folder and below, so it is at the site's root.
const SERVICE_WORKER = new URL('../../sw.js', import.meta.url);

/** Registers the service worker. Missing in some private windows and on plain http; the page works without it. */
export function keepPages() {
  navigator.serviceWorker?.register(SERVICE_WORKER).catch((err) => console.warn('No offline copy:', err));
}

/**
 * Keeps the pages and a song. Where the visitor saves data, a song that is not here yet stays away.
 * @param {string} address of the song, one that sw.js keeps (KEPT_SONG)
 * @returns {Promise<boolean>} whether the song is on the device; never settles without a service worker
 */
export async function keepSong(address) {
  if (!navigator.serviceWorker) return false;
  keepPages();
  const { active } = await navigator.serviceWorker.ready;
  const { port1, port2 } = new MessageChannel();
  const answer = new Promise((resolve) => { port1.onmessage = ({ data }) => resolve(data); });
  active.postMessage({ keep: address, download: !navigator.connection?.saveData }, [port2]);
  return answer;
}
