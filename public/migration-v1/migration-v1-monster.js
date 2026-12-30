/**
 * The Flaky Test Monster in the ASCII garden, twice: the small one that walks along at the end,
 * with legs and arms that swing, and the giant starship to fill with color, the monster with a hull, wings
 * and engines. Both are made of the low-poly mesh of the start page (ascii-monster.js). They give
 * light and color for the samples of the garden's screen, which picks the characters itself.
 */

import { decodeMesh, rasterBuffers, rasterize } from '../js/ascii-monster.js';

const MESH_URL = new URL('../media/monster/flaky.mesh', import.meta.url);
/** Size of the picture in the mesh's own units; the monster is about 1 wide and 0.93 high. */
const WIDE = 1.3;
const HIGH = 1.12;
/** Where its feet are, from the middle of the picture down. */
const FEET = 0.464;
/** The picture as a part of the monster's height, and where the feet are in it, from the top. */
export const MONSTER_WIDE = WIDE;
export const MONSTER_HIGH = HIGH;
export const MONSTER_FEET = 0.5 + FEET / HIGH;
/** From the side, as it walks to the right like the deer, with just enough of its face to know it. */
const YAW = 1.2;
const PITCH = 0.06;
/** Every sample is the mean of this many across and down. */
const FINE = 2;
/** The mesh has a brightness for each part, which tells them apart: from this one up, a color. */
const PARTS = [
  [0.9, [1, 1, 1]], // eyes and teeth
  [0.5, [0.24, 1, 0.24]], // the body, in the monster's green
  [0.2, [0.42, 0.42, 0.48]], // black hair, light enough to be seen at night
  [0.05, [0.5, 0.05, 0.09]], // the mouth
  [0, [0, 0, 0]], // pupils
];
/** The hips, below which the legs swing, and the shoulders, outside of which the arms do. */
const HIP = -0.29;
const SHOULDER = { out: 0.25, up: 0.02 };
/** How far legs and arms swing and the body rolls and turns (radians), and how high a foot goes. */
const LEG_SWING = 0.42;
const ARM_SWING = 0.5;
const ROLL = 0.06;
const TURN = 0.1;
const LIFT = 0.07;
/** It is reduced to outlines, like the deer: a line where a part ends in front of another one or
 *  of nothing, this many fine samples wide, and only a little light inside. Eyes and teeth are full. */
const EDGE_DEPTH = 0.05;
const EDGE = 2;
const INSIDE = 0.22;

const TAU = Math.PI * 2;
const clamp = (x) => Math.min(1, Math.max(0, x));

/** The starship's picture in the units of the mesh. The monster's legs are cut off at the hips. */
const SHIP_WIDE = 2.5;
const SHIP_HIGH = 1.16;
/** The width of the starship's picture as a part of its height. */
export const SHIP_SHAPE = SHIP_WIDE / SHIP_HIGH;
/** Its own parts, once they are filled with color: the hull, the engine under it, the wings, the fins
 *  on them and the guns; and the mouths of the engines and guns, which shine by themselves. */
const HULL = [0.25, 0.55, 1];
const ENGINE = [0.62, 0.35, 1];
const WING = [1, 0.32, 0.68];
const FIN = [1, 0.8, 0.15];
const GUN = [0.2, 0.9, 0.95];
const FIRE = [1, 0.42, 0.12];
const PART_TONE = 0.6;
/** It is large enough for shades: deep shadows, and dark edges between its parts. */
const SHADOW = 0.36;
const DARKEST = 0.1;
const STEEP = 1.3;
/** The color rises through it like water: how high the edge is in which it comes, as a part of it all. */
const SOFT = 0.12;

