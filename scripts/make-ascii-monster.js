// Turns the monster's STL (Z-up, looking towards +X, about 1 unit tall) into the small mesh the
// terminal page (start.html) draws as text, public/media/monster/flaky.mesh:
//   node scripts/make-ascii-monster.js flaky.stl
// The STL itself (500,000 triangles, 25 MB) is not in the repository. Vertices are merged on a
// grid, each group at the point that best fits the planes around it, so flat sides and edges
// stay sharp; then triangles that cannot be seen from outside are dropped. An STL has no
// colours: the parts get their brightness by where they are on this one model.

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { encodeMesh, rasterBuffers, rasterize } from '../public/js/ascii-monster.js';

const OUT = path.join(import.meta.dirname, '..', 'public', 'media', 'monster', 'flaky.mesh');
const STL_HEADER_BYTES = 84;
const STL_TRIANGLE_BYTES = 50;
/** Grid cells per model unit. */
const GRID = 48;
/** Pull of a merged vertex towards the middle of its group, against its planes. */
const CENTER_PULL = 0.02;
/** The model turns around this depth, the middle of the body, rather than the middle of the hair. */
const AXIS_DEPTH = 0.04;
/** Views (around, and up and down) and their size in samples for finding hidden triangles. */
const YAWS = 24;
const PITCHES = [-1.2, -0.8, -0.4, 0, 0.4, 0.8, 1.2];
const VIEW_SIZE = 700;

const TONE = { eye: 1, pupil: 0, tooth: 1, mouth: 0.08, hair: 0.3, body: 0.6 };
const EYE = { x: 0.078, y: 0.227, radius: 0.08, back: 0.147 };
const PUPIL = { radius: 0.024, sides: 12, lift: 0.004 };

/** The brightness of the part at a point: x right, y up, z to the front. */
function toneAt(x, y, z) {
  const side = Math.abs(x);
  if (z > EYE.back && Math.hypot(side - EYE.x, y - EYE.y) < EYE.radius) return TONE.eye;
  if (side < 0.182 && y > -0.136 && y < 0.079 && z > -0.065) {
    if (z < 0.1) return TONE.mouth;
    if (side < 0.155 && z < 0.184) return TONE.tooth;
  }
  const hair = y > 0.301 || (y > 0.02 && z < -0.08) || (y > 0.15 && (side > 0.203 || z < 0))
    || (y > 0.06 && side > 0.247);
  return hair ? TONE.hair : TONE.body;
}

/** Solves the symmetric 3x3 system [a b c; b d e; c e f] p = [g h i]. */
function solve([a, b, c, d, e, f, g, h, i]) {
  const m0 = d * f - e * e;
  const m1 = c * e - b * f;
  const m2 = b * e - c * d;
  const det = a * m0 + b * m1 + c * m2;
  return [
    (m0 * g + m1 * h + m2 * i) / det,
    (m1 * g + (a * f - c * c) * h + (b * c - a * e) * i) / det,
    (m2 * g + (b * c - a * e) * h + (a * d - b * b) * i) / det,
  ];
}

/** Reads the STL's triangles as nine numbers each, turned to x right, y up, z to the front. */
function readStl(stl) {
  const view = new DataView(stl.buffer, stl.byteOffset, stl.byteLength);
  const count = view.getUint32(STL_HEADER_BYTES - 4, true);
  if (stl.byteLength !== STL_HEADER_BYTES + count * STL_TRIANGLE_BYTES) throw new Error('Not a binary STL');
  const corners = new Float64Array(count * 9);
  for (let t = 0; t < count; t++) {
    for (let v = 0; v < 3; v++) {
      const at = STL_HEADER_BYTES + t * STL_TRIANGLE_BYTES + 12 + v * 12;
      corners[t * 9 + v * 3] = view.getFloat32(at + 4, true);
      corners[t * 9 + v * 3 + 1] = view.getFloat32(at + 8, true);
      corners[t * 9 + v * 3 + 2] = view.getFloat32(at, true);
    }
  }
  return corners;
}

