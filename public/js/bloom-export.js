/**
 * Records the ASCII garden as a video file. While it records, the garden is drawn at the size
 * of the chosen format; every frame is copied to a second canvas together with an opening
 * and the score, and MediaRecorder records that canvas with the song and the shots, in real time.
 * bloom.js loads this module when its video dialog opens.
 */

import { FPS, videoType } from './rochuspark-export.js';

export { videoType };

/** Bits per second of the sound in the video. */
const AUDIO_BITRATE = 192_000;
/**
 * The formats: the size the garden is laid out for, and how many pixels of the video each of
 * its pixels gets. So the characters are as large as on a laptop or a phone, but sharper. They
 * need more bits than film: hundreds of small edges change in every frame.
 */
export const FORMATS = {
  landscape: { width: 1280, height: 720, density: 1.5, bitrate: 16_000_000 },
  reel: { width: 540, height: 960, density: 2, bitrate: 16_000_000 },
  portrait: { width: 540, height: 675, density: 2, bitrate: 12_000_000 },
  square: { width: 540, height: 540, density: 2, bitrate: 10_000_000 },
};
/**
 * The opening, as in a trailer: two lines of text and the title, as [from, to] in seconds. The
 * title comes with the first bright notes of the song. A part from the middle of the song has no
 * quiet start, so there it all goes faster, and in a short one it is over by the middle.
 */
const OPENING = { studio: [0.6, 3.7], presents: [4.1, 6.6], title: [8.1, 13.6] };
const OPENING_FASTER = 0.55;
const OPENING_PART = 0.5;
const OPENING_FADES = 0.7;
const STUDIO = 'The Flaky * Monster';
const PRESENTS = 'presents';
/** The star in the studio's name has the yellow of the daisy's heart. */
const STAR = '#ffcc1a';
/** Widths as parts of the picture, wide and upright, and how much everything grows meanwhile. */
const TITLE_WIDE = [0.62, 0.88];
const STUDIO_WIDE = [0.42, 0.78];
const GROWS = 0.07;
/** How long a "+50" is seen (seconds), and how far it rises. */
const WORD_LIFE = 0.9;
const WORD_RISE = 48;
/** Fades at the start and end of a part of the song (seconds). */
const FADE_IN = 0.4;
const FADE_OUT = 1.2;

const clamp = (x) => Math.min(1, Math.max(0, x));

/** How bright and loud the video is at a moment: 1, but less at its ends. */
export function fadeAt(at, length, cutIn) {
  return Math.min(cutIn ? clamp(at / FADE_IN) : 1, clamp((length - at) / FADE_OUT));
}

/** The frames of the video. */
export class Picture {
  /**
   * @param {HTMLCanvasElement} canvas what is recorded
   * @param {HTMLCanvasElement} stage the garden's own canvas
   * @param {{ format: keyof FORMATS, title: string, score: boolean, font: string, start: number,
   *   length: number }} options title is ASCII art, or empty for no opening; start and length
   *   are those of the part of the song, in seconds
   */
  constructor(canvas, stage, { format, title, score, font, start, length }) {
    this.size = FORMATS[format];
    canvas.width = this.size.width * this.size.density;
    canvas.height = this.size.height * this.size.density;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.stage = stage;
    this.title = title ? title.split('\n') : [];
    this.score = score;
    this.font = font;
    this.words = [];
    this.midSong = start > 0;
    const whole = OPENING.title[1];
    this.speed = this.midSong ? Math.min(OPENING_FASTER, (length * OPENING_PART) / whole) : Math.min(1, length / whole);
  }

  /** A "+50" that rises from a place in the garden. */
  addWord(text, x, y) {
    if (this.score) this.words.push({ text, x, y, age: 0 });
  }