/** A solid between two rings of points, closed at both ends. @returns {number[][][]} triangles */
function solid(near, far) {
  const n = near.length;
  const middle = [...near, ...far].reduce((sum, point) => sum.map((v, k) => v + point[k] / (2 * n)), [0, 0, 0]);
  const triangles = [];
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    triangles.push([near[i], near[j], far[j]], [near[i], far[j], far[i]]);
    if (i > 1) triangles.push([near[0], near[i - 1], near[i]], [far[0], far[i - 1], far[i]]);
  }
  // Every triangle has to be seen from outside.
  return triangles.map(([a, b, c]) => {
    const [u, v] = [b, c].map((point) => point.map((value, k) => value - a[k]));
    const normal = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const out = normal.reduce((sum, value, k) => sum + value * ((a[k] + b[k] + c[k]) / 3 - middle[k]), 0);
    return out < 0 ? [a, c, b] : [a, b, c];
  });
}

/** What the monster needs to fly, as [triangles, color, whether it shines]. */
function shipParts() {
  const ring = (count, point) => Array.from({ length: count }, (_, i) => point((i / count) * TAU));
  const level = (radius, y) => ring(14, (a) => [Math.cos(a) * radius, y, Math.sin(a) * radius * 0.7]);
  const parts = [
    // The hull it sits in, like a bowl with a rim, and the engine under it.
    [solid(level(0.44, -0.27), level(0.48, -0.32)), HULL, false],
    [solid(level(0.48, -0.32), level(0.2, -0.46)), ENGINE, false],
    [solid(level(0.16, -0.46), level(0.12, -0.5)), FIRE, true],
  ];
  for (const side of [-1, 1]) {
    // Larger pupils, or they would be lost between the characters, and brows that mean it.
    const pupil = (z) => ring(10, (a) => [side * 0.066 + Math.cos(a) * 0.04, 0.212 + Math.sin(a) * 0.045, z]);
    parts.push([solid(pupil(0.24), pupil(0.2)), [0, 0, 0], true]);
    const brow = (z) => [[0.005, 0.225], [0.17, 0.3], [0.17, 0.35], [0.005, 0.29]].map(([x, y]) => [side * x, y, z]);
    parts.push([solid(brow(0.27), brow(0.16)), PARTS[1][1], false]);
    // A wing from the back out and down, thinner toward its end, and a fin on it.
    const wing = (x, high, low, front, back) => [[side * x, high, front], [side * x, low, front], [side * x, low, back], [side * x, high, back]];
    parts.push([solid(wing(0.2, 0.1, -0.14, 0, -0.2), wing(1.04, -0.12, -0.2, 0.02, -0.14)), WING, false]);
    parts.push([solid(wing(0.98, 0.2, -0.36, -0.04, -0.14), wing(1.05, 0.26, -0.42, -0.06, -0.12)), FIN, false]);
    // A gun at the end of the wing and one halfway.
    for (const [x, y, radius] of [[1.02, -0.16, 0.1], [0.62, -0.1, 0.07]]) {
      const round = (r, z) => ring(8, (a) => [side * x + Math.cos(a) * r, y + Math.sin(a) * r, z]);
      parts.push([solid(round(radius, 0.2), round(radius * 0.8, -0.2)), GUN, false]);
      parts.push([solid(round(radius * 0.55, 0.22), round(radius * 0.55, 0.19)), FIRE, true]);
    }
  }
  return parts;
}

/**
 * Makes what turns a mesh into samples: red, green, blue (as strong as they are covered) and how
 * much of the sample is covered, all from 0 to 1.
 * @param {object} mesh see decodeMesh()
 * @param {[number, number]} size of the picture in the units of the mesh
 * @param {number} side 1 for an edge on what is in front where two parts meet, -1 on what is behind
 */
