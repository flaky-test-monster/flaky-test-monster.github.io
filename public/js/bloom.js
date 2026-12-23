/**
 * bloom.html: ASCII flowers that walk and jump through a side-scroller to a song, lift off
 * and burst into colorful fireworks. Player and choreography; the characters come from bloom-ascii.js and
 * the timing from bloom-score.js.
 *
 * A flower keeps its shape when it goes up: a daisy bursts as a daisy of sparks. Rockets are
 * launched ahead of time, so they burst exactly on a beat.
 *
 * The world is a row of cells, and the little flower in the center crosses one every two beats.
 * Each other flower has a lead over it, counted in beats, so all of them are over the middle
 * of a cell on a beat, where the obstacles are. The game gets faster by making the cells
 * wider: more ground per beat, and still every jump starts and lands on one.
 *
 * It is seen from the side at first. In the middle of the song the camera slowly swings round
 * behind the flowers, and the flat picture opens into depth (see project()).
 */

import { BEATS, HIGH, LEVEL_RATE, LOW, MID, SPECTRUM } from './bloom-score.js';
import { createScreen } from './bloom-ascii.js';

const TAU = Math.PI * 2;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * The acts of the song, from where each starts (seconds). every: beats between bursts (0 for
 * none), count: rockets per burst, soak: how much color the flowers themselves take on,
 * power: burst size, hop: everyone jumps
 * so as to land on every hop-th beat (0: only over what is in the way).
 */
const ACTS = [
  { from: 0, every: 0, count: 0, soak: 0, power: 1, hop: 0 },
  { from: 35, every: 4, count: 1, soak: 0, power: 0.8, hop: 4 },
  { from: 67, every: 2, count: 1, soak: 0.12, power: 0.95, hop: 4 },
  { from: 114.5, every: 8, count: 1, soak: 0.05, power: 0.8, hop: 4 },
  { from: 150, every: 1, count: 1, soak: 0.45, power: 1.2, hop: 4 },
  { from: 166, every: 4, count: 1, soak: 0.2, power: 0.9, hop: 4 },
  { from: 181.5, every: 1, count: 2, soak: 0.75, power: 1.3, hop: 4 },
  { from: 213.3, every: 2, count: 1, soak: 0.4, power: 1.1, hop: 4 },
  { from: 229, every: 0, count: 0, soak: 0, power: 1, hop: 0 },
];
/** Where the fireworks peak, marked on the seek bar (seconds). */
const PEAKS = [150, 181.5];
/** When the camera swings behind the flowers, and back to the side (from, to; seconds). */
const TURN_BEHIND = [106, 132];
const TURN_BACK = [214, 230];
/** Distance from the camera at which things are drawn at half size, when seen from behind. */
const FOCUS = 800;
/** How far the camera stands back behind the middle of the way. */
const STAND_BACK = 330;
/** Lanes side by side that the flowers walk in; from the side they look like one. */
const LANES = 5;
const MIDDLE_LANE = 2;
/** The little flower in the center: its yellow heart, and how tall it is at the end, as a
 *  part of the window's height. */
const YELLOW = [1, 0.8, 0.1];
const HERO_TALL = 0.36;

/** Beats a rocket flies before it bursts. */
const FLIGHT_BEATS = 3;
/** The flowers open one after the other, this many beats apart, from the first bar on. */
const OPENING_BEATS = 1.5;

const DAISY = 0, ROSE = 1, DAHLIA = 2, DANDELION = 3, TULIP = 4, LILY = 5;
/** The flower of each band of the spectrum, from the bass to the treble. */
const KINDS = [DAHLIA, ROSE, LILY, DAISY, DANDELION, TULIP, LILY, DANDELION];
/** Head size of the lowest and the highest band. */
const HEAD_SIZES = [92, 56];
/** How far the music opens and closes a flower: head size and stem, silent and at full level. */
const BLOOM = [0.2, 1.5];
const STEM = [0.66, 1.42];
/** How fast a bloom follows its band up and down, per second: quick to jump, slow to sink. */
const RISE = 45;
const SINK = 9;

/** Width of a cell at the start, before the game gets faster. */
const CELL = 130;
/** How fast the game is over the song, as [seconds, times the speed at the start]. */
const PACE = [[0, 1], [32, 1], [36, 1.35], [67, 1.6], [106, 1.9], [132, 3.2], [150, 3.6], [181, 4.2], [213, 4.2], [230, 1.5], [243, 1]];
const PACE_CALM = 1.4; // the most with reduced motion
/** Steps per beat, as [from second, steps]: walking, running, racing, and calming down. */
const CADENCE = [[0, 1], [35, 2], [116, 4], [214, 2], [229, 1]];
/** From behind it is a race: leads (in beats) the flowers hold, and how long they take to
 *  overtake (beats), and how often they try. */
const RACE = { last: -1, places: 5, overtake: 4, every: 8 };
/** A hue that stands for white, for dust. */
const WHITE = 90;
/** Room under the ground for the player's controls. */
const GROUND_HEIGHT = 74;
/** Every how many cells something stands in the way, about. */
const OBSTACLE_EVERY = 4;
/** Beats after which a coin is back, for the next flower. */
const COIN_BACK = 2.5;
/** Beats per second of the stroll before the song has started. */
const STROLL = 1.1;

const MAX_SPARKS = 7000;
/** Pointer left alone this long: its pull lets go, and the controls fade while playing (s). */
const POINTER_REST = 5;
const CONTROLS_REST = 3;

const $ = (id) => document.getElementById(id);
const song = $('song');
const stage = $('stage');
const screen = createScreen(stage);

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const random = (a = 1, b = 0) => b + Math.random() * (a - b);
/** Moves a value toward a target at the same pace whatever the frame rate. */
const ease = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt);

/** A bright, slightly pastel color for a hue in turns, as [r, g, b] from 0 to 1. */
const HUES = Array.from({ length: 256 }, (_, i) => [0, 0.33, 0.67]
  .map((shift) => 0.14 + 0.86 * (0.5 + 0.5 * Math.cos(TAU * (i / 256 - shift))) ** 0.85));
const color = (hue) => (hue >= WHITE ? [0.8, 0.8, 0.8] : HUES[Math.floor((hue - Math.floor(hue)) * 256) & 255]);

// ---------------------------------------------------------------- state

let width = 0;
let height = 0;
let flowers = [];
let blades = [];
let stars = [];
let rockets = [];
let blossoms = [];
let lights = [];
let clock = 0; // seconds since the page opened
let time = 0; // position in the song, smoothed between the audio element's updates
let lastBeat = -1;
let soak = 0;
let size = 1; // scale of everything for the window
let ground = 0; // height of the ground on the screen
let view = 0; // 0 from the side, 1 from behind
let camera = { cos: 1, sin: 0, near: 0, back: 0, stretch: 1, horizon: 0, lane: 0 };
let walk = 0; // how far the little flower has walked, in beats, in step with the music
let step = 0; // the whole part of walk
let going = 0; // 0 standing, 1 walking
let pace = 1; // width of a cell compared to the start
let cellWidth = CELL; // width of a cell on the screen, from the side
let distance = 0; // way covered on the screen, for what has no place in a cell
let cadence = 1; // steps per beat
let run = 0; // 0 walking, 1 racing
let racing = false;
const strides = { hero: 0, others: 0 }; // steps taken, in pairs
const taken = new Map(); // cells whose coin is gone, and the walk at which it went
let hueDrift = Math.random();

const pointer = { x: 0, y: 0, tx: 0, ty: 0, wind: 0, pull: 0, moved: -99, trail: 0 };

const spark = {
  x: new Float32Array(MAX_SPARKS), y: new Float32Array(MAX_SPARKS),
  vx: new Float32Array(MAX_SPARKS), vy: new Float32Array(MAX_SPARKS),
  age: new Float32Array(MAX_SPARKS).fill(1), life: new Float32Array(MAX_SPARKS).fill(1),
  hue: new Float32Array(MAX_SPARKS), drag: new Float32Array(MAX_SPARKS),
  fall: new Float32Array(MAX_SPARKS), glow: new Float32Array(MAX_SPARKS),
};
let nextSpark = 0;