/** Merges the corners that share a grid cell. */
function simplify(corners) {
  const groups = new Map();
  const triangles = new Map();
  for (let t = 0; t < corners.length; t += 9) {
    const p = corners.subarray(t, t + 9);
    const u = [p[3] - p[0], p[4] - p[1], p[5] - p[2]];
    const v = [p[6] - p[0], p[7] - p[1], p[8] - p[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const area = Math.hypot(...n);
    if (area === 0) continue;
    const [nx, ny, nz] = n.map((value) => value / area);
    const d = nx * p[0] + ny * p[1] + nz * p[2];
    const quadric = [nx * nx, nx * ny, nx * nz, ny * ny, ny * nz, nz * nz, nx * d, ny * d, nz * d];
    const ids = [0, 3, 6].map((c) => {
      const cell = [0, 1, 2].map((axis) => Math.floor((p[c + axis] + 1) * GRID));
      const key = cell.join();
      let group = groups.get(key);
      if (!group) groups.set(key, group = { id: groups.size, cell, sum: new Float64Array(9), middle: [0, 0, 0], weight: 0 });
      quadric.forEach((value, i) => { group.sum[i] += value * area; });
      for (let axis = 0; axis < 3; axis++) group.middle[axis] += p[c + axis] * area;
      group.weight += area;
      return group.id;
    });
    if (new Set(ids).size < 3) continue;
    // The same triangle can come from several; turned to start with its lowest vertex.
    const first = ids.indexOf(Math.min(...ids));
    const turned = [ids[first], ids[(first + 1) % 3], ids[(first + 2) % 3]];
    triangles.set(turned.join(), turned);
  }
  const vertices = [...groups.values()].map(({ cell, sum, middle, weight }) => {
    const center = middle.map((value) => value / weight);
    const pull = weight * CENTER_PULL;
    const system = [...sum];
    for (const i of [0, 3, 5]) system[i] += pull;
    for (let axis = 0; axis < 3; axis++) system[6 + axis] += pull * center[axis];
    // Kept to its cell, so that a nearly flat group cannot fling its vertex far away.
    return solve(system).map((value, axis) => Math.min((cell[axis] + 1) / GRID - 1, Math.max(cell[axis] / GRID - 1, value)));
  });
  return { vertices, triangles: [...triangles.values()] };
}

/** Adds the pupils, which the STL does not have, as discs just in front of the eyes. */
function addPupils(vertices, triangles, tones) {
  for (const x of [-EYE.x, EYE.x]) {
    const near = vertices.filter((v) => Math.hypot(v[0] - x, v[1] - EYE.y) < PUPIL.radius);
    const z = Math.max(...near.map((v) => v[2])) + PUPIL.lift;
    const center = vertices.push([x, EYE.y, z]) - 1;
    for (let i = 0; i < PUPIL.sides; i++) {
      const angle = (i / PUPIL.sides) * 2 * Math.PI;
      vertices.push([x + Math.cos(angle) * PUPIL.radius, EYE.y + Math.sin(angle) * PUPIL.radius, z]);
      triangles.push([center, center + 1 + i, center + 1 + ((i + 1) % PUPIL.sides)]);
      tones.push(TONE.pupil);
    }
  }
}

/** Packs the triangles and only the vertices they use. */
function toMesh(vertices, triangles, tones) {
  const ids = new Map();
  const positions = [];
  const indices = triangles.flat().map((old) => {
    if (!ids.has(old)) {
      ids.set(old, ids.size);
      const [x, y, z] = vertices[old];
      positions.push(x, y, z - AXIS_DEPTH);
    }
    return ids.get(old);
  });
  if (ids.size > 0xffff) throw new Error('Too many vertices for 16-bit indices; lower GRID');
  return { positions: Float32Array.from(positions), indices: Uint16Array.from(indices), tones: Float32Array.from(tones) };
}

/** The triangles that show in at least one of the views. */
function visibleTriangles(mesh) {
  const seen = new Set();
  const buffers = rasterBuffers(mesh, VIEW_SIZE * VIEW_SIZE);
  const frame = { width: VIEW_SIZE, height: VIEW_SIZE, scaleX: VIEW_SIZE * 0.85, scaleY: VIEW_SIZE * 0.85 };
  for (const pitch of PITCHES) {
    for (let i = 0; i < YAWS; i++) {
      rasterize(mesh, { yaw: (i / YAWS) * 2 * Math.PI, pitch }, frame, buffers);
      for (const id of buffers.ids) if (id >= 0) seen.add(id);
    }
  }
  return seen;
}

const [file] = process.argv.slice(2);
if (!file) {
  console.error('Usage: node scripts/make-ascii-monster.js <monster.stl>');
  process.exit(1);
}
const { vertices, triangles } = simplify(readStl(await readFile(file)));
const tones = triangles.map((ids) => toneAt(...[0, 1, 2].map((axis) => ids.reduce((sum, id) => sum + vertices[id][axis], 0) / 3)));
addPupils(vertices, triangles, tones);
const seen = visibleTriangles(toMesh(vertices, triangles, tones));
const mesh = toMesh(vertices, triangles.filter((_, i) => seen.has(i)), tones.filter((_, i) => seen.has(i)));
const packed = encodeMesh(mesh);
await writeFile(OUT, packed);
console.log(`${path.relative(process.cwd(), OUT)}: ${mesh.tones.length} of ${triangles.length} triangles, ${packed.length} bytes`);
