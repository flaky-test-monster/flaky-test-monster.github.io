/**
 * Repacks an MP3 with a variable bitrate into one with a constant bitrate, without encoding it again:
 *
 *   node scripts/make-seekable-mp3.js in.mp3 out.mp3
 *
 * Browsers find a time in an MP3 with a variable bitrate only roughly, by a table of 100 places. They play
 * up to a second off and report the exact time all the same, so what goes with the beat is off after every
 * jump. When all frames have the same size, the place follows from the time. The sound data stays as it
 * is, bit for bit; only the room between it grows. The note of how much silence the encoder has put before and
 * after the song is kept too, as players leave that out. For MPEG-1 Layer III, as nearly all songs are.
 */

import { readFile, writeFile } from 'node:fs/promises';

/** kbit/s by the index in the frame header, and the sample rates. */
const BITRATES = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const SAMPLE_RATES = [44100, 48000, 32000];
/** A frame can begin its data up to this many bytes before itself, in the room others left. */
const MOST_BACK = 511;
const HEADER = 4;
/** What encoders add to the table: their name, the silence, checksums (bytes). */
const EXTRA = 36;
/** In a frame, for each channel. */
const SAMPLES = 1152;

/** Reads the frames: header, side information, and the sound data that belongs to each. */
function readFrames(mp3) {
  let at = mp3.toString('latin1', 0, 3) === 'ID3'
    ? 10 + ((mp3[6] << 21) | (mp3[7] << 14) | (mp3[8] << 7) | mp3[9])
      + (mp3[3] >= 4 && mp3[5] & 0x10 ? 10 : 0) : 0; // ID3v2.4 can have a footer, which its size leaves out
  const tags = mp3.subarray(0, at);
  const frames = [];
  let table = null;
  const pool = []; // the data of all frames so far, in one piece
  while (at + HEADER <= mp3.length && mp3.toString('latin1', at, at + 3) !== 'TAG') {
    // Sync, MPEG-1, Layer III; the last bit says that there is no checksum.
    if (mp3[at] !== 0xff || (mp3[at + 1] & 0xfe) !== 0xfa) throw new Error(`No MPEG-1 Layer III frame at byte ${at}.`);
    if (!(mp3[at + 1] & 1)) throw new Error('Frames with a checksum are not supported.');
    const bitrate = BITRATES[mp3[at + 2] >> 4];
    const rate = SAMPLE_RATES[(mp3[at + 2] >> 2) & 3];
    if (!bitrate || !rate) throw new Error(`Unknown bitrate or sample rate at byte ${at}.`);
    const long = Math.floor((144000 * bitrate) / rate) + ((mp3[at + 2] >> 1) & 1);
    if (at + long > mp3.length) break; // cut off
    const mono = mp3[at + 3] >> 6 === 3;
    const side = Buffer.from(mp3.subarray(at + HEADER, at + HEADER + (mono ? 17 : 32)));
    const body = mp3.subarray(at + HEADER + side.length, at + long);
    // The first frame may be the table itself, and holds no sound.
    const isTable = !frames.length && ['Xing', 'Info'].includes(body.toString('latin1', 0, 4));
    if (isTable) {
      table = readTable(body);
    } else {
      const from = pool.length - ((side[0] << 1) | (side[1] >> 7));
      for (const byte of body) pool.push(byte);
      const bytes = Math.ceil(soundBits(side, mono) / 8);
      if (from < 0 || from + bytes > pool.length) throw new Error(`The data of frame ${frames.length} is missing.`);
      frames.push({ header: Buffer.from(mp3.subarray(at, at + HEADER)), side, data: Buffer.from(pool.slice(from, from + bytes)), rate });
    }
    at += long;
  }
  return { tags, frames, table };
}

/** The parts of the table that still hold: the quality, if it is there, and what the encoder has added. */
function readTable(body) {
  const flags = body.readUInt32BE(4);
  let at = 8 + (flags & 1 ? 4 : 0) + (flags & 2 ? 4 : 0) + (flags & 4 ? 100 : 0);
  const quality = flags & 8 ? body.subarray(at, at += 4) : null;
  return { quality, extra: Buffer.from(body.subarray(at, at + EXTRA)) };
}

/** The checksum in the table (CRC-16, as LAME has it). */
function checksum(bytes) {
  let sum = 0;
  for (const byte of bytes) {
    sum ^= byte;
    for (let i = 0; i < 8; i++) sum = sum & 1 ? (sum >> 1) ^ 0xa001 : sum >> 1;
  }
  return sum;
}

