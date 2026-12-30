/**
 * The sounds of the ASCII garden, made with Web Audio so that they can be part of the song: a
 * short pluck for a shot, a small chord for a hit, and the turn of the year. The page says when,
 * and what is sung then; this module only plays. The song itself stays an <audio> element, until a video is recorded:
 * then it goes through here too, for good, because the recording needs both in one track; or until its
 * volume is set on an iPhone, where the element does not take one.
 */

/**
 * @typedef {{ tone: number | null, held: number, chord: number[], beat: number }} Notes what the
 *   song sings then, as MIDI numbers, and the length of its beat: see notesAt() in migration-v1-score.js
 */

/** Without a voice, shots go up and down through the chord, so that a series of them becomes a melody. */
const MELODY = [0, 1, 2, 3, 4, 3, 2, 1];
/** With one, they begin on its note, and go through the harmony above it while it is held. A number
 *  for each half beat of it, which is how fast shots can be. */
const HELD = [0, 1, 2, 1];
const HELD_STEPS = 2;
/** The deepest and highest note of the voice that shots play as it is. Others change the octave, so
 *  that they are neither lost in the song nor shrill. */
const TONES = [66, 84];
/** From this note of the voice on, a hit rings in the voice's own octave. */
const HIGH_TONE = 78;
/** Loudness of the sounds next to the song, and of their echo. */
const VOLUME = 0.2;
const ECHO = 0.3;
const ECHO_AGAIN = 0.32;
/** All lengths are in beats, and follow the tempo of the song. The echo comes on the half beats,
 *  where the shots are. */
const ECHO_BEATS = 0.5;
/** Seconds in which the echo takes on a new tempo: slow enough not to be heard as a slide. */
const ECHO_TURNS = 0.1;
/** Seconds at most that the way to the speakers is made up for. */
const MOST_LATENCY = 0.4;

const frequencyOf = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Frequency of the n-th note of the harmony, counted on into the higher octaves. */
const pitch = ({ chord }, n) => frequencyOf(chord[n % chord.length] + 12 * Math.floor(n / chord.length));

/** The note that is sung, in the range of the shots. */
function toneOf({ tone }) {
  if (tone < TONES[0]) return tone + 12;
  return tone > TONES[1] ? tone - 12 : tone;
}

/** Frequency of the n-th note up from the one that is sung (0) through the harmony. */
function above(notes, n) {
  const tone = toneOf(notes);
  // Without the neighbors of the sung note, which would rub against it.
  const chord = notes.chord.filter((midi) => {
    const apart = (((midi - tone) % 12) + 12) % 12;
    return apart > 1 && apart < 11;
  });
  let midi = tone;
  for (let left = n; left > 0; left--) {
    // An octave up is always in tune.
    do midi++; while ((midi - tone) % 12 && !chord.some((other) => (midi - other) % 12 === 0));
  }
  return frequencyOf(midi);
}

/**
 * @param {BaseAudioContext} [given] for tests; without it one is made at the first unlock()
 */
