/**
 * The Flaky Test Monster that walks along at the end of the ASCII garden: the low-poly mesh of
 * the start page (ascii-monster.js), with legs and arms that swing. It gives light and color for
 * the samples of the garden's screen, which picks the characters itself.
 */

import { decodeMesh, rasterBuffers, rasterize } from './ascii-monster.js';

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

/** Loads the mesh. @returns {Promise<(step: number, going: number, across: number, down: number) => Float32Array>}
 *  a function that draws a moment of its walk: step counts pairs of steps, going is 0 when it
 *  stands and 1 when it walks, and the picture has across x down samples of red, green, blue and
 *  how much of the sample is covered, all from 0 to 1 */
export async function loadMonster() {
  const response = await fetch(MESH_URL);
  if (!response.ok) throw new Error(`The monster did not load: ${response.status}`);
  const rest = decodeMesh(await response.arrayBuffer());
  const mesh = { ...rest, positions: new Float32Array(rest.positions.length) };
  const colors = Array.from(rest.tones, (tone) => PARTS.find(([from]) => tone >= from)[1]);
  let buffers = null;
  let picture = null;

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

  return function draw(step, going, across, down) {
    const [width, height] = [across * FINE, down * FINE];
    if (picture?.length !== across * down * 4) {
      buffers = rasterBuffers(mesh, width * height);
      picture = new Float32Array(across * down * 4);
    }
    const swing = pose(step, going);
    rasterize(mesh, { yaw: YAW + swing * TURN, pitch: PITCH }, { width, height, scaleX: width / WIDE, scaleY: height / HIGH }, buffers);
    picture.fill(0);
    const { ids, depths } = buffers;
    const isFront = (at, other) => !(ids[other] >= 0) || depths[at] - depths[other] > EDGE_DEPTH;
    for (let at = 0; at < ids.length; at++) {
      const id = ids[at];
      if (id < 0) continue;
      const edge = isFront(at, at - EDGE) || isFront(at, at + EDGE) || isFront(at, at - EDGE * width) || isFront(at, at + EDGE * width);
      const out = (Math.floor(at / width / FINE) * across + Math.floor((at % width) / FINE)) * 4;
      const lit = edge || rest.tones[id] === 1 ? 1 : INSIDE;
      for (let k = 0; k < 3; k++) picture[out + k] += (colors[id][k] * lit) / FINE ** 2;
      picture[out + 3] += 1 / FINE ** 2;
    }
    return picture;
  };
}
