/* DIY Spaceship, the game, and the deck that plays it: the song's words come down from the
 * sky as invaders (the title in the intro, then every sung line, the word being sung lit
 * orange), flaky monsters swoop across the top, and in the parts without words a wave of them
 * marches in. The one defense is the laser cutter on its gantry rail: hold fire for a beam
 * that cuts what it hits in two (the plywood you hide behind as well, so mind the aim); the
 * beam heats the laser tube, and an overheated tube needs a moment to cool down. Everything
 * runs on the song's beat, and a round lasts as long as the song. Plain canvas 2D. */

import { BEATS_PER_BAR, DOWNBEAT_PHASE, beatAt, timeOfBeat } from './spaceship-beats.js';
import { initExport } from './spaceship-export.js';
import { loadLyrics } from './spaceship-lyrics.js';
import { StemPlayer } from './spaceship-player.js';

/** The screen in the console, 4:3. Sizes, speeds and places below are for this one. */
const BASE_W = 640;
const BASE_H = 480;
/** No screen is narrower than this in game pixels: an upright one gets taller instead. */
const MIN_W = 400;
/** The shapes the game takes on (width / height), from an upright phone to a very wide screen. */
const MIN_ASPECT = 0.44;
const MAX_ASPECT = 2.4;
/** A smaller change of shape than this is not worth a new layout (a phone's address bar, say). */
const SAME_ASPECT = 0.015;
/** The canvas draws at most this many pixels per game pixel (3 = 1920 wide), however big. */
const MAX_SCALE = 3;
/** Longest step of one frame, in seconds, so a stalled tab does not teleport the monsters. */
const MAX_STEP = 0.05;
const TAU = Math.PI * 2;

const HEAD_W = 40;
const HEAD_H = 28;
const HEAD_SPEED = 280;

/** On the touch screen: a finger that moves this far (CSS px) sideways swipes, else it taps. */
const SWIPE_SLOP = 8;
/** The cutter goes this much farther than the finger, so a thumb reaches the whole rail. */
const SWIPE_GAIN = 1.25;
/** It is this much faster after a finger than with the keys, or it would trail behind. */
const SWIPE_SPEED = 2;
/** A tap cuts for this long (seconds): enough for any one monster in the beam. */
const TAP_CUT = 0.3;
/** A finger resting this long (ms) without a swipe keeps cutting until it lifts. */
const HOLD_MS = 200;
/** In full screen a tap in this top share of the game brings the deck back and does not cut. */
const DECK_TAP_SHARE = 0.2;

/** Hit points the beam burns per second: a monster has 1 (the top row 1.5), a flyer 2. */
const BEAM_DAMAGE = 7;
/** Tube heat per second of firing; at 1 the tube is overheated. */
const HEAT_UP = 0.75;
const HEAT_DOWN = 0.55;
/** An overheated tube fires again once it has cooled below this. */
const HEAT_RESUME = 0.35;

const CELL_X = 56;
const CELL_Y = 44;
const MONSTER_W = 34;
const MONSTER_H = 26;
const FORMATION_TOP = 86;
const FORMATION_STEP = 10;
const EDGE = 14;
const DROP = 16;
/** The song's length, for when it does not load: a round lasts as long as the song. */
const SONG_LENGTH = 126.76;
/** A step lands in this share of its beat and then holds: a snappy move, like a dance step. */
const STEP_SNAP = 0.25;
/** The monsters hop this high on their beat (every other column on the off-beat) and sway. */
const BOUNCE = 4;
const SWAY = 0.12;
/**
 * The song's parts, one wave each, coming in on their downbeat (a beat of the grid in
 * spaceship-beats.js) shortly before their singing. A part with words brings its words, falling
 * this many px a beat (rain); the instrumental and the finale, which have none, bring a
 * formation of monsters (rows, its march step in px). Later parts are harder: faster, and a higher chance to fire on a beat (fire); in
 * the loud ones, also on the off-beat eighths. The short names are for small screens.
 */
const SECTIONS = [
  { name: 'Intro', short: 'In', beat: 0, rain: 7, fire: 0.35 },
  { name: 'Verse 1', short: 'V1', beat: 35, rain: 8, fire: 0.45 },
  { name: 'Chorus', short: 'Ch', beat: 51, rain: 9, fire: 0.6, offbeat: true },
  { name: 'Verse 2', short: 'V2', beat: 83, rain: 8, fire: 0.55 },
  { name: 'Chorus', short: 'Ch', beat: 115, rain: 9, fire: 0.7, offbeat: true },
  { name: 'Outro', short: 'Out', beat: 131, rain: 10, fire: 0.7, offbeat: true },
  { name: 'Instrumental', short: 'Inst', beat: 151, rows: 4, step: 13, fire: 0.75, offbeat: true },
  { name: 'Finale', short: 'Fin', beat: 179, rows: 3, step: 14, fire: 0.8, offbeat: true },
].map((section) => ({ ...section, start: section.beat ? timeOfBeat(section.beat) : 0 }));
/** Off-beat shots are rarer than on-beat ones by this factor. */
const OFFBEAT_SHARE = 0.5;
/** The autopilot starts a burst of fire in this first share of an eighth note. */
const BURST_WINDOW = 0.25;
/**
 * The falling words: a line comes in at the top this many seconds before it is due and marches
 * down on the beat (its part's rain px a beat); one that reaches the plywood smashes into it.
 */
const RAIN_AHEAD = 3;
const RAIN_TOP = 96;
/**
 * Flyers: in the parts with words, flaky monsters swoop across the top of the sky, one
 * coming in at the start of a bar, at most a few at a time. They fire now and then.
 */
const FLYER_MAX = 3;
const FLYER_SPEED = 70;
const FLYER_TOP = 52;
const FLYER_SWOOP = 7;
const FLYER_HP = 2;
const FLYER_POINTS = 50;
/** A flyer's chance to fire on a beat, a share of the part's. */
const FLYER_FIRE = 0.25;
/** A landed line knocks out this many rows of the plywood under it. */
const RAIN_SMASH_ROWS = 3;
/** The autopilot cuts through its plywood for a line this close (px) to landing. */
const RAIN_URGENT = 140;
/** How much better another target must be for the autopilot to turn away from its own. */
const TARGET_LOYALTY = 80;
/** The autopilot fires at a word from this close (px) to its aim, and aims this far inside it. */
const WORD_REACH = 5;
/** It steps out of the way of a ray this many seconds from hitting it, and only walks into the
 * way of one further off than that by the margin (else it would go back and forth). */
const DODGE_TIME = 0.9;
const DODGE_MARGIN = 0.3;
/** The share of a part's fire chance the words fire with. */
const RAIN_FIRE = 0.6;
/**
 * The intro's words: the title, coming down like the lyrics (and cut like them), at these
 * times of the song. Not sung, so never orange.
 */
const TITLE_LINES = [
  { start: 4, end: 7.5, text: 'The Flaky Test Monster' },
  { start: 9.5, end: 11.5, text: 'Presents' },
  { start: 14, end: 18.5, text: 'Save the world with DIY' },
].map((line) => ({ ...line, title: true }));
/** Points for clearing a wave before its part of the song is over, per wave number. */
const CLEAR_BONUS = 100;
/** Points for each laser cutter left when the song ends. */
const VICTORY_BONUS = 500;
const ROW_POINTS = [40, 30, 20, 10];

const BOLT_SPEED = 150;
/** Rays on their way at once, at most: this many, and one more every other part. */
const BOLTS_BASE = 2;
const BOLT_W = 6;
const BOLT_H = 14;

const MOTHER_W = 46;
const MOTHER_H = 36;
const MOTHER_Y = 38;
const MOTHER_SPEED = 90;
const MOTHER_HP = 2;
const MOTHER_POINTS = [100, 150, 200, 300];
/** Seconds between motherships, at random in this range; one enters at the start of a bar. */
const MOTHER_GAP = [14, 24];

const SHIELD_COLS = 18;
const SHIELD_ROWS = 6;
const SHIELD_CELL = 4;
/** Seconds of beam it takes to cut through one cell of plywood. */
const CELL_BURN = 0.06;

/** The words' size: the biggest that fits a line across the sky, down to the smallest. */
const LYRIC_SIZE = 22;
const LYRIC_BIG_SIZE = 26;
const LYRIC_MIN_SIZE = 14;
const LYRIC_MARGIN = 14;
/** The distance between the two rows of a wrapped line, in its letters' size. */
const LYRIC_ROW = 1;
/** The least distance from a line to the one before it, in its letters' size. */
const LINE_GAP = 1.35;
/** From this much more depth than the console's sky, long lines wrap (an upright screen)... */
const WRAP_DEPTH = 1.4;
/** ...and all lines fall this much faster, so only a few are in the sky at once. */
const WRAP_SPEED = 1.7;
/** Seconds of beam a word takes, and its points per letter (double while it is being sung). */
const WORD_HP = 0.12;
const WORD_POINTS = 5;
/** How visible a cut word's ghost is: it keeps the line readable but is plainly gone. */
const GHOST_ALPHA = 0.22;

/** Milliseconds without a move or tap before the full-screen deck fades away. */
const DECK_IDLE_MS = 2500;

/** The game's size and what follows from it: set by setWorld to the shape of the screen. */
let W;
let H;
let RAIL_Y;
/** Where the beam leaves the nozzle, on top of the cutter head. */
let BEAM_Y;
let SHIELD_Y;
/** A falling line that gets this low has landed. */
let RAIN_LAND_Y;
/** Monsters in a row of a wave, and sheets of plywood: as many as the width has room for. */
let COLS;
let SHIELD_COUNT;
/** How much wider the sky is than the console's, and how much further it is down to the
 * plywood. Speeds grow with them, so every screen plays the same in time with the song. */
let wider;
let deeper;

/** @param {number} aspect the screen's width / height */
function setWorld(aspect) {
  const shape = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect));
  W = Math.max(MIN_W, BASE_H * shape);
  H = W / shape;
  RAIL_Y = H - 48;
  BEAM_Y = RAIL_Y - HEAD_H - 8;
  SHIELD_Y = RAIL_Y - 80;
  RAIN_LAND_Y = SHIELD_Y - 6;
  COLS = Math.min(12, Math.max(5, Math.round(W / 80)));
  SHIELD_COUNT = Math.min(5, Math.max(2, Math.round(W / 200)));
  wider = W / BASE_W;
  deeper = (SHIELD_Y - RAIN_TOP) / (BASE_H - 128 - RAIN_TOP);
}
setWorld(BASE_W / BASE_H);

const LIVES = 3;
const INVULNERABLE = 2;
/** How long a wave's banner shows. */
const BANNER_TIME = 1.6;
const BEST_KEY = 'flaky-spaceship-best';
/** How long Play waits for the song to start before the game starts without it. */
const LOAD_TIMEOUT = 10000;

/** The canvas's lettering: the page's headline font (spaceship-1963.css loads it). */
const FONT = '"Archivo Black", Impact, "Arial Black", sans-serif';
/** The screen is black and white, but for two things: the word being sung is orange (only text
 * is), and the laser beam is red. */
const CREAM = '#f2f2f2';
const LASER = '#ff8a3d';
const SPARK = '#ffffff';
/** The laser beam, from its wide glow to its hot core. */
const BEAM_GLOW = 'rgb(255 32 32 / .3)';
const BEAM_RED = '#ff2020';
const BEAM_CORE = '#ff9a9a';

const KEYS = {
  ArrowLeft: 'left', a: 'left', A: 'left',
  ArrowRight: 'right', d: 'right', D: 'right',
  ' ': 'fire', ArrowUp: 'fire', w: 'fire', W: 'fire',
};
const PAUSE_KEYS = new Set(['p', 'P', 'Escape']);

const rand = (a, b) => a + Math.random() * (b - a);

