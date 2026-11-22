/* The lyrics of the DIY Spaceship song for its game: the WebVTT file next to the song (one cue
 * per line, as sung), read into cues, and which line to show at a moment of the song. The game
 * draws that line into its sky, where the words light up as they are sung and can be cut. No
 * DOM here, so it also runs in Node. */

export const LYRICS_URL = 'public/media/diy-spaceship.vtt';
/** A line shows this many seconds before it is sung, so it can be read (and aimed at) first. */
const LEAD = 1.2;
/** And stays this long after, so a short breath does not blank the sky. */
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
 * The line to show at a time of the song: the one being sung; else the next one, shortly
 * before it; else the last one, shortly after. Null in the instrumental parts.
 * @param {{start: number, end: number, text: string}[]} cues
 * @param {number} now seconds into the song
 */
export function lineAt(cues, now) {
  const active = cues.find((c) => c.start <= now && now < c.end);
  if (active) return active;
  const upcoming = cues.find((c) => c.start > now);
  if (upcoming && upcoming.start - now <= LEAD) return upcoming;
  const past = cues.findLast((c) => c.end <= now);
  return past && now - past.end <= LINGER ? past : null;
}

/**
 * Loads the lyrics; an empty list if the file is missing, as the game runs without them.
 * @returns {Promise<{start: number, end: number, text: string}[]>}
 */
export async function loadLyrics() {
  try {
    const response = await fetch(LYRICS_URL);
    return response.ok ? parseVtt(await response.text()) : [];
  } catch {
    return [];
  }
}
