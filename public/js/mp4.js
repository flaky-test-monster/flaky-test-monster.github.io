/**
 * Writes MP4 files from a picture and a sound that are encoded already: H.264 frames from the browser's
 * VideoEncoder and AAC packets. MediaRecorder cannot do that so exactly: a video that is to repeat without a
 * seam (migration-v1-reel.js) has to end on the sample where it starts. No DOM; runs in the browser and in Node.
 */

const text = (word) => Uint8Array.from(word, (letter) => letter.charCodeAt(0));
/** Numbers of 2 or 4 bytes. */
const u16 = (...values) => Uint8Array.from(values.flatMap((value) => [value >> 8, value]));
const u32 = (...values) => Uint8Array.from(values.flatMap((value) => [value >>> 24, value >>> 16, value >>> 8, value]));

function join(parts) {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}
/** A box: its size, its name of four letters, and what is in it. */
const box = (name, ...parts) => {
  const inside = join(parts);
  return join([u32(inside.length + 8), text(name), inside]);
};
/** One that starts with a version, 0, and flags. */
const fullBox = (name, flags, ...parts) => box(name, u32(flags), ...parts);

/** Equal values in a row, as [how many, value] each. */
function runs(values) {
  const all = [];
  for (const value of values) {
    if (all.at(-1)?.[1] === value) all.at(-1)[0]++;
    else all.push([1, value]);
  }
  return all;
}

const NO_TURN = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000);
const UNKNOWN_LANGUAGE = 0x55c4;

/** One of the MPEG-4 descriptors in the setup of the sound. */
const descriptor = (tag, ...parts) => {
  const inside = join(parts);
  return join([Uint8Array.of(tag, inside.length), inside]);
};

/**
 * @param {object} track
 * @param {number} track.id
 * @param {number} track.rate ticks per second, the same for all tracks
 * @param {number} track.length how much of the track is played, in ticks
 * @param {number} track.skip how much of it is left out before that
 * @param {Uint8Array[]} track.samples @param {number[]} track.durations of the samples, in ticks
 * @param {number[]} [track.waits] how much later than it is decoded a sample is shown, if any is
 * @param {number[]} [track.keys] the samples a player can start at, from 0; without it, all
 * @param {number} track.offset where the samples are in the file, one after the other
 * @param {{ width: number, height: number }} [track.size] of a picture @param {Uint8Array} track.setup the sample entry
 */
function trackBox({ id, rate, length, skip, samples, durations, waits, keys, offset, size, setup }) {
  const lasts = durations.reduce((sum, duration) => sum + duration, 0);
  const times = runs(durations);
  const late = waits?.some(Boolean) ? runs(waits) : null;
  return box('trak',
    fullBox('tkhd', 3, u32(0, 0, id, 0, length, 0, 0), u16(0, 0, size ? 0 : 0x100, 0), NO_TURN,
      u32((size?.width ?? 0) * 0x10000, (size?.height ?? 0) * 0x10000)),
    box('edts', fullBox('elst', 0, u32(1, length, skip, 0x10000))),
    box('mdia',
      fullBox('mdhd', 0, u32(0, 0, rate, lasts), u16(UNKNOWN_LANGUAGE, 0)),
      fullBox('hdlr', 0, u32(0), text(size ? 'vide' : 'soun'), u32(0, 0, 0), Uint8Array.of(0)),
      box('minf',
        size ? fullBox('vmhd', 1, u32(0, 0)) : fullBox('smhd', 0, u32(0)),
        box('dinf', fullBox('dref', 0, u32(1), fullBox('url ', 1))),
        box('stbl',
          fullBox('stsd', 0, u32(1), setup),
          fullBox('stts', 0, u32(times.length, ...times.flat())),
          ...(late ? [fullBox('ctts', 0, u32(late.length, ...late.flat()))] : []),
          ...(keys ? [fullBox('stss', 0, u32(keys.length, ...keys.map((key) => key + 1)))] : []),
          fullBox('stsc', 0, u32(1, 1, samples.length, 1)),
          fullBox('stsz', 0, u32(0, samples.length, ...samples.map((sample) => sample.length))),
          fullBox('stco', 0, u32(1, offset))))));
}