/** The lead of a flower when all of them are spread over the window, the bass on the left. */
function spread(i, count) {
  const cells = Math.max(count, Math.ceil((width + 260 * size) / (CELL * size)));
  return 2 * Math.floor((i * cells) / count) - cells + (cells % 2);
}

/** Lays out the garden for the window. Flowers keep their state when only the size changes. */
function plant() {
  const old = new Map(flowers.map((flower) => [flower.id, flower]));
  const count = Math.round(clamp(width / 175, 4, 12));
  size = clamp(Math.min(width / 900, height / 760), 0.62, 1.35);
  ground = height - GROUND_HEIGHT;
  cellWidth = CELL * size * pace;
  flowers = Array.from({ length: count }, (_, i) => {
    const depth = [1, 0.62, 0.84, 0.7][i % 4];
    // The golden ratio spreads heights evenly without a visible pattern.
    const tall = (i * 0.618 + 0.3) % 1;
    // Side by side like the bars of an equalizer, from the bass to the treble.
    const band = Math.floor(((i + 0.5) * SPECTRUM.length) / count);
    const kind = KINDS[band];
    return {
      id: i, mate: i >> 2, // how many share its lane before it
      lead: old.get(i)?.lead ?? spread(i, count), plan: null,
      x: 0, up: 0, // along the way, and height of the hip, where the legs meet the stem
      lane: [1, 3, 0, 4][i % 4], // the middle one is the little flower's
       scale: 1, seen: 1, turn: 1,
      hop: false, hopped: false, hopsNext: false, air: 0, crouch: 0,
      leg: mix(56, 72, tall) * size * mix(0.8, 1, depth),
      tall: height * mix(0.13, 0.33, tall) * mix(0.8, 1, depth),
      radius: mix(...HEAD_SIZES, band / (SPECTRUM.length - 1)) * size * mix(0.75, 1, depth) * (kind === TULIP ? 0.8 : 1),
      depth, kind, band, level: old.get(i)?.level ?? 0,
      petals: 8 + (i * 3) % 6,
      phase: i * 1.7,
      order: (i * 7) % count,
      squash: mix(0.72, 0.98, (i * 0.53) % 1),
      lean: old.get(i)?.lean ?? 0, leanSpeed: 0,
      grown: old.get(i)?.grown ?? 0,
      open: old.get(i)?.open ?? 0, openSpeed: 0,
      bare: old.get(i)?.bare ?? 0, // seconds until a stem that sent its flower up grows a new one
      tipX: 0, tipY: 0, angle: 0,
    };
  }).sort((a, b) => a.depth - b.depth);
  blades = Array.from({ length: Math.round(width / 5) }, (_, i) => ({
    x: i * 5 + random(4), across: random(2.6, -2.6), tall: random(24, 6) * size * (0.7 + 0.3 * Math.sin(i * 0.09)), phase: random(TAU), shade: random(0.34, 0.14),
  }));
  stars = Array.from({ length: Math.round((width * height) / 9000) }, () => ({
    x: random(width), y: random(height * 0.85), phase: random(TAU), shade: random(0.4, 0.12),
  }));
}

// ---------------------------------------------------------------- the way

