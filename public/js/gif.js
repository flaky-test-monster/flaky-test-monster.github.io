/**
 * Writes animated GIFs that repeat forever, for pictures with few colors on black such as the
 * ASCII garden (migration-v1.js). All frames share one palette, and each stores only what is different
 * from the one before. No DOM; runs in the browser and in Node.
 */

/** Colors are told apart by this many bits of red, green and blue each. */
const BITS = 5;
const BINS = 1 << (BITS * 3);
const COLORS = 256;
/** The palette: black comes first, and the last place means "as in the frame before". */
const BLACK = 0;
const UNCHANGED = COLORS - 1;
/** LZW codes: they start with 9 bits and may have up to 12. */
const CLEAR = COLORS;
const END = COLORS + 1;
const MOST_CODES = 4096;

const binOf = (r, g, b) => ((r >> (8 - BITS)) << (BITS * 2)) | ((g >> (8 - BITS)) << BITS) | (b >> (8 - BITS));

/** Finds the palette: show some frames to count(), then ask for palette(). */
export function createColorCount() {
  const many = new Float64Array(BINS);
  const sums = new Float64Array(BINS * 3);
  return {
    /** @param {Uint8ClampedArray} pixels red, green, blue, alpha */
    count(pixels) {
      for (let i = 0; i < pixels.length; i += 4) {
        const bin = binOf(pixels[i], pixels[i + 1], pixels[i + 2]);
        if (bin === 0) continue; // black has its own place
        many[bin]++;
        for (let k = 0; k < 3; k++) sums[bin * 3 + k] += pixels[i + k];
      }
    },

    /** Median cut: the box with the most to gain is split until there are enough of them.
     *  @returns {number[][]} colors as [r, g, b], black first */
    palette() {
      const spots = [];
      for (let bin = 0; bin < BINS; bin++) {
        if (many[bin]) spots.push({ many: many[bin], rgb: [0, 1, 2].map((k) => sums[bin * 3 + k] / many[bin]) });
      }
      const boxOf = (inside) => {
        const all = inside.reduce((sum, spot) => sum + spot.many, 0);
        const middle = [0, 1, 2].map((k) => inside.reduce((sum, { rgb, many: n }) => sum + rgb[k] * n, 0) / all);
        const spread = [0, 1, 2].map((k) => inside.reduce((sum, { rgb, many: n }) => sum + (rgb[k] - middle[k]) ** 2 * n, 0));
        const widest = spread.indexOf(Math.max(...spread));
        return { inside, all, middle, widest, gain: inside.length > 1 ? spread[widest] : 0 };
      };
      const boxes = spots.length ? [boxOf(spots)] : [];
      while (boxes.length && boxes.length < COLORS - 2) {
        const at = boxes.reduce((best, box, i) => (box.gain > boxes[best].gain ? i : best), 0);
        const { inside, all, widest, gain } = boxes[at];
        if (!gain) break;
        inside.sort((a, b) => a.rgb[widest] - b.rgb[widest]);
        let cut = 0;
        for (let seen = 0; cut < inside.length - 1 && (cut === 0 || seen + inside[cut].many <= all / 2); cut++) seen += inside[cut].many;
        boxes.splice(at, 1, boxOf(inside.slice(0, cut)), boxOf(inside.slice(cut)));
      }
      return [[0, 0, 0], ...boxes.map(({ middle }) => middle.map(Math.round))];
    },
  };
}

/** A growing list of bytes. */
function createBytes() {
  let bytes = new Uint8Array(1 << 16);
  let length = 0;
  return {
    push(...values) { for (const value of values) this.add(value); },
    add(value) {
      if (length === bytes.length) {
        const larger = new Uint8Array(length * 2);
        larger.set(bytes);
        bytes = larger;
      }
      bytes[length++] = value;
    },
    short(value) { this.push(value & 255, value >> 8); },
    text(words) { for (const letter of words) this.add(letter.charCodeAt(0)); },
    done: () => bytes.subarray(0, length),
  };
}

