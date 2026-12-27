/**
 * The opening of the ASCII garden, as in a cinema trailer: who presents it, and the title. The
 * page draws it over the start of the song, and a video has it too (bloom-export.js). The thanks
 * in the last seconds of the song look the same.
 */

/**
 * Two lines of text and the title, as [from, to] in seconds. The title comes with the first
 * bright notes of the song.
 */
const OPENING = { studio: [0.6, 3.7], presents: [4.1, 6.6], title: [8.1, 13.6] };
/** When the opening is over (seconds). */
export const OPENING_ENDS = OPENING.title[1];
/** The thanks, as [from, to] in the song; the picture of a video goes dark right after it. */
const THANKS = [235, 242.4];
/** With a wish before them, such as for the new year, the thanks come from here on. */
const AFTER_WISH = 238.7;
/** Where the middle of the words is, as a part of the height, wide and upright. The thanks are
 *  higher up: by then the daisy is tall. */
const OPENING_UP = [0.38, 0.34];
const THANKS_UP = [0.2, 0.2];
const FADES = 0.7;
const STUDIO = 'The Flaky * Monster';
const PRESENTS = 'presents';
const THANKS_WORDS = 'Thx to Valentin!';
/** The star in the studio's name has the green of the monster (MONSTER_GREEN in monster-face.js). */
const STAR = '#2fd12f';
/** Widths as parts of the picture, wide and upright, and how much everything grows meanwhile. */
const TITLE_WIDE = [0.62, 0.88];
const STUDIO_WIDE = [0.42, 0.78];
const GROWS = 0.07;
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
 * @param {{ title: string, font: string, shade?: boolean, still?: boolean }} options title is
 *   ASCII art; shade darkens what is behind; still leaves out the movement
 */
export function drawOpening(ctx, size, at, { title, ...look }) {
  drawCard(ctx, size, at, OPENING.studio, { words: STUDIO, ...look });
  drawCard(ctx, size, at, OPENING.presents, { words: PRESENTS, ...look });
  drawCard(ctx, size, at, OPENING.title, { title, ...look });
}

/** How much of a card is seen: it fades in and out. */
const shownAt = (at, [from, to]) => Math.min(clamp((at - from) / FADES), clamp((to - at) / FADES));

/** How much of the thanks is seen at this time in the song, 0 to 1. */
export const thanksAt = (time) => shownAt(time, THANKS);

/** Draws a moment of the thanks. time is that in the song, wish are words to show before them, if
 *  any, and the rest is as in drawOpening(). */
export function drawThanks(ctx, size, time, { wish = '', ...look }) {
  const [from, to] = THANKS;
  if (wish) drawCard(ctx, size, time, [from, AFTER_WISH], { words: wish, up: THANKS_UP, ...look });
  drawCard(ctx, size, time, [wish ? AFTER_WISH : from, to], { words: THANKS_WORDS, up: THANKS_UP, ...look });
}

/** Words or a title that fade in and out in the upper half of the picture. */
function drawCard(ctx, { width, height }, at, span, { words, title, font, up = OPENING_UP, shade = false, still = false }) {
  const shown = shownAt(at, span);
  if (!shown) return;
  const upright = height >= width ? 1 : 0;
  if (shade) {
    ctx.globalAlpha = shown * SHADE;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.globalAlpha = shown;
  ctx.save();
  // Everything comes slowly closer, as on a cinema screen.
  const grown = still ? 1 : 1 + GROWS * ((at - span[0]) / (span[1] - span[0]));
  ctx.translate(width / 2, height * up[upright]);
  ctx.scale(grown, grown);
  ctx.textBaseline = 'alphabetic';
  if (title) drawTitle(ctx, title.split('\n'), width * TITLE_WIDE[upright], font);
  else drawLine(ctx, words, width * STUDIO_WIDE[upright], font);
  ctx.restore();
  ctx.globalAlpha = 1;
}

/** A line of text with wide spaces, in the middle. wide is that of the studio's name. */
function drawLine(ctx, text, wide, font) {
  // Every character has the same width, and half of it again lets them breathe.
  const step = wide / STUDIO.length;
  ctx.font = `400 10px ${font}`;
  const px = (step / (ctx.measureText('x').width * 1.5)) * 10;
  ctx.font = `400 ${px}px ${font}`;
  ctx.textAlign = 'center';
  [...text].forEach((character, i) => {
    ctx.fillStyle = character === '*' ? STAR : '#fff';
    ctx.fillText(character, (i - (text.length - 1) / 2) * step, px * 0.35);
  });
}

/** The ASCII art, wide pixels wide, in the middle. */
function drawTitle(ctx, lines, wide, font) {
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fff';
  ctx.font = `700 10px ${font}`;
  const px = (10 * wide) / Math.max(...lines.map((line) => ctx.measureText(line).width));
  ctx.font = `700 ${px}px ${font}`;
  lines.forEach((line, i) => ctx.fillText(line, -wide / 2, (i + 1 - lines.length / 2) * px * 1.15));
}