/** A number from 0 to 1 that is always the same for a cell, so the way needs no storing. */
const chance = (cell, salt = 0) => {
  const x = Math.sin(cell * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** From behind, a row of obstacles has gaps, but never in the little flower's lane. */
const hasLane = (cell, lane) => lane === MIDDLE_LANE || chance(cell, lane + 20) < 0.5;
/** Never two in a row, so there is always a cell to land and step in. */
const isObstacle = (cell) => cell % 2 === 0 && chance(cell) < 2 / OBSTACLE_EVERY;
const cellX = (cell) => width / 2 + (cell - walk / 2) * cellWidth;

// ---------------------------------------------------------------- camera

/** Where the camera should be at a time in the song. With reduced motion it stays put. */
const viewAt = (t) => (REDUCED.matches ? 0
  : smooth((t - TURN_BEHIND[0]) / (TURN_BEHIND[1] - TURN_BEHIND[0])) - smooth((t - TURN_BACK[0]) / (TURN_BACK[1] - TURN_BACK[0])));

function moveCamera(dt) {
  view = ease(view, viewAt(time), 1.6, dt);
  if (view < 0.0005) view = 0;
  // From behind, the pointer looks around a little.
  const yaw = view * (Math.PI / 2 + (pointer.x / width - 0.5) * 0.22 * pointer.pull);
  camera = {
    cos: Math.cos(yaw), sin: Math.sin(yaw),
    // Racing, a wider lens: what is near rushes past.
    near: view / mix(FOCUS, FOCUS * 0.8, run), back: STAND_BACK * view,
    // A narrow window has a short way; from behind it needs the depth all the same.
    stretch: mix(1, Math.max(1.1, 1200 / width), view),
    horizon: height * (0.47 + 0.05 * view * pointer.pull * (0.5 - pointer.y / height)),
    lane: Math.min(width * 0.18, 230 * size),
  };
}

/**
 * Puts a point of the world on the screen. From the side there is no perspective at all, so
 * the picture is the flat one; it grows in as the camera turns.
 * @param {number} x along the way @param {number} up above the ground
 * @param {number} z across the way, away from the viewer at first
 * @returns {{ x: number, y: number, s: number }} s is the scale, 0 behind the camera
 */
function project(x, up, z) {
  const along = (x - width / 2) * camera.stretch;
  const right = along * camera.cos - z * camera.sin;
  const away = 1 + (along * camera.sin + z * camera.cos + camera.back) * camera.near;
  const s = away < 0.4 ? 0 : 1 / away;
  return { x: width / 2 + right * s, y: camera.horizon + (ground - camera.horizon - up) * s, s };
}

/** Things fade in the distance, and when they come too close to the camera. */
const haze = (s) => mix(1, clamp((s - 0.27) * 1.7) * clamp((2.1 - s) * 2), view);
const laneZ = (lane) => (lane - MIDDLE_LANE) * camera.lane;

/** Takes the flowers forward in step with the beat, and lets them stop on both feet. */
function advance(dt, music) {
  const before = walk;
  if (!song.paused || time === 0) {
    walk += dt * (song.paused ? STROLL : 2.03);
    if (!song.paused) {
      const off = music.beat - walk;
      walk += (off - Math.round(off)) * (1 - Math.exp(-7 * dt));
    }
  } else {
    // Finish the step or the jump that was begun. The little flower's jumps take two beats.
    const end = Math.ceil((walk - 0.01) / 2) * 2;
    walk = end - walk < 0.004 ? end : ease(walk, end, 5, dt);
  }
  going = ease(going, clamp((walk - before) / dt / STROLL), 8, dt);

  const moved = walk - before;
  const fastest = REDUCED.matches ? PACE_CALM : Infinity;
  pace = ease(pace, Math.min(fastest, along(PACE, time)), 1.2, dt);
  cellWidth = CELL * size * pace;
  distance += (moved * cellWidth) / 2;
  run = ease(run, REDUCED.matches ? 0 : (cadence - 1) / 3, 1.5, dt);

  const now = Math.floor(walk);
  const beat = now !== step;
  if (beat) {
    step = now;
    const steps = CADENCE.findLast(([from]) => time >= from)[1];
    cadence = REDUCED.matches ? Math.min(steps, 2) : steps;
    for (const [cell, when] of taken) if (walk - when > COIN_BACK) taken.delete(cell);
  }
  // A foot comes down on every beat, also right after the steps have become faster.
  for (const [who, pairs] of [['hero', cadence / 2], ['others', Math.max(1, cadence / 2)]]) {
    const off = strides[who] + moved * pairs - (walk - step) * pairs;
    strides[who] += moved * pairs - (off - Math.round(off * 2) / 2) * (1 - Math.exp(-6 * dt));
  }

  const race = !REDUCED.matches && time > TURN_BEHIND[0] + 4 && time < TURN_BACK[0];
  const changed = beat && race !== racing; // plans run from beat to beat
  if (changed) racing = race;
  for (const flower of flowers) {
    if (changed) flower.plan = null;
    if (changed && !racing) {
      // Back from the race: spread out again over the way.
      const to = spread(flower.id, flowers.length) + 8;
      flower.plan = { from: flower.lead, to: to + odd(to + step + 8), start: step, beats: 8, soft: true };
    }
    if (!flower.plan || (beat && step >= flower.plan.start + flower.plan.beats)) planLead(flower);
    const { from, to, start, beats, soft } = flower.plan;
    const part = (walk - start) / beats;
    flower.lead = mix(from, to, soft ? smooth(part) : part);
    // Out on the right: come in again on the left, in the next place that is free.
    if (!racing && !soft && flower.lead * cellWidth > width + 260 * size) {
      let last = -Math.ceil((width + 260 * size) / cellWidth);
      const free = (lead) => flowers.every((other) => other === flower || Math.abs(other.lead - lead) > 1.5);
      last -= odd(last + step);
      while (!free(last + (walk - step))) last -= 2;
      flower.plan = { from: last, to: last + 1, start: step, beats: 1, soft: false };
      flower.lead = last + (walk - step);
    }
    if (beat) {
      flower.hopped = flower.hop;
      flower.hop = hopsIn(flower, 0, music);
      flower.hopsNext = hopsIn(flower, 1, music);
    }
  }
}

/** A value from a table of [seconds, value], in a straight line between its rows. */
function along(table, t) {
  const i = Math.max(1, table.findIndex(([at]) => at > t));
  const [t0, v0] = table[i - 1];
  const [t1, v1] = table[i];
  return mix(v0, v1, clamp((t - t0) / (t1 - t0)));
}

/** 1 for an odd whole number, 0 for an even one. */
const odd = (number) => Math.abs(number % 2);

/** Decides where a flower goes next, from one whole beat to another. */
function planLead(flower) {
  if (!racing) {
    const from = Math.round(flower.lead - (walk - step));
    // From the side they gain one beat per beat, which is what makes them walk to the right.
    // A jump over an obstacle takes them one beat, and starts on one only when the lead is
    // even on even beats. Whoever is out of step makes up for it with one longer stride.
    flower.plan = { from, to: from + 1 + odd(from + step), start: step, beats: 1, soft: false };
    return;
  }
  const from = flower.lead;
  // In the race they change places. Flowers in one lane never want the same one.
  const lap = Math.floor(step / RACE.every);
  const to = RACE.last + ((flower.mate * 2 + flower.lane + lap * (1 + (flower.lane % 2))) % RACE.places);
  const beats = to === Math.round(from) ? 1 : Math.max(RACE.overtake, Math.ceil(Math.abs(to - from) * 1.3));
  flower.plan = { from, to, start: step, beats, soft: true };
}

/**
 * Where someone is in a jump over an obstacle.
 * @param {number} at in beats of the little flower, whose jumps take two of them
 * @param {number} bend how long the knees are bent before and after, in the same beats
 */
function jumpAt(at, bend) {
  const cell = Math.floor(at / 2);
  const part = at / 2 - cell; // in the cell, whose middle is the obstacle
  const air = isObstacle(cell) ? 4 * part * (1 - part) : 0;
  let crouch = 0;
  if (part * 2 < bend && isObstacle(cell - 1)) crouch = Math.sin(((part * 2) / bend) * Math.PI);
  if ((1 - part) * 2 < bend && isObstacle(cell + 1)) crouch = Math.sin((((1 - part) * 2) / bend) * Math.PI);
  return { cell, part, air, crouch };
}

/** Whether a flower joins the common jump in this beat (ahead: 0) or the next (ahead: 1). */
function hopsIn(flower, ahead, music) {
  if (!music.act?.hop) return false;
  const landing = step + ahead + 1 + Math.round(music.beat - walk);
  if (landing % music.act.hop !== 0) return false;
  // Not while it is busy with an obstacle.
  const at = step + flower.lead - (racing ? 0 : walk - step) + ahead * (racing ? 1 : 2);
  return !isObstacle(Math.floor((at + 0.05) / 2)) && !isObstacle(Math.floor((at + (racing ? 0.95 : 1.95)) / 2));
}

/** A little cloud where a foot pushes off. */
function kickDust(x, z, strength) {
  const at = project(x, 0, z);
  const seen = haze(at.s) * strength;
  for (let i = 0; i < 5 * seen; i++) {
    addSpark(at.x + random(12, -12) * at.s, at.y - 2, random(40, -130) * at.s * (1 - view * 0.7), random(-20, -90) * at.s,
      random(0.55, 0.25), WHITE, 2.5, 150, 0.55 * seen);
  }
}

/** Turns the coin over an obstacle into sparks. */
function collect(cell, lane) {
  const coin = cell * LANES + lane;
  if (taken.has(coin)) return;
  taken.set(coin, walk);
  const at = project(cellX(cell + 0.5), coinUp(), laneZ(lane));
  const hue = pickHue();
  for (let i = 0; i < 26 * haze(at.s); i++) {
    const a = (i / 26) * TAU;
    const speed = random(190, 120) * size * at.s;
    addSpark(at.x, at.y, Math.cos(a) * speed, Math.sin(a) * speed - 40, random(1, 0.5), hue + (i % 2) * 0.1, 2.4, 160, 1);
  }
}

// ---------------------------------------------------------------- the little flower

/**
 * A small white daisy with a yellow heart that is always in the center. It walks
 * one step per beat, then runs, then races, and grows from the first second of the song to the last. It never goes up as a
 * firework, and no light colors it.
 */
const hero = {
  kind: DAISY, petals: 9, heart: YELLOW, core: 0.4, order: 0, lane: MIDDLE_LANE, foot: 0,
  x: 0, up: 0, leg: 0, tall: 0, radius: 0, small: 1, reach: 0, air: 0, crouch: 0, lean: 0, grown: 0,
};

function moveHero(dt, music, jump) {
  const age = song.ended ? 1 : clamp(time / songLength());
  hero.grown = ease(hero.grown, age, 2.5, dt);
  hero.x = width / 2;
  // It keeps its size on the screen when the camera stands back, so it never seems to shrink.
  const fit = size / project(hero.x, 0, 0).s;
  hero.leg = mix(20, 74, hero.grown) * fit;
  hero.tall = mix(26 * size, height * HERO_TALL, hero.grown) * (fit / size);
  hero.radius = mix(25, 92, hero.grown) * fit;
  hero.core = mix(0.42, 0.3, hero.grown);
  hero.small = hero.leg / (64 * size);
  hero.reach = Math.min(cellWidth / 4, hero.leg * mix(0.75, 1.05, run));

  const { cell, part, air, crouch } = jumpAt(walk, 0.3);
  hero.air = air;
  hero.crouch = crouch;
  if (air && part > 0.5 && part < 0.65) collect(cell, MIDDLE_LANE);
  const bob = Math.abs(Math.sin(strides.hero * TAU)) * mix(7, 12, run) * hero.small * size * going * (1 - hero.air);
  // Dust at every step once it runs.
  const steps = Math.floor(strides.hero * 2);
  if (steps !== hero.foot && run > 0.2 && !hero.air && going > 0.5) kickDust(hero.x - hero.reach * 0.5, 0, mix(0.4, 1, run) * mix(0.6, 1, hero.grown));
  hero.foot = steps;
  hero.up = hero.leg * (1 - 0.4 * hero.crouch) + hero.air * jump + bob;
  const toward = clamp((pointer.x - hero.x) / 400, -1, 1) * pointer.pull * 0.3;
  hero.lean = ease(hero.lean, (Math.sin((music.beat * Math.PI) / 2) * mix(0.16, 0.1, run) + toward + run * 0.34 * (1 - view)) * hero.tall, 6, dt);
}

function drawHero(music) {
  const hip = project(hero.x, hero.up, 0);
  const { s } = hip;
  const tall = hero.tall * (1 + music.pulse * 0.05 + hero.air * 0.06 - hero.crouch * 0.12) * s;
  const tipX = hip.x + hero.lean * s;
  const tipY = hip.y - tall;
  drawLegs(hero, 1, 1, 1, 1);
  const bendY = mix(hip.y, tipY, 0.6);
  for (const wide of hero.grown > 0.25 ? [0, 3.5] : [0]) screen.curve(hip.x + wide, hip.y, hip.x + wide, bendY, tipX, tipY, 1, 1, 1, 0.8);
  for (const side of [-1, 1]) {
    const at = side < 0 ? 0.3 : 0.46;
    const arm = Math.sin(strides.hero * TAU) * side * mix(0.25, 0.5, run) * going * (1 - hero.air) + hero.air * 0.6;
    const long = hero.radius * 0.8 * s;
    screen.leaf(mix(hip.x, tipX, at * at), mix(hip.y, tipY, at), side * long, -long * (0.3 + arm), 1, 1, 1, 0.75);
  }
  screen.flower(hero, tipX, tipY, hero.radius * s * (1 + music.pulse * 0.14), hero.lean * 0.004 / hero.small, 0.96, 1, 1, 1, 1);
}

// ---------------------------------------------------------------- music

const actAt = (t) => ACTS.findLast((act) => t >= act.from) ?? ACTS[0];

/** A loudness curve at a time, between its samples. */
function level(curve, t) {
  const at = clamp(t * LEVEL_RATE, 0, curve.length - 2);
  const i = Math.floor(at);
  return mix(curve[i], curve[i + 1], at - i);
}

/** Position in beats: 12.25 is a quarter of the way from beat 12 to beat 13. */
function beatAt(t) {
  if (t <= BEATS[0]) return (t - BEATS[0]) / 0.49;
  let low = 0;
  let high = BEATS.length - 1;
  if (t >= BEATS[high]) return high + (t - BEATS[high]) / 0.49;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (BEATS[middle] <= t) low = middle; else high = middle;
  }
  return low + (t - BEATS[low]) / (BEATS[high] - BEATS[low]);
}

/** What the frame needs to know about the music. Paused, the garden breathes on its own. */
function listen() {
  if (song.paused) {
    return { beat: clock * 0.8, pulse: 0, low: 0.25, mid: 0.3, high: 0.3, act: null };
  }
  const beat = beatAt(time);
  const part = beat - Math.floor(beat);
  // Swells just before the beat and rings out after it, so nothing ever jumps.
  const pulse = Math.exp(-part * 4) + smooth((part - 0.85) / 0.15) * (1 - Math.exp(-4 * part));
  const weight = Math.round(beat) % 4 === 0 ? 1 : 0.72;
  const low = level(LOW, time);
  return {
    beat, low, mid: level(MID, time), high: level(HIGH, time), act: actAt(time),
    pulse: pulse * weight * mix(0.45, 1, low) * (REDUCED.matches ? 0.35 : 1),
  };
}

// ---------------------------------------------------------------- fireworks

/** Hue of the next burst: the pointer picks it from left to right, the song drifts it. */
const pickHue = () => hueDrift + (pointer.x / width) * 0.8 + random(0.22, -0.22);

/**
 * Sends a flower up, from a stem in full bloom when one can be spared, else from the grass.
 * @param {number} flight seconds until it bursts
 * @param {{ x: number, y: number } | null} [aim] where it bursts; without it, near the pointer
 * @param {number} [power]
 */
function launch(flight, aim = null, power = 1) {
  const ready = flowers.filter((flower) => flower.open > 0.8 && flower.bare <= 0 && flower.seen > 0.6);
  const spare = ready.length > flowers.length * 0.55;
  let from = null;
  if (spare) {
    from = aim
      ? ready.reduce((best, flower) => (Math.abs(flower.x - aim.x) < Math.abs(best.x - aim.x) ? flower : best))
      : ready[Math.floor(random(ready.length))];
  }
  const x = from ? from.tipX : random(width);
  // From the grass; seen from behind, from far away.
  const base = mix(ground, camera.horizon + 30, view);
  // When several go up at once they share the sky instead of all meeting at the pointer.
  const reach = (rockets.length > 3 ? 0.3 : 0.6) * pointer.pull;
  const target = aim ?? {
    x: clamp(mix(random(width * 0.92, width * 0.08), pointer.x + random(260, -260), reach), 40, width - 40),
    y: clamp(mix(random(height * 0.46, height * 0.12), pointer.y + random(140, -140), reach * 0.7), height * 0.1, height * 0.62),
  };
  rockets.push({
    x, y: from ? from.tipY : base, fromX: x, fromY: from ? from.tipY : base, target,
    kind: from ? from.kind : KINDS[Math.floor(random(KINDS.length))],
    petals: from ? from.petals : 5 + Math.floor(random(7)),
    radius: from ? from.radius * from.scale : random(40, 26),
    angle: from ? from.angle : 0,
    spin: random(5, 2) * (Math.random() < 0.5 ? -1 : 1),
    age: 0, flight, power, hue: pickHue(),
  });
  if (from) {
    from.open = 0;
    from.openSpeed = 0;
    from.bare = random(1.6, 0.7);
    from.leanSpeed += random(200, -200);
  }
}

function addSpark(x, y, vx, vy, life, hue, drag, fall, glow) {
  const i = nextSpark;
  nextSpark = (nextSpark + 1) % MAX_SPARKS;
  spark.x[i] = x; spark.y[i] = y; spark.vx[i] = vx; spark.vy[i] = vy;
  spark.age[i] = 0; spark.life[i] = life; spark.hue[i] = hue;
  spark.drag[i] = drag; spark.fall[i] = fall; spark.glow[i] = glow;
}

/** Bursts a rocket into sparks that draw the flower it was. */
function burst({ target: { x, y }, kind, petals, power, hue, angle }) {
  // The higher the pointer, the wider the fireworks open.
  const lift = mix(1, 1.3 - 0.55 * (pointer.y / height), pointer.pull);
  const radius = Math.min(width * 0.36, height * 0.27) * power * lift * random(1.15, 0.85);
  const count = Math.round(clamp(radius * 1.05, 90, 260));
  const tilt = random(1, 0.62);
  const turn = random(TAU);
  const drag = 2.1;
  for (let i = 0; i < count; i++) {
    let a = random(TAU);
    let r = 1;
    let tint = 0;
    let life = random(2.3, 1.5);
    let fall = 26;
    if (kind === DAISY || kind === LILY) {
      const n = kind === LILY ? 6 : petals;
      const heart = i < count * 0.18;
      r = heart ? random(0.24) : (0.34 + 0.66 * Math.abs(Math.cos((n * a) / 2)) ** (kind === LILY ? 2.4 : 0.8)) * random(1, 0.86);
      tint = heart ? 0.42 : r * 0.1;
    } else if (kind === ROSE) {
      const along = Math.sqrt(i / count);
      a = along * TAU * 3.2;
      r = along * (1 + 0.06 * Math.cos(a * 5));
      tint = along * 0.22;
    } else if (kind === DAHLIA) {
      const ring = i % 3;
      r = [0.38, 0.7, 1][ring] * (0.76 + 0.24 * Math.abs(Math.cos(a * (4 + ring * 2))));
      tint = ring * 0.13;
    } else {
      // A sphere seen from the side: a dandelion clock, or for the tulip a weeping willow.
      const z = random(1, -1);
      r = Math.sqrt(1 - z * z) * random(1, 0.93);
      tint = kind === TULIP ? 0.06 * z : 0.16 * (z > 0 ? 1 : 0);
      if (kind === TULIP) { life = random(3.6, 2.6); fall = 60; }
    }
    const flat = kind === DANDELION || kind === TULIP ? 1 : tilt;
    const ux = Math.cos(a + angle) * r;
    const uy = Math.sin(a + angle) * r * flat;
    const speed = radius * drag;
    const c = Math.cos(turn) * (flat === 1 ? 0 : 1);
    const s = flat === 1 ? 1 : Math.sin(turn);
    addSpark(x, y, (ux * c - uy * s) * speed, (ux * s + uy * c) * speed, life, hue + tint, drag, fall, random(1.5, 0.9));
  }
  lights.push({ x, y, hue, power: Math.min(1, power), age: 0 });
}

/** Everything that happens on a beat. */
function onBeat(index) {
  const due = index + FLIGHT_BEATS;
  if (due >= BEATS.length) return;
  const act = actAt(BEATS[due] + 0.05);
  if (act.every && due % act.every === 0) {
    const flight = BEATS[due] - time;
    // Each four bars of the big acts open with a fan across the whole sky.
    const fan = act.every === 1 && due % 16 === 0 ? 5 : 0;
    for (let i = 0; i < fan; i++) {
      launch(flight, { x: width * (0.1 + 0.2 * i), y: height * (0.34 - 0.14 * Math.sin((Math.PI * i) / 4)) }, act.power * 0.8);
    }
    const count = REDUCED.matches ? 1 : act.count;
    if (!fan) for (let i = 0; i < count; i++) launch(flight, null, act.power * (due % 4 === 0 ? 1.12 : 0.9));
  }
}

// ---------------------------------------------------------------- movement

function move(dt, music) {
  const calm = REDUCED.matches ? 0.4 : 1;
  hueDrift += dt * 0.012;
  soak = ease(soak, music.act?.soak ?? 0, 0.9, dt);

  // Pointer: a soft follower, and the wind it makes.
  const rested = clock - pointer.moved > POINTER_REST;
  pointer.pull = ease(pointer.pull, rested ? 0 : 1, rested ? 0.6 : 5, dt);
  const before = pointer.x;
  pointer.x = ease(pointer.x, pointer.tx, 9, dt);
  pointer.y = ease(pointer.y, pointer.ty, 9, dt);
  pointer.wind = ease(pointer.wind, clamp((pointer.x - before) / Math.max(dt, 0.004), -1600, 1600) * calm, 4, dt);

  moveCamera(dt);

  const opened = song.paused && time === 0 ? -1 : beatAt(time);
  advance(dt, music);
  const part = walk - step;
  // The higher the pointer, the higher they jump.
  const jump = clamp(height * 0.17, 80, 170) * (1 + 0.45 * pointer.pull * (1 - pointer.y / height)) * (REDUCED.matches ? 0.6 : 1);
  moveHero(dt, music, jump);
  const sway = Math.sin((music.beat * Math.PI) / 2);
  for (const flower of flowers) {
    flower.x = width / 2 + (flower.lead * cellWidth) / 2;
    const over = jumpAt(walk + flower.lead, racing ? 0.3 : 0.55);
    flower.air = Math.max(over.air, flower.hop ? 4 * part * (1 - part) : 0);
    // Knees bend before a jump and after landing; both ends of each bend are zero.
    flower.crouch = over.crouch;
    if (part > 0.72 && flower.hopsNext && !flower.air) flower.crouch = Math.max(flower.crouch, Math.sin(((part - 0.72) / 0.28) * Math.PI));
    if (part < 0.3 && flower.hopped && !flower.air) flower.crouch = Math.max(flower.crouch, Math.sin((part / 0.3) * Math.PI));
    const bob = Math.abs(Math.sin(strides.others * TAU)) * mix(5, 10, run) * size * going * (1 - flower.air);
    flower.up = flower.leg * (1 - 0.4 * flower.crouch) + flower.air * jump + bob;
    const foot = project(flower.x, 0, laneZ(flower.lane));
    flower.scale = foot.s;
    // From behind, those too near to the camera or too far away fade.
    const ends = clamp((1.75 - foot.s) * 2.5) * clamp((foot.s - 0.18) * 7);
    flower.seen = foot.s ? mix(1, ends, smooth(view * 3)) : 0;
    // The heads turn from the viewer to where they are going.
    flower.turn = Math.cos(Math.PI * smooth((view - 0.1) / 0.8));
    // At the top of a jump, the coin over the obstacle turns into sparks.
    const lane = view > 0.3 ? flower.lane : MIDDLE_LANE;
    if (over.air && over.part > 0.5 && over.part < 0.7 && (view < 0.3 || hasLane(over.cell, lane))) collect(over.cell, lane);
    // Its band of the spectrum opens and closes the flower; smooth() pushes soft and loud
    // further apart. Paused, it breathes.
    const heard = song.paused ? 0.4 + 0.15 * Math.sin(clock * 1.4 + flower.phase) : smooth(level(SPECTRUM[flower.band], time) * 1.08);
    const wanted = REDUCED.matches ? mix(0.5, heard, 0.35) : heard;
    flower.level = ease(flower.level, wanted, wanted > flower.level ? RISE : SINK, dt);
    const awake = opened > 3 + flower.order * OPENING_BEATS;
    flower.grown = ease(flower.grown, awake ? 1 : 0.5, 1.5, dt);
    flower.bare -= dt;
    // A spring, a little loose, so a bud pops open and settles.
    const near = Math.exp(-(((flower.tipX - pointer.x) / 190) ** 2) - ((flower.tipY - pointer.y) / 230) ** 2) * pointer.pull;
    const target = flower.bare > 0 ? 0 : (awake ? 1 : 0.3) + near * 0.24;
    flower.openSpeed += ((target - flower.open) * 38 - flower.openSpeed * 7.5) * dt;
    flower.open = Math.max(0, flower.open + flower.openSpeed * dt);

    const distance = (pointer.x - foot.x) / 260;
    const toward = distance * Math.exp(-distance * distance * 0.5) * 95 * pointer.pull;
    const gust = pointer.wind * 0.16 * Math.exp(-distance * distance * 0.35);
    const rhythm = (sway * mix(12, 34, music.low) + Math.sin(clock * 0.7 + flower.phase) * 9) * calm;
    const lean = (rhythm * (flower.order % 2 ? 1 : 0.75) + toward + gust + run * 40 * (1 - view)) * mix(0.6, 1, flower.depth);
    flower.leanSpeed += ((lean - flower.lean) * 30 - flower.leanSpeed * 6) * dt;
    flower.lean += flower.leanSpeed * dt;
    flower.tipX = foot.x + flower.lean * foot.s;
    const top = flower.up + flower.tall * flower.grown * (mix(...STEM, flower.level) + flower.air * 0.06 - flower.crouch * 0.12);
    flower.tipY = foot.y - (top - Math.abs(flower.lean) * 0.12) * foot.s;
    flower.angle = flower.lean * 0.006 + Math.sin(clock * 0.3 + flower.phase) * 0.12;
  }

  for (const rocket of rockets) {
    rocket.age += dt;
    const p = clamp(rocket.age / rocket.flight);
    const rise = 1 - (1 - p) ** 2.2;
    const x = mix(rocket.fromX, rocket.target.x, smooth(p)) + Math.sin(p * 9 + rocket.hue * 20) * 10 * (1 - p);
    const y = mix(rocket.fromY, rocket.target.y, rise);
    rocket.angle += rocket.spin * dt * (0.4 + p);
    for (let i = 0; i < 2; i++) {
      addSpark(mix(rocket.x, x, i / 2) + random(4, -4), mix(rocket.y, y, i / 2) + random(4, -4),
        random(24, -24), random(50, 10), random(0.8, 0.3), rocket.hue + 0.08, 1.5, 40, 0.5 * p + 0.15);
    }
    rocket.x = x;
    rocket.y = y;
    if (p >= 1) burst(rocket);
  }
  rockets = rockets.filter((rocket) => rocket.age < rocket.flight);

  for (let i = 0; i < MAX_SPARKS; i++) {
    if (spark.age[i] >= spark.life[i]) continue;
    spark.age[i] += dt;
    const slow = Math.exp(-spark.drag[i] * dt);
    spark.vx[i] = spark.vx[i] * slow + pointer.wind * 0.06 * dt;
    spark.vy[i] = spark.vy[i] * slow + spark.fall[i] * dt;
    spark.x[i] += spark.vx[i] * dt;
    spark.y[i] += spark.vy[i] * dt;
  }

  for (const blossom of blossoms) {
    blossom.age += dt;
    blossom.x += (blossom.vx + Math.sin(clock * 2 + blossom.phase) * 12 + pointer.wind * 0.03) * dt;
    blossom.y += blossom.vy * dt;
    blossom.angle += blossom.spin * dt;
  }
  blossoms = blossoms.filter((blossom) => blossom.age < blossom.life);
  for (const light of lights) light.age += dt;
  lights = lights.filter((light) => light.age < 2);
}

// ---------------------------------------------------------------- drawing

/** The light on a flower: white, plus the fireworks above it, plus its own color when soaked. */
function tintAt(x, y, own) {
  let [r, g, b] = [1, 1, 1];
  const add = (hue, k) => {
    const c = color(hue);
    r = mix(r, c[0], k); g = mix(g, c[1], k); b = mix(b, c[2], k);
  };
  add(own, soak);
  for (const light of lights) {
    const near = Math.exp(-(((x - light.x) ** 2 + (y - light.y) ** 2) / (width * width * 0.09)));
    add(light.hue, near * light.power * smooth(light.age / 0.12) * (1 - light.age / 2) * 0.85);
  }
  return [r, g, b];
}

/** Height of the coins above the ground: where a jumping flower's stem passes. */
const coinUp = () => clamp(height * 0.17, 80, 170) + 34 * size;

/** Hills far away, the ground, and in every few cells something to jump over. */
function drawWay(music) {
  const [r, g, b] = tintAt(width / 2, ground, hueDrift + 0.3);
  // The hills are too far off for perspective: they slide past as the camera turns, and
  // stand on the horizon once it is behind.
  const foot = mix(ground, camera.horizon + 14 * size, view);
  const slide = view * width * 1.3;
  for (let x = 0; x < width; x += 2.5) {
    const far = x + slide + distance * 0.25 * (1 - view);
    const near = x + slide * 1.4 + distance * 0.5 * (1 - view);
    screen.dot(x, foot - (70 + 34 * Math.sin(far * 0.006) + 16 * Math.sin(far * 0.017)) * size, r, g, b, 0.17);
    screen.dot(x, foot - (34 + 20 * Math.sin(near * 0.009 + 2) + 8 * Math.sin(near * 0.023)) * size, r, g, b, 0.24);
  }

  /** A straight line in the world. */
  const line = (x0, up0, z0, x1, up1, z1, light) => {
    const a = project(x0, up0, z0);
    const c = project(x1, up1, z1);
    const seen = a.s && c.s ? light * haze((a.s + c.s) / 2) : 0;
    if (seen > 0.02) screen.curve(a.x, a.y, (a.x + c.x) / 2, (a.y + c.y) / 2, c.x, c.y, r, g, b, seen);
  };
  // From the side all lanes lie on top of each other, so only one is drawn; the others come
  // in with the depth.
  const depth = smooth(view * 4);
  const first = Math.floor(walk / 2 - width / 2 / cellWidth) - 1 - Math.ceil(view);
  const last = Math.ceil(walk / 2 + mix(width / 2, 2600 * size, view) / cellWidth) + 1;
  const parts = 8; // of a cell, every other one a dash on the road
  const edge = (LANES / 2) * camera.lane;
  for (let cell = first; cell <= last; cell++) {
    const start = cellX(cell);
    const end = cellX(cell + 1);
    line(start, -2, 0, end, -2, 0, 0.75 * (1 - depth));
    if (depth > 0) {
      for (let lane = 0; lane <= LANES; lane++) {
        const z = lane * camera.lane - edge;
        line(start, -2, z, end, -2, z, (lane % LANES ? 0.1 : 0.45) * depth);
        // Dashes, that rush by at speed.
        for (let i = 0; i < parts && run > 0.1; i += 2) {
          line(cellX(cell + i / parts), -2, z, cellX(cell + (i + 1) / parts), -2, z, (lane % LANES ? 0.5 : 0.6) * depth * run);
        }
      }
      // One line across per beat, coming toward the viewer.
      line(start, -2, -edge, start, -2, edge, (0.17 + music.pulse * 0.2) * depth);
      const middle = cellX(cell + 0.5);
      line(middle, -2, -edge, middle, -2, edge, (0.17 + music.pulse * 0.2) * depth * run);
      // Streaks of wind beside and above the road.
      for (let i = 0; i < 11 && run > 0.4; i++) {
        const x = cellX(cell + chance(cell, i + 40));
        const z = (chance(cell, i + 50) < 0.5 ? -1 : 1) * edge * (1.15 + chance(cell, i + 60) * 1.6);
        const up = (10 + chance(cell, i + 70) * 330) * size;
        line(x, up, z, x + cellWidth * 0.22, up, z, 1.3 * depth * (run - 0.4));
      }
    }
    // Pebbles in the earth show how fast the way goes by.
    for (let i = 0; i < 7 && depth < 1; i++) {
      screen.dot(cellX(cell + (i + chance(cell, i)) / 7), ground + 10 + chance(cell, i + 9) * 40, r, g, b, 0.35 * (1 - depth));
    }
    if (!isObstacle(cell)) continue;
    for (let lane = 0; lane < LANES; lane++) {
      // With depth, a row has gaps, and steps back so that the flowers stand out.
      const there = hasLane(cell, lane) ? 1 : 0;
      const light = mix(lane === MIDDLE_LANE ? 1 : 0, there * 0.55, depth);
      if (light > 0.02) drawObstacle(cell, lane, light, music, line, [r, g, b]);
    }
  }
}

/** A pipe, a crate or a mushroom, and the coin over it. A row of them crosses all lanes. */
function drawObstacle(cell, lane, light, music, line, [r, g, b]) {
  const x = cellX(cell + 0.5);
  const z = laneZ(lane);
  const at = project(x, 0, z);
  const seen = at.s ? light * haze(at.s) : 0;
  if (seen < 0.02) return;
  const { s } = at;
  const high = mix(34, 54, chance(cell, 1)) * size;
  const wide = mix(17, 25, chance(cell, 2)) * size;
  const look = Math.floor(chance(cell, 3) * 3);
  // Round things look the same from everywhere, so they are drawn facing the viewer.
  const flat = (x0, up0, x1, up1, x2, up2, k) => screen.curve(
    at.x + x0 * s, at.y - up0 * s, at.x + x1 * s, at.y - up1 * s, at.x + x2 * s, at.y - up2 * s, r, g, b, k * seen,
  );
  const straight = (x0, up0, x1, up1, k) => flat(x0, up0, (x0 + x1) / 2, (up0 + up1) / 2, x1, up1, k);
  if (look === 0) { // a pipe, whose opening shows once the camera looks down on it
    const lip = high * 0.7;
    const opening = 9 * size * view;
    for (const side of [-1, 1]) {
      straight(side * wide * 0.8, 0, side * wide * 0.8, lip, 0.8);
      straight(side * wide, high, side * wide, lip, 0.9);
    }
    flat(-wide, high, 0, high - opening, wide, high, 0.9);
    if (view > 0.05) flat(-wide, high, 0, high + opening * 2, wide, high, 0.7 * view);
    flat(-wide, lip, 0, lip - opening, wide, lip, 0.9);
    straight(-wide * 0.4, lip, -wide * 0.4, 0, 0.35);
  } else if (look === 1) { // a crate, a real box
    for (const face of [-1, 1]) {
      const k = (face < 0 ? 1 : view) * light;
      const far = z + face * wide * view;
      line(x - wide, high, far, x + wide, high, far, 0.9 * k);
      for (const side of [-1, 1]) {
        line(x + side * wide, high, far, x + side * wide, 0, far, 0.9 * k);
        line(x - side * wide, high, far, x + side * wide, 0, far, 0.45 * k * (1 - view));
        if (face < 0) line(x + side * wide, high, z - wide * view, x + side * wide, high, z + wide * view, 0.9 * light * view);
      }
    }
    // The planks on the side that faces the viewer from behind.
    for (const side of [-1, 1]) line(x - wide, high, z - side * wide, x - wide, 0, z + side * wide, 0.45 * light * view);
  } else { // a mushroom, that swells on the beat
    const cap = wide * (1.2 + music.pulse * 0.12);
    flat(-cap, high * 0.5, 0, high * 1.6, cap, high * 0.5, 0.95);
    straight(-cap, high * 0.5, cap, high * 0.5, 0.8);
    for (const side of [-1, 1]) straight(side * wide * 0.4, high * 0.5, side * wide * 0.4, 0, 0.7);
    for (const spot of [-0.45, 0, 0.45]) screen.dot(at.x + cap * spot * s, at.y - high * 0.76 * s, r, g, b, 0.9 * seen);
  }
  if (!taken.has(cell * LANES + lane)) { // the coin turns, once every two beats
    const turn = Math.cos(music.beat * Math.PI) * 22 * size * s;
    const y = at.y - (coinUp() + music.pulse * 5) * s;
    const tall = 15 * size * s;
    for (const side of [-1, 1]) screen.curve(at.x, y - tall, at.x + turn * side, y, at.x, y + tall, 1, 1, 1, 0.9 * seen);
  }
}

/** Two legs with feet. A foot on the ground stays where it is while the body passes over it. */
function drawLegs(flower, r, g, b, light) {
  // The little flower takes longer steps in time, and its legs are drawn to its size.
  const { reach = Math.min(cellWidth / 4, flower.leg * mix(0.6, 0.95, run)), small = 1 } = flower;
  const stride = flower === hero ? strides.hero : strides.others;
  const unit = size * small;
  for (const side of [0, 0.5]) {
    const cycle = (stride + side + flower.order * 0.5) % 1;
    const phase = cycle < 0 ? cycle + 1 : cycle;
    const stands = phase < 0.5;
    const swing = stands ? 1 - phase * 4 : smooth((phase - 0.5) * 2) * 2 - 1;
    const lift = stands ? 0 : Math.sin((phase - 0.5) * TAU) * mix(20, 40, run) * unit;
    const stand = (side ? 9 : -9) * unit;
    // In the air: one leg stretched ahead, the other behind.
    const leap = (side ? 26 : -30) * unit;
    const airborne = Math.min(1, flower.air * 3);
    const ahead = mix(mix(stand, swing * reach, going), leap, Math.min(1, flower.air * 1.4));
    const footUp = mix(lift * going, flower.up - flower.leg * (side ? 0.6 : 0.8), airborne);
    // Side by side across the way: seen from behind, that is what tells the legs apart.
    const z = laneZ(flower.lane) + (side ? 13 : -13) * unit * view;
    const hip = project(flower.x, flower.up, laneZ(flower.lane));
    const knee = project(flower.x + ahead / 2 + (10 + flower.crouch * 16) * unit, (flower.up + footUp) / 2, z);
    const foot = project(flower.x + ahead, footUp, z);
    if (!foot.s || !hip.s) return;
    for (const wide of small < 0.5 ? [0] : [0, 3 * foot.s]) screen.curve(hip.x + wide, hip.y, knee.x + wide, knee.y, foot.x + wide, foot.y - 2, r, g, b, light * 0.8);
    // Shoes: long from the side, short and round from behind.
    const heel = mix(3 * small, 6 * unit, view) * foot.s;
    for (const high of small < 0.5 ? [1] : [1, 5]) {
      const toe = mix((high > 1 ? 9 : 14) * unit, 7 * unit, view) * foot.s;
      screen.curve(foot.x - heel, foot.y - high * foot.s, foot.x + 2, foot.y - high * foot.s, foot.x + toe, foot.y - high * foot.s, r, g, b, light);
    }
  }
}

function draw(dt, music) {
  screen.begin(dt);

  for (const star of stars) {
    const twinkle = 0.6 + 0.4 * Math.sin(clock * 1.3 + star.phase) + music.high * 0.5 * Math.max(0, Math.sin(clock * 5 + star.phase * 3));
    screen.dot(star.x, star.y, 1, 1, 1, star.shade * twinkle);
  }

  drawWay(music);

  // Grass, in waves that travel across the window once a bar.
  const shift = distance;
  const field = blades.length * 5;
  for (const blade of blades) {
    const x = (((blade.x - shift) % field) + field) % field;
    const wave = Math.sin(x * 0.009 - (music.beat * Math.PI) / 2 + blade.phase * 0.12);
    const root = project(x, 0, blade.across * camera.lane);
    const light = root.s ? blade.shade * haze(root.s) * (1 - view * 0.5) : 0;
    if (light < 0.02) continue;
    const distance = (root.x - pointer.x) / 200;
    const bend = (wave * mix(4, 10, music.low) + pointer.wind * 0.03 * Math.exp(-distance * distance)) * root.s;
    const tall = blade.tall * root.s;
    const [r, g, b] = tintAt(root.x, ground, hueDrift + 0.3);
    screen.curve(root.x, root.y, root.x, root.y - tall * 0.6, root.x + bend, root.y - tall * (1 + music.pulse * 0.12), r, g, b, light);
  }

  // The far ones first: from the side by their given depth, from behind by the real one.
  const near = (flower) => mix(flower.depth, flower.scale, view);
  [...flowers].sort((a, b) => near(a) - near(b)).forEach((flower) => {
    if (flower.seen < 0.02) return;
    const { tipX, tipY, depth, grown, scale } = flower;
    const { x, y } = project(flower.x, flower.up, laneZ(flower.lane));
    const lit = Math.exp(-((tipX - pointer.x) ** 2 + (tipY - pointer.y) ** 2) / 52000) * pointer.pull;
    const light = (mix(mix(0.5, 0.92, (depth - 0.6) / 0.4), clamp(scale * 1.15, 0.55, 1), view) * mix(0.55, 1.3, flower.level) + lit * 0.3) * flower.seen;
    const own = hueDrift + flower.order * 0.19;
    const [r, g, b] = tintAt(tipX, tipY, own);
    const bendY = mix(y, tipY, 0.62);
    drawLegs(flower, r, g, b, light);
    screen.curve(x, y, x, bendY, tipX, tipY, r, g, b, light * 0.62);
    if (depth > 0.8 || view > 0.5) screen.curve(x + 3.5, y, x + 3.5, bendY, tipX, tipY, r, g, b, light * 0.4);
    // Two leaves, that swing like arms and go up in a jump.
    for (const side of [-1, 1]) {
      const at = side < 0 ? 0.34 : 0.5;
      const leafX = mix(x, tipX, at * at);
      const leafY = mix(y, tipY, at);
      const arm = Math.sin(strides.others * TAU + flower.order * Math.PI) * side * mix(0.22, 0.4, run) * going * (1 - flower.air) + flower.air * 0.5;
      const long = flower.radius * 0.8 * grown * scale;
      screen.leaf(leafX, leafY, side * long, -long * (0.35 + arm + music.pulse * 0.08 + side * flower.lean * 0.003), r, g, b, light * 0.6);
    }
    const head = flower.radius * scale * mix(0.16, 1, Math.min(1.25, flower.open)) * mix(...BLOOM, flower.level);
    if (flower.open <= 0.03) return;
    const round = flower.kind === TULIP || flower.kind === DANDELION;
    screen.flower(flower, tipX, tipY, head, flower.angle, flower.squash, r, g, b, light, round ? 1 : flower.turn);
    // The back of a flower: the darker leaves that hold it.
    if (!round && flower.turn < 0) {
      screen.flower({ kind: LILY, petals: 6 }, tipX, tipY, head * 0.42, flower.angle, flower.squash, r, g, b, light * 0.5, flower.turn);
    }
  });

  for (const blossom of blossoms) {
    const p = blossom.age / blossom.life;
    const [r, g, b] = tintAt(blossom.x, blossom.y, blossom.hue);
    screen.flower(blossom, blossom.x, blossom.y, blossom.radius * smooth(p * 5) * (1 + music.pulse * 0.2), blossom.angle, 0.9, r, g, b, 0.85 * (1 - p) ** 0.8);
  }

  drawHero(music);

  for (const rocket of rockets) {
    const p = rocket.age / rocket.flight;
    const c = color(rocket.hue);
    const k = smooth(p * 1.3);
    screen.flower(rocket, rocket.x, rocket.y, rocket.radius * mix(1, 0.4, smooth(p)), rocket.angle, 0.92, mix(1, c[0], k), mix(1, c[1], k), mix(1, c[2], k), 1);
  }

  for (let i = 0; i < MAX_SPARKS; i++) {
    const p = spark.age[i] / spark.life[i];
    if (p >= 1) continue;
    const c = color(spark.hue[i] + p * 0.05);
    const hot = Math.max(0, 1 - spark.age[i] * 5);
    let glow = spark.glow[i] * (1 - p) ** 0.9;
    if (p > 0.55) glow *= 0.65 + 0.35 * Math.sin(clock * 22 + i * 2.4);
    screen.ember(spark.x[i], spark.y[i], mix(c[0], 1, hot), mix(c[1], 1, hot), mix(c[2], 1, hot), glow);
  }

  screen.end();
}

// ---------------------------------------------------------------- loop

let lastFrame = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = (now - lastFrame) / 1000;
  lastFrame = now;
  const dt = clamp(elapsed, 0.001, 0.05);
  clock += dt;
  if (!song.paused) {
    // currentTime moves in steps; run on our own clock and lean toward it.
    time += Math.min(elapsed, 0.25);
    const off = song.currentTime - time;
    time = Math.abs(off) > 0.15 ? song.currentTime : time + off * 0.06;
    const beat = Math.floor(beatAt(time));
    // After a seek or a hidden tab, go on from here instead of catching up.
    if (beat !== lastBeat && beat >= 0) onBeat(beat);
    lastBeat = beat;
  }
  const music = listen();
  move(dt, music);
  draw(dt, music);
  if (screen.adapt(elapsed)) layout();
  document.body.classList.toggle('idle', !song.paused && clock - pointer.moved > CONTROLS_REST);
}