export function createSound(given = null) {
  let context = given;
  let out = null;
  let dry = null; // the same without the echo, for what is low or noisy
  let hiss = null; // two seconds of noise, made once
  let mix = null; // all there is to hear, for the speakers and a recording
  let speakers = null;
  let film = null; // the recording's copy: { gain, track }
  let carried = false; // whether the song goes through here
  let muted = false;
  let volume = 1; // of the speakers
  let delay = null;
  let tempo = 0; // seconds of a beat that the echo is set to

  function connect() {
    out = context.createGain();
    out.gain.value = VOLUME;
    mix = context.createGain();
    dry = context.createGain();
    dry.gain.value = VOLUME;
    dry.connect(mix);
    speakers = context.createGain();
    speakers.gain.value = muted ? 0 : volume;
    mix.connect(speakers).connect(context.destination);
    delay = context.createDelay(2);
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

  /** Seconds from a sound's start until it is heard. The clock of an <audio> element allows for that
   *  itself; when the song goes through here, both take the same way. */
  function latency() {
    if (carried || !context) return 0;
    return Math.min(context.outputLatency || context.baseLatency || 0, MOST_LATENCY);
  }

  /** The context's time to start a sound, so that it is heard after a wait in seconds. */
  const start = (wait) => context.currentTime + Math.max(0, wait - latency());

  /** Sets the echo to the tempo of the song. */
  function follow(beat) {
    if (beat === tempo) return;
    if (tempo) delay.delayTime.setTargetAtTime(beat * ECHO_BEATS, context.currentTime, ECHO_TURNS);
    else delay.delayTime.value = beat * ECHO_BEATS;
    tempo = beat;
  }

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

  /** Sounds that are set for a coming beat, to take back: { at, source }. */
  let pending = [];
  function later(at, source) {
    pending = pending.filter((sound) => sound.at > context.currentTime);
    pending.push({ at, source });
  }

  /** The volume of the speakers, without a click. */
  const setSpeakers = () => speakers?.gain.setTargetAtTime(muted ? 0 : volume, context.currentTime, 0.02);

  /** Has the song go through here from now on. There is no way back. */
  function carry(song) {
    if (carried || !context) return;
    context.createMediaElementSource(song).connect(mix);
    carried = true;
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
      setSpeakers();
    },

    /** How loud the speakers are, 0 to 1. A recording stays as loud as it is. */
    setVolume(loud) {
      volume = loud;
      setSpeakers();
    },

    /** Has the song go through here, so that its volume can be set where the browser does not allow that
     *  otherwise. Only after a click or key, or it would fall silent. @param {HTMLMediaElement} song */
    carry,

    /** Whether the song goes through here, so that mute() and setVolume() count for it as well. */
    get hasSong() { return carried; },

    /** How many seconds ahead a sound has to be asked for, to be heard in time. */
    get latency() { return latency(); },

    /**
     * The song and the sounds as a track to record. Muting the speakers does not mute it.
     * @param {HTMLAudioElement} song
     */
    track(song) {
      if (!film) {
        const gain = context.createGain();
        const end = context.createMediaStreamDestination();
        carry(song);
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
     * @param {Notes} notes
     * @param {number} step place in the song, which picks the note when nobody sings
     */
    shot(wait, notes, step) {
      if (!ready()) return;
      const at = start(wait);
      const { beat } = notes;
      follow(beat);
      const frequency = notes.tone === null
        ? pitch(notes, notes.chord.length + MELODY[step % MELODY.length])
        : above(notes, HELD[Math.floor(notes.held / HELD_STEPS) % HELD.length]);
      note({ at, frequency, type: 'triangle', length: beat / 2, loud: 0.8, bright: 6000, slide: 2 });
      note({ at, frequency, type: 'square', length: beat / 4, loud: 0.16, bright: 3200, slide: 2 });
    },

    /** A shot that hits the starship: short and metallic, or only a tick when it is of no use. */
    clang(wait, notes, step, hurts) {
      if (!ready()) return;
      const at = start(wait);
      follow(notes.beat);
      note({ at, frequency: pitch(notes, step % notes.chord.length) / 2, type: 'square', length: hurts ? notes.beat / 2 : notes.beat / 8, loud: hurts ? 0.3 : 0.12, bright: hurts ? 3600 : 1500, slide: 1.5 });
    },

    /** The starship throws something. */
    hurl(wait, { beat }) {
      if (!ready()) return;
      const at = start(wait);
      later(at, drum({ at, from: 240, to: 60, length: beat, loud: 0.7 }));
    },

    /** The harmony, upward from the note that is sung, an eighth of a beat between them. */
    hit(wait, notes) {
      if (!ready()) return;
      const at = start(wait);
      const { beat } = notes;
      follow(beat);
      // An octave above the voice, to ring over the song, unless the voice is up there already.
      const ring = toneOf(notes) < HIGH_TONE ? 2 : 1;
      for (let i = 0; i < 4; i++) {
        const frequency = notes.tone === null ? pitch(notes, 2 * notes.chord.length + i) : above(notes, i) * ring;
        note({ at: at + (i * beat) / 8, frequency, type: 'sine', length: beat * 1.5, loud: 0.5, bright: 9000 });
      }
      note({ at, frequency: notes.tone === null ? pitch(notes, 0) : above(notes, 0) / 2, type: 'triangle', length: beat, loud: 0.7, bright: 1500, slide: 2 });
    },

    /**
     * A beat before the turn of the year: a drum, a note that climbs, and a rush of air toward the
     * next beat. @param {number} tension 0 to 1, how close it is
     */
    tick(wait, notes, tension) {
      if (!ready()) return;
      const at = start(wait);
      const { beat } = notes;
      follow(beat);
      // Twice as fast right before it.
      for (const half of tension > 0.7 ? [0, 0.5] : [0]) {
        later(at + half * beat, drum({ at: at + half * beat, from: 150 + 90 * tension, to: 55, length: beat / 2, loud: (0.8 + 1.2 * tension) * (half ? 0.6 : 1) }));
        later(at + half * beat, note({ at: at + half * beat, frequency: pitch(notes, 3 + Math.round(tension * 6) + (half ? 1 : 0)), type: 'square', length: beat / 4, loud: 0.15 + 0.25 * tension, bright: 5000 }));
      }
      later(at, noise({ at, length: beat, loud: 0.15 + 0.9 * tension ** 2, from: 400 + 1200 * tension, to: 1200 + 6000 * tension, rises: true }));
    },

    /** Takes back what is set for a beat that does not come now, after a pause or a jump. What has
     *  begun rings out. */
    cancel() {
      for (const { at, source } of pending) if (at > context.currentTime) source.disconnect();
      pending = [];
    },

    /** The turn of the year: a boom, a crash and a wide chord that rings, for a bar. */
    strike(wait, notes) {
      if (!ready()) return;
      const at = start(wait);
      const { beat } = notes;
      follow(beat);
      later(at, drum({ at, from: 190, to: 36, length: beat * 3, loud: 1.7 }));
      later(at, noise({ at, length: beat * 4, loud: 0.7, from: 12000, to: 500 }));
      for (let i = 0; i < 9; i++) {
        later(at + (i * beat) / 32, note({ at: at + (i * beat) / 32, frequency: pitch(notes, i), type: i % 2 ? 'triangle' : 'sawtooth', length: beat * (4 - i / 8), loud: i % 2 ? 0.3 : 0.13, bright: 7000 }));
      }
    },
  };
}
