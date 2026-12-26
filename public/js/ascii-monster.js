/**
 * Draws the low-poly Flaky Test Monster as text: turns the mesh, rasterizes it into a small
 * grid of samples, and picks for every character cell the glyph whose own shape is closest to
 * the samples in it. No DOM, so it runs in Node too: scripts/make-ascii-monster.js uses the
 * rasterizer to find the triangles nobody can see.
 */

/** Samples per character cell: glyphs are compared in REGIONS_X x REGIONS_Y regions, each the
 * mean of SUB x SUB samples. */
export const REGIONS_X = 2;
export const REGIONS_Y = 3;
const SUB = 2;
const REGIONS = REGIONS_X * REGIONS_Y;
const CELL_X = REGIONS_X * SUB;
const CELL_Y = REGIONS_Y * SUB;

/** The glyphs the picture may use: marks rather than letters, so it does not read as words. */
export const GLYPHS = ' .,\'`"^~-_:;=+*|/\\()<>oxX#%&@';

/** Distance of the camera, in model heights; far enough that the perspective stays mild. */
const CAMERA = 3.2;
/** Room the turning model needs, in model units: its arms are 1 wide. */
const FIT_WIDTH = 1.1;
const FIT_HEIGHT = 1.04;
/** Light from the upper left, in front. */
const LIGHT = [-0.42, 0.55, 0.72];
const AMBIENT = 0.34;
/** A sample this far behind its neighbour is on the far side of an edge, and goes dark. */
const EDGE_DEPTH = 0.018;
/** How many samples wide the dark line along an edge is. */
const EDGE_WIDTH = 2;
const EDGE_SHADE = 0;
/** The glyphs of the line drawing, and what counts as a line in it: a part in front of another
 * (EDGE_DEPTH), a fold sharper than this (the cosine between its sides; the low-poly mesh has
 * softer folds all over), or a part of another brightness. */
const LINE_GLYPHS = ' .,\'`"^~-_:;=+|/\\()';
const LINE_FOLD = 0.62;
const LINE_REACH = 2;
/** How strong a line's samples are: enough for a full stroke where one crosses a region. */
const LINE_LIGHT = 0.85;
/** Above 1, differences within a cell are exaggerated, so edges get edge-shaped glyphs. */
const CELL_CONTRAST = 1.6;
/** Steps per region when remembering which glyph fits which cell. */
const CACHE_STEPS = 12;

/**
 * @typedef {{ positions: Float32Array, indices: Uint16Array, tones: Float32Array }} Mesh
 *   positions: x right, y up, z towards the viewer; tones: brightness per triangle, 0 to 1
 */

const HEADER_VALUES = 2;
const POSITION_SCALE = 32767;
const TONE_SCALE = 255;

/**
 * Packs a mesh for the page: vertex and triangle count (Uint16), positions (Int16),
 * indices (Uint16), tones (Uint8), all little-endian.
 * @param {Mesh} mesh
 * @returns {Uint8Array}
 */
export function encodeMesh({ positions, indices, tones }) {
  const head = Uint16Array.of(positions.length / 3, tones.length);
  const parts = [
    head,
    Int16Array.from(positions, (v) => Math.round(v * POSITION_SCALE)),
    indices,
    Uint8Array.from(tones, (v) => Math.round(v * TONE_SCALE)),
  ];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.byteLength, 0));
  let offset = 0;
  for (const part of parts) {
    out.set(new Uint8Array(part.buffer, part.byteOffset, part.byteLength), offset);
    offset += part.byteLength;
  }
  return out;
}

/**
 * Reads what encodeMesh wrote.
 * @param {ArrayBuffer} buffer
 * @returns {Mesh}
 */
export function decodeMesh(buffer) {
  const [vertices, triangles] = new Uint16Array(buffer, 0, HEADER_VALUES);
  const positionsAt = HEADER_VALUES * 2;
  const indicesAt = positionsAt + vertices * 6;
  const tonesAt = indicesAt + triangles * 6;
  return {
    positions: Float32Array.from(new Int16Array(buffer, positionsAt, vertices * 3), (v) => v / POSITION_SCALE),
    indices: new Uint16Array(buffer, indicesAt, triangles * 3),
    tones: Float32Array.from(new Uint8Array(buffer, tonesAt, triangles), (v) => v / TONE_SCALE),
  };
}

/**
 * Rasterizes the mesh into a buffer of triangle numbers (-1: nothing there) and depths.
 * @param {Mesh} mesh
 * @param {{ yaw: number, pitch: number }} view in radians; 0, 0 looks the monster in the face
 * @param {{ width: number, height: number, scaleX: number, scaleY: number }} frame size in
 *   samples, and samples per model unit
 * @param {{ ids: Int32Array, depths: Float32Array, points: Float32Array, shades: Float32Array, normals: Float32Array }} out
 */