function layout() {
  width = innerWidth;
  height = innerHeight;
  screen.resize(width, height);
  plant();
  showPosition();
}

// ---------------------------------------------------------------- player

const clockText = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const songLength = () => (Number.isFinite(song.duration) ? song.duration : 243.24);
const ruler = document.createElement('canvas').getContext('2d');

/** Draws the seek bar in characters: =====*-----, with a flower where the fireworks peak. */
function showPosition() {
  const bar = $('bar');
  ruler.font = getComputedStyle(bar).font;
  const cells = Math.max(4, Math.floor(bar.clientWidth / ruler.measureText('=').width));
  const at = Math.round((song.currentTime / songLength()) * (cells - 1));
  const peaks = PEAKS.map((peak) => Math.round((peak / songLength()) * (cells - 1)));
  bar.textContent = Array.from({ length: cells }, (_, i) => {
    if (i === at) return '@';
    if (peaks.includes(i)) return '*';
    return i < at ? '=' : '-';
  }).join('');
  $('elapsed').textContent = clockText(song.currentTime);
  $('total').textContent = clockText(songLength());
  $('seek').value = song.currentTime;
  $('seek').setAttribute('aria-valuetext', `${clockText(song.currentTime)} of ${clockText(songLength())}`);
}

/** @param {boolean} asked whether the visitor pressed something, or the page tries by itself */
async function play(asked) {
  try {
    await song.play();
  } catch (error) {
    // Browsers refuse sound before the first click; the play button is there for that.
    // An AbortError is only a pause that came before the song had started.
    if (asked && error.name !== 'AbortError') $('message').textContent = 'The song could not be played. Check the connection and try again.';
  }
}

