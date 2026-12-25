/* DIY Spaceship, export as a video: the dialog, and the recording. The autopilot plays a round
 * on the dialog's canvas at the exact size of a format, from one part of the song to another,
 * and ../js/video-recorder.js records it with the song, in real time. The same formats and the
 * same way of working as the Rochuspark deck's export. */

import { aborted, recordCanvas, videoType } from '../js/video-recorder.js';

/** The formats, one per use case; the game takes on the shape of each. */
const FORMATS = {
  landscape: { width: 1920, height: 1080, bitrate: 8_000_000 },
  reel: { width: 1080, height: 1920, bitrate: 8_000_000 },
  portrait: { width: 1080, height: 1350, bitrate: 7_000_000 },
  square: { width: 1080, height: 1080, bitrate: 6_000_000 },
};

const time = (seconds) => {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

/**
 * Sets up the export: its key on the deck and its dialog.
 * @param {object} game what it needs from the game (see the call in spaceship-game.js)
 * @returns {{open: () => void}}
 */
export function initExport({ root, song, parts, songEnd, showcase, pause, borrow, fontReady }) {
  const find = (name) => root.querySelector(`[data-export-${name}]`);
  const dialog = find('dialog');
  const form = find('form');
  const canvas = find('canvas');
  const hint = find('hint');
  const status = find('status');
  const progress = find('progress');
  const download = find('download');
  const startButton = find('start');
  const closeButton = find('close');
  const { from: fromSelect, to: toSelect, format: formatChoice, counters, vocals } = form.elements;

  /** Stops the recording in progress, if there is one. */
  let run = null;
  /** The last video's address, freed when a new one is made. */
  let videoUrl = null;
  /** The dialog has been open before: it keeps the choices made. */
  let opened = false;

  parts.forEach((part, index) => {
    for (const select of [fromSelect, toSelect]) {
      select.add(new Option(`${index + 1} ${part.name} ${time(part.start)}`, String(index)));
    }
  });
  const wholeSong = () => {
    fromSelect.value = '0';
    toSelect.value = String(parts.length - 1);
  };
  wholeSong();

  function choices() {
    const from = Number(fromSelect.value);
    const to = Number(toSelect.value);
    return {
      name: formatChoice.value,
      format: FORMATS[formatChoice.value],
      from,
      to,
      start: parts[from].start,
      end: to + 1 < parts.length ? parts[to + 1].start : songEnd(),
    };
  }

  const lend = (format) => borrow(canvas, {
    width: format.width, height: format.height, counters: counters.checked, vocals: vocals.checked,
  });

  /** Draws the preview and tells how long it takes, after a change in the dialog. */
  function preview() {
    // Closed already (the font came late): the round on the page has the game back.
    if (run || !dialog.open) return;
    const { format, from, start, end } = choices();
    const type = videoType();
    hint.textContent = type
      ? `The autopilot plays, and it records in real time: ${time(end - start)}. Keep this tab in front; the song plays while it records.`
        + (type.ext === 'mp4' ? '' : ' This browser saves WebM, not MP4; Chrome, Edge and Safari save MP4.')
      : 'This browser cannot record video. Chrome, Edge, Safari and Firefox can.';
    startButton.disabled = !type;
    const film = lend(format);
    film.begin(showcase(from));
    film.giveBack();
  }

  async function record() {
    if (run) return;
    const { name, format, from, to, start, end } = choices();
    run = new AbortController();
    const { signal } = run;
    dialog.classList.add('is-recording');
    startButton.disabled = true;
    closeButton.textContent = 'Stop';
    download.hidden = true;
    progress.hidden = false;
    progress.value = 0;
    status.textContent = 'Loading the song…';
    let film = null;
    try {
      // In the click: browsers only let sound start from one.
      const track = song.recordingTrack();
      // Stop ends the wait at once, also for a download that hangs.
      await Promise.race([Promise.all([song.load(), fontReady()]), aborted(signal)]);
      film = lend(format);
      song.recording = true;
      film.begin(start);
      const { blob, ext } = await recordCanvas({
        canvas,
        track,
        bitrate: format.bitrate,
        play: () => song.play(),
        pause: () => song.pause(),
        frame: () => {
          const now = Math.min(film.step(), end);
          progress.value = (now - start) / (end - start);
          const text = `Recording… ${time(now - start)} of ${time(end - start)}`;
          if (status.textContent !== text) status.textContent = text;
          return now >= end;
        },
        signal,
        waitWhenHidden: true,
      });
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoUrl = URL.createObjectURL(blob);
      const range = from === 0 && to === parts.length - 1 ? '' : `-parts-${from + 1}-${to + 1}`;
      const file = `diy-spaceship-${name}${range}.${ext}`;
      download.href = videoUrl;
      download.download = file;
      download.textContent = `Download ${file} (${(blob.size / 1e6).toFixed(1)} MB)`;
      download.hidden = false;
      download.click();
      status.textContent = 'Done. The video is in your downloads.';
    } catch (error) {
      status.textContent = error.name === 'AbortError'
        ? 'Stopped. No video was saved.'
        : `The video could not be recorded: ${error.message || error}`;
    } finally {
      song.recording = false;
      film?.giveBack();
      run = null;
      dialog.classList.remove('is-recording');
      startButton.disabled = false;
      closeButton.textContent = 'Close';
      progress.hidden = true;
    }
  }

  function open() {
    if (dialog.open) return;
    pause();
    if (!opened) {
      // The first time: the format nearest to the shape of the window.
      opened = true;
      formatChoice.value = innerHeight > innerWidth ? 'reel' : 'landscape';
    }
    status.textContent = '';
    dialog.showModal();
    preview();
    fontReady()?.then(preview);
  }

  root.querySelector('[data-export]').addEventListener('click', open);
  startButton.addEventListener('click', record);
  closeButton.addEventListener('click', () => { if (run) run.abort(); else dialog.close(); });
  find('all').addEventListener('click', () => { wholeSong(); preview(); });
  form.addEventListener('change', (event) => {
    // The clip never ends before it starts: the other end follows.
    if (Number(toSelect.value) < Number(fromSelect.value)) {
      if (event.target === toSelect) fromSelect.value = toSelect.value;
      else toSelect.value = fromSelect.value;
    }
    preview();
  });
  form.addEventListener('submit', (event) => event.preventDefault());
  // Escape or closing the dialog stops a recording.
  dialog.addEventListener('close', () => run?.abort());
  return { open };
}
