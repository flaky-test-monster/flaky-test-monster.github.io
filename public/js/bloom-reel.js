/**
 * Makes the endless reel of the ASCII garden: an upright video with the loop the song starts with, whose end
 * runs into its start: picture and sound. MediaRecorder starts and stops a bit early or late, so every frame goes to
 * a VideoEncoder instead, and the sound, encoded once, is added as it is.
 * bloom.js loads this module when a reel is asked for.
 */

import { readAac, writeMp4 } from './mp4.js';

/** The first four bars of the song on their own, see media/songs/README.md: 370 packets and one before them. */
const SOUND = new URL('../media/songs/elias2-loop.aac', import.meta.url);
const RATE = 48_000;
const LENGTH = 370 * 1024;
/** How long the reel is (seconds), and how many beats that are. */
export const REEL_SECONDS = LENGTH / RATE;
export const REEL_BEATS = 16;
/** As close to 30 a second as whole frames allow. */
export const REEL_FRAMES = Math.round(REEL_SECONDS * 30);
/** How long a frame is seen, in microseconds. */
const FRAME_US = (REEL_SECONDS * 1e6) / REEL_FRAMES;
/** The size the garden is laid out for, and how many pixels of the video each of its pixels gets: 1080 × 1920. */
export const REEL_SIZE = { width: 540, height: 960, density: 2 };
/** Bits per second of the picture: hundreds of small edges change in every frame. */
const BITRATE = 12_000_000;
/** H.264, level 4: High, Main and Baseline. All apps take these. */
const CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028'];
/** So many frames may wait for the encoder. */
const MOST_WAITING = 4;

/** What createReel() throws when the browser has no encoder for it. */
export class NoEncoder extends Error {}

/**
 * @returns {Promise<{ add: (canvas: HTMLCanvasElement) => Promise<void>, finish: () => Promise<Blob>, close: () => void }>}
 *   add: takes the next frame; close: stops it, at any time
 */
export async function createReel() {
  const width = REEL_SIZE.width * REEL_SIZE.density;
  const height = REEL_SIZE.height * REEL_SIZE.density;
  let config = null;
  for (const codec of globalThis.VideoEncoder ? CODECS : []) {
    const wanted = { codec, width, height, bitrate: BITRATE, framerate: 30, avc: { format: 'avc' } };
    const { supported } = await VideoEncoder.isConfigSupported(wanted).catch(() => ({}));
    if (supported) {
      config = wanted;
      break;
    }
  }
  if (!config) throw new NoEncoder('This browser has no encoder for H.264.');
  const response = await fetch(SOUND);
  if (!response.ok) throw new Error(`The sound could not be loaded (${response.status}).`);
  const sound = readAac(new Uint8Array(await response.arrayBuffer()));

  const frames = [];
  let setup = null;
  let failed = null;
  let added = 0;
  const encoder = new VideoEncoder({
    output(chunk, metadata) {
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      frames.push({ data, key: chunk.type === 'key', index: Math.round(chunk.timestamp / FRAME_US) });
      const { description } = metadata?.decoderConfig ?? {};
      if (description) setup ??= new Uint8Array(ArrayBuffer.isView(description) ? description.buffer.slice(description.byteOffset, description.byteOffset + description.byteLength) : description.slice(0));
    },
    error(error) { failed = error; },
  });
  encoder.configure(config);
  return {
    async add(canvas) {
      while (!failed && encoder.encodeQueueSize > MOST_WAITING) await new Promise((resolve) => { setTimeout(resolve, 5); });
      if (failed) throw failed;
      const frame = new VideoFrame(canvas, { timestamp: Math.round(added * FRAME_US), duration: Math.round(FRAME_US) });
      encoder.encode(frame, { keyFrame: added === 0 });
      frame.close();
      added++;
    },
    async finish() {
      await encoder.flush();
      if (failed) throw failed;
      // Without all of them the picture would run away from the sound.
      if (frames.length !== REEL_FRAMES || !setup) throw new Error(`The encoder gave ${frames.length} of ${REEL_FRAMES} frames.`);
      return new Blob([writeMp4({ width, height, rate: RATE, length: LENGTH, frames, setup, sound })], { type: 'video/mp4' });
    },
    close() {
      if (encoder.state !== 'closed') encoder.close();
    },
  };
}