  /**
   * Must be called right after the garden was drawn: its canvas is empty later on.
   * @param {{ at: number, dt: number, light: number, score: string, times: string }} now
   *   at is the time in the video, light its brightness, see fadeAt()
   */
  draw({ at, dt, light, score, times }) {
    const { ctx } = this;
    const { width, height, density } = this.size;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.drawImage(this.stage, 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.scale(density, density);
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'alphabetic';
    // The opening has the picture to itself; the score comes after it.
    const counts = this.title.length ? clamp((at / this.speed - OPENING.title[1]) / OPENING_FADES) : 1;
    this.words = this.words.filter((word) => (word.age += dt) < WORD_LIFE);
    if (this.score && counts) {
      ctx.textAlign = 'center';
      ctx.font = `700 18px ${this.font}`;
      for (const { text, x, y, age } of this.words) {
        ctx.globalAlpha = counts * (1 - (age / WORD_LIFE) ** 2);
        ctx.fillText(text, x, y - WORD_RISE * (1 - (1 - age / WORD_LIFE) ** 2));
      }
      ctx.globalAlpha = counts;
      // Upright, the apps put their own buttons over the top edge.
      ctx.fillText(`score ${score}${times ? ` ${times}` : ''}`, width / 2, height > width * 1.5 ? height * 0.09 : 34);
    }
    ctx.globalAlpha = 1;
    if (this.title.length) this.drawOpening(at / this.speed);
    if (light < 1) {
      ctx.globalAlpha = 1 - light;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
    }
  }

  /** @param {number} at the time in the opening */
  drawOpening(at) {
    const { ctx } = this;
    const { width, height } = this.size;
    const upright = height >= width ? 1 : 0;
    const middle = height * (upright ? 0.34 : 0.38);
    for (const [name, [from, to]] of Object.entries(OPENING)) {
      const shown = Math.min(clamp((at - from) / OPENING_FADES), clamp((to - at) / OPENING_FADES));
      if (!shown) continue;
      if (this.midSong) {
        // There is a lot behind it then.
        ctx.globalAlpha = shown * 0.6;
        ctx.fillStyle = '#000';
        ctx.fillRect(0, 0, width, height);
      }
      ctx.globalAlpha = shown;
      ctx.save();
      // Everything comes slowly closer, as on a cinema screen.
      const grown = 1 + GROWS * ((at - from) / (to - from));
      ctx.translate(width / 2, middle);
      ctx.scale(grown, grown);
      if (name === 'title') this.drawTitle(width * TITLE_WIDE[upright]);
      else this.drawLine(name === 'studio' ? STUDIO : PRESENTS, width * STUDIO_WIDE[upright]);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  /** A line of text with wide spaces, in the middle. wide is that of the studio's name. */
  drawLine(text, wide) {
    const { ctx } = this;
    // Every character has the same width, 0.6 of its height; another 0.3 lets them breathe.
    ctx.font = `400 10px ${this.font}`;
    const px = (wide / STUDIO.length / (ctx.measureText('x').width * 1.5)) * 10;
    ctx.font = `400 ${px}px ${this.font}`;
    ctx.textAlign = 'center';
    const step = wide / STUDIO.length;
    [...text].forEach((character, i) => {
      ctx.fillStyle = character === '*' ? STAR : '#fff';
      ctx.fillText(character, (i - (text.length - 1) / 2) * step, px * 0.35);
    });
  }

  /** The ASCII art, wide pixels wide, in the middle. */
  drawTitle(wide) {
    const { ctx } = this;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = `700 10px ${this.font}`;
    const px = (10 * wide) / Math.max(...this.title.map((line) => ctx.measureText(line).width));
    ctx.font = `700 ${px}px ${this.font}`;
    this.title.forEach((line, i) => ctx.fillText(line, -wide / 2, (i + 1 - this.title.length / 2) * px * 1.15));
  }
}

/**
 * Records a canvas with a sound track from now on.
 * @param {HTMLCanvasElement} canvas @param {MediaStreamTrack} track
 * @param {keyof FORMATS} format
 * @param {(error: Error) => void} onError when the browser gives up on its own
 */
export function record(canvas, track, format, onError) {
  const type = videoType();
  const stream = canvas.captureStream(FPS);
  // A copy, so that ending this video leaves the track for the next one.
  stream.addTrack(track.clone());
  const recorder = new MediaRecorder(stream, {
    mimeType: type.mime, videoBitsPerSecond: FORMATS[format].bitrate, audioBitsPerSecond: AUDIO_BITRATE,
  });
  const chunks = [];
  recorder.addEventListener('dataavailable', (event) => { if (event.data.size) chunks.push(event.data); });
  const stopped = new Promise((resolve) => { recorder.addEventListener('stop', resolve); });
  recorder.addEventListener('error', (event) => onError(event.error ?? new Error('the recording failed')));
  recorder.start(1000);
  return {
    pause() { if (recorder.state === 'recording') recorder.pause(); },
    resume() { if (recorder.state === 'paused') recorder.resume(); },
    /** @returns {Promise<{ blob: Blob, ext: string }>} */
    async stop() {
      if (recorder.state !== 'inactive') {
        recorder.stop();
        await stopped;
      }
      for (const each of stream.getTracks()) each.stop();
      return { blob: new Blob(chunks, { type: type.mime.split(';')[0] }), ext: type.ext };
    },
  };
}