function painter(mesh, [wide, high], side) {
  let buffers = null;
  let picture = null;
  // The colors of the triangles that are seen, inside and on an edge: once for each, not for every sample.
  const inside = new Float32Array(mesh.tones.length * 3);
  const edge = new Float32Array(mesh.tones.length * 3);
  const known = new Uint8Array(mesh.tones.length);
  /** light puts the colors of a triangle into inside and edge, from at on, given how lit it is. */
  return (view, across, down, light) => {
    const [width, height] = [across * FINE, down * FINE];
    if (picture?.length !== across * down * 4 || buffers.width !== width) {
      buffers = { ...rasterBuffers(mesh, width * height), width };
      picture = new Float32Array(across * down * 4);
    }
    rasterize(mesh, view, { width, height, scaleX: width / wide, scaleY: height / high }, buffers);
    picture.fill(0);
    const { ids, shades } = buffers;
    known.fill(0);
    const share = 1 / FINE ** 2;
    for (let y = 0, at = 0; y < height; y++) {
      const row = Math.floor(y / FINE) * across;
      for (let x = 0; x < width; x++, at++) {
        const id = ids[at];
        if (id < 0) continue;
        if (!known[id]) {
          light(inside, edge, id * 3, id, shades[id]);
          known[id] = 1;
        }
        const colors = isEdge(buffers, at, side) ? edge : inside;
        const out = (row + Math.floor(x / FINE)) * 4;
        for (let k = 0; k < 3; k++) picture[out + k] += colors[id * 3 + k] * share;
        picture[out + 3] += share;
      }
    }
    return picture;
  };
}

/** Whether the part at a sample ends near it, in front of another one (side 1) or behind it (-1).
 *  In front of nothing it ends as well. */
function isEdge({ ids, depths, width }, at, side) {
  const ends = (other) => (ids[other] >= 0 ? (depths[at] - depths[other]) * side > EDGE_DEPTH : side > 0);
  return ends(at - EDGE) || ends(at + EDGE) || ends(at - EDGE * width) || ends(at + EDGE * width);
}

const colorsOf = (tones) => Array.from(tones, (tone) => PARTS.find(([from]) => tone >= from)[1]);

/**
 * The small monster.
 * @returns {(step: number, going: number, across: number, down: number, turned?: number) => Float32Array} draws a
 *   moment of its walk: step counts pairs of steps, going is 0 when it stands and 1 when it walks,
 *   and the picture has across x down samples, see painter(). turned: how far it is turned (radians)
 */
function createWalker(rest) {
  const mesh = { ...rest, positions: new Float32Array(rest.positions.length) };
  const colors = colorsOf(rest.tones);
  const paint = painter(mesh, [WIDE, HIGH], 1);

  /** Puts arms and legs where they are at this step. */
  function pose(step, going) {
    const swing = Math.sin(step * TAU) * going;
    const lift = Math.cos(step * TAU) * going;
    const [rollCos, rollSin] = [Math.cos(lift * ROLL), -Math.sin(lift * ROLL)];
    const { positions: from } = rest;
    const { positions: to } = mesh;
    for (let i = 0; i < from.length; i += 3) {
      const x = from[i];
      let y = from[i + 1];
      let z = from[i + 2];
      const side = x < 0 ? -1 : 1;
      const leg = clamp((HIP - y) / 0.04);
      const arm = y < 0.12 ? clamp((Math.abs(x) - SHOULDER.out) / 0.04) : 0;
      // The arm swings against the leg on its side.
      const angle = arm ? -side * swing * ARM_SWING * arm : side * swing * LEG_SWING * leg;
      if (angle) {
        const pivot = arm ? SHOULDER.up : HIP;
        const [c, s] = [Math.cos(angle), Math.sin(angle)];
        const down = y - pivot;
        y = pivot + down * c + z * s;
        z = z * c - down * s;
      }
      if (leg && !arm) y += Math.max(0, side * lift) * LIFT * leg;
      // No foot goes through the ground.
      y = Math.max(y, -FEET);
      // The body rolls over the foot on the ground.
      const up = y + FEET;
      const roll = 1 - leg;
      to[i] = x + (up * rollSin + x * (rollCos - 1)) * roll;
      to[i + 1] = y - x * rollSin * roll;
      to[i + 2] = z;
    }
    return swing;
  }

  return (step, going, across, down, turned = 0) => {
    const swing = pose(step, going);
    return paint({ yaw: YAW + swing * TURN + turned, pitch: PITCH }, across, down, (inside, edge, at, id) => {
      for (let k = 0; k < 3; k++) {
        edge[at + k] = colors[id][k];
        inside[at + k] = colors[id][k] * (rest.tones[id] === 1 ? 1 : INSIDE);
      }
    });
  };
}

