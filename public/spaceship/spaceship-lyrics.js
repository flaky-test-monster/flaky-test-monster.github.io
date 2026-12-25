/* The lyrics of the DIY Spaceship song for its game: the WebVTT file next to the song (one cue
 * per line, as sung), read into cues. The game brings each line down as words to cut, the word
 * being sung lit. No DOM here (but fetch), so parseVtt also runs in Node. */

/** In media/ next to this module, wherever the page that loads it is. */
export const LYRICS_URL = new URL('./media/diy-spaceship.vtt', import.meta.url).href;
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
