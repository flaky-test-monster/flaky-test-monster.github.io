/* The DIY Spaceship song as two stems, the music and the lead vocal, played as one: both are
 * decoded into one Web Audio context and started on the same sample, so the vocal can never
 * drift off the music (two <audio> elements do: each starts with its own delay). The vocal has
 * its own gain, for karaoke. The player looks like an <audio> element to the game: play(),
 * pause(), currentTime, duration, paused, readyState, volume, and the media events it uses. */

const HAVE_NOTHING = 0;
const HAVE_ENOUGH_DATA = 4;
/** How often 'timeupdate' fires while playing, in ms (as an <audio> element does, about). */
const TIMEUPDATE_MS = 250;
/** The stems' sample rate: they are decoded at it, before any click, without a live context. */
const DECODE_RATE = 48000;
/** A tenth of a second of silence as a WAV (8 kHz, 8-bit, mono), for the iPhone's audio session. */
const SILENT_WAV = (() => {
  const samples = 800;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const text = (at, word) => [...word].forEach((ch, i) => view.setUint8(at + i, ch.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + samples, true);
  text(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  text(36, 'data');
  view.setUint32(40, samples, true);
  bytes.fill(128, 44);
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return `data:audio/wav;base64,${btoa(binary)}`;
})();
/** How long the offline decoding may take before the live context decodes instead, in ms. */
const DECODE_TIMEOUT = 15000;
/** Both stems start this far ahead on the context's clock, so they surely start together. */
const START_AHEAD = 0.05;

/**
 * Downloads a file, telling how much has come.
 * @param {string} url
 * @param {(received: number, total: number) => void} onProgress
 */
async function download(url, onProgress) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  const total = Number(response.headers.get('content-length')) || 0;
  if (!response.body || !total) return response.arrayBuffer();
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(received, total);
  }
  const bytes = new Uint8Array(received);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  return bytes.buffer;
}

/**
 * The two stems as one player.
 * @param {{music: string, vocals: string}} urls
 */
export class StemPlayer extends EventTarget {
  constructor(urls) {
    super();
    this.urls = urls;
    this.context = null;
    this.buffers = null;
    this.sources = [];
    this.offset = 0;
    this.startedAt = 0;
    this.paused = true;
    this.readyState = HAVE_NOTHING;
    /** Share of the download done, 0 to 1. */
    this.loaded = 0;
    this.loading = null;
    this.timer = 0;
    /** A video is being recorded (see recordingTrack). */
    this.recording = false;
    /** The live context, once a click makes it: the decoding falls back to it. */
    this.contextReady = new Promise((resolve) => { this.resolveContext = resolve; });
  }

  get duration() {
    return this.buffers ? this.buffers.music.duration : NaN;
  }

  /** Where the song is, as heard: the context's clock, less the time to the speakers. */
  get currentTime() {
    // Not sounding yet (still loading, say): where it will start.
    if (this.paused || !this.context || !this.sources.length) return this.offset;
    const latency = this.recording ? 0 : this.context.outputLatency || this.context.baseLatency || 0;
    const time = Math.max(this.offset, this.context.currentTime - this.startedAt - latency);
    return Number.isFinite(this.duration) ? Math.min(this.duration, time) : time;
  }

  set currentTime(time) {
    const playing = !this.paused;
    if (playing) this.stopSources();
    this.offset = Math.max(0, Math.min(Number.isFinite(this.duration) ? this.duration : time, time));
    if (playing) this.startSources();
    this.emit('seeked');
    this.emit('timeupdate');
  }

  get volume() {
    return this.master ? this.master.gain.value : 1;
  }

  set volume(value) {
    this.volumeValue = value;
    if (this.master) this.master.gain.value = value;
  }

  /** Whether the lead vocal is silent (karaoke). */
  get vocalsMuted() {
    return Boolean(this.mutedValue);
  }

  set vocalsMuted(muted) {
    this.mutedValue = muted;
    if (this.vocalGain) this.vocalGain.gain.value = muted ? 0 : 1;
  }

  /**
   * The song as a track to record, while `recording` is set. A recorder gets the sound before
   * the speakers do, so currentTime leaves out the time it takes to them meanwhile.
   */
  recordingTrack() {
    this.ensureContext();
    if (!this.tap) {
      this.tap = this.context.createMediaStreamDestination();
      this.mix.connect(this.tap);
    }
    return this.tap.stream.getAudioTracks()[0];
  }

  emit(type) {
    this.dispatchEvent(new Event(type));
  }