/** The first frame, without sound: it says "Info", for a constant bitrate, and has no table of places. */
function infoFrame({ quality, extra }, { header, side, rate }, index, count, sound) {
  const frame = Buffer.alloc(Math.floor((144000 * BITRATES[index]) / rate));
  header.copy(frame);
  frame[2] = (index << 4) | (frame[2] & 0x0d);
  let at = HEADER + side.length;
  at += frame.write('Info', at, 'latin1');
  at = frame.writeUInt32BE(3 | (quality ? 8 : 0), at);
  at = frame.writeUInt32BE(count, at);
  // Chrome finds a time as its part of the length without the silence, in this many bytes. So those of the
  // silence are left out here, or jumps would be 50 ms off at the end of a song.
  const silence = extra.length < EXTRA ? 0 : ((extra[21] << 4) | (extra[22] >> 4)) + (((extra[22] & 15) << 8) | extra[23]);
  at = frame.writeUInt32BE(frame.length + sound.length - Math.round((silence / SAMPLES) * frame.length), at);
  if (quality) at += quality.copy(frame, at);
  if (extra.length < EXTRA || !extra.some(Boolean)) return frame;
  extra[9] = (extra[9] & 0xf0) | 1; // constant bitrate
  extra[20] = Math.min(255, BITRATES[index]);
  extra.writeUInt32BE(frame.length + sound.length, 28);
  extra.writeUInt16BE(checksum(sound), 32);
  extra.copy(frame, at);
  frame.writeUInt16BE(checksum(frame.subarray(0, at + EXTRA - 2)), at + EXTRA - 2);
  return frame;
}

/** How many bits of sound data a frame has: the sum over its two granules and its channels. */
function soundBits(side, mono) {
  const read = (from, count) => {
    let value = 0;
    for (let i = from; i < from + count; i++) value = value * 2 + ((side[i >> 3] >> (7 - (i & 7))) & 1);
    return value;
  };
  const parts = mono ? 2 : 4;
  const start = mono ? 18 : 20; // after the pointer, the private bits and scfsi
  let bits = 0;
  for (let i = 0; i < parts; i++) bits += read(start + i * 59, 12);
  return bits;
}

/** Lays the frames out at a constant bitrate, or returns null if they do not fit. */
function pack(frames, index) {
  const long = (144000 * BITRATES[index]) / frames[0].rate;
  // At 44.1 kHz the frames would differ by a byte, which is nothing: 1/40 ms.
  const size = (i) => Math.floor((i + 1) * long) - Math.floor(i * long);
  const room = (i) => size(i) - HEADER - frames[i].side.length;
  const pool = Buffer.alloc(frames.reduce((sum, _, i) => sum + room(i), 0));
  let begins = 0; // of this frame's own room, in the pool
  let free = 0;
  const heads = frames.map(({ header, side, data }, i) => {
    const from = Math.max(free, begins - MOST_BACK);
    if (from + data.length > begins + room(i)) return null;
    data.copy(pool, from);
    const back = begins - from;
    const head = Buffer.concat([header, side]);
    head[2] = (index << 4) | (head[2] & 0x0d) | (size(i) > Math.floor(long) ? 2 : 0);
    head[4] = back >> 1;
    head[5] = ((back & 1) << 7) | (head[5] & 0x7f);
    free = from + data.length;
    begins += room(i);
    return head;
  });
  if (heads.includes(null)) return null;
  let at = 0;
  return Buffer.concat(heads.flatMap((head, i) => [head, pool.subarray(at, at += room(i))]));
}

const [input, output] = process.argv.slice(2);
if (!input || !output) {
  console.error('Usage: node scripts/make-seekable-mp3.js in.mp3 out.mp3');
  process.exit(1);
}
const { tags, frames, table } = readFrames(await readFile(input));
if (!frames.length) throw new Error(`${input} has no sound.`);
// The smallest bitrate that all of it fits into.
let sound = null;
let index = 0;
while (!sound && ++index < BITRATES.length) sound = pack(frames, index);
if (!sound) throw new Error('It does not fit into any constant bitrate.');
const info = table ? infoFrame(table, frames[0], index, frames.length, sound) : Buffer.alloc(0);
await writeFile(output, Buffer.concat([tags, info, sound]));
console.log(`${output}: ${frames.length} frames at ${BITRATES[index]} kbit/s`);
