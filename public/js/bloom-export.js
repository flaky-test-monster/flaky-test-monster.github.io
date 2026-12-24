/**
 * Records the ASCII garden as a video file. While it records, the garden is drawn at the size
 * of the chosen format; every frame is copied to a second canvas together with the title and
 * the score, and MediaRecorder records that canvas with the song and the shots, in real time.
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
/** When the title comes, how long it stays and how long it fades (seconds). */
const TITLE = { from: 0.4, stays: 4.2, fades: 0.8 };
const TITLE_WIDE = [0.56, 0.84]; // of the picture, wide and upright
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
   * @param {{ format: keyof FORMATS, title: string, score: boolean, font: string }} options
   *   title is ASCII art, or empty for none
   */
  constructor(canvas, stage, { format, title, score, font }) {
    this.size = FORMATS[format];
    canvas.width = this.size.width * this.size.density;
    canvas.height = this.size.height * this.size.density;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.stage = stage;
    this.title = title ? title.split('\n') : [];
    this.score = score;
    this.font = font;
    this.words = [];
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
    if (this.score) {
      ctx.textAlign = 'center';
      ctx.font = `700 18px ${this.font}`;
      this.words = this.words.filter((word) => (word.age += dt) < WORD_LIFE);
      for (const { text, x, y, age } of this.words) {
        ctx.globalAlpha = 1 - (age / WORD_LIFE) ** 2;
        ctx.fillText(text, x, y - WORD_RISE * (1 - (1 - age / WORD_LIFE) ** 2));
      }
      ctx.globalAlpha = 1;
      // Upright, the apps put their own buttons over the top edge.
      ctx.fillText(`score ${score}${times ? ` ${times}` : ''}`, width / 2, height > width * 1.5 ? height * 0.09 : 34);
    }
    this.drawTitle(at);
    if (light < 1) {
      ctx.globalAlpha = 1 - light;
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, width, height);
    }
  }

  drawTitle(at) {
    const shown = Math.min(clamp((at - TITLE.from) / TITLE.fades), clamp((TITLE.from + TITLE.stays - at) / TITLE.fades));
    if (!this.title.length || !shown) return;
    const { ctx } = this;
    const { width, height } = this.size;
    // In the middle of the song there is a lot behind it.
    ctx.globalAlpha = shown * 0.55;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.font = `700 10px ${this.font}`;
    const long = Math.max(...this.title.map((line) => ctx.measureText(line).width));
    const px = (10 * width * TITLE_WIDE[height >= width ? 1 : 0]) / long;
    ctx.font = `700 ${px}px ${this.font}`;
    ctx.globalAlpha = shown;
    this.title.forEach((line, i) => ctx.fillText(line, (width - (long * px) / 10) / 2, height * 0.24 + i * px * 1.15));
    ctx.globalAlpha = 1;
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