export function rasterize({ positions, indices, tones }, { yaw, pitch }, { width, height, scaleX, scaleY }, out) {
  const { ids, depths, points, shades, normals } = out;
  ids.fill(-1);
  depths.fill(-Infinity);
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  // points: the turned x, y, z and the sample x, y of every vertex.
  for (let i = 0, p = 0; i < positions.length; i += 3, p += 5) {
    const x = positions[i] * cy + positions[i + 2] * sy;
    const z1 = positions[i + 2] * cy - positions[i] * sy;
    const y = positions[i + 1] * cp - z1 * sp;
    const z = positions[i + 1] * sp + z1 * cp;
    const near = CAMERA / (CAMERA - z);
    points[p] = x;
    points[p + 1] = y;
    points[p + 2] = z;
    points[p + 3] = width / 2 + x * near * scaleX;
    points[p + 4] = height / 2 - y * near * scaleY;
  }
  const lightLength = Math.hypot(...LIGHT);
  for (let t = 0; t < tones.length; t++) {
    const a = indices[t * 3] * 5;
    const b = indices[t * 3 + 1] * 5;
    const c = indices[t * 3 + 2] * 5;
    const ax = points[a + 3];
    const ay = points[a + 4];
    const bx = points[b + 3];
    const by = points[b + 4];
    const cx = points[c + 3];
    const cyy = points[c + 4];
    // Sample y points down, so a triangle facing the camera has a negative area here.
    const area = (bx - ax) * (cyy - ay) - (by - ay) * (cx - ax);
    if (area >= 0) continue;

    const ux = points[b] - points[a];
    const uy = points[b + 1] - points[a + 1];
    const uz = points[b + 2] - points[a + 2];
    const vx = points[c] - points[a];
    const vy = points[c + 1] - points[a + 1];
    const vz = points[c + 2] - points[a + 2];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const length = Math.hypot(nx, ny, nz) || 1;
    normals[t * 3] = nx / length;
    normals[t * 3 + 1] = ny / length;
    normals[t * 3 + 2] = nz / length;
    const lit = (nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]) / (length * lightLength);
    shades[t] = tones[t] * (AMBIENT + (1 - AMBIENT) * Math.max(0, lit));

    // Across a triangle seen in perspective, depth itself does not change evenly from sample to
    // sample, but one over the distance from the camera does.
    const nearA = 1 / (CAMERA - points[a + 2]);
    const nearB = 1 / (CAMERA - points[b + 2]);
    const nearC = 1 / (CAMERA - points[c + 2]);
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
    const x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cyy) - 0.5));
    const y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cyy) - 0.5));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5;
        const py = y + 0.5;
        const wa = ((bx - px) * (cyy - py) - (by - py) * (cx - px)) / area;
        const wb = ((cx - px) * (ay - py) - (cyy - py) * (ax - px)) / area;
        const wc = 1 - wa - wb;
        if (wa < 0 || wb < 0 || wc < 0) continue;
        const depth = CAMERA - 1 / (wa * nearA + wb * nearB + wc * nearC);
        const at = y * width + x;
        if (depth > depths[at]) {
          depths[at] = depth;
          ids[at] = t;
        }
      }
    }
  }
}

/**
 * The buffers rasterize() fills.
 * @param {Mesh} mesh
 * @param {number} samples
 */
export function rasterBuffers(mesh, samples) {
  return {
    ids: new Int32Array(samples),
    depths: new Float32Array(samples),
    points: new Float32Array((mesh.positions.length / 3) * 5),
    shades: new Float32Array(mesh.tones.length),
    normals: new Float32Array(mesh.tones.length * 3),
  };
}

/**
 * Makes the function that draws the mesh as text at one size.
 * @param {Mesh} mesh
 * @param {{ columns: number, rows: number, cellAspect: number }} grid cellAspect is the
 *   height of a character cell over its width
 * @param {Float32Array[]} shapes how much ink each of GLYPHS has in each region of its cell,
 *   0 to 1, row by row
 * @param {boolean} [lines] draw only the edges, and leave the surfaces empty
 * @returns {(view: { yaw: number, pitch: number }) => string}
 */