  /**
   * The audio context, made (or woken) in a click: browsers only start sound from one. On an
   * iPhone, Web Audio counts as a game's sound effects and is silent while the ring switch is
   * on silent: the audio session is set to playback, as for music (Safari 16.4 and later),
   * and, for older ones, a moment of silent <audio> plays in the same click, which does the
   * same. A silent buffer started here unlocks the context on old Safari.
   */
  ensureContext() {
    if (globalThis.navigator?.audioSession) {
      try { navigator.audioSession.type = 'playback'; } catch { /* not settable here */ }
    } else if (!this.unlocked) {
      const silence = new Audio(SILENT_WAV);
      silence.setAttribute('playsinline', '');
      silence.play().catch(() => {});
    }
    if (!this.context) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Context) throw new Error('No Web Audio');
      this.context = new Context();
      this.master = this.context.createGain();
      this.master.gain.value = this.volumeValue ?? 1;
      this.master.connect(this.context.destination);
      this.vocalGain = this.context.createGain();
      this.vocalGain.gain.value = this.mutedValue ? 0 : 1;
      // Both stems meet in the mix; the volume comes after it, so a video gets the song at its
      // full level however loud it plays here.
      this.mix = this.context.createGain();
      this.mix.connect(this.master);
      this.vocalGain.connect(this.mix);
      this.resolveContext(this.context);
    }
    if (this.context.state === 'suspended') this.context.resume();
    if (!this.unlocked) {
      this.unlocked = true;
      const blank = this.context.createBufferSource();
      blank.buffer = this.context.createBuffer(1, 1, this.context.sampleRate);
      blank.connect(this.context.destination);
      blank.start(0);
    }
    return this.context;
  }

  /** Downloads and decodes both stems, once. */
  load() {
    if (this.loading) return this.loading;
    const received = { music: 0, vocals: 0 };
    const totals = { music: 0, vocals: 0 };
    const progress = (name) => (got, total) => {
      received[name] = got;
      totals[name] = total;
      const all = totals.music + totals.vocals;
      this.loaded = all ? (received.music + received.vocals) / all : 0;
      this.emit('progress');
    };
    this.loading = (async () => {
      const [music, vocals] = await Promise.all([
        download(this.urls.music, progress('music')),
        download(this.urls.vocals, progress('vocals')),
      ]);
      // Old Safari decodes with callbacks only; new browsers with a promise too.
      const decode = (context, data) => new Promise((resolve, reject) => {
        const promise = context.decodeAudioData(data, resolve, reject);
        promise?.then?.(resolve, reject);
      });
      let musicBuffer;
      let vocalsBuffer;
      try {
        // An offline context decodes before any click (a live one would wait for one). Copies
        // of the data, as decoding uses it up and the fallback needs it again.
        const Offline = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
        const decoder = new Offline(2, 1, DECODE_RATE);
        let timer;
        const late = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Decoding took too long')), DECODE_TIMEOUT); });
        [musicBuffer, vocalsBuffer] = await Promise.race([
          Promise.all([decode(decoder, music.slice(0)), decode(decoder, vocals.slice(0))]),
          late,
        ]);
        clearTimeout(timer);
      } catch {
        // iPhones can fail (or hang) at that: decode with the live context Play makes instead.
        const live = await this.contextReady;
        [musicBuffer, vocalsBuffer] = await Promise.all([decode(live, music), decode(live, vocals)]);
      }
      this.buffers = { music: musicBuffer, vocals: vocalsBuffer };
      this.readyState = HAVE_ENOUGH_DATA;
      this.loaded = 1;
      for (const type of ['loadedmetadata', 'durationchange', 'canplay', 'canplaythrough']) this.emit(type);
    })();
    this.loading.catch(() => {
      // The next Play or video tries the download again.
      this.loading = null;
      this.emit('error');
    });
    return this.loading;
  }

  startSources() {
    const context = this.context;
    // Both stems start at the same moment of the context's clock: sample-accurate together.
    const when = context.currentTime + START_AHEAD;
    this.sources = [['music', this.mix], ['vocals', this.vocalGain]].map(([name, out]) => {
      const source = context.createBufferSource();
      source.buffer = this.buffers[name];
      source.connect(out);
      source.start(when, this.offset);
      return source;
    });
    this.startedAt = when - this.offset;
    // The music ran out (a stop() clears this first, so it only fires at the song's end).
    this.sources[0].onended = () => {
      if (this.paused) return;
      this.stopSources();
      this.offset = this.duration;
      this.paused = true;
      clearInterval(this.timer);
      this.emit('timeupdate');
      this.emit('pause');
      this.emit('ended');
    };
  }

  stopSources() {
    for (const source of this.sources) {
      source.onended = null;
      try { source.stop(); } catch { /* not started */ }
      source.disconnect();
    }
    this.sources = [];
  }

  /** Plays from where it is; resolves when the sound starts (after loading, if need be). */
  play() {
    try {
      this.ensureContext();
    } catch (error) {
      this.emit('error');
      return Promise.reject(error);
    }
    if (!this.paused) return Promise.resolve();
    this.paused = false;
    this.emit('play');
    const start = () => {
      if (this.paused) return;
      if (this.offset >= this.duration) this.offset = 0;
      this.startSources();
      clearInterval(this.timer);
      this.timer = setInterval(() => this.emit('timeupdate'), TIMEUPDATE_MS);
      this.emit('playing');
    };
    if (this.buffers) {
      start();
      return Promise.resolve();
    }
    return this.load().then(start, (error) => {
      this.paused = true;
      this.emit('pause');
      throw error;
    });
  }

  pause() {
    if (this.paused) return;
    this.offset = this.currentTime;
    this.stopSources();
    this.paused = true;
    clearInterval(this.timer);
    this.emit('timeupdate');
    this.emit('pause');
  }
}