/** Compresses palette numbers with LZW, in blocks of up to 255 bytes. next is the table of codes, to use again. */
function compress(out, numbers, next) {
  const block = new Uint8Array(255);
  let filled = 0;
  let bits = 0;
  let held = 0;
  const flush = () => {
    if (!filled) return;
    out.add(filled);
    for (let i = 0; i < filled; i++) out.add(block[i]);
    filled = 0;
  };
  const byte = (value) => {
    block[filled++] = value;
    if (filled === block.length) flush();
  };
  let wide = 9;
  let free = END + 1;
  const write = (code) => {
    bits |= code << held;
    for (held += wide; held >= 8; held -= 8) {
      byte(bits & 255);
      bits >>>= 8;
    }
  };
  out.add(8);
  next.fill(0);
  write(CLEAR);
  let code = numbers[0];
  for (let i = 1; i < numbers.length; i++) {
    const number = numbers[i];
    const known = next[code * COLORS + number];
    if (known) {
      code = known;
      continue;
    }
    write(code);
    if (free < MOST_CODES) {
      next[code * COLORS + number] = free;
      // The reader is one code behind, so the width grows one later than the table.
      if (free === 1 << wide) wide++;
      free++;
    } else {
      write(CLEAR);
      next.fill(0);
      wide = 9;
      free = END + 1;
    }
    code = number;
  }
  write(code);
  // The reader adds an entry for that code too, which can make the last one wider.
  if (free === 1 << wide && wide < 12) wide++;
  write(END);
  if (held) byte(bits & 255);
  flush();
  out.add(0);
}

/**
 * @param {{ width: number, height: number, palette: number[][], delay: number }} options palette is
 *   that of createColorCount(); delay is how long each frame stays, in hundredths of a second
 */
export function createGif({ width, height, palette, delay }) {
  const out = createBytes();
  const nearest = new Int16Array(BINS).fill(-1); // the place in the palette, once it was looked up
  nearest[0] = BLACK;
  const next = new Uint16Array(MOST_CODES * COLORS);
  let before = null;
  out.text('GIF89a');
  out.short(width);
  out.short(height);
  out.push(0xf7, BLACK, 0); // 256 colors for all frames
  for (let i = 0; i < COLORS; i++) out.push(...(palette[i] ?? [0, 0, 0]));
  out.push(0x21, 0xff, 11);
  out.text('NETSCAPE2.0');
  out.push(3, 1, 0, 0, 0); // again and again

  const lookUp = (r, g, b) => {
    const bin = binOf(r, g, b);
    if (nearest[bin] < 0) {
      let least = Infinity;
      palette.forEach((color, i) => {
        const away = (color[0] - r) ** 2 + (color[1] - g) ** 2 + (color[2] - b) ** 2;
        if (away < least) [least, nearest[bin]] = [away, i];
      });
    }
    return nearest[bin];
  };

  return {
    /** @param {Uint8ClampedArray} pixels the next frame: red, green, blue, alpha */
    add(pixels) {
      const now = new Uint8Array(width * height);
      let [left, right, top, bottom] = [width, -1, height, -1]; // around what has changed
      for (let y = 0, at = 0; y < height; y++) {
        for (let x = 0; x < width; x++, at++) {
          now[at] = lookUp(pixels[at * 4], pixels[at * 4 + 1], pixels[at * 4 + 2]);
          if (before && now[at] === before[at]) continue;
          if (x < left) left = x;
          if (x > right) right = x;
          if (y < top) top = y;
          bottom = y;
        }
      }
      if (right < 0) [left, right, top, bottom] = [0, 0, 0, 0]; // nothing: one pixel keeps the time
      const [wide, high] = [right - left + 1, bottom - top + 1];
      const numbers = new Uint8Array(wide * high);
      for (let y = 0, i = 0; y < high; y++) {
        for (let at = (top + y) * width + left, end = at + wide; at < end; at++, i++) {
          numbers[i] = before && now[at] === before[at] ? UNCHANGED : now[at];
        }
      }
      out.push(0x21, 0xf9, 4, (1 << 2) | (before ? 1 : 0)); // each frame stays below the next one
      out.short(delay);
      out.push(UNCHANGED, 0, 0x2c);
      for (const value of [left, top, wide, high]) out.short(value);
      out.add(0);
      compress(out, numbers, next);
      before = now;
    },
    /** @returns {Uint8Array} the file */
    finish() {
      out.add(0x3b);
      return out.done();
    },
  };
}