export function createAsciiRenderer(mesh, { columns, rows, cellAspect }, shapes, lines = false) {
  const width = columns * CELL_X;
  const height = rows * CELL_Y;
  // Model units to character widths, then to samples, which are not square.
  const unit = Math.min(columns / FIT_WIDTH, (rows * cellAspect) / FIT_HEIGHT);
  const frame = { width, height, scaleX: unit * CELL_X, scaleY: (unit / cellAspect) * CELL_Y };
  const buffers = rasterBuffers(mesh, width * height);
  const { ids, depths, shades, normals } = buffers;
  const usable = shapes.map((shape, i) => ({ shape, i })).filter(({ i }) => !lines || LINE_GLYPHS.includes(GLYPHS[i]));
  const light = new Float32Array(width * height);
  const cell = new Float32Array(REGIONS);
  const cache = new Map();

  /** The index of the glyph closest to the cell. */
  function glyphFor(key) {
    let best = cache.get(key);
    if (best !== undefined) return best;
    let least = Infinity;
    usable.forEach(({ shape, i }) => {
      let distance = 0;
      for (let r = 0; r < REGIONS; r++) distance += (shape[r] - cell[r]) ** 2;
      if (distance < least) {
        least = distance;
        best = i;
      }
    });
    cache.set(key, best);
    return best;
  }

  /** Whether a sample lies behind one of its two opposite neighbours, more than the slope of a
   * surface seen from the side explains. Where one is off the model, there is no slope to go by. */
  function isBehind(at, before, after) {
    const here = depths[at];
    const rise = ids[before] < 0 ? 0 : depths[before] - here;
    const fall = ids[after] < 0 ? 0 : here - depths[after];
    return rise - fall > EDGE_DEPTH && (rise > EDGE_DEPTH || -fall > EDGE_DEPTH);
  }

  /** Whether a line runs between two samples, on the side of the first one. */
  function isLine(at, other) {
    const a = ids[at];
    const b = ids[other];
    if (a === b) return false;
    // Outlines belong to the part in front, so that each is drawn once.
    if (b < 0) return true;
    if (Math.abs(depths[at] - depths[other]) > EDGE_DEPTH * 2) return depths[at] > depths[other];
    if (mesh.tones[a] !== mesh.tones[b]) return mesh.tones[a] > mesh.tones[b];
    const fold = normals[a * 3] * normals[b * 3] + normals[a * 3 + 1] * normals[b * 3 + 1] + normals[a * 3 + 2] * normals[b * 3 + 2];
    return fold < LINE_FOLD && other > at;
  }

  /** The light of the line drawing: only the edges have any. */
  function traceLines() {
    for (let y = 0, at = 0; y < height; y++) {
      for (let x = 0; x < width; x++, at++) {
        light[at] = ids[at] >= 0 && ((x >= LINE_REACH && isLine(at, at - LINE_REACH))
          || (x < width - LINE_REACH && isLine(at, at + LINE_REACH))
          || (y >= LINE_REACH && isLine(at, at - LINE_REACH * width))
          || (y < height - LINE_REACH && isLine(at, at + LINE_REACH * width))) ? LINE_LIGHT : 0;
      }
    }
  }

  /** The light of the filled drawing: every surface has its shade, and edges go dark. */
  function shadeSurfaces() {
    for (let y = 0, at = 0; y < height; y++) {
      for (let x = 0; x < width; x++, at++) {
        if (ids[at] < 0) {
          light[at] = 0;
          continue;
        }
        const edge = isBehind(at, x >= EDGE_WIDTH ? at - EDGE_WIDTH : at, x < width - EDGE_WIDTH ? at + EDGE_WIDTH : at)
          || isBehind(at, y >= EDGE_WIDTH ? at - EDGE_WIDTH * width : at, y < height - EDGE_WIDTH ? at + EDGE_WIDTH * width : at);
        light[at] = shades[ids[at]] * (edge ? EDGE_SHADE : 1);
      }
    }
  }

  return function draw(view) {
    rasterize(mesh, view, frame, buffers);
    if (lines) traceLines();
    else shadeSurfaces();
    const text = [];
    for (let row = 0; row < rows; row++) {
      let line = '';
      for (let column = 0; column < columns; column++) {
        let most = 0;
        for (let r = 0; r < REGIONS; r++) {
          const left = column * CELL_X + (r % REGIONS_X) * SUB;
          const top = row * CELL_Y + Math.floor(r / REGIONS_X) * SUB;
          let sum = 0;
          for (let y = 0; y < SUB; y++) {
            for (let x = 0; x < SUB; x++) sum += light[(top + y) * width + left + x];
          }
          cell[r] = sum / (SUB * SUB);
          most = Math.max(most, cell[r]);
        }
        if (most === 0) {
          line += ' ';
          continue;
        }
        let key = 0;
        for (let r = 0; r < REGIONS; r++) {
          const step = Math.round((cell[r] / most) ** CELL_CONTRAST * most * CACHE_STEPS);
          cell[r] = step / CACHE_STEPS;
          key = key * (CACHE_STEPS + 1) + step;
        }
        line += GLYPHS[glyphFor(key)];
      }
      text.push(line);
    }
    return text.join('\n');
  };
}
