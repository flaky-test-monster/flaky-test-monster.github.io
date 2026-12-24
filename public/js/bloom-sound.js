/**
 * The sounds of the ASCII garden, made with Web Audio so that they can be part of the song: a
 * short pluck for a shot and a small chord for a hit. The page says when and in which chord;
 * this module only plays. The song itself stays an <audio> element, until a video is recorded:
 * then it goes through here too, for good, because the recording needs both in one track.
 */

/** The notes of the chords of the song, as MIDI numbers around the middle of the keyboard. */
const NOTES = {
  C: [60, 64, 67], Dm: [62, 65, 69], Em: [64, 67, 71], F: [60, 65, 69], G: [62, 67, 71], Am: [60, 64, 69],
};
/** Shots go up and down through the chord, so that a series of them becomes a melody. */
const MELODY = [0, 1, 2, 3, 4, 3, 2, 1];
/** Loudness of the sounds next to the song, and of their echo. */
const VOLUME = 0.2;
const ECHO = 0.3;
const ECHO_AGAIN = 0.32;

/** Frequency of the n-th note of a chord, counted on into the higher octaves. */
function pitch(chord, n) {
  const notes = NOTES[chord] ?? NOTES.C;
  const midi = notes[n % notes.length] + 12 * Math.floor(n / notes.length);
  return 440 * 2 ** ((midi - 69) / 12);
}

/**
 * @param {number} echo seconds until the echo, a length that fits the beat
 * @param {BaseAudioContext} [given] for tests; without it one is made at the first unlock()
 */
export function createSound(echo, given = null) {
  let context = given;
  let out = null;
  let mix = null; // all there is to hear, for the speakers and a recording
  let speakers = null;
  let film = null; // the recording's copy: { gain, track }
  let muted = false;

  function connect() {
    out = context.createGain();
    out.gain.value = VOLUME;
    mix = context.createGain();
    speakers = context.createGain();
    speakers.gain.value = muted ? 0 : 1;
    mix.connect(speakers).connect(context.destination);
    const delay = context.createDelay(2);
    delay.delayTime.value = echo;
    const wet = context.createGain();
    wet.gain.value = ECHO;
    const again = context.createGain();
    again.gain.value = ECHO_AGAIN;
    out.connect(mix);
    out.connect(delay);
    delay.connect(again).connect(delay);
    delay.connect(wet).connect(mix);
  }
  if (context) connect();

  /** One note: it starts at once and dies away. */
  function note({ at, frequency, type, length, loud, bright, slide = 1 }) {
    const osc = context.createOscillator();
    osc.type = type;
    // A quick slide down onto the note is what makes it sound like a shot.
    osc.frequency.setValueAtTime(frequency * slide, at);
    osc.frequency.exponentialRampToValueAtTime(frequency, at + 0.03);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(bright, at);
    filter.frequency.exponentialRampToValueAtTime(500, at + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(filter).connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  const ready = () => context && (given || context.state === 'running');

  return {
    /** Browsers allow sound only after a click or key, so call this from one. */
    unlock() {
      if (given) return;
      if (!context) {
        const Context = globalThis.AudioContext ?? globalThis.webkitAudioContext;
        if (!Context) return;
        context = new Context();
        connect();
      }
      if (context.state !== 'running') context.resume().catch(() => {});
    },

    mute(on) {
      muted = on;
      if (speakers) speakers.gain.setTargetAtTime(on ? 0 : 1, context.currentTime, 0.02);
    },

    /** Whether the song goes through here, so that mute() silences it as well. */
    get hasSong() { return Boolean(film); },

    /**
     * The song and the sounds as a track to record. Muting the speakers does not mute it.
     * @param {HTMLAudioElement} song
     */
    track(song) {
      if (!film) {
        const gain = context.createGain();
        const end = context.createMediaStreamDestination();
        context.createMediaElementSource(song).connect(mix);
        mix.connect(gain).connect(end);
        film = { gain, track: end.stream.getAudioTracks()[0] };
      }
      return film.track;
    },

    /** How loud the recording is, 0 to 1. */
    fade(loud) {
      film?.gain.gain.setTargetAtTime(loud, context.currentTime, 0.02);
    },

    /**
     * @param {number} wait seconds from now, to land on the beat
     * @param {string} chord what the song plays then
     * @param {number} step place in the bar, which picks the note
     */
    shot(wait, chord, step) {
      if (!ready()) return;
      const at = context.currentTime + wait;
      const frequency = pitch(chord, 3 + MELODY[step % MELODY.length]);
      note({ at, frequency, type: 'triangle', length: 0.26, loud: 0.8, bright: 6000, slide: 2 });
      note({ at, frequency, type: 'square', length: 0.12, loud: 0.16, bright: 3200, slide: 2 });
    },

    /** The chord, upward, spread over a few moments. @param {number} spread seconds between notes */
    hit(wait, chord, spread) {
      if (!ready()) return;
      const at = context.currentTime + wait;
      for (let i = 0; i < 4; i++) {
        note({ at: at + i * spread, frequency: pitch(chord, 6 + i), type: 'sine', length: 0.7, loud: 0.5, bright: 9000 });
      }
      note({ at, frequency: pitch(chord, 0), type: 'triangle', length: 0.4, loud: 0.7, bright: 1500, slide: 2 });
    },
  };
}
