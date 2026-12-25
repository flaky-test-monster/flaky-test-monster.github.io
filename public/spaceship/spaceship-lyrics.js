/* The lyrics of the DIY Spaceship song for its game: the WebVTT file next to the song (one cue
 * per line, as sung, each word with its own time), read into cues. The game brings each line
 * down as words to cut, the word being sung lit. No DOM here (but fetch), so parseVtt also
 * runs in Node. */

/** In media/ next to this module, wherever the page that loads it is. */
export const LYRICS_URL = new URL('./media/diy-spaceship.vtt', import.meta.url).href;

/** @typedef {{text: string, start: number, end: number}} Word a word and when it is sung */
/** @typedef {{start: number, end: number, text: string, words: Word[]}} Cue */

/** Seconds of a WebVTT time stamp ([hh:]mm:ss.mmm). */
const seconds = (stamp) => stamp.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);

/**
 * The words of a cue, each from its own time stamp (<mm:ss.mmm> in front of it) to the next
 * one. A word without a stamp starts with the one before it, so a line without any is lit whole.
 */
function readWords(text, start, end) {
  const words = [];
  let open = [];
  let at = start;
  const close = (time) => {
    for (const word of open) word.end = time;
    open = [];
    at = time;
  };
  for (const [, stamp, word] of text.matchAll(/<([\d:.]+)>|([^\s<]+)/g)) {
    if (stamp) {
      close(seconds(stamp));
    } else {
      open.push({ text: word, start: at, end });
      words.push(open.at(-1));
    }
  }
  return words;
}

/**
 * Reads the cues of a WebVTT file. Ids, notes and settings are skipped.
 * @param {string} text the file
 * @returns {Cue[]}
 */
export function parseVtt(text) {
  const cues = [];
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((line) => line.includes('-->'));
    if (at < 0) continue;
    const [start, end] = lines[at].split('-->').map((part) => seconds(part.trim().split(/\s+/)[0]));
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    const words = readWords(lines.slice(at + 1).join(' '), start, end);
    if (words.length) cues.push({ start, end, text: words.map((word) => word.text).join(' '), words });
  }
  return cues.sort((a, b) => a.start - b.start);
}

/**
 * Loads the lyrics; an empty list if the file is missing, as the game runs without them.
 * @returns {Promise<Cue[]>}
 */
export async function loadLyrics() {
  try {
    const response = await fetch(LYRICS_URL);
    return response.ok ? parseVtt(await response.text()) : [];
  } catch {
    return [];
  }
}