/**
 * The starship, which looks at the viewer.
 * @returns {(look: { turn: number, roll: number, filled: number, flash: number }, across: number,
 *   down: number) => Float32Array} draws it: turn and roll in radians, filled from 0 (gray) to
 *   1 (in color, from the bottom up), flash from 0 to 1 (all white); the picture is as in createWalker()
 */
function createShip({ positions, indices, tones }) {
  // Without the legs, for which there is the hull.
  const kept = [...tones.keys()].filter((t) => [0, 1, 2].some((k) => positions[indices[t * 3 + k] * 3 + 1] > HIP));
  const colors = kept.map((t) => colorsOf([tones[t]])[0]);
  const shines = kept.map((t) => tones[t] === 1);
  const points = [...positions];
  const corners = kept.flatMap((t) => [...indices.subarray(t * 3, t * 3 + 3)]);
  const allTones = kept.map((t) => tones[t]);
  for (const [triangles, color, shining] of shipParts()) {
    for (const triangle of triangles) {
      for (const point of triangle) {
        corners.push(points.length / 3);
        points.push(...point);
      }
      colors.push(color);
      shines.push(shining);
      allTones.push(PART_TONE);
    }
  }
  const rest = Float32Array.from(points);
  const mesh = { positions: new Float32Array(rest.length), indices: Uint16Array.from(corners), tones: Float32Array.from(allTones) };
  const paint = painter(mesh, [SHIP_WIDE, SHIP_HIGH], -1);
  // How high each triangle is, 0 to 1, and so how soon it gets its color.
  const heights = colors.map((_, id) => (rest[corners[id * 3] * 3 + 1] + rest[corners[id * 3 + 1] * 3 + 1] + rest[corners[id * 3 + 2] * 3 + 1]) / 3);
  const lowest = heights.reduce((least, y) => Math.min(least, y));
  const tallest = heights.reduce((most, y) => Math.max(most, y));
  const order = heights.map((y) => (y - lowest) / (tallest - lowest));
  return ({ turn, roll, filled, flash }, across, down) => {
    const [c, s] = [Math.cos(roll), Math.sin(roll)];
    for (let i = 0; i < rest.length; i += 3) {
      mesh.positions[i] = rest[i] * c - rest[i + 1] * s;
      mesh.positions[i + 1] = rest[i] * s + rest[i + 1] * c;
      mesh.positions[i + 2] = rest[i + 2];
    }
    return paint({ yaw: turn, pitch: PITCH }, across, down, (inside, edge, at, id, bright) => {
      const tone = mesh.tones[id];
      const shade = tone ? clamp((bright / tone - SHADOW) / (1 - SHADOW)) : 0;
      let lit = DARKEST + (1 - DARKEST) * shade ** STEEP;
      if (shines[id]) lit = Math.max(lit, 0.85);
      const [r, g, b] = colors[id];
      const gray = Math.max(r, g, b) * 0.8;
      const colorful = clamp((filled * (1 + SOFT) - order[id]) / SOFT);
      for (let k = 0; k < 3; k++) {
        const own = (gray + (colors[id][k] - gray) * colorful) * lit;
        inside[at + k] = own + (1 - own) * flash;
        // Dark between its parts, but not where it shines by itself.
        edge[at + k] = shines[id] ? inside[at + k] : flash;
      }
    });
  };
}

/** Loads the mesh. @returns {Promise<{ walk: Function, ship: Function }>} see createWalker() and createShip() */
export async function loadMonster() {
  const response = await fetch(MESH_URL);
  if (!response.ok) throw new Error(`The monster did not load: ${response.status}`);
  const mesh = decodeMesh(await response.arrayBuffer());
  return { walk: createWalker(mesh), ship: createShip(mesh) };
}