/** A small seeded random generator, so the stars are in the same place on every visit. */
function seeded(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Whether a plywood sheet has a cell there: corners cut off, an arch at the bottom. */
function shieldCell(col, row) {
  const fromRight = SHIELD_COLS - 1 - col;
  if (row < 2 && (col + row < 2 || fromRight + row < 2)) return false;
  return !(row >= 4 && col >= 6 && col <= 11);
}

function makeShields() {
  return Array.from({ length: SHIELD_COUNT }, (_, i) => {
    const cells = new Uint8Array(SHIELD_COLS * SHIELD_ROWS);
    for (let r = 0; r < SHIELD_ROWS; r++) {
      for (let c = 0; c < SHIELD_COLS; c++) cells[r * SHIELD_COLS + c] = shieldCell(c, r) ? 1 : 0;
    }
    const x = Math.round((W * (i + 1)) / (SHIELD_COUNT + 1) - (SHIELD_COLS * SHIELD_CELL) / 2);
    return { x, cells, burn: new Float32Array(cells.length) };
  });
}

/** Turns a painted canvas black and white (the screen's look), once, after it is painted. */
function grayscale(canvas, c) {
  const image = c.getImageData(0, 0, canvas.width, canvas.height);
  const d = image.data;
  for (let i = 0; i < d.length; i += 4) {
    const y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    d[i] = d[i + 1] = d[i + 2] = y;
  }
  c.putImageData(image, 0, 0);
}

/** The sky, the planet, the hills and the makerspace: drawn once, then copied every frame. */
function paintBackground(c) {
  const sky = c.createLinearGradient(0, 0, 0, RAIL_Y);
  sky.addColorStop(0, '#06101c');
  sky.addColorStop(0.6, '#0f2f3d');
  sky.addColorStop(1, '#1d4a4f');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);

  const random = seeded(1961);
  for (let i = 0; i < 110 * ((W * H) / (BASE_W * BASE_H)); i++) {
    c.globalAlpha = 0.3 + random() * 0.7;
    c.fillStyle = random() < 0.15 ? '#ffd9a0' : '#ffffff';
    c.beginPath();
    c.arc(random() * W, random() * (RAIL_Y - 60), 0.4 + random() * 1.1, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;

  // A ringed planet: the ring's back half behind it, the front half over it.
  const [px, py, pr] = [W - 92, 118 * deeper, 42];
  c.lineWidth = 4;
  c.strokeStyle = 'rgb(244 233 200 / .55)';
  c.beginPath();
  c.ellipse(px, py, pr * 1.9, pr * 0.38, -0.35, Math.PI, TAU);
  c.stroke();
  const planet = c.createRadialGradient(px - 14, py - 16, 4, px, py, pr);
  planet.addColorStop(0, '#ffc48a');
  planet.addColorStop(0.55, '#e0603a');
  planet.addColorStop(1, '#6e2430');
  c.fillStyle = planet;
  c.beginPath();
  c.arc(px, py, pr, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgb(244 233 200 / .8)';
  c.beginPath();
  c.ellipse(px, py, pr * 1.9, pr * 0.38, -0.35, 0, Math.PI);
  c.stroke();

  // A small moon with craters, dim, as white words pass in front of it.
  c.save();
  c.translate(0, 168 * (deeper - 1));
  c.fillStyle = '#7c7f76';
  c.beginPath();
  c.arc(92, 168, 14, 0, TAU);
  c.fill();
  c.fillStyle = '#62655c';
  for (const [x, y, r] of [[87, 164, 3], [97, 172, 2.5], [95, 161, 1.5]]) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }
  c.restore();

  // Hills on the horizon.
  c.fillStyle = '#0b232b';
  c.beginPath();
  c.moveTo(0, RAIL_Y);
  const hills = [[0, 404], [60, 388], [130, 398], [200, 380], [280, 400], [360, 392], [440, 376], [520, 396], [590, 384], [640, 394]];
  for (const [x, y] of hills) c.lineTo(x * wider, y + H - BASE_H);
  c.lineTo(W, RAIL_Y);
  c.fill();

  // The makerspace: a workshop with a sawtooth roof and warm windows.
  const [bx, by, bw] = [W / 2 - 68, RAIL_Y - 34, 136];
  c.fillStyle = '#0f2a33';
  c.beginPath();
  c.moveTo(bx, RAIL_Y);
  c.lineTo(bx, by);
  for (let i = 0; i < 4; i++) {
    c.lineTo(bx + (i * bw) / 4, by - 14);
    c.lineTo(bx + ((i + 1) * bw) / 4, by);
  }
  c.lineTo(bx + bw, RAIL_Y);
  c.fill();
  c.fillStyle = '#ffcf6b';
  for (let i = 0; i < 6; i++) c.fillRect(bx + 10 + i * 21, by + 10, 9, 7);

  // Under the rail: the control panel the score sits on.
  c.fillStyle = '#05080c';
  c.fillRect(0, RAIL_Y + 8, W, H - RAIL_Y - 8);
}

/** The monsters' colour: the cream white of the pixel head's SVG. */
const MONSTER_FACE = '#f5f5f5';
/**
 * The Flaky Test Monster's head as an invader: the pixel head of
 * public/spaceship/media/flaky-test-monster-pixel.svg (71 x 55 pixels), its path copied here so
 * the canvas draws it without a request. One colour; the eyes, the mouth and the gaps in the
 * hair are holes, the sky shows through. On the beat it turns, mirrored, so its hair flips.
 */
const MONSTER_PATH = new Path2D(
  'M45 0h4v1h-4z M50 0h1v1h-1z M52 0h2v1h-2z M14 1h11v1h-11z M14 2h10v1h-10z M45 1h10v2h-10z ' +
  'M14 3h12v1h-12z M43 3h12v1h-12z M15 4h13v1h-13z M42 4h12v1h-12z M20 5h8v1h-8z M40 5h8v1h-8z ' +
  'M21 6h10v1h-10z M39 6h9v1h-9z M39 7h7v1h-7z M23 7h8v2h-8z M37 8h9v1h-9z M24 9h9v1h-9z ' +
  'M17 10h1v1h-1z M37 9h7v2h-7z M51 10h12v1h-12z M26 10h7v2h-7z M37 11h5v1h-5z ' +
  'M51 11h13v1h-13z M6 11h13v2h-13z M50 12h14v1h-14z M3 13h19v1h-19z M49 13h16v1h-16z ' +
  'M2 14h16v1h-16z M51 14h19v1h-19z M2 15h15v1h-15z M54 15h16v1h-16z M2 16h13v1h-13z ' +
  'M55 16h15v1h-15z M6 17h8v1h-8z M57 17h13v1h-13z M6 18h7v1h-7z M58 18h8v1h-8z M7 19h6v1h-6z ' +
  'M58 19h7v1h-7z M7 20h5v1h-5z M61 20h4v1h-4z M26 21h6v1h-6z M40 21h6v1h-6z M24 22h9v1h-9z ' +
  'M38 22h9v1h-9z M4 23h3v1h-3z M23 23h11v1h-11z M37 23h11v1h-11z M3 24h4v1h-4z ' +
  'M22 24h13v1h-13z M37 24h12v1h-12z M61 24h2v1h-2z M2 25h6v1h-6z M21 25h14v1h-14z ' +
  'M36 25h14v1h-14z M61 25h5v1h-5z M0 26h10v1h-10z M21 26h30v1h-30z M59 26h7v1h-7z ' +
  'M21 27h8v1h-8z M31 27h9v1h-9z M42 27h9v1h-9z M58 27h11v2h-11z M0 27h12v3h-12z ' +
  'M32 28h7v2h-7z M58 29h13v1h-13z M3 30h9v1h-9z M21 28h7v3h-7z M32 30h8v1h-8z M43 28h8v3h-8z ' +
  'M59 30h12v1h-12z M3 31h7v1h-7z M21 31h8v1h-8z M31 31h20v1h-20z M3 32h6v1h-6z M62 31h9v2h-9z ' +
  'M4 33h2v1h-2z M65 33h6v1h-6z M4 34h1v1h-1z M66 34h5v1h-5z M21 32h30v5h-30z M68 35h3v2h-3z ' +
  'M21 37h29v1h-29z M13 36h6v14h-6z M13 50h7v1h-7z M26 47h6v4h-6z M39 47h6v4h-6z ' +
  'M52 36h6v15h-6z M13 51h45v3h-45z M14 54h44v1h-44z',
);
const SPRITE_COLS = 71;
const SPRITE_ROWS = 55;
/** Sprite pixels per monster pixel in the cached images: sharp when the canvas is scaled up. */
const SPRITE_ZOOM = 6;
const sprites = new Map();

/** The head as an image, made once per colour and side (1 is mirrored). */
function monsterSprite(face, frameIndex) {
  const key = `${face}|${frameIndex}`;
  if (sprites.has(key)) return sprites.get(key);
  const canvas = document.createElement('canvas');
  canvas.width = SPRITE_COLS * SPRITE_ZOOM;
  canvas.height = SPRITE_ROWS * SPRITE_ZOOM;
  const c = canvas.getContext('2d');
  if (frameIndex) {
    c.translate(canvas.width, 0);
    c.scale(-1, 1);
  }
  c.scale(SPRITE_ZOOM, SPRITE_ZOOM);
  c.fillStyle = face;
  c.fill(MONSTER_PATH);
  sprites.set(key, canvas);
  return canvas;
}

/**
 * The Flaky Test Monster's head, in the box (x, y, w, h).
 * @param {CanvasRenderingContext2D} c
 * @param {string} face its colour (cream white)
 * @param {number} t the beat count: it turns (mirrored) with it
 */
function drawMonster(c, x, y, w, h, face, t) {
  const sprite = monsterSprite(face, Math.floor(t) & 1);
  const smooth = c.imageSmoothingEnabled;
  c.imageSmoothingEnabled = false;
  c.drawImage(sprite, x, y, w, h);
  c.imageSmoothingEnabled = smooth;
}

/**
 * Sets up the game in its section of the page.
 * @param {HTMLElement} root the element with data-game-root: the console (screen and deck),
 *   the pad, the lyrics dialog and the status line; data-music and data-vocals are the song's
 *   two stems
 */
function initGame(root) {
  const canvas = root.querySelector('canvas');
  const screen = root.querySelector('[data-screen]');
  const screenKicker = root.querySelector('[data-screen-kicker]');
  const screenTitle = root.querySelector('[data-screen-title]');
  const screenText = root.querySelector('[data-screen-text]');
  const startButton = root.querySelector('[data-start]');
  const status = root.querySelector('[data-status]');
  const loadingBar = root.querySelector('[data-loading]');
  const playButton = root.querySelector('[data-play]');
  const pauseButton = root.querySelector('[data-pause]');
  const stopButton = root.querySelector('[data-stop]');
  const lyricsButton = root.querySelector('[data-lyrics]');
  const lyricsDialog = root.querySelector('[data-lyrics-dialog]');
  const seekBar = root.querySelector('[data-seek]');
  const volume = root.querySelector('[data-volume]');
  const songClock = root.querySelector('[data-clock]');
  const deck = root.querySelector('[data-deck]');
  const autoButton = root.querySelector('[data-auto]');
  // The song: its two stems, the music and the lead vocal, played as one (spaceship-player.js).
  const song = root.dataset.music && root.dataset.vocals
    ? new StemPlayer({ music: root.dataset.music, vocals: root.dataset.vocals })
    : null;
  const vocalsKey = root.querySelector('[data-vocals-key]');

  /** Where the game draws: the page's canvas, or the video's while one is made. */
  let ctx = canvas.getContext('2d');
  let bg = document.createElement('canvas');
  let scale = 0;
  /** The picture has the counters (a video can go without). */
  let hud = true;
  /** A video is made: the game is on loan to it (see borrow). */
  let filming = false;
  /** Draws as many pixels as the canvas shows (sharp in full screen too), up to MAX_SCALE. */
  function fitCanvas() {
    if (filming) return;
    const shown = canvas.clientWidth || W;
    const next = Math.max(1, Math.min(MAX_SCALE, Math.round(((shown * (window.devicePixelRatio || 1)) / W) * 4) / 4));
    const [width, height] = [Math.round(W * next), Math.round(H * next)];
    if (next === scale && canvas.width === width && canvas.height === height) return;
    scale = next;
    sizeCanvas(width, height);
    if (!raf) draw();
  }

  /** Sizes the canvas in use and paints the sky for it. */
  function sizeCanvas(width, height) {
    const bgCtx = bg.getContext('2d');
    for (const context of [ctx, bgCtx]) {
      context.canvas.width = width;
      context.canvas.height = height;
      context.setTransform(width / W, 0, 0, height / H, 0, 0);
    }
    paintBackground(bgCtx);
    grayscale(bg, bgCtx);
  }

  /** Gives the game the shape of the screen; a round goes on in it. */
  function reshape(aspect) {
    const shape = Math.min(MAX_ASPECT, Math.max(MIN_ASPECT, aspect));
    if (Math.abs(shape / (W / H) - 1) < SAME_ASPECT) return;
    const [oldW, oldLand] = [W, wider];
    setWorld(shape);
    canvas.style.aspectRatio = `${W} / ${H}`;
    if (!g.monsters) return;
    g.x *= W / oldW;
    if (swipeGoal !== null) swipeGoal *= W / oldW;
    for (const f of g.flyers) f.x *= wider / oldLand;
    if (g.mother) g.mother.x *= W / oldW;
    // What was in the air has no place in the new sky; the rays going is a small mercy.
    Object.assign(g, { bolts: [], sparks: [], pieces: [], pops: [], letters: [], leaving: [], beamEnd: null });
    g.shields = makeShields().map((sheet, i) => (g.shields[i] ? { ...g.shields[i], x: sheet.x } : sheet));
    for (const line of g.rain) {
      const { words, ...layout } = layoutLine(line.cue);
      Object.assign(line, layout, { lag: 0, words: words.map((word, i) => ({ ...word, hp: line.words[i].hp, cut: line.words[i].cut })) });
    }
    if (g.monsters.length) {
      const cut = new Set(g.monsters.filter((s) => !s.alive).map((s) => `${s.row},${s.col}`));
      placeFormation();
      for (const s of g.monsters) if (cut.has(`${s.row},${s.col}`)) s.alive = false;
    }
  }

  const keys = { left: false, right: false, fire: false };
  /** The fingers on the game's screen, by pointer id. */
  const touches = new Map();
  /** Where on the rail the swipes send the cutter (null: nowhere), and when a tap's cut ends. */
  let swipeGoal = null;
  let tapEnd = 0;
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* private mode */ }

  const g = { state: 'title', t: 0 };
  /** Play was pressed and the song is still loading: the game waits for it. */
  let tuning = false;
  /** The autopilot flies the laser cutter, from the start; a game key takes over. A round it
   * flew any part of does not count as a best. */
  let autopilot = true;
  /** The song's lines with their times; empty until loaded, or if they do not load. */
  let lyrics = [];
  loadLyrics().then((cues) => { lyrics = cues; });
  /** What comes down as words: the title in the intro, then the lyrics. */
  const rainCues = () => [...TITLE_LINES, ...lyrics];

  /** @param {number} [time] where in the song the round starts */
  function newGame(time = song?.currentTime ?? 0) {
    Object.assign(g, {
      score: 0, wave: 1, lives: LIVES, x: W / 2, heat: 0, overheated: false, beamEnd: null,
      invulnerable: 0, sparks: [], pieces: [], pops: [], leaving: [], cleared: false, flyers: [], flyerBeat: null, rain: [], rainNext: 0, rainBeat: null,
      clock: time, lastEighth: null, burst: false, skipped: false, autoUsed: autopilot, cooling: false,
      letters: [], pulse: 0, target: null, moving: false,
    });
    g.wave = sectionAt(g.clock) + 1;
    makeWave();
  }

  /** The index of the part of the song at a time. */
  const sectionAt = (time) => SECTIONS.findLastIndex((section) => section.start <= time);
  const section = () => SECTIONS[g.wave - 1];

  /** A new part of the song: the monsters still there fly off, and its wave comes in. */
  function nextSection(index) {
    for (const s of g.monsters.filter((x) => x.alive)) {
      g.leaving.push({ x: monsterX(s), y: monsterY(s), row: s.row, vx: rand(-40, 40), vy: -rand(160, 260) });
    }
    g.wave = index + 1;
    // A formation needs the sky: the words still falling fly apart.
    if (section().rows) {
      for (const line of g.rain) {
        for (const word of line.words) if (!word.cut) scatter(word, line, word.x + rainSway(), rainY(line) + word.dy);
      }
      g.rain = [];
    }
    makeWave();
    announce(`Wave ${g.wave}: ${section().name}.`);
  }

  function makeWave() {
    g.cleared = false;
    placeFormation();
    g.bolts = [];
    g.mother = null;
    g.motherAt = g.clock + rand(...MOTHER_GAP);
    g.shields = makeShields();
    // No banner for the part: the dots under the rail show where the song is.
    g.bannerTime = 0;
  }

  /** The part's monsters in rows at the top of the sky, about to march. */
  function placeFormation() {
    g.monsters = [];
    // A part with words brings them instead of a formation (only those without words have one).
    const rows = section().rows ?? 0;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < COLS; col++) g.monsters.push({ row, col, hp: row === 0 ? 1.5 : 1, alive: true });
    }
    g.fx = (W - ((COLS - 1) * CELL_X + MONSTER_W)) / 2;
    g.fy = FORMATION_TOP + Math.min(g.wave - 1, 5) * FORMATION_STEP;
    // Each step moves the formation from (fromX, fromY) to (fx, fy), snapping in on the beat.
    g.fromX = g.fx;
    g.fromY = g.fy;
    g.stepAt = g.clock;
    g.stepLength = timeOfBeat(beats() + 1) - g.clock;
    g.nextStep = timeOfBeat(Math.floor(beats()) + 1);
    g.dir = 1;
  }

  /** Where the song is, in beats from its first beat. */
  const beats = () => beatAt(g.clock);
  /** Whether a beat is the first of its bar. */
  const downbeat = (beat) => (((beat - DOWNBEAT_PHASE) % BEATS_PER_BAR) + BEATS_PER_BAR) % BEATS_PER_BAR === 0;
  const fraction = (v) => v - Math.floor(v);
  /** How far the formation's current step has come, eased: fast in, then still. */
  const stepEase = () => {
    const k = Math.min(1, Math.max(0, (g.clock - g.stepAt) / (g.stepLength * STEP_SNAP)));
    return 1 - (1 - k) ** 3;
  };
  const formationX = () => g.fromX + (g.fx - g.fromX) * stepEase();
  const formationY = () => g.fromY + (g.fy - g.fromY) * stepEase();
  /** The hop of a monster on its beat: odd columns hop on the off-beat. */
  const hop = (col) => -BOUNCE * Math.sin(Math.PI * fraction(beats() + (col % 2) * 0.5));
  const monsterX = (s) => formationX() + s.col * CELL_X;
  const monsterY = (s) => formationY() + s.row * CELL_Y + hop(s.col);
  /** The underside of a monster's body, where the beam hits it. */
  const monsterBottom = (y, h) => y + h * 0.92;

  function announce(message) { status.textContent = message; }

  /** Whether another ray may be fired: a few at a time, a few more in later parts. */
  const roomForRay = () => g.bolts.length < BOLTS_BASE + Math.ceil(g.wave / 2);

  function sparks(x, y, count, color = SPARK, speed = 120) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = rand(0.3, 1) * speed;
      g.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: rand(0.25, 0.6), color });
    }
  }

  /** Cuts a monster in two along the beam: the halves tumble apart, the cut edge glowing. */
  function cutInTwo(x, y, w, h, cut) {
    for (const side of [-1, 1]) {
      g.pieces.push({
        x, y, w, h, cut: cut - x, side, dx: 0, dy: 0, rot: 0, life: 1,
        vx: side * rand(30, 70), vy: rand(-50, -10), vr: side * rand(1, 3),
      });
    }
    sparks(cut, y + h / 2, 16);
  }

  /** Points, shown where they were won. */
  function addScore(points, x, y, text = String(points)) {
    g.score += points;
    g.pops.push({ x, y, text, life: 1 });
  }

  /** A monster (of a wave, a flyer, the mothership) cut by the beam at bx: two halves, points. */
  function cutMonster(x, y, w, h, bx, points) {
    cutInTwo(x, y, w, h, bx);
    addScore(points, x + w / 2, y);
  }

  const lyricFont = (size) => `${size}px ${FONT}`;

  /** Splits words into the rows that fit the room: one, else two about as long; or null. */
  function breakRows(words, room, wrap) {
    const width = (row) => ctx.measureText(row.join(' ')).width;
    if (width(words) <= room) return [words];
    if (!wrap) return null;
    const widest = (rows) => Math.max(...rows.map(width));
    const splits = words.slice(1).map((_, i) => [words.slice(0, i + 1), words.slice(i + 1)]);
    const best = splits.sort((p, q) => widest(p) - widest(q))[0];
    return best && widest(best) <= room ? best : null;
  }

  /**
   * Lays a line out as words across the sky, shrunk to fit, on an upright screen (which has
   * the height for it) in two rows; each word can be cut. A line's place is its lowest row's.
   */
  function layoutLine(cue) {
    const text = cue.text.toUpperCase().split(' ');
    const room = W - 2 * LYRIC_MARGIN;
    const wrap = deeper > WRAP_DEPTH;
    let size = wrap || wider > 1.2 ? LYRIC_BIG_SIZE : LYRIC_SIZE;
    let rows = null;
    for (; ; size--) {
      ctx.font = lyricFont(size);
      rows = breakRows(text, room, wrap);
      if (rows || size === LYRIC_MIN_SIZE) break;
    }
    rows ??= [text];
    const space = ctx.measureText(' ').width;
    const words = [];
    rows.forEach((row, r) => {
      let x = (W - ctx.measureText(row.join(' ')).width) / 2;
      const dy = -(rows.length - 1 - r) * size * LYRIC_ROW;
      for (const word of row) {
        const w = ctx.measureText(word).width;
        words.push({ text: word, x, dy, w, sung: cue.words?.[words.length], hp: WORD_HP, cut: false });
        x += w + space;
      }
    });
    return { cue, words, size, top: RAIN_TOP + (rows.length - 1) * size * LYRIC_ROW };
  }

  /**
   * Whether a word is being sung right now, by its own time in the lyrics (the title's words
   * have none). Times do not overlap, so only one word on the screen is ever orange.
   */
  const singing = ({ sung }) => Boolean(sung) && g.clock >= sung.start && g.clock < sung.end;

  /**
   * A word cut: its points (double while it is being sung: on the beat), and its letters
   * tumbling down.
   * @param {number} left the word's left edge, as drawn
   * @param {number} y its middle
   */
  function shatter(word, line, left, y) {
    word.cut = true;
    const onBeat = singing(word);
    const points = word.text.replace(/[^A-Z0-9]/g, '').length * WORD_POINTS * (onBeat ? 2 : 1);
    addScore(points, left + word.w / 2, y - line.size / 2 - 4, onBeat ? `${points} ON BEAT` : String(points));
    scatter(word, line, left, y, onBeat);
    sparks(left + word.w / 2, y, 10, SPARK, 110);
  }

  /** A word's letters fly apart, orange if it was being sung. */
  function scatter(word, line, left, y, lit = false) {
    ctx.font = lyricFont(line.size);
    let x = left;
    for (const ch of word.text) {
      const w = ctx.measureText(ch).width;
      g.letters.push({ ch, x: x + w / 2, y, size: line.size, vx: rand(-60, 60), vy: rand(-140, -40), rot: 0, vr: rand(-6, 6), life: 1, lit });
      x += w;
    }
  }

  /** Knocks out the plywood in a box (a landing line, monsters flying through it). */
  function clearPlywood(left, top, right, bottom) {
    for (const sh of g.shields) {
      for (let i = 0; i < sh.cells.length; i++) {
        const cx = sh.x + (i % SHIELD_COLS) * SHIELD_CELL;
        const cy = SHIELD_Y + Math.floor(i / SHIELD_COLS) * SHIELD_CELL;
        if (cx + SHIELD_CELL > left && cx < right && cy + SHIELD_CELL > top && cy < bottom) sh.cells[i] = 0;
      }
    }
  }

  /** Where a falling line is: stepping down on the beat from where it came in. */
  function rainY(line) {
    const b = beats() - line.spawnBeat;
    const steps = Math.max(0, Math.floor(b)) + (b > 0 ? 1 - (1 - Math.min(1, fraction(b) / STEP_SNAP)) ** 3 : 0);
    return line.top + line.step * deeper * (deeper > WRAP_DEPTH ? WRAP_SPEED : 1) * steps - line.lag;
  }
  /** A falling line sways, and each word hops on its beat (every other on the off-beat). */
  const rainSway = () => 4 * Math.sin(Math.PI * beats());
  const rainHop = (i) => -2 * Math.sin(Math.PI * fraction(beats() + (i % 2) * 0.5));

  /** The next line to come in, from a time of the song on (after a jump, say). */
  function resetRain() {
    g.rain = [];
    const cues = rainCues();
    g.rainNext = cues.findIndex((cue) => cue.end > g.clock);
    if (g.rainNext < 0) g.rainNext = cues.length;
  }

  /** The falling words: lines come in, march down and fire on the beat, and land. */
  function updateRain() {
    const cues = rainCues();
    while (g.rainNext < cues.length && cues[g.rainNext].start - RAIN_AHEAD <= g.clock) {
      const cue = cues[g.rainNext++];
      if (cue.end <= g.clock) continue;
      const line = layoutLine(cue);
      // From when it was due in, not from now: after a jump it is as far down as it should be.
      line.lag = 0;
      line.spawnBeat = Math.ceil(beatAt(cue.start - RAIN_AHEAD));
      line.step = SECTIONS[sectionAt(cue.start)].rain ?? SECTIONS[0].rain;
      g.rain.push(line);
    }
    // Lines come down at their part's speed; one that would run into the line before it is held
    // back, and stays so, so the words never lie on top of each other.
    g.rain.forEach((line, i) => {
      const ahead = g.rain[i - 1];
      if (!ahead) return;
      const room = rainY(ahead) - (ahead.top - RAIN_TOP) - line.size * LINE_GAP - rainY(line);
      if (room < 0) line.lag -= room;
    });
    // A line whose words are all cut stays, as ghosts, until it has been sung.
    g.rain = g.rain.filter((line) => line.words.some((w) => !w.cut) || g.clock < line.cue.end);
    for (const line of [...g.rain]) {
      if (rainY(line) + line.size / 2 < RAIN_LAND_Y) continue;
      // Landed: the words still there smash into the plywood under them (the rays are what
      // costs a laser cutter).
      g.rain.splice(g.rain.indexOf(line), 1);
      if (line.words.every((w) => w.cut)) continue;
      const sway = rainSway();
      for (const word of line.words) {
        if (word.cut) continue;
        sparks(word.x + word.w / 2, RAIN_LAND_Y + word.dy, 8, CREAM, 120);
        clearPlywood(word.x + sway, SHIELD_Y, word.x + sway + word.w, SHIELD_Y + RAIN_SMASH_ROWS * SHIELD_CELL);
      }
      announce('A line landed on the plywood.');
    }
    if (!g.rain.length) return;
    const beat = Math.floor(beats());
    if (beat === g.rainBeat) return;
    g.rainBeat = beat;
    if (downbeat(beat)) g.pulse = 1;
    // On the beat, a word of the lowest line with words left (not just ghosts) may fire.
    const armed = g.rain.filter((line) => line.words.some((w) => !w.cut));
    if (!armed.length) return;
    const low = armed.reduce((a, b) => (rainY(b) > rainY(a) ? b : a));
    const words = low.words.filter((w) => !w.cut);
    if (roomForRay() && Math.random() < section().fire * RAIN_FIRE) {
      const word = words[Math.floor(Math.random() * words.length)];
      g.bolts.push({ x: word.x + word.w / 2 + rainSway(), y: rainY(low) + word.dy + low.size / 2 });
    }
  }

  function fireBeam(dt) {
    const bx = g.x;
    let hit = null;
    let hitY = -Infinity;
    const consider = (y, target) => {
      if (y < BEAM_Y && y > hitY) { hitY = y; hit = target; }
    };
    for (const s of g.monsters) {
      if (!s.alive) continue;
      const x = monsterX(s);
      if (bx > x + 3 && bx < x + MONSTER_W - 3) consider(monsterBottom(monsterY(s), MONSTER_H), { kind: 'monster', s });
    }
    const m = g.mother;
    if (m && bx > m.x + 4 && bx < m.x + MOTHER_W - 4) consider(monsterBottom(MOTHER_Y, MOTHER_H), { kind: 'mother' });
    for (const f of g.flyers) {
      if (bx > f.x + 3 && bx < f.x + MONSTER_W - 3) consider(monsterBottom(flyerY(f), MONSTER_H), { kind: 'flyer', f });
    }
    for (const b of g.bolts) {
      if (Math.abs(b.x - bx) < BOLT_W) consider(b.y + BOLT_H, { kind: 'bolt', b });
    }
    for (const line of g.rain) {
      const y = rainY(line);
      const sway = rainSway();
      line.words.forEach((word, i) => {
        if (!word.cut && bx >= word.x + sway && bx <= word.x + sway + word.w) consider(y + word.dy + rainHop(i) + line.size / 2, { kind: 'word', line, word, y: y + word.dy + rainHop(i), left: word.x + sway });
      });
    }
    for (const sh of g.shields) {
      const col = Math.floor((bx - sh.x) / SHIELD_CELL);
      if (col < 0 || col >= SHIELD_COLS) continue;
      for (let row = SHIELD_ROWS - 1; row >= 0; row--) {
        const i = row * SHIELD_COLS + col;
        if (sh.cells[i]) { consider(SHIELD_Y + (row + 1) * SHIELD_CELL, { kind: 'cell', sh, i }); break; }
      }
    }
    g.beamEnd = hit ? hitY : 0;
    if (!hit) return;
    if (Math.random() < 0.6) sparks(bx, hitY, 1, Math.random() < 0.5 ? SPARK : '#b5b5b5', 90);

    if (hit.kind === 'word') {
      hit.word.hp -= dt;
      if (hit.word.hp <= 0) shatter(hit.word, hit.line, hit.left, hit.y);
    } else if (hit.kind === 'monster') {
      const { s } = hit;
      s.hp -= BEAM_DAMAGE * dt;
      if (s.hp <= 0) {
        s.alive = false;
        cutMonster(monsterX(s), monsterY(s), MONSTER_W, MONSTER_H, bx, ROW_POINTS[s.row]);
      }
    } else if (hit.kind === 'flyer') {
      const { f } = hit;
      f.hp -= BEAM_DAMAGE * dt;
      if (f.hp <= 0) {
        g.flyers.splice(g.flyers.indexOf(f), 1);
        cutMonster(f.x, flyerY(f), MONSTER_W, MONSTER_H, bx, FLYER_POINTS);
      }
    } else if (hit.kind === 'mother') {
      m.hp -= BEAM_DAMAGE * dt;
      if (m.hp <= 0) {
        cutMonster(m.x, MOTHER_Y, MOTHER_W, MOTHER_H, bx, m.points);
        announce(`Mothership cut for ${m.points} points.`);
        g.mother = null;
        g.motherAt = g.clock + rand(...MOTHER_GAP);
      }
    } else if (hit.kind === 'bolt') {
      g.bolts.splice(g.bolts.indexOf(hit.b), 1);
      sparks(bx, hitY, 6, '#dddddd', 80);
    } else {
      hit.sh.burn[hit.i] += dt;
      if (hit.sh.burn[hit.i] >= CELL_BURN) hit.sh.cells[hit.i] = 0;
    }
  }

  /** A monster ray blows a ragged hole into the plywood. */
  function blast(sh, col, row) {
    for (let r = row - 2; r <= row + 2; r++) {
      for (let c = col - 2; c <= col + 2; c++) {
        if (r < 0 || r >= SHIELD_ROWS || c < 0 || c >= SHIELD_COLS) continue;
        const d = Math.hypot(r - row, c - col);
        if (d < 1.2 || (d < 2.3 && Math.random() < 0.5)) sh.cells[r * SHIELD_COLS + c] = 0;
      }
    }
  }

  /**
   * The formation steps on the song's grid: on every beat while most monsters are there, on
   * every half beat once half are gone, on every sixteenth for the last few. At an edge, the
   * step goes down instead and the direction turns.
   */
  function march(alive) {
    if (g.clock < g.nextStep) return;
    const share = alive.length / g.monsters.length;
    const division = share > 0.5 ? 1 : share > 0.15 ? 2 : 4;
    const now = beats();
    const length = (timeOfBeat(now + 1) - g.clock) / division;
    let minCol = COLS;
    let maxCol = -1;
    let maxRow = -1;
    for (const s of alive) {
      minCol = Math.min(minCol, s.col);
      maxCol = Math.max(maxCol, s.col);
      maxRow = Math.max(maxRow, s.row);
    }
    g.fromX = formationX();
    g.fromY = formationY();
    const step = section().step;
    const left = g.fx + minCol * CELL_X + g.dir * step;
    const right = g.fx + maxCol * CELL_X + MONSTER_W + g.dir * step;
    if (right > W - EDGE || left < EDGE) {
      g.dir = -g.dir;
      g.fy += DROP;
    } else {
      g.fx += g.dir * step;
    }
    g.stepAt = g.clock;
    g.stepLength = length;
    // The next step falls on the grid, wherever the clock is now (after a pause, say).
    g.nextStep = timeOfBeat((Math.floor(now * division) + 1) / division);
    // Monsters flying through the plywood crush it.
    for (const s of alive) {
      const x = monsterX(s);
      const y = monsterY(s);
      if (y + MONSTER_H >= SHIELD_Y) clearPlywood(x, y, x + MONSTER_W, y + MONSTER_H);
    }
    if (g.fy + maxRow * CELL_Y + MONSTER_H >= RAIL_Y - HEAD_H) gameOver('The monsters landed in the makerspace.');
  }

  /**
   * On each eighth note: on the beat a monster may fire (in the loud parts on the off-beat too,
   * less often), and at the start of a bar the sky flashes and the mothership may come.
   */
  function onEighth(eighth, alive) {
    if (!alive.length) return;
    const onTheBeat = eighth % 2 === 0;
    const beat = eighth / 2;
    const room = roomForRay();
    const chance = onTheBeat ? section().fire : section().offbeat ? section().fire * OFFBEAT_SHARE : 0;
    if (room && Math.random() < chance) alienFire(alive);
    if (!onTheBeat || !downbeat(beat)) return;
    g.pulse = 1;
    if (!g.mother && g.clock >= g.motherAt) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      g.mother = { x: dir > 0 ? -MOTHER_W : W, dir, hp: MOTHER_HP, points: MOTHER_POINTS[Math.floor(Math.random() * MOTHER_POINTS.length)] };
    }
  }

  function alienFire(alive) {
    const columns = [...new Set(alive.map((s) => s.col))];
    const col = columns[Math.floor(Math.random() * columns.length)];
    const shooter = alive.filter((s) => s.col === col).reduce((a, b) => (b.row > a.row ? b : a));
    g.bolts.push({ x: monsterX(shooter) + MONSTER_W / 2, y: monsterY(shooter) + MONSTER_H });
  }

  /** How fast the rays fall: faster in later parts, and as much as the sky is deeper. */
  const boltSpeed = () => (BOLT_SPEED + g.wave * 10) * deeper;

  function moveBolts(dt) {
    const speed = boltSpeed();
    const headLeft = g.x - HEAD_W / 2;
    for (let i = g.bolts.length - 1; i >= 0; i--) {
      const b = g.bolts[i];
      b.y += speed * dt;
      const tip = b.y + BOLT_H;
      let gone = false;
      if (tip >= SHIELD_Y && tip < SHIELD_Y + SHIELD_ROWS * SHIELD_CELL) {
        for (const sh of g.shields) {
          const col = Math.floor((b.x - sh.x) / SHIELD_CELL);
          const row = Math.floor((tip - SHIELD_Y) / SHIELD_CELL);
          if (col >= 0 && col < SHIELD_COLS && sh.cells[row * SHIELD_COLS + col]) {
            blast(sh, col, row);
            sparks(b.x, tip, 5, '#aaaaaa', 60);
            gone = true;
          }
        }
      }
      if (!gone && g.invulnerable <= 0 && tip > BEAM_Y && b.y < RAIL_Y && b.x + BOLT_W / 2 > headLeft && b.x - BOLT_W / 2 < headLeft + HEAD_W) {
        loseLife('A monster ray hit the laser cutter.', 'Hit!');
        return;
      }
      if (!gone && tip >= RAIL_Y) {
        sparks(b.x, RAIL_Y, 4, '#dddddd', 50);
        gone = true;
      }
      if (gone) g.bolts.splice(i, 1);
    }
  }

  /**
   * A laser cutter lost.
   * @param {string} reason why, if it was the last
   * @param {string} cry what to announce otherwise
   */
  function loseLife(reason, cry) {
    // In a video the last cutter always stands, so the clip gets to its end.
    if (!filming || g.lives > 1) g.lives--;
    sparks(g.x, RAIL_Y - HEAD_H / 2, 40, SPARK, 180);
    sparks(g.x, RAIL_Y - HEAD_H / 2, 20, '#dddddd', 140);
    g.bolts = [];
    g.invulnerable = INVULNERABLE;
    if (g.lives <= 0) gameOver(reason);
    else announce(`${cry} ${g.lives} ${g.lives === 1 ? 'laser cutter' : 'laser cutters'} left.`);
  }

  /** A flyer's place: across the sky, swooping up and down on the beat. */
  const flyerY = (f) => FLYER_TOP + FLYER_SWOOP * Math.sin(Math.PI * (beats() / 2 + f.phase));

  /** Flyers in the parts with words: a new one on a bar, they cross, fire now and then. */
  function moveFlyers(dt) {
    for (const f of g.flyers) f.x += f.dir * FLYER_SPEED * wider * dt;
    g.flyers = g.flyers.filter((f) => f.x > -MONSTER_W - 4 && f.x < W + 4);
    const beat = Math.floor(beats());
    if (beat === g.flyerBeat) return;
    g.flyerBeat = beat;
    if (section().rain && downbeat(beat) && g.flyers.length < FLYER_MAX) {
      const dir = Math.random() < 0.5 ? 1 : -1;
      g.flyers.push({ x: dir > 0 ? -MONSTER_W : W, dir, hp: FLYER_HP, phase: Math.random() });
    }
    for (const f of g.flyers) {
      if (roomForRay() && Math.random() < section().fire * FLYER_FIRE) {
        g.bolts.push({ x: f.x + MONSTER_W / 2, y: flyerY(f) + MONSTER_H });
      }
    }
  }

  function moveMother(dt) {
    if (!g.mother) return;
    g.mother.x += g.mother.dir * MOTHER_SPEED * wider * dt;
    if (g.mother.x > W + 4 || g.mother.x < -MOTHER_W - 4) {
      g.mother = null;
      g.motherAt = g.clock + rand(...MOTHER_GAP);
    }
  }

  /**
   * Moves effects along: gravity pulls them (up, if negative), they turn, and they fade; gone
   * when faded (or, without a fade, when off the top).
   */
  function drift(list, dt, gravity, fade, offset = false) {
    for (const p of list) {
      p.vy += gravity * dt;
      if (offset) {
        p.dx += p.vx * dt;
        p.dy += p.vy * dt;
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      if (p.vr) p.rot += p.vr * dt;
      if (fade) p.life -= dt * fade;
    }
    return list.filter((p) => (fade ? p.life > 0 : p.y > -60));
  }

  function moveEffects(dt) {
    g.sparks = drift(g.sparks, dt, 300, 1);
    g.pieces = drift(g.pieces, dt, 220, 0.9, true);
    g.letters = drift(g.letters, dt, 260, 0.8);
    g.leaving = drift(g.leaving, dt, -200, 0);
    for (const p of g.pops) {
      p.y -= 24 * dt;
      p.life -= dt;
    }
    g.pops = g.pops.filter((p) => p.life > 0);
  }

  /** Whether plywood stands in the column at x, at or below the height y. */
  function plywoodBelow(x, y) {
    for (const sh of g.shields) {
      const col = Math.floor((x - sh.x) / SHIELD_CELL);
      if (col < 0 || col >= SHIELD_COLS) continue;
      for (let row = SHIELD_ROWS - 1; row >= 0; row--) {
        if (sh.cells[row * SHIELD_COLS + col] && SHIELD_Y + (row + 1) * SHIELD_CELL > y) return true;
      }
    }
    return false;
  }

  /** Seconds until a ray reaches the cutter at x, or Infinity if it misses it or hits plywood. */
  function rayEta(b, x) {
    if (Math.abs(b.x - x) > HEAD_W / 2 + BOLT_W + 6 || plywoodBelow(b.x, b.y + BOLT_H)) return Infinity;
    return (BEAM_Y - (b.y + BOLT_H)) / boltSpeed();
  }

  /** How soon a ray would hit the cutter if it stood at x. */
  const danger = (x) => Math.min(...g.bolts.map((b) => rayEta(b, x)).filter((t) => t > -0.3), Infinity);

  /** The nearest place to cut a word from that has no plywood in the way, or else its middle. */
  function clearSpot(left, width) {
    let spot = null;
    for (let x = left + WORD_REACH; x <= left + width - WORD_REACH; x += SHIELD_CELL) {
      if (!plywoodBelow(x, 0) && (spot === null || Math.abs(x - g.x) < Math.abs(spot - g.x))) spot = x;
    }
    return spot ?? left + width / 2;
  }

  /**
   * The autopilot: it steps out of the way of rays, picks the lowest word or monster it can
   * reach without cutting its own plywood, and fires in bursts, so the tube never overheats.
   * @returns {{left: boolean, right: boolean, fire: boolean, distance?: number}} the keys it
   *   presses, and how far it wants to go
   */
  function pilot() {
    const out = { left: false, right: false, fire: false };
    if (g.heat > 0.85) g.cooling = true;
    else if (g.heat < 0.3) g.cooling = false;
    const canFire = !g.overheated && !g.cooling;
    const min = HEAD_W / 2 + 4;
    const max = W - HEAD_W / 2 - 4;
    const clampX = (x) => Math.min(max, Math.max(min, x));

    let goal = W / 2;
    let aimed = false;
    const alive = g.monsters.filter((s) => s.alive);
    const lowest = new Map();
    for (const s of alive) if (!lowest.has(s.col) || lowest.get(s.col).row < s.row) lowest.set(s.col, s);
    let bestScore = -Infinity;
    let best = null;
    let reach = 0;
    let through = false;
    /**
     * Weighs a target: lower and nearer is better, behind its own plywood worse, unless it is
     * worth cutting through (a line about to land).
     */
    const weigh = (target, cx, y, targetReach, { bonus = 0, cutThrough = false } = {}) => {
      // It finishes what it has started on, rather than turn to something hardly better.
      if (target === g.target) bonus += TARGET_LOYALTY;
      const blocked = plywoodBelow(cx, 0);
      const score = y * 1.5 + bonus - Math.abs(cx - g.x) * 0.5 - (blocked && !cutThrough ? 150 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = target;
        goal = cx;
        reach = targetReach;
        through = blocked && cutThrough;
      }
    };
    for (const s of lowest.values()) weigh(s, monsterX(s) + MONSTER_W / 2, monsterY(s), MONSTER_W / 2 - 8);
    // The flyers (high up, so they weigh little), aimed a little ahead of where they fly.
    for (const f of g.flyers) weigh(f, f.x + MONSTER_W / 2 + f.dir * 12, flyerY(f), MONSTER_W / 2 - 6);
    // The falling words: the lowest line with any left, word by word, before the next one.
    const sway = rainSway();
    const line = g.rain.find((l) => l.words.some((w) => !w.cut));
    if (line) {
      const y = rainY(line);
      const cutThrough = y > RAIN_LAND_Y - RAIN_URGENT;
      for (const word of line.words) {
        if (!word.cut) weigh(word, clearSpot(word.x + sway, word.w), y, WORD_REACH, { bonus: 40, cutThrough });
      }
    }
    g.target = best;
    if (g.mother) {
      const cx = g.mother.x + MOTHER_W / 2;
      if (Math.abs(cx - g.x) < 70 && cx > min && cx < max && !plywoodBelow(cx, 0)) goal = cx;
    }
    aimed = bestScore > -Infinity && Math.abs(goal - g.x) < reach;

    // A ray on its way: step aside, to whichever side is safe and nearer.
    if (danger(g.x) < DODGE_TIME) {
      let bestX = g.x;
      let bestSafety = danger(g.x);
      for (let d = 8; d <= 160; d += 8) {
        for (const x of [clampX(g.x - d), clampX(g.x + d)]) {
          const safety = danger(x);
          const reachable = Math.abs(x - g.x) / headSpeed() < Math.min(safety, DODGE_TIME);
          if (safety > bestSafety + 0.05 && reachable) { bestX = x; bestSafety = safety; }
        }
        if (bestSafety === Infinity) break;
      }
      goal = bestX;
      aimed = false;
    }
    const dx = goal - g.x;
    // Never walk into a ray on the way to the goal.
    const next = clampX(g.x + Math.sign(dx) * Math.min(24, Math.abs(dx)));
    // Aimed, it stands still, though the words sway; once it moves, it goes all the way.
    const slack = g.moving ? 0.5 : aimed ? reach : 3;
    g.moving = false;
    if (Math.abs(dx) > slack && (danger(next) > DODGE_TIME + DODGE_MARGIN || danger(next) >= danger(g.x))) {
      g.moving = true;
      out.left = dx < 0;
      out.right = dx > 0;
      out.distance = Math.abs(dx);
    }
    // Fire at a monster above, or burn away a ray right overhead.
    const rayAbove = g.bolts.some((b) => Math.abs(b.x - g.x) < BOLT_W && !plywoodBelow(b.x, b.y + BOLT_H));
    const wants = canFire && (aimed || rayAbove) && (through || !plywoodBelow(g.x, 0));
    // A burst starts on an eighth note, in time with the music (a ray overhead cannot wait).
    if (!wants) g.burst = false;
    else if (!g.burst && (rayAbove || fraction(beats() * 2) < BURST_WINDOW)) g.burst = true;
    out.fire = wants && g.burst;
    return out;
  }

  /** The cutter keeps its speed on a narrow rail, and is faster on a longer one. */
  const headSpeed = () => HEAD_SPEED * Math.max(1, wider);

  const onRail = (x) => Math.min(W - HEAD_W / 2 - 4, Math.max(HEAD_W / 2 + 4, x));

  /** What the player's keys and fingers ask for, in the form the autopilot's answer has. */
  function handInput() {
    for (const touch of touches.values()) {
      if (touch.swiping || touch.holding || touch.forDeck || performance.now() - touch.since < HOLD_MS) continue;
      touch.holding = true;
      tapEnd = g.t + TAP_CUT;
      takeOver();
    }
    const fire = keys.fire || g.t < tapEnd || [...touches.values()].some((touch) => touch.holding);
    if (keys.left || keys.right) swipeGoal = null;
    if (swipeGoal === null) return { left: keys.left, right: keys.right, fire };
    const way = onRail(swipeGoal) - g.x;
    if (!way) swipeGoal = null;
    return { left: way < 0, right: way > 0, fire, distance: Math.abs(way), speed: SWIPE_SPEED };
  }

  function update(dt) {
    // The hand first: a finger resting on the screen takes over from the autopilot, and a tap
    // gets its whole cut, the frame it starts in included.
    const hand = handInput();
    g.t += dt;
    // The song is the clock; without it (not loaded, or ended) the game keeps the same time.
    // (Only once it really sounds: while it loads, the game keeps time itself.)
    g.clock = song && !song.paused && song.readyState >= 4 ? song.currentTime : g.clock + dt;
    g.invulnerable = Math.max(0, g.invulnerable - dt);
    g.bannerTime = Math.max(0, g.bannerTime - dt);
    g.pulse = Math.max(0, (g.pulse ?? 0) - dt * 2);
    if (autopilot) g.autoUsed = true;
    const input = autopilot ? pilot() : hand;

    const move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    // The autopilot stops right at its goal: a whole step past it and back again would shake,
    // most of all at 30 frames a second (an iPhone in Low Power Mode).
    const step = Math.min(headSpeed() * (input.speed ?? 1) * dt, input.distance ?? Infinity);
    g.x = onRail(g.x + move * step);

    let firing = false;
    if (g.overheated) {
      g.heat -= HEAT_DOWN * dt;
      if (g.heat <= HEAT_RESUME) g.overheated = false;
    } else if (input.fire) {
      g.heat += HEAT_UP * dt;
      firing = true;
      if (g.heat >= 1) {
        g.heat = 1;
        g.overheated = true;
        firing = false;
      }
    } else {
      g.heat = Math.max(0, g.heat - HEAT_DOWN * dt);
    }
    if (firing) fireBeam(dt);
    else g.beamEnd = null;

    // The waves follow the song: a new part brings its wave, cleared or not.
    const part = sectionAt(g.clock);
    if (part + 1 !== g.wave) nextSection(part);
    updateRain();
    if (g.state !== 'playing') return;
    moveFlyers(dt);
    if (g.monsters.length) {
      const alive = g.monsters.filter((s) => s.alive);
      if (!alive.length) {
        if (!g.cleared) {
          // Cleared before the part is over: a bonus, and a clear sky until the next part.
          g.cleared = true;
          const bonus = CLEAR_BONUS * g.wave;
          g.score += bonus;
          g.bolts = [];
          g.mother = null;
          const next = SECTIONS[g.wave];
          g.banner = `+${bonus}`;
          g.bannerTime = BANNER_TIME;
          announce(`Wave ${g.wave} cleared, ${bonus} points.${next ? ` Next: ${next.name}.` : ''}`);
        }
      } else {
        const eighth = Math.floor(beats() * 2);
        if (eighth !== g.lastEighth) {
          g.lastEighth = eighth;
          onEighth(eighth, alive);
        }
        march(alive);
        if (g.state !== 'playing') return;
        moveMother(dt);
      }
    }
    moveBolts(dt);
    moveEffects(dt);
    if (!filming && g.state === 'playing' && g.clock >= songEnd()) victory();
  }

  /** When the round ends: with the song, or after the song's length without it. */
  const songEnd = () => (song && Number.isFinite(song.duration) && song.readyState > 0 ? song.duration - 0.05 : SONG_LENGTH);

  function drawShields() {
    for (const sh of g.shields) {
      for (let i = 0; i < sh.cells.length; i++) {
        if (!sh.cells[i]) continue;
        const burnt = Math.min(1, sh.burn[i] / CELL_BURN);
        const col = i % SHIELD_COLS;
        const row = Math.floor(i / SHIELD_COLS);
        // Plywood grain: every other column a touch darker; burning chars it.
        ctx.fillStyle = burnt > 0 ? `rgb(${200 - burnt * 150} ${200 - burnt * 150} ${200 - burnt * 150})` : (col % 3 ? '#c8c8c8' : '#b0b0b0');
        ctx.fillRect(sh.x + col * SHIELD_CELL, SHIELD_Y + row * SHIELD_CELL, SHIELD_CELL, SHIELD_CELL);
      }
    }
  }

  /** The letters of cut words, tumbling down. */
  function drawLetters() {
    for (const p of g.letters) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.font = lyricFont(p.size);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = p.lit ? LASER : CREAM;
      ctx.fillText(p.ch, 0, 0);
      ctx.restore();
    }
    ctx.textBaseline = 'middle';
  }

  /** The falling lines; only the word being sung is orange. */
  function drawRain() {
    for (const line of g.rain) {
      const y = rainY(line);
      const sway = rainSway();
      ctx.font = lyricFont(line.size);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      line.words.forEach((word, i) => {
        const x = word.x + sway;
        const wy = y + word.dy + rainHop(i);
        if (word.cut) {
          // Blown up, but a see-through ghost keeps its place so the line can still be read.
          // While it is sung it is as orange as any other word.
          ctx.globalAlpha = singing(word) ? 1 : GHOST_ALPHA;
          ctx.fillStyle = singing(word) ? LASER : MONSTER_FACE;
          ctx.fillText(word.text, x, wy);
          ctx.globalAlpha = 1;
          return;
        }
        const flicker = word.hp < WORD_HP && Math.floor(g.t * 20) % 2;
        ctx.fillStyle = 'rgb(0 0 0 / .6)';
        ctx.fillText(word.text, x + 2, wy + 2);
        ctx.fillStyle = flicker ? '#ffffff' : MONSTER_FACE;
        ctx.fillText(word.text, x, wy);
        // Only the word being sung is orange; the ones before and after it stay white.
        if (singing(word)) {
          ctx.fillStyle = LASER;
          ctx.fillText(word.text, x, wy);
        }
      });
    }
  }

  function drawBolts() {
    for (const b of g.bolts) {
      for (const [width, color] of [[5, 'rgb(255 255 255 / .25)'], [2, '#e6e6e6']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        const wiggle = Math.floor(g.t * 12 + b.x) % 2 ? 1 : -1;
        ctx.moveTo(b.x, b.y);
        for (let k = 1; k <= 4; k++) ctx.lineTo(b.x + (k % 2 ? wiggle : -wiggle) * 3, b.y + (k * BOLT_H) / 4);
        ctx.stroke();
      }
    }
  }

  function drawBeam() {
    if (g.beamEnd === null) return;
    // The beam throbs with the music: widest on each beat, narrowing until the next.
    const throb = 1 + 0.7 * (1 - fraction(beats())) ** 2;
    const flicker = rand(0.9, 1.1) * throb;
    for (const [width, color] of [[10 * flicker, BEAM_GLOW], [4 * flicker, BEAM_RED], [1.5 * throb, BEAM_CORE]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(g.x, BEAM_Y);
      ctx.lineTo(g.x, g.beamEnd);
      ctx.stroke();
    }
    ctx.fillStyle = BEAM_RED;
    ctx.beginPath();
    ctx.arc(g.x, g.beamEnd, 3 * flicker, 0, TAU);
    ctx.fill();
  }

  function drawCutter() {
    const rail = ctx.createLinearGradient(0, RAIL_Y, 0, RAIL_Y + 8);
    rail.addColorStop(0, '#e0e0e0');
    rail.addColorStop(1, '#5a5a5a');
    ctx.fillStyle = rail;
    ctx.fillRect(0, RAIL_Y, W, 8);
    ctx.fillStyle = '#3c3c3c';
    for (let x = 16; x < W; x += 32) {
      ctx.beginPath();
      ctx.arc(x, RAIL_Y + 4, 1.5, 0, TAU);
      ctx.fill();
    }
    if (!g.monsters || (g.invulnerable > 0 && Math.floor(g.t * 10) % 2)) return;
    const x = g.x;
    // The head nods to the beat on its carriage.
    const top = RAIL_Y - HEAD_H - (g.state === 'playing' ? 2 * Math.sin(Math.PI * fraction(beats())) : 0);
    ctx.fillStyle = '#2b2b2b';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + side * 12, RAIL_Y - 2, 4, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.roundRect(x - HEAD_W / 2, top, HEAD_W, HEAD_H - 4, 5);
    ctx.fill();
    // The tube window shows the heat: dark when cold, bright and then blinking when overheated.
    ctx.fillStyle = '#1c1c1c';
    ctx.fillRect(x - HEAD_W / 2 + 5, top + 8, HEAD_W - 10, 7);
    const glow = Math.round(90 + g.heat * 165);
    const hot = g.overheated && Math.floor(g.t * 8) % 2 ? '#ffffff' : `rgb(${glow} ${glow} ${glow})`;
    ctx.fillStyle = hot;
    ctx.fillRect(x - HEAD_W / 2 + 6, top + 9, (HEAD_W - 12) * g.heat, 5);
    ctx.fillStyle = '#cccccc';
    ctx.beginPath();
    ctx.moveTo(x - 7, top);
    ctx.lineTo(x + 7, top);
    ctx.lineTo(x + 3, top - 8);
    ctx.lineTo(x - 3, top - 8);
    ctx.fill();
  }

  function drawPieces() {
    for (const p of g.pieces) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x + p.cut + p.dx, p.y + p.h / 2 + p.dy);
      ctx.rotate(p.rot);
      ctx.translate(-p.cut, -p.h / 2);
      ctx.beginPath();
      if (p.side < 0) ctx.rect(-4, -12, p.cut + 4, p.h + 24);
      else ctx.rect(p.cut, -12, p.w - p.cut + 4, p.h + 24);
      ctx.clip();
      drawMonster(ctx, 0, 0, p.w, p.h, MONSTER_FACE, 0);
      // The cut edge, still glowing from the laser.
      ctx.strokeStyle = `rgb(255 255 255 / ${p.life})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.cut, 0);
      ctx.lineTo(p.cut, p.h);
      ctx.stroke();
      ctx.restore();
    }
  }

  /** A pill with a number in it, like the console's counters. */
  function counter(x, y, w, value) {
    ctx.fillStyle = 'rgb(0 0 0 / .6)';
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 26, 13);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = CREAM;
    ctx.textAlign = 'center';
    ctx.fillText(String(value).padStart(6, '0'), x + w / 2, y + 14);
  }

  /** A four-pointed star, for the badge's sparkles. */
  function sparkle(x, y, r) {
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const d = i % 2 ? r * 0.28 : r;
      ctx.lineTo(x + Math.sin(a) * d, y - Math.cos(a) * d);
    }
    ctx.fill();
  }

  /** The badge between the counters: a monster in a pill, sparkles on the beat. */
  function monsterBadge() {
    const x = W / 2;
    const y = 21;
    const pulse = 1 + 0.35 * (1 - fraction(beats())) ** 2;
    ctx.fillStyle = '#ffffff';
    sparkle(x - 66, y, 9 * pulse);
    sparkle(x + 66, y, 9 * pulse);
    ctx.fillStyle = '#2e2e2e';
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x - 40, y - 13, 80, 26, 13);
    ctx.fill();
    ctx.stroke();
    drawMonster(ctx, x - 13, y - 10, 26, 20, MONSTER_FACE, beats());
  }

  /** The counters on top (score, best), and under the rail, without words: the laser cutters
   * left, the laser tube's heat, and a dot for each part of the song, the one playing lit. */
  function drawHud() {
    ctx.font = `17px ${FONT}`;
    ctx.textBaseline = 'middle';
    counter(14, 8, 104, g.score ?? 0);
    counter(W - 118, 8, 104, Math.max(best, g.autoUsed ? 0 : g.score ?? 0));
    if (!g.monsters) return;
    monsterBadge();

    const y = RAIL_Y + 24;
    // The laser cutters left: small heads.
    for (let i = 0; i < g.lives; i++) {
      const x = 22 + i * 26;
      ctx.fillStyle = '#e8e8e8';
      ctx.beginPath();
      ctx.roundRect(x - 9, y - 4, 18, 11, 3);
      ctx.fill();
      ctx.fillStyle = '#cccccc';
      ctx.fillRect(x - 2, y - 8, 4, 4);
    }
    // The tube's heat: a slim bar, blinking while it cools down.
    const barW = W < 480 ? 100 : 140;
    const barX = (W - barW) / 2;
    ctx.fillStyle = '#262626';
    ctx.beginPath();
    ctx.roundRect(barX, y - 4, barW, 8, 4);
    ctx.fill();
    const cooling = g.overheated && Math.floor(g.t * 8) % 2;
    ctx.fillStyle = g.overheated ? (cooling ? '#ffffff' : '#555555') : g.heat > 0.7 ? '#e0e0e0' : '#9a9a9a';
    if (g.heat > 0.01) {
      ctx.beginPath();
      ctx.roundRect(barX, y - 4, Math.max(8, barW * g.heat), 8, 4);
      ctx.fill();
    }
    // The song's parts: passed grey, playing white (and bigger), to come dim.
    const part = g.wave - 1;
    for (let i = 0; i < SECTIONS.length; i++) {
      const x = W - 22 - (SECTIONS.length - 1 - i) * 16;
      ctx.fillStyle = i === part ? '#ffffff' : i < part ? '#9a9a9a' : 'rgb(255 255 255 / .2)';
      ctx.beginPath();
      ctx.arc(x, y, i === part ? 5 : 3.5, 0, TAU);
      ctx.fill();
    }
  }

  /** A monster that dances: it sways from side to side over two beats, turning on the beat. */
  function drawDancer(x, y, w, h, color, offset) {
    const b = beats();
    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.rotate(SWAY * Math.sin(Math.PI * (b + offset)));
    drawMonster(ctx, -w / 2, -h / 2, w, h, color, b + offset * 2);
    ctx.restore();
  }

  function draw() {
    ctx.drawImage(bg, 0, 0, W, H);
    if (g.monsters) {
      // Each bar starts with a faint flash over the sky.
      if (g.pulse > 0) {
        ctx.fillStyle = `rgb(255 255 255 / ${0.06 * g.pulse})`;
        ctx.fillRect(0, 0, W, RAIL_Y);
      }
      drawShields();
      drawRain();
      drawLetters();
      for (const s of g.monsters) {
        if (s.alive) drawDancer(monsterX(s), monsterY(s), MONSTER_W, MONSTER_H, MONSTER_FACE, (s.col % 2) * 0.5);
      }
      if (g.mother) drawDancer(g.mother.x, MOTHER_Y, MOTHER_W, MOTHER_H, MONSTER_FACE, 0.25);
      for (const f of g.flyers) drawDancer(f.x, flyerY(f), MONSTER_W, MONSTER_H, MONSTER_FACE, f.phase);
      // Monsters of a part that is over, off into the sky.
      for (const p of g.leaving) drawMonster(ctx, p.x, p.y, MONSTER_W, MONSTER_H, MONSTER_FACE, beats());
      drawBolts();
      drawBeam();
    }
    drawCutter();
    if (g.monsters) {
      drawPieces();
      for (const p of g.sparks) {
        ctx.globalAlpha = Math.min(1, p.life * 3);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - 1, p.y - 1, 2, 2);
      }
      ctx.globalAlpha = 1;
      ctx.font = `bold 13px ${FONT}`;
      ctx.textAlign = 'center';
      for (const p of g.pops) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = CREAM;
        ctx.fillText(p.text, p.x, p.y);
      }
      ctx.globalAlpha = 1;
      if (g.bannerTime > 0 && g.state === 'playing') {
        // The banner pumps on the beat.
        const pump = 34 + 4 * (1 - fraction(beats()));
        ctx.font = `italic bold ${pump.toFixed(1)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#5a5a5a';
        ctx.fillText(g.banner, W / 2 + 2, H / 2 - 38);
        ctx.fillStyle = CREAM;
        ctx.fillText(g.banner, W / 2, H / 2 - 40);
      }
    }
    if (hud) drawHud();
  }

  let raf = 0;
  let last = 0;
  function frame(now) {
    const dt = Math.min(MAX_STEP, Math.max(0, (now - last) / 1000));
    last = now;
    if (g.state === 'playing') update(dt);
    draw();
    raf = g.state === 'playing' ? requestAnimationFrame(frame) : 0;
  }
  function run() {
    if (raf) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  /**
   * The screen over the game: a title, a short line, and a key (an icon, with its name).
   * @param {string} kicker small line over the title ('' for none)
   * @param {string} title
   * @param {string} text the line under it ('' for none)
   * @param {string|null} button the key's icon, or null for no key
   * @param {string} [label] the key's name
   */
  function showScreen(kicker, title, text, button, label = 'Play') {
    screenKicker.textContent = kicker;
    screenTitle.textContent = title;
    screenText.textContent = text;
    startButton.hidden = !button;
    startButton.textContent = button ?? '';
    startButton.setAttribute('aria-label', label);
    startButton.title = label;
    loadingBar.hidden = !tuning;
    screen.hidden = false;
  }

  const touchFirst = matchMedia('(pointer: coarse)');
  const showTitle = () => showScreen('', 'Save the world with DIY', touchFirst.matches ? 'Swipe to move · Tap to cut' : '← → move · Space cuts', '▶');
  const showPaused = () => showScreen('', 'Paused', '', '▶');

  const clock = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  /** A time to the millisecond: 1:42.318. */
  const clockMs = (seconds) => {
    const ms = Math.max(0, Math.round((seconds || 0) * 1000));
    return `${clock(ms / 1000)}.${String(ms % 1000).padStart(3, '0')}`;
  };

  /** The deck's clock, every frame while the song plays (and once when it stops or jumps). */
  let clockFrame = 0;
  function tickClock() {
    cancelAnimationFrame(clockFrame);
    songClock.textContent = clockMs(song?.currentTime ?? 0);
    clockFrame = song && !song.paused ? requestAnimationFrame(tickClock) : 0;
  }
  const startClock = () => { if (!clockFrame) clockFrame = requestAnimationFrame(tickClock); };

  /** The deck shows what plays: the keys that make sense now (Play glows while it plays). */
  function updateDeck() {
    const songOn = song && !song.paused;
    const running = g.state === 'playing' || tuning;
    playButton.disabled = running && (songOn || !song);
    pauseButton.disabled = !running && !songOn;
    stopButton.disabled = g.state === 'title' && !songOn && !tuning && !(song?.currentTime > 0);
    deck.dataset.on = tuning ? 'tuning' : songOn || g.state === 'playing' ? 'on' : 'off';
    autoButton.setAttribute('aria-pressed', String(autopilot));
    updateSeekBar();
  }

  /** The progress bar: where the song is, its time and part in the tooltip and for readers. */
  function updateSeekBar() {
    const duration = song?.duration;
    if (!Number.isFinite(duration)) return;
    if (document.activeElement !== seekBar) seekBar.value = String((song.currentTime / duration) * 1000);
    seekBar.style.setProperty('--progress', `${(Number(seekBar.value) / 10).toFixed(2)}%`);
    const where = `${clock(song.currentTime)} / ${clock(duration)}, ${SECTIONS[partNow()].name}`;
    seekBar.title = where;
    seekBar.setAttribute('aria-valuetext', where);
  }

  /** A game key while the autopilot flies: you take over. */
  function takeOver() {
    if (!autopilot || g.state !== 'playing') return;
    autopilot = false;
    announce('You fly the laser cutter now.');
    updateDeck();
  }

  function releaseKeys() {
    keys.left = keys.right = keys.fire = false;
    touches.clear();
    swipeGoal = null;
    tapEnd = 0;
  }

  function startGame() {
    tuning = false;
    if (g.state !== 'paused') newGame();
    g.state = 'playing';
    screen.hidden = true;
    announce(g.wave === 1 && g.score === 0 ? 'The words are coming.' : 'Back to cutting.');
    updateDeck();
    run();
  }

  /**
   * Play: the song and the game start together. A song still loading shows the loading state
   * on the deck and the screen; the game starts when the song does (or without it, if it
   * does not come).
   */
  function play() {
    if (lyricsDialog.open) lyricsDialog.close();
    if (!song) { startGame(); return; }
    // A new round starts the song from the top: the round lasts exactly as long as the song.
    if (g.state !== 'paused') song.currentTime = 0;
    const playing = song.play();
    if (song.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
      playing.catch(() => {});
      startGame();
      return;
    }
    tuning = true;
    showScreen('', 'Tuning in…', '', null);
    announce('Loading the song.');
    updateDeck();
    let done = false;
    const go = () => {
      if (done || !tuning) return;
      done = true;
      startGame();
    };
    song.addEventListener('playing', go, { once: true });
    playing.catch(go);
    setTimeout(go, LOAD_TIMEOUT);
  }

  /** Pause: the song and the monsters wait, right where they are. */
  function pause() {
    song?.pause();
    if (tuning) {
      tuning = false;
      if (g.state === 'paused') showPaused();
      else showTitle();
    }
    if (g.state === 'playing') {
      g.state = 'paused';
      releaseKeys();
      showPaused();
      announce('Paused.');
    }
    updateDeck();
  }

  /** Stop: the song goes back to its start, and the game ends. */
  function stop() {
    tuning = false;
    if (song) {
      song.pause();
      song.currentTime = 0;
    }
    releaseKeys();
    if (g.state === 'playing' || g.state === 'paused') announce('Stopped.');
    g.state = 'title';
    g.monsters = null;
    showTitle();
    draw();
    updateDeck();
  }

  /**
   * The end of a round: the best score kept (not for the autopilot's or a round with a jump),
   * the screen with the score, and the whole story for screen readers.
   * @param {string} title the screen's title
   * @param {(record: boolean) => string} story what happened, told with whether it is a best
   */
  function finish(title, story) {
    g.state = 'over';
    releaseKeys();
    const record = !g.autoUsed && !g.skipped && g.score > best;
    if (record) {
      best = g.score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* private mode */ }
    }
    showScreen('', title, `${g.score}${record ? ' · best!' : ''}`, '↻', 'Play again');
    announce(story(record));
    updateDeck();
    startButton.focus();
  }

  /** The song is over and the cutter still stands: the human race is saved. */
  function victory() {
    const bonus = g.lives * VICTORY_BONUS;
    g.score += bonus;
    const cutters = `${g.lives} ${g.lives === 1 ? 'laser cutter' : 'laser cutters'}`;
    finish('Human race saved!', (record) => {
      const who = g.autoUsed ? 'The autopilot saved the world with DIY' : 'You saved the world with DIY';
      const note = g.skipped && !g.autoUsed ? ' (With a jump in the song, so it does not count as a best.)' : '';
      return `You won. ${who}: ${g.score} points, ${bonus} of them for ${cutters} still standing.${record ? ' A new best!' : ''}${note}`;
    });
  }

  function gameOver(reason) {
    if (filming) {
      // The monsters landed: in a video they come in again.
      placeFormation();
      return;
    }
    finish('Game over', (record) => `Game over. ${reason} You scored ${g.score} points and reached wave ${g.wave}, the ${section().name.toLowerCase()}.${record ? ' A new best!' : ''}`);
  }

  startButton.addEventListener('click', play);
  playButton.addEventListener('click', play);

  // Autopilot: on, it flies the cutter (and starts a round if none runs); off, you fly again.
  autoButton.addEventListener('click', () => {
    autopilot = !autopilot;
    releaseKeys();
    announce(autopilot ? 'Autopilot on.' : 'Autopilot off. You fly the laser cutter.');
    if (autopilot && g.state !== 'playing' && !tuning) play();
    else updateDeck();
  });
  pauseButton.addEventListener('click', pause);
  stopButton.addEventListener('click', stop);

  // The lyrics: opening them pauses the monsters, the song plays on.
  lyricsButton.addEventListener('click', () => {
    if (g.state === 'playing') {
      g.state = 'paused';
      releaseKeys();
      showPaused();
      updateDeck();
    }
    lyricsDialog.showModal();
  });

  /**
   * Moves the song to a time; a round follows it: its clock, the part's wave, the words coming
   * down. A round with a jump does not count for the best score.
   * @param {number} time seconds into the song
   */
  function seekTo(time) {
    if (!song || !Number.isFinite(song.duration)) return;
    song.currentTime = Math.max(0, Math.min(song.duration - 0.5, time));
    if (g.state !== 'playing' && g.state !== 'paused') return;
    g.skipped = true;
    g.clock = song.currentTime;
    g.lastEighth = null;
    g.stepAt = g.clock;
    g.nextStep = timeOfBeat(Math.floor(beats()) + 1);
    g.motherAt = Math.min(g.motherAt, g.clock + MOTHER_GAP[1]);
    const part = sectionAt(g.clock);
    if (part + 1 !== g.wave) nextSection(part);
    resetRain();
    if (g.state === 'paused') draw();
  }

  /** The part the song is in now, and a jump to the start of the one before or after it. */
  const partNow = () => sectionAt(song?.currentTime ?? 0);
  function jumpPart(step) {
    const now = song?.currentTime ?? 0;
    let index = partNow() + step;
    // Back from well into a part goes to its own start first, as a CD player does.
    if (step < 0 && now - SECTIONS[partNow()].start > 2) index = partNow();
    goToPart(Math.max(0, Math.min(SECTIONS.length - 1, index)));
  }
  /** To the start of a part of the song. */
  function goToPart(index) {
    seekTo(SECTIONS[index].start);
    announce(`${SECTIONS[index].name}, ${clock(SECTIONS[index].start)}.`);
  }

  seekBar.addEventListener('input', () => {
    if (Number.isFinite(song?.duration)) seekTo((Number(seekBar.value) / 1000) * song.duration);
  });

  // The song's parts as notches on the progress bar: a click goes there.
  const parts = root.querySelector('[data-parts]');
  const placeParts = () => {
    if (!Number.isFinite(song?.duration) || parts.childElementCount) return;
    SECTIONS.forEach((part, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'deck-part';
      button.style.left = `${(part.start / song.duration) * 100}%`;
      button.setAttribute('aria-label', `Jump to ${part.name}, ${clock(part.start)}`);
      button.title = `${part.name}, ${clock(part.start)}`;
      button.addEventListener('click', () => goToPart(index));
      parts.append(button);
    });
  };
  song?.addEventListener('durationchange', placeParts);
  placeParts();
  volume.addEventListener('input', () => {
    if (song) song.volume = Number(volume.value);
  });

  // Vocals: on, the song as it is; off, the music alone, for singing along to the sky.
  vocalsKey.hidden = !song;
  vocalsKey.addEventListener('click', () => {
    if (!song) return;
    song.vocalsMuted = !song.vocalsMuted;
    vocalsKey.setAttribute('aria-pressed', String(!song.vocalsMuted));
    announce(song.vocalsMuted ? 'Vocals off: karaoke. Sing along to the words in the sky.' : 'Vocals on.');
    updateDeck();
  });
  if (song) {
    // The song arriving late (the round started without it, after the wait for it): it joins
    // at the game's time.
    song.addEventListener('playing', () => {
      if (g.state === 'playing' && Math.abs(song.currentTime - g.clock) > 0.5) song.currentTime = g.clock;
    });
    song.addEventListener('play', startClock);
    for (const type of ['pause', 'seeked', 'ended']) song.addEventListener(type, tickClock);
    for (const type of ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked']) song.addEventListener(type, updateSeekBar);
    for (const type of ['play', 'pause']) song.addEventListener(type, updateDeck);
    song.volume = Number(volume.value);
    // While Play waits for the song, the loading screen counts the download.
    song.addEventListener('progress', () => {
      if (!tuning) return;
      loadingBar.value = song.loaded;
      screenText.textContent = `${Math.round(song.loaded * 100)}%`;
    });
    // Fetch the song as soon as the page is there, so Play can start it at once.
    song.load().catch(() => {});
  }

  // Keys work anywhere on the page, except in the lyrics and the sliders. While the game runs,
  // Space fires even on a focused button, and P or Escape pauses. F is full screen (Escape
  // leaves the page's own; the browser's leaves by itself); [ and ] go to a part of the song.
  window.addEventListener('keydown', (event) => {
    if (document.querySelector('dialog[open]') || event.target.closest?.('input') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      jumpPart(event.key === ']' ? 1 : -1);
      return;
    }
    if (event.key === 'e' || event.key === 'E') {
      event.preventDefault();
      exporter?.open();
      return;
    }
    if (event.key === 'f' || event.key === 'F') {
      event.preventDefault();
      toggleFull();
      return;
    }
    if (event.key === 'Escape' && isFull() && !fullElement()) setFull(false);
    if (PAUSE_KEYS.has(event.key) && g.state === 'playing') {
      event.preventDefault();
      pause();
      startButton.focus();
      return;
    }
    const key = KEYS[event.key];
    if (key && g.state === 'playing') {
      event.preventDefault();
      takeOver();
      keys[key] = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const key = KEYS[event.key];
    if (key) keys[key] = false;
  });
  window.addEventListener('blur', releaseKeys);
  document.addEventListener('visibilitychange', () => {
    if (!filming && document.hidden && (g.state === 'playing' || tuning)) pause();
  });

  // The touch pad: hold a button to move or fire. preventDefault keeps the focus where it is.
  for (const button of root.querySelectorAll('[data-hold]')) {
    const key = button.dataset.hold;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (g.state !== 'playing') return;
      takeOver();
      keys[key] = true;
      button.setPointerCapture(event.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, () => { keys[key] = false; });
    }
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  // Fingers on the game's screen: a swipe moves the cutter along with it (from where it is, so
  // the finger need not be on it), a tap cuts, a finger held still keeps cutting, also while it
  // then slides. A second finger can cut while the first one steers.
  const atTop = (event) => {
    const box = canvas.getBoundingClientRect();
    return event.clientY - box.top < box.height * DECK_TAP_SHARE;
  };
  canvas.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' || g.state !== 'playing') return;
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, {
      x: event.clientX, since: performance.now(), swiping: false, holding: false, forDeck: isFull() && atTop(event),
    });
  });
  canvas.addEventListener('pointermove', (event) => {
    const touch = touches.get(event.pointerId);
    if (!touch) return;
    const dx = event.clientX - touch.x;
    if (!touch.swiping && Math.abs(dx) < SWIPE_SLOP) return;
    if (!touch.swiping) takeOver();
    touch.swiping = true;
    touch.x = event.clientX;
    swipeGoal = onRail((swipeGoal ?? g.x) + dx * SWIPE_GAIN * (W / canvas.clientWidth));
  });
  canvas.addEventListener('pointerup', (event) => {
    const touch = touches.get(event.pointerId);
    touches.delete(event.pointerId);
    if (!touch || touch.swiping || touch.holding || touch.forDeck) return;
    takeOver();
    tapEnd = g.t + TAP_CUT;
  });
  for (const type of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(type, (event) => touches.delete(event.pointerId));
  }
  canvas.addEventListener('contextmenu', (event) => { if (touches.size) event.preventDefault(); });

  // Full screen: the game (the stage) as big as the screen, the deck over it.
  const stage = root.querySelector('.stage');
  const fullKey = root.querySelector('[data-fullscreen]');
  const nativeFull = Boolean(stage.requestFullscreen || stage.webkitRequestFullscreen) && (document.fullscreenEnabled || document.webkitFullscreenEnabled);
  const fullElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  const isFull = () => stage.classList.contains('is-fullscreen');

  const consoleBox = root.querySelector('.console');

  /**
   * In full screen the game takes the shape of the room it has: all of the screen, less the
   * touch pad's keys beside it (a phone on its side) or under it. Else it is 4:3.
   */
  function fitFrame() {
    if (filming) return;
    consoleBox.style.width = '';
    if (!isFull()) {
      reshape(BASE_W / BASE_H);
      return;
    }
    const st = getComputedStyle(stage);
    const gap = parseFloat(st.columnGap) || parseFloat(st.rowGap) || 0;
    let roomW = stage.clientWidth - parseFloat(st.paddingLeft) - parseFloat(st.paddingRight);
    let roomH = stage.clientHeight - parseFloat(st.paddingTop) - parseFloat(st.paddingBottom);
    const padEl = root.querySelector('.game-pad');
    const padDisplay = getComputedStyle(padEl).display;
    if (st.flexDirection === 'row') {
      for (const key of padEl.querySelectorAll('button')) roomW -= key.offsetWidth + gap;
    } else if (padDisplay !== 'none') {
      roomH -= padEl.offsetHeight + gap;
    }
    if (roomW <= 0 || roomH <= 0) return;
    reshape(roomW / roomH);
    consoleBox.style.width = `${Math.floor(Math.min(roomW, (roomH * W) / H))}px`;
  }

  /**
   * In full screen the deck fades away a moment after the last move or tap (only while the
   * song plays: the CSS keeps it otherwise); this brings it back and starts the wait again.
   * Holding the touch pad's keys is playing, not reaching for the deck, and so are fingers on
   * the game while you fly, except at its top: the deck would cover the cutter at every tap.
   * @param {Event} [event]
   */
  let idleTimer = 0;
  function wakeDeck(event) {
    if (event?.target.closest?.('.game-pad')) return;
    const finger = event?.target === canvas && event.pointerType !== 'mouse';
    if (finger && g.state === 'playing' && !autopilot && !atTop(event)) return;
    stage.classList.remove('is-idle');
    clearTimeout(idleTimer);
    if (isFull()) idleTimer = setTimeout(() => stage.classList.add('is-idle'), DECK_IDLE_MS);
  }
  for (const type of ['pointermove', 'pointerdown', 'focusin']) stage.addEventListener(type, wakeDeck);

  function setFull(on) {
    stage.classList.toggle('is-fullscreen', on);
    document.documentElement.classList.toggle('game-fullscreen', on);
    fullKey.setAttribute('aria-pressed', String(on));
    wakeDeck();
    // Measure once the slimmer deck has its new size.
    requestAnimationFrame(() => {
      fitFrame();
      fitCanvas();
    });
  }

  /** Into full screen (the browser's, or on phones without it, the page's own) and out. */
  function toggleFull() {
    if (isFull()) {
      if (fullElement()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      else setFull(false);
      return;
    }
    if (nativeFull) {
      const request = stage.requestFullscreen || stage.webkitRequestFullscreen;
      Promise.resolve(request.call(stage)).catch(() => setFull(true));
    } else {
      setFull(true);
    }
  }
  fullKey.addEventListener('click', toggleFull);
  for (const type of ['fullscreenchange', 'webkitfullscreenchange']) {
    document.addEventListener(type, () => setFull(fullElement() === stage));
  }
  window.addEventListener('resize', () => { fitFrame(); fitCanvas(); });
  new ResizeObserver(fitCanvas).observe(canvas);

  /**
   * Lends the game to a video: it draws on the video's canvas, in the video's shape, flown by
   * the autopilot, and the round on the page waits. `giveBack` puts everything back.
   * @param {HTMLCanvasElement} film
   * @param {{width: number, height: number, counters: boolean, vocals: boolean}} look
   */
  function borrow(film, { width, height, counters, vocals }) {
    const kept = {
      game: { ...g }, aspect: W / H, ctx, bg, autopilot, time: song.currentTime, muted: song.vocalsMuted,
    };
    filming = true;
    ctx = film.getContext('2d');
    bg = document.createElement('canvas');
    hud = counters;
    autopilot = true;
    song.vocalsMuted = !vocals;
    setWorld(width / height);
    sizeCanvas(width, height);
    let before = 0;
    return {
      /** Starts a round at a time of the song and draws its first frame. */
      begin(time) {
        song.currentTime = time;
        newGame(time);
        g.state = 'playing';
        updateRain();
        draw();
        before = performance.now();
      },
      /** The next frame; returns the time of the song it shows. */
      step() {
        const now = performance.now();
        const dt = Math.min(MAX_STEP, (now - before) / 1000);
        before = now;
        // The song waits (the tab went to the background): so does the game.
        if (song.paused && song.currentTime < song.duration) return g.clock;
        update(dt);
        draw();
        return g.clock;
      },
      giveBack() {
        song.pause();
        song.vocalsMuted = kept.muted;
        song.currentTime = kept.time;
        for (const key of Object.keys(g)) delete g[key];
        Object.assign(g, kept.game);
        ({ ctx, bg, autopilot } = kept);
        hud = true;
        setWorld(kept.aspect);
        filming = false;
        // The window may have changed meanwhile.
        fitFrame();
        fitCanvas();
        draw();
        updateDeck();
      },
    };
  }

  const exporter = song && initExport({
    root,
    song,
    parts: SECTIONS,
    songEnd,
    /** A time that shows a line of a part being sung, for the preview. */
    showcase: (index) => {
      const { start } = SECTIONS[index];
      const end = SECTIONS[index + 1]?.start ?? songEnd();
      const line = rainCues().find((cue) => cue.start >= start && cue.start < end);
      return line ? (line.words?.[1] ?? line.words?.[0] ?? line).start + 0.05 : start + 2;
    },
    pause,
    borrow,
    // Without the headline font the canvas draws in the next one: no reason to have no video.
    fontReady: async () => { await document.fonts?.load(lyricFont(LYRIC_SIZE)).catch(() => {}); },
  });

  showTitle();
  updateDeck();
  fitCanvas();
  draw();
  // The canvas only uses the headline font once it has loaded: draw again then.
  document.fonts?.ready.then(() => { if (g.state !== 'playing') draw(); });
}

const root = document.querySelector('[data-game-root]');
if (root) initGame(root);
