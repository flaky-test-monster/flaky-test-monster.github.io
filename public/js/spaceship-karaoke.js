/* The karaoke of the DIY Spaceship page: the line being sung, lit up from left to right as it
 * is sung, with the next line dim under it. The times are a WebVTT file next to the song (one
 * cue per line); the song's own clock drives the panel, so it follows Play, Pause, Stop and
 * the dial. Screen readers skip it: the lyrics dialog has the same words. */

const LYRICS_URL = 'public/media/diy-spaceship.vtt';
/** A line shows this many seconds before it is sung, so the singer can read ahead. */
const LEAD = 1.2;
/** And stays this long after, so a short breath does not blank the panel. */
const LINGER = 0.8;

/**
 * Reads the cues of a WebVTT file: start, end and text. Ids, notes and settings are skipped.
 * @param {string} text the file
 * @returns {{start: number, end: number, text: string}[]}
 */
export function parseVtt(text) {
  const seconds = (stamp) => stamp.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  const cues = [];
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => line.includes('-->'));
    if (at < 0) continue;
    const [start, end] = lines[at].split('-->').map((part) => seconds(part.trim().split(/\s+/)[0]));
    const words = lines.slice(at + 1).join(' ').trim();
    if (words && Number.isFinite(start) && Number.isFinite(end)) cues.push({ start, end, text: words });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/**
 * Runs the karaoke panel.
 * @param {HTMLElement} panel the element with data-karaoke: a [data-line] and a [data-next]
 * @param {HTMLAudioElement} song the song the cues are timed to
 * @param {{start: number, end: number, text: string}[]} cues
 */
function runKaraoke(panel, song, cues) {
  const line = panel.querySelector('[data-line]');
  const next = panel.querySelector('[data-next]');
  let shown = null;
  let frame = 0;

  function render() {
    const now = song.currentTime;
    const started = !(song.paused && now === 0);
    // The line being sung; else the next one, shortly before it; else the last one, shortly after.
    const active = cues.find((c) => c.start <= now && now < c.end);
    const upcoming = cues.find((c) => c.start > now);
    const past = cues.findLast((c) => c.end <= now);
    let cue = active
      ?? (upcoming && upcoming.start - now <= LEAD ? upcoming : null)
      ?? (past && now - past.end <= LINGER ? past : null);
    if (!started) cue = null;
    if (cue !== shown) {
      shown = cue;
      line.textContent = cue?.text ?? '';
      next.textContent = cue ? cues[cues.indexOf(cue) + 1]?.text ?? '' : '';
      panel.classList.toggle('singing', Boolean(cue));
      // Restart the roll-in animation for the new line.
      line.classList.remove('roll');
      void line.offsetWidth;
      if (cue) line.classList.add('roll');
    }
    const sung = cue ? Math.min(1, Math.max(0, (now - cue.start) / (cue.end - cue.start))) : 0;
    line.style.setProperty('--sung', `${(sung * 100).toFixed(1)}%`);
  }

  function loop() {
    render();
    frame = song.paused ? 0 : requestAnimationFrame(loop);
  }
  const start = () => { if (!frame) frame = requestAnimationFrame(loop); };
  song.addEventListener('play', start);
  for (const type of ['pause', 'seeked', 'timeupdate', 'ended', 'emptied']) song.addEventListener(type, render);
  render();
}

// Only on the page; in Node (to test parseVtt) there is no document.
const panel = globalThis.document?.querySelector('[data-karaoke]');
const song = panel ? document.getElementById(panel.dataset.karaoke ?? '') : null;
if (panel && song) {
  fetch(LYRICS_URL)
    .then((response) => (response.ok ? response.text() : Promise.reject(new Error(response.statusText))))
    .then((text) => runKaraoke(panel, song, parseVtt(text)))
    // Without the lyrics file the panel stays empty; the song and the game do not need it.
    .catch(() => panel.hidden = true);
}
