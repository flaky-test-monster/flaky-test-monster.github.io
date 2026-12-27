/**
 * The sounds of the ASCII garden, made with Web Audio so that they can be part of the song: a
 * short pluck for a shot, a small chord for a hit, and the turn of the year. The page says when and in which chord;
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
  let dry = null; // the same without the echo, for what is low or noisy
  let hiss = null; // two seconds of noise, made once
  let mix = null; // all there is to hear, for the speakers and a recording
  let speakers = null;
  let film = null; // the recording's copy: { gain, track }
  let muted = false;

  function connect() {
    out = context.createGain();
    out.gain.value = VOLUME;
    mix = context.createGain();
    dry = context.createGain();
    dry.gain.value = VOLUME;
    dry.connect(mix);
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
    return osc;
  }

  /** A drum: a tone that falls. */
  function drum({ at, from, to, length, loud }) {
    const osc = context.createOscillator();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.35);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(gain).connect(dry);
    osc.start(at);
    osc.stop(at + length + 0.02);
    return osc;
  }

  /** Noise that swells up (rises) or dies away, its brightness going from one frequency to another. */
  function noise({ at, length, loud, from, to, rises = false }) {
    if (!hiss) {
      hiss = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
      const samples = hiss.getChannelData(0);
      for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    }
    const source = context.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = rises ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(loud, at + (rises ? length * 0.94 : 0.004));
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    source.connect(filter).connect(gain).connect(dry);
    source.start(at);
    source.stop(at + length + 0.02);
    return source;
  }

  /** Sounds of the turn of the year that are set for a coming beat, to take back: { at, source }. */
  let pending = [];
  function later(at, source) {
    pending = pending.filter((sound) => sound.at > context.currentTime);
    pending.push({ at, source });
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

    /** A shot that hits the starship: short and metallic, or only a tick when it is of no use. */
    clang(wait, chord, step, hurts) {
      if (!ready()) return;
      const at = context.currentTime + wait;
      note({ at, frequency: pitch(chord, step % 3) / 2, type: 'square', length: hurts ? 0.2 : 0.06, loud: hurts ? 0.3 : 0.12, bright: hurts ? 3600 : 1500, slide: 1.5 });
    },

    /** The starship throws something. */
    hurl(wait) {
      if (!ready()) return;
      const at = context.currentTime + wait;
      later(at, drum({ at, from: 240, to: 60, length: 0.45, loud: 0.7 }));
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

    /**
     * A beat before the turn of the year: a drum, a note that climbs, and a rush of air toward the
     * next beat. @param {number} tension 0 to 1, how close it is @param {number} beat its length in seconds
     */
    tick(wait, chord, tension, beat) {
      if (!ready()) return;
      const at = context.currentTime + wait;
      // Twice as fast right before it.
      for (const half of tension > 0.7 ? [0, 0.5] : [0]) {
        later(at + half * beat, drum({ at: at + half * beat, from: 150 + 90 * tension, to: 55, length: 0.3, loud: (0.8 + 1.2 * tension) * (half ? 0.6 : 1) }));
        later(at + half * beat, note({ at: at + half * beat, frequency: pitch(chord, 3 + Math.round(tension * 6) + (half ? 1 : 0)), type: 'square', length: 0.16, loud: 0.15 + 0.25 * tension, bright: 5000 }));
      }
      later(at, noise({ at, length: beat, loud: 0.15 + 0.9 * tension ** 2, from: 400 + 1200 * tension, to: 1200 + 6000 * tension, rises: true }));
    },

    /** Takes back what is set for a beat that does not come now, after a pause or a jump. What has
     *  begun rings out. */
    cancel() {
      for (const { at, source } of pending) if (at > context.currentTime) source.disconnect();
      pending = [];
    },

    /** The turn of the year: a boom, a crash and a wide chord that rings. */
    strike(wait, chord) {
      if (!ready()) return;
      const at = context.currentTime + wait;
      later(at, drum({ at, from: 190, to: 36, length: 1.6, loud: 1.7 }));
      later(at, noise({ at, length: 2.4, loud: 0.7, from: 12000, to: 500 }));
      for (let i = 0; i < 9; i++) {
        later(at + i * 0.018, note({ at: at + i * 0.018, frequency: pitch(chord, i), type: i % 2 ? 'triangle' : 'sawtooth', length: 2.4 - i * 0.1, loud: i % 2 ? 0.3 : 0.13, bright: 7000 }));
      }
    },
  };
}