/** Takes the packets out of an .aac file (ADTS). @param {Uint8Array} file */
export function readAac(file) {
  const packets = [];
  for (let at = 0; at + 7 <= file.length;) {
    if (file[at] !== 0xff || (file[at + 1] & 0xf0) !== 0xf0) throw new Error('This is not an AAC file.');
    const length = ((file[at + 3] & 3) << 11) | (file[at + 4] << 3) | (file[at + 5] >> 5);
    packets.push(file.subarray(at + (file[at + 1] & 1 ? 7 : 9), at + length));
    at += length;
  }
  const kind = (file[2] >> 6) + 1;
  const rateIndex = (file[2] >> 2) & 15;
  const channels = ((file[2] & 1) << 2) | (file[3] >> 6);
  return { packets, channels, setup: Uint8Array.of((kind << 3) | (rateIndex >> 1), ((rateIndex & 1) << 7) | (channels << 3)) };
}

/** Samples of the sound in a packet of AAC. */
const PACKET = 1024;

/**
 * @param {object} video
 * @param {number} video.width @param {number} video.height
 * @param {number} video.rate samples of the sound per second, which is also the clock of the picture
 * @param {number} video.length of the video, in such samples; the pictures are spread evenly over it
 * @param {{ data: Uint8Array, key: boolean, index: number }[]} video.frames in the order they came from the
 *   encoder; index: which picture it is, from 0
 * @param {Uint8Array} video.setup the avcC record, which the encoder gives as `description`
 * @param {{ packets: Uint8Array[], channels: number, setup: Uint8Array }} video.sound from readAac(). Its first
 *   packet is only there for the second one to start right, and is not heard.
 * @returns {Uint8Array} the file
 */
export function writeMp4({ width, height, rate, length, frames, setup, sound }) {
  const tick = (index) => Math.round((index * length) / frames.length);
  // Some encoders give pictures in another order than they are shown. Then all are shown a bit later than decoded.
  const wait = Math.max(0, ...frames.map(({ index }, i) => tick(i) - tick(index)));
  const pictures = {
    id: 1, rate, length, skip: wait,
    size: { width, height },
    samples: frames.map(({ data }) => data),
    durations: frames.map((_, i) => tick(i + 1) - tick(i)),
    waits: frames.map(({ index }, i) => tick(index) - tick(i) + wait),
    keys: frames.flatMap(({ key }, i) => (key ? [i] : [])),
    setup: box('avc1', u32(0), u16(0, 1), u32(0, 0, 0, 0), u16(width, height), u32(0x480000, 0x480000, 0), u16(1),
      new Uint8Array(32), u16(24, 0xffff), box('avcC', setup)),
  };
  const bits = Math.round((sound.packets.reduce((sum, { length: size }) => sum + size, 0) * 8 * rate) / (sound.packets.length * PACKET));
  const sounds = {
    id: 2, rate, length, skip: PACKET,
    samples: sound.packets,
    durations: sound.packets.map(() => PACKET),
    setup: box('mp4a', u32(0), u16(0, 1), u32(0, 0), u16(sound.channels, 16, 0, 0), u32(rate * 0x10000),
      fullBox('esds', 0, descriptor(3, u16(0), Uint8Array.of(0),
        descriptor(4, Uint8Array.of(0x40, 0x15, 0, 0, 0), u32(bits, bits), descriptor(5, sound.setup)),
        descriptor(6, Uint8Array.of(2))))),
  };
  const kind = box('ftyp', text('isom'), u32(0x200), text('isomiso2avc1mp41'));
  const data = join([...pictures.samples, ...sounds.samples]);
  const lead = pictures.samples.reduce((sum, sample) => sum + sample.length, 0);
  /** The index in front of the data, so that a player can start before it has all. Its size does not depend on the offset. */
  const index = (offset) => box('moov',
    fullBox('mvhd', 0, u32(0, 0, rate, length, 0x10000), u16(0x100, 0), u32(0, 0), NO_TURN, new Uint8Array(24), u32(3)),
    trackBox({ ...pictures, offset }),
    trackBox({ ...sounds, offset: offset + lead }));
  return join([kind, index(kind.length + index(0).length + 8), box('mdat', data)]);
}
