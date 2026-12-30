/**
 * The opening of the ASCII garden, as in a cinema trailer: who presents it, and the title. The
 * page draws it over the start of the song, and a video has it too (migration-v1-export.js). The wish
 * in the last seconds of an edition looks the same.
 */

/**
 * Two lines of text and the title, as [from, to] in seconds. The title comes with the first
 * bright notes of the song.
 */
const OPENING = { studio: [0.6, 3.7], presents: [4.1, 6.6], title: [8.1, 13.6] };
/** When the opening is over (seconds). */
export const OPENING_ENDS = OPENING.title[1];
/** The wish an edition ends with, such as for the new year, as [from, to] in the song; the picture of a video goes dark right after it. */
const WISH = [235, 242.4];
/**
 * Where the middle of the words is, as a part of the height, and in a window as low as a phone on its side; and how large
 * they are: as a part of the width, at least and at most (px). The start and the end screen have
 * their heading in the same place and size, see --heading in migration-v1.css.
 */
const PLACE = { up: 0.38, low: 480, upLow: 0.44 };
const LETTERS = { wide: 0.026, least: 24, most: 34 };
/** The title and the command below it, as on the start screen. */
export const TITLE = 'The Migration V1';
const SUBTITLE = '$ migrate elias2*.mp3';
/** The size of the letters of the command, and how far it is below the title (px): --command and --line in migration-v1.css. */
const SMALLER = { px: 16, below: 44, belowLow: 32 };
/** The most of the width the wish takes: with a long name in it, its letters get smaller. */
const WISH_WIDE = 0.92;
const FADES = 0.7;
const STUDIO = 'The Flaky * Monster';
const PRESENTS = 'presents';
/** The star in the studio's name and in the command has the green of the monster (MONSTER_GREEN in monster-face.js). */
const STAR = '#2fd12f';
/** The dollar sign before the command, as in a shell, is quieter: --quiet in migration-v1.css. */
const PROMPT = '#a8a8a8';
/** How dark it gets behind the words where there is a lot to see. */
const SHADE = 0.6;

const clamp = (x) => Math.min(1, Math.max(0, x));

/** How much of the score is seen: the opening has the picture to itself. */
export const scoreAfter = (at) => clamp((at - OPENING_ENDS) / FADES);

/**
 * Draws a moment of the opening.
 * @param {CanvasRenderingContext2D} ctx
 * @param {{ width: number, height: number }} size of the picture, in the units of ctx
 * @param {number} at the time in the opening, in seconds
 * @param {{ title: string, font: string, shade?: boolean }} options
 *   shade darkens what is behind
 */
export function drawOpening(ctx, size, at, { title, ...look }) {
  drawCard(ctx, size, at, OPENING.studio, { words: STUDIO, ...look });
  drawCard(ctx, size, at, OPENING.presents, { words: PRESENTS, ...look });
  drawCard(ctx, size, at, OPENING.title, { words: title, below: SUBTITLE, ...look });
}

/** How much of a card is seen: it fades in and out. */
const shownAt = (at, [from, to]) => Math.min(clamp((at - from) / FADES), clamp((to - at) / FADES));

/** How much of the wish is seen at this time in the song, 0 to 1. */
export const wishAt = (time) => shownAt(time, WISH);

/** Draws a moment of the wish. time is that in the song, wish are the words, empty for none, and
 *  the rest is as in drawOpening(). */
export function drawWish(ctx, size, time, { wish, ...look }) {
  if (wish) drawCard(ctx, size, time, WISH, { words: wish, whole: true, ...look });
}

/**
 * A line of words as it stands on the page, for a picture of it. The words can be in any script, so
 * they are drawn as a whole.
 * @param {CanvasRenderingContext2D} ctx @param {string} words
 * @param {{ x: number, y: number, px: number, wide: number, font: string }} place the middle of the
 *   line, the size of its letters, and how wide it may be at most: a longer one gets smaller
 */
export function drawWords(ctx, words, { x, y, px, wide, font }) {
  ctx.save();
  ctx.font = `400 ${px}px ${font}`;
  ctx.font = `400 ${px * Math.min(1, wide / ctx.measureText(words).width)}px ${font}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // The black edge keeps it readable over the garden.
  ctx.lineWidth = px * 0.3;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#000';
  ctx.fillStyle = '#fff';
  ctx.strokeText(words, x, y);
  ctx.fillText(words, x, y);
  ctx.restore();
}

/** Words that fade in and out, with a smaller line below them if there is one, in letters as on the start screen. The star is green.
 *  whole: the words may have a name in any script in them, so they are drawn as one. */
function drawCard(ctx, { width, height }, at, span, { words, below = '', font, shade = false, whole = false }) {
  const shown = words ? shownAt(at, span) : 0;
  if (!shown) return;
  ctx.save();
  if (shade) {
    ctx.globalAlpha = shown * SHADE;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.globalAlpha = shown;
  const low = height <= PLACE.low;
  const middle = height * (low ? PLACE.upLow : PLACE.up);
  const px = Math.min(LETTERS.most, Math.max(LETTERS.least, width * LETTERS.wide));
  drawLine(ctx, words, { x: width / 2, y: middle, px, font, wide: whole ? width * WISH_WIDE : 0 });
  if (below) drawLine(ctx, below, { x: width / 2, y: middle + (low ? SMALLER.belowLow : SMALLER.below), px: SMALLER.px, font });
  ctx.restore();
}

/** One line of a card. x and y are its middle. With wide it is drawn as a whole, and at most so wide (px). */
function drawLine(ctx, words, { x, y, px, font, wide = 0 }) {
  ctx.font = `400 ${px}px ${font}`;
  if (wide) ctx.font = `400 ${px * Math.min(1, wide / ctx.measureText(words).width)}px ${font}`;
  ctx.textAlign = wide ? 'center' : 'left';
  ctx.textBaseline = 'alphabetic';
  // In the middle of the line, as the browser sets the lines of the page.
  const { fontBoundingBoxAscent: over, fontBoundingBoxDescent: under } = ctx.measureText(words);
  if (wide) {
    ctx.fillStyle = '#fff';
    ctx.fillText(words, x, y + (over - under) / 2);
    return;
  }
  // Letter by letter, for the green of the star; every one has the same width.
  const step = ctx.measureText('x').width;
  [...words].forEach((character, i) => {
    ctx.fillStyle = { '*': STAR, $: PROMPT }[character] ?? '#fff';
    ctx.fillText(character, x + (i - words.length / 2) * step, y + (over - under) / 2);
  });
}
