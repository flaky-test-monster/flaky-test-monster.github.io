/**
 * Records a canvas together with a sound track as a video file, in real time, with
 * MediaRecorder. Shared by the pages that export a video: the Rochuspark deck
 * (rochuspark-export.js) and the DIY Spaceship game (../spaceship/spaceship-export.js).
 */

/** Frames per second of the video. */
export const FPS = 30;
/** Bits per second of the song in the video. */
const AUDIO_BITRATE = 192_000;

/** Video types to try, best first: MP4 (Chrome, Edge, Safari), else WebM (Firefox). */
const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.4d0028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/** The best video type this browser records, as `{ mime, ext }`, or null if it records none. */
export function videoType() {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  const mime = VIDEO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  return mime ? { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' } : null;
}

/** A promise that rejects as soon as the signal aborts (at Stop). */
export function aborted(signal) {
  return new Promise((_, reject) => {
    const fail = () => reject(new DOMException('The recording was stopped.', 'AbortError'));
    if (signal.aborted) fail();
    else signal.addEventListener('abort', fail, { once: true });
  });
}

/**
 * Records the canvas until `frame` says it is over.
 * @param {object} options
 * @param {HTMLCanvasElement} options.canvas already showing the first frame
 * @param {MediaStreamTrack} options.track the sound
 * @param {number} options.bitrate bits per second of the picture
 * @param {() => Promise<void>} options.play starts the sound
 * @param {() => void} options.pause stops the sound
 * @param {() => boolean} options.frame draws the next frame; true once the clip is over
 * @param {AbortSignal} options.signal stops the recording, without a video
 * @param {boolean} [options.waitWhenHidden] pause the recording while the tab is in the
 *   background, where browsers draw no frames, instead of recording a frozen picture
 * @returns {Promise<{blob: Blob, ext: string}>}
 */
export async function recordCanvas({ canvas, track, bitrate, play, pause, frame, signal, waitWhenHidden = false }) {
  const type = videoType();
  if (!type) throw new Error('this browser cannot record video');
  const stop = aborted(signal);
  stop.catch(() => {});
  const stream = canvas.captureStream(FPS);
  stream.addTrack(track);
  const recorder = new MediaRecorder(stream, {
    mimeType: type.mime,
    videoBitsPerSecond: bitrate,
    audioBitsPerSecond: AUDIO_BITRATE,
  });
  const chunks = [];
  recorder.addEventListener('dataavailable', (e) => { if (e.data.size) chunks.push(e.data); });
  let failure = null;
  const stopped = new Promise((resolve, reject) => {
    recorder.addEventListener('stop', resolve);
    recorder.addEventListener('error', (e) => {
      failure = e.error ?? new Error('the recording failed');
      reject(failure);
    });
  });
  stopped.catch(() => {}); // seen below, or through `failure` while the song plays
  const onVisibility = () => {
    if (document.hidden) {
      if (recorder.state === 'recording') recorder.pause();
      pause();
    } else {
      if (recorder.state === 'paused') recorder.resume();
      play().catch((error) => { failure ??= error; });
    }
  };
  let raf = 0;
  recorder.start(1000);
  try {
    await Promise.race([play(), stop, stopped]);
    if (waitWhenHidden) {
      document.addEventListener('visibilitychange', onVisibility);
      // The tab may have gone to the background before, while the song was loading.
      if (document.hidden) onVisibility();
    }
    // Ends with the clip, at Stop, or at once when the recorder fails.
    await Promise.race([stop, stopped, new Promise((resolve) => {
      const next = () => {
        if (frame() || failure || signal.aborted) resolve();
        else raf = requestAnimationFrame(next);
      };
      next();
    })]);
  } finally {
    document.removeEventListener('visibilitychange', onVisibility);
    cancelAnimationFrame(raf);
    pause();
    if (recorder.state !== 'inactive') recorder.stop();
    for (const videoTrack of stream.getVideoTracks()) videoTrack.stop();
  }
  if (failure) throw failure;
  await stopped;
  if (signal.aborted) throw new DOMException('The recording was stopped.', 'AbortError');
  return { blob: new Blob(chunks, { type: type.mime.split(';')[0] }), ext: type.ext };
}