const toggle = () => (song.paused ? play(true) : song.pause());

function seekTo(seconds) {
  song.currentTime = clamp(seconds, 0, songLength() - 0.1);
  time = song.currentTime;
  rockets = [];
  showPosition();
}

$('start').addEventListener('click', () => { play(true); $('start').blur(); });
$('toggle').addEventListener('click', toggle);
$('seek').addEventListener('input', (event) => seekTo(Number(event.target.value)));
$('mute').addEventListener('click', () => {
  song.muted = !song.muted;
  $('mute').setAttribute('aria-pressed', song.muted);
});
if (document.fullscreenEnabled) {
  $('full').addEventListener('click', () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => {});
  });
} else {
  $('full').hidden = true;
  $('full').style.display = 'none';
}

song.addEventListener('play', () => {
  document.body.classList.add('playing');
  $('toggle').textContent = 'pause';
  lastBeat = -1;
});
song.addEventListener('pause', () => { $('toggle').textContent = 'play'; });
song.addEventListener('ended', () => {
  time = 0;
  $('message').textContent = 'The garden is quiet again.';
  $('start').textContent = '[ play again ]';
  document.body.classList.remove('playing');
});
for (const type of ['timeupdate', 'loadedmetadata']) song.addEventListener(type, showPosition);

addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  pointer.moved = clock;
  const onControl = event.target.closest?.('button, a, input');
  if (event.key === ' ' && !onControl) { event.preventDefault(); toggle(); }
  else if (event.key === 'ArrowRight' && !onControl) seekTo(song.currentTime + 5);
  else if (event.key === 'ArrowLeft' && !onControl) seekTo(song.currentTime - 5);
  else if (event.key === 'm') $('mute').click();
  else if (event.key === 'f' && !$('full').hidden) $('full').click();
});

addEventListener('pointermove', (event) => {
  const distance = Math.hypot(event.clientX - pointer.tx, event.clientY - pointer.ty);
  pointer.tx = event.clientX;
  pointer.ty = event.clientY;
  pointer.moved = clock;
  // Every so often along the way, the pointer drops a small blossom.
  pointer.trail += Math.min(distance, 120);
  if (pointer.trail > 70 && blossoms.length < 36 && !REDUCED.matches) {
    pointer.trail = 0;
    blossoms.push({
      x: event.clientX, y: event.clientY, kind: Math.random() < 0.6 ? DAISY : LILY, petals: 5 + Math.floor(random(3)),
      radius: random(30, 15), angle: random(TAU), spin: random(1.4, -1.4), phase: random(TAU),
      vx: random(26, -26), vy: random(34, 8), age: 0, life: random(3, 1.8), hue: pickHue(),
    });
  }
});

stage.addEventListener('pointerdown', (event) => {
  const aim = { x: event.clientX, y: event.clientY };
  pointer.tx = aim.x;
  pointer.ty = aim.y;
  pointer.moved = clock;
  let flight = 0.8;
  if (!song.paused) {
    const next = BEATS.find((beat) => beat > time + 0.45);
    if (next) flight = next - time;
  }
  launch(flight, aim, 1.05);
});

addEventListener('resize', layout);
pointer.x = pointer.tx = innerWidth / 2;
pointer.y = pointer.ty = innerHeight / 3;
layout();
requestAnimationFrame((now) => { lastFrame = now; frame(now); });
play(false);
