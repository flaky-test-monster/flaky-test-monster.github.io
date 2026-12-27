/**
 * Makes start.html an app to install: registers the service worker (public/sw.js), which keeps
 * the pages for being offline, and offers the browser's install dialog where there is one.
 * Only the start page has this, so the other pages do not advertise it; once installed, the
 * app and the service worker cover them all.
 */

// The service worker answers only for its own folder and below, so it is at the site's root.
const SERVICE_WORKER = new URL('../../sw.js', import.meta.url);

/** What installApp() may answer; 'manual' is a browser without a dialog a page can open.
 * @typedef {'accepted' | 'dismissed' | 'installed' | 'manual'} InstallOutcome */

/** The browser's offer to install, which can be used once. */
let offer = null;

const isInstalled = () => !matchMedia('(display-mode: browser), (display-mode: fullscreen)').matches || navigator.standalone === true;

/**
 * Opens the browser's install dialog. Call it from a click or a key.
 * @returns {Promise<InstallOutcome>}
 */
export async function installApp() {
  if (isInstalled()) return 'installed';
  if (!offer) return 'manual';
  const dialog = offer;
  setOffer(null);
  dialog.prompt();
  return (await dialog.userChoice).outcome;
}

let onOffer = () => {};
function setOffer(event) {
  offer = event;
  onOffer(Boolean(event));
}

/**
 * Sets the page up as an app.
 * @param {(available: boolean) => void} onChange called when the install dialog becomes
 *   available, and when it no longer is
 */
export function setUpApp(onChange) {
  onOffer = onChange;
  addEventListener('beforeinstallprompt', (event) => {
    // The page has its own button for it.
    event.preventDefault();
    setOffer(event);
  });
  addEventListener('appinstalled', () => setOffer(null));
  // Missing in some private windows and on plain http. The page works without it.
  navigator.serviceWorker?.register(SERVICE_WORKER).catch((err) => console.warn('No offline copy:', err));
}
