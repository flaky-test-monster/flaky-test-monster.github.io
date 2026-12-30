/**
 * migration-v1/index.html: a little ASCII flower walks, runs and flies at warp speed through a side-scroller
 * to a song, by itself or steered with the keys, while fireworks go up in the background. The world
 * is black and white, and the little flower shoots color: nothing is destroyed, what is hit is filled
 * with it, and with every flower and with what stands at the end of the road the whole garden turns
 * into color (see worldColor()). Player and choreography; the characters come from migration-v1-ascii.js and the
 * timing from migration-v1-score.js.
 *
 * A rocket is a flower too and keeps its shape: a daisy bursts as a daisy of sparks. Rockets are
 * launched ahead of time, so they burst exactly on a beat.
 *
 * The world is a row of cells, and the little flower in the center crosses one every two beats.
 * The obstacles are in the middle of cells. The game gets faster by making the cells wider:
 * more ground per beat, and still every jump starts and lands on one.
 *
 * It is seen from the side at first. In the middle of the song the camera slowly swings round
 * behind the flowers, and the flat picture opens into depth (see project()). When the bass drops
 * out there, the little flower dances and the camera steps back with every hit, then far back, like
 * a bow that is drawn, and shoots in as the beat returns (see diveAt()). In the break before
 * the finale it goes round the little flower, which walks and looks around, slowly at first and
 * then like a whirlwind. After the song the visitor turns it all the way round and zooms (see
 * lookAround()).
 */

import { BEATS, HIGH, LEVEL_RATE, LOW, MID, notesAt, SPECTRUM } from './migration-v1-score.js';
import { createScreen } from './migration-v1-ascii.js';
import { loadMonster, MONSTER_FEET, MONSTER_HIGH, MONSTER_WIDE, SHIP_SHAPE } from './migration-v1-monster.js';
import { drawOpening, drawWish, drawWords, OPENING_ENDS, scoreAfter, TITLE, wishAt } from './migration-v1-opening.js';
import { createShell } from './migration-v1-shell.js';
import { createSound } from './migration-v1-sound.js';
import { keepSong } from '../js/offline.js';

const TAU = Math.PI * 2;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');

/**
 * The acts of the song, from where each starts (seconds). every: beats between bursts (0 for
 * none), count: rockets per burst, power: burst size, hop: everyone jumps
 * so as to land on every hop-th beat (0: only over what is in the way).
 */
const ACTS = [
  { from: 0, every: 0, count: 0, power: 1, hop: 0 },
  { from: 67, every: 16, count: 1, power: 0.8, hop: 4 },
  { from: 83, every: 8, count: 1, power: 0.95, hop: 4 },
  { from: 113, every: 0, count: 0, power: 0.8, hop: 4 },
  { from: 150, every: 16, count: 1, power: 1.2, hop: 4 },
  { from: 166, every: 0, count: 0, power: 0.9, hop: 4 },
  { from: 181.5, every: 8, count: 2, power: 1.3, hop: 4 },
  { from: 213.3, every: 8, count: 1, power: 1, hop: 4 },
  { from: 222, every: 0, count: 0, power: 1, hop: 0 },
];
/** In the New Year's Eve edition the song ends with the big fireworks. fan: rockets side by side
 *  across the sky, every four bars. */
const NEW_YEAR_FROM = 213.3;
const NEW_YEAR_ACTS = [
  ...ACTS.filter(({ from }) => from < NEW_YEAR_FROM),
  { from: NEW_YEAR_FROM, every: 4, count: 2, power: 1.1, hop: 4, fan: 6 },
  { from: 221.5, every: 2, count: 2, power: 1.3, hop: 0, fan: 6 },
  { from: 237.2, every: 1, count: 2, power: 1.3, hop: 0, fan: 6 },
];
/** On the road the old year stands until the beat is back after the break (3:02), and turns into the
 *  next one there, just as the camera has come round (see ORBIT): for how many beats before it that builds up, and how many
 *  sparks each of them breaks into. */
const YEAR_TURN = 368;
const YEAR_TENSE = 8;
/** Until then the old year is what there is to shoot at, like the starship in the standard edition.
 *  from: when it has come into view (2:03); from there to the beat to the little flower alone hits it once a
 *  beat, and whoever steers can go on until the turn. EARLY says how much of the smoke that clears. enough: the
 *  hits that win the points for it. In the last beats before the turn the rest of the smoke goes by itself. */
const YEAR_FIGHT = { from: 250, to: 336, enough: 40 };
/** Before the finale every hit does something to what stands at the end of the road, but less and less:
 *  the starship gets color and the old year loses smoke. The most of it they can come close to, and after how many hits about two thirds of
 *  that are there. So it is worth shooting at all the time, and never full before the finale. */
const EARLY = { most: 0.85, hits: 45 };
const earlyColor = (hits) => EARLY.most * (1 - Math.exp(-hits / EARLY.hits));
/** Right before the turn the little flower fires at it by itself, whoever steers, faster and faster:
 *  from which beat on how many shots per beat. The last ones arrive just as it explodes. */
const YEAR_BARRAGE = [[360, 1], [364, 2], [366, 4], [367, 8], [367.6, 0]];
/** The bar stays this far from the top, where the score is (px). */
const YEAR_BAR_TOP = 84;
/** The old year smokes from the start, less and less the more it is hit, and takes only a little color:
 *  so much of it at most, because the rest is for the new one. A digit is made of pieces about this long, as a
 *  part of its height, that are filled one after the other. */
const YEAR_COLOR = 0.25;
const YEAR_PIECE = 0.17;
/** The puffs of smoke over each digit: how many, how high they rise as a part of the digit, how
 *  large they are at first and at the end, and how many times per second each of them rises;
 *  bits: the specks between them per second, from all digits; gray: how bright it is at most, less than
 *  the white digits, so that they stand out. */
const YEAR_SMOKE = { many: 8, rises: 1.15, size: [0.07, 0.22], often: 0.35, bits: 70, gray: 0.5 };
/** The new year is all lights: how long a band of color is, in digits, how fast the bands run through it (per
 *  second), the sparks that fly off it on every beat, and for how many beats after the turn fireworks go up beside it. */
const YEAR_SHOW = { bands: 0.22, runs: 0.22, sparks: 36, fireworks: 8 };
/** While they dance, a little color comes in on these beats (from 2:14 on, two bars apart), each
 *  time by one step (see WORLD), and one digit jumps. The old year itself stays white until it is shot at. */
const YEAR_COLORS = [272, 280, 288, 296];
const YEAR_SHARDS = 260;
/** The beat of the largest of the last fireworks, in the middle of the sky, and from which one on they keep to the
 *  sides, for the wish. */
const LAST_PEAK = 448;
const WISH_CLEAR = 461;
/** Right before the camera turns back to the side (see TURN_BACK) the little flower runs through the
 *  new year, two digits pass it on the left and two on the right. beat: when it is between them;
 *  takes: for how many beats before that the year comes closer. */
const YEAR_PASS = { beat: 432, takes: 8 };
/** From where it comes and how far behind the little flower it stays, for the visitor who looks around
 *  after the song (px along the road), and how fast it goes by (px per beat), as the road does then. */
const YEAR_WAY = { from: 2600, behind: 5800, speed: 1100 };
/** How large the end of the road is in the picture compared to the place where the year starts to come
 *  closer: with this it is as large there as it was before, through the wide lens of the warp. */
const YEAR_NEARER = 8.3;
/** How long the garden has the end to itself before the links of the end screen come (seconds). */
const MENU_WAIT = 3;
/** In the New Year's Edition the end comes in one go: the wish to the player at this time in the song, the year
 *  so much later, and the links so long after the song (seconds). A video has the wish earlier, see WISH in migration-v1-opening.js. */
const GREETING = { from: 240, year: 0.5, links: 0.2 };
/**
 * The garden builds up with the song: it starts with the little flower on a line, every section
 * adds something, the bridge and the quiet bars before the finale take most of it away, and at
 * the end a forest grows around it. How much there is of each, 0 to 1, as [seconds, amount].
 */
const BUILD = {
  dust: [[17, 0], [22, 1], [243, 1]],
  stars: [[18, 0], [34, 0.3], [51, 0.3], [67, 0.5], [83, 0.6], [99, 1], [213, 1], [236, 0.4]],
  hills: [[33.8, 0], [37, 1]],
  grass: [[67, 0], [71, 1], [113, 1], [119, 0.3], [214, 0.3], [226, 1]],
  streaks: [[150, 0.4], [165, 0.6], [167, 0.15], [180, 0.15], [182, 1]],
  nova: [[115, 0.45], [148, 0.6], [151, 1], [165, 1], [167, 0.5], [180, 0.5], [182, 1.15]],
};
/** How many of the other flowers come, as a part of them, from when on (seconds). */
const COMING = [[0, 0], [51, 0.25], [67, 0.5], [83, 1], [115, 0.25], [150, 1], [162, 0], [181, 1], [213, 0.25], [221, 0]];
/** What lies on the way, from when on (seconds). It comes into view at the edge just then. */
const ON_THE_WAY = [
  [0, { pollen: false, obstacles: false }], [8, { pollen: true, obstacles: false }], [33.8, { pollen: true, obstacles: true }],
  // Nothing to jump over in the break, so that the little flower can walk and look around.
  [162, { pollen: true, obstacles: false }], [182.5, { pollen: true, obstacles: true }],
  [213, { pollen: true, obstacles: false }], [225, { pollen: false, obstacles: false }],
];
/**
 * The forest at the end (seconds): when the first and the last tree starts to grow and how long
 * one takes, when the birds come, and when the first deer walks in, how far apart they come and
 * how long each takes to its place. The Flaky Test Monster comes last.
 */
const FOREST = { trees: [214, 231], grows: 3, birds: 219, deer: 224, apart: 2.2, walksIn: 5, monster: 229 };
const DEER = [0.95, 0.78, 0.45];
/**
 * The giant Flaky Test Monster starship at the end of the road, in the standard edition.
 * fights: when it can be hit and fires (seconds, from, to); between them, in the quiet bars, and
 * before, it has its shield. Only the hits in the last one, the finale, fill it up, and so many of them do;
 * those before it bring what earlyColor() says. The little flower alone hits it once a beat, so it always wins, just before the end.
 * flees: when it leaves, if it was not beaten. every: beats between two things it throws, for each
 * fight, 0 for none. grows: its height as a part of the window's, by seconds; wide: the most of its width.
 */
const SHIP = {
  fights: [[123, 150], [150, 165.5], [181.6, 211.5]], hits: 44, flees: [211.5, 213.8], every: [0, 8, 4],
  grows: [[115, 0.24], [148, 0.3], [152, 0.38], [181, 0.38], [184, 0.44], [213, 0.5]], wide: 0.94,
  up: -0.05, // of the height, how far it hovers above the horizon
  top: 92, // px over it for the score and its own bar
  weaves: 0.1, // of the width, to each side
};
/** Filled with color, it dances among fireworks for this many beats, and turns into the supernova on the next one. */
const SHIP_FALLS = 4;
/** What it throws are red crosses, failed tests: how many beats one takes to the little flower, from
 *  how far away it comes (px), its size (px), and how high one has to jump over it (px). */
const CROSS = { beats: 4, from: 1900, size: 30, high: 60 };
const RED = [1, 0.16, 0.12];
/** How far a shot flies along the road, as a part of what can be seen, before it goes for the
 *  starship, and how long it takes from there (seconds). */
const BOLT = { from: 0.7, seconds: 0.22 };
/** The monster: when its mesh is loaded, and how long until the next try if that fails (seconds), its height as parts of the window's height and
 *  width, the smaller one counts, and its place as a part of the width, also in a narrow window. */
const MONSTER = { loads: 95, retry: 10, tall: [0.16, 0.21], home: [0.33, 0.17] };
/** Below this width (CSS pixels) there is only room for one on each side of the little flower. */
const NARROW = 700;
/** Where the fireworks peak, marked on the seek bar (seconds). */
const PEAKS = [150, 181.5];
/** When the camera swings behind the flowers, and back to the side (from, to; seconds). */
const TURN_BEHIND = [106, 128];
const TURN_BACK = [214, 230];
/** In the break before the finale the camera goes round the little flower: from the bar in
 *  which the beat is gone to the one on which it is back (beats). What only this needs, such as
 *  the way behind, comes and goes within so many beats at both ends. */
const ORBIT = [340, 368];
const ORBIT_FADE = 3;
/** How many times it goes round, a whole number, so that it ends where it began. The first time
 *  takes more than half of the break, then it is a whirlwind. How late that gets fast, and how
 *  late it stops: the higher, the later. At its fastest it goes round about once a second. */
const ORBIT_TURNS = 5;
const ORBIT_GAIN = 2;
const ORBIT_STOP = 14;
/** How far behind the little flower the others are still seen meanwhile. */
const ORBIT_SIGHT = 2000;
/** Where the little flower looks meanwhile, a new place every two beats: to the right and down on
 *  the screen, -1 to 1. In the middle, seen from the front, it looks at the viewer. */
const LOOKS = [[0, 0], [-1, 0], [-0.8, -0.5], [1, 0], [0.9, 0.1], [0.2, -0.9], [0, 0], [0, 0], [-0.9, 0.2], [-0.2, -0.9], [0.4, -0.8], [0, 0], [0, 0], [0, 0]];
const LOOK_BEATS = 2;
/** Once behind them, all wait for the bridge of the song to end: from here (seconds) to the
 *  beat on which they shoot off at warp speed. The last beats before it they crouch. */
const WAIT_FROM = 121;
const WARP_BEAT = 304;
const CHARGE_BEATS = 6;
/** The bass drops out at 2:11 and only single hits are left: on which beats they are, and how strong.
 *  The flowers dance to them: a hop takes the beat before a hit and lands on it. The last ones are
 *  in the build-up that follows. */
const HITS = [[264, 1], [268, 0.6], [272, 1], [276, 0.6], [280, 1], [284, 1], [288, 1], [290, 0.5], [292, 0.6], [294, 0.7], [296, 0.8]];
/** While they dance (beats), how high they hop as a part of a jump, and how far they sway. */
const DANCE = { from: 263, to: 298, hop: 0.35, sway: 0.3 };
/** The camera meanwhile, as [from beat, how many beats it takes, how close it is then, how it moves]:
 *  a step back along the road on every hit, then far back, like a bow that is drawn and held for a
 *  moment. Then it is let go and shoots in like an arrow, see glide(). */
const push = (p) => 1 - (1 - p) ** 3;
/** The shot begins on this beat and gets faster until it lands on that of the warp: over all but the
 *  last bit of the way, which takes only a few frames more, so that it stops without a jolt. From
 *  the same beat on the road rushes past at full speed, see PACE and WARP. */
const SHOT_FROM = 302.6;
const SHOT_LANDS = WARP_BEAT - 0.04 - SHOT_FROM; // beats
const SHOT_BEATS = SHOT_LANDS + 0.5;
const SHOT_FAST = 0.93;
function glide(p) {
  const at = (p * SHOT_BEATS) / SHOT_LANDS;
  if (at < 1) return SHOT_FAST * at ** 2;
  const left = 1 - SHOT_FAST;
  return 1 - left * Math.exp((-2 * SHOT_FAST / left) * (at - 1));
}
const DIVE = [
  [264, 0.8, 0.91, push], [268, 0.8, 0.85, push], [272, 0.8, 0.76, push], [276, 0.8, 0.7, push],
  [280, 0.8, 0.62, push], [284, 0.8, 0.55, push], [288, 0.8, 0.48, push], [290, 0.8, 0.45, push],
  [292, 0.8, 0.42, push], [294, 0.8, 0.39, push], [296, 0.8, 0.36, push],
  [298, 4, 0.28, (p) => smooth(p)], [SHOT_FROM, SHOT_BEATS, 1, glide],
];
/** The beat on which the bass sets in (0:20). The little flower takes off on it for its first jump,
 *  to get the pollen above it. */
const FIRST_JUMP_BEAT = 40;
/** How much warp there is: the stars become streaks (seconds, 0 to 1). It begins as the camera
 *  shoots in, and is all there on the beat on which that lands. None in the break before the finale. */
const WARP = [[149.8, 0], [150.2, 1], [166.2, 1], [168, 0], [181.2, 0], [182.4, 1], [212, 1], [216, 0]];
const WARP_STARS = 110;
/** How far the sky moves to the left while the camera turns, in widths of the window. */
const SKY_TURN = 1.3;
/** The way after which the hills repeat (px). */
const HILLS_ROUND = TAU * 1000;
/** The supernova that comes into view with the turn, a large round equalizer above the end of
 *  the road: its rays (twice from bass to treble and back), its height above the horizon and its size as parts of the window. */
const NOVA_RAYS = 32;
const NOVA_UP = 0.21;
const NOVA_SIZE = [0.34, 0.21]; // of the width, of the height; the smaller one counts
/** In the Christmas edition a tree stands there instead, one tier of branches for each part of
 *  the sound. Its width as a part of the supernova's size, and the colors of the baubles. */
const TREE_WIDE = 0.76;
const TREE_GREEN = [0.12, 0.85, 0.3];
const BAUBLES = [[1, 0.2, 0.2], [1, 0.8, 0.2], [0.35, 0.6, 1], [1, 0.45, 0.85]];
/** In the New Year's Eve edition it is the next year. Its height and most width as parts of the
 *  window, and how far its middle opens for the little flower, in widths of a digit. */
const YEAR_ROAD = { tall: 0.27, wide: 0.86, open: 0.9 };
/** The strokes of a bold digit are about this far apart when it is large (px). */
const BOLD_APART = 9;
/** The width of a digit as a part of its height, and the space after it as a part of its width. */
const DIGIT_WIDE = 0.62;
const DIGIT_SPACE = 0.32;
/** An oval in four curves, for the digits below. */
const oval = (x, y, rx, ry) => [[1, 0, 1, 1], [0, 1, -1, 1], [-1, 0, -1, -1], [0, -1, 1, -1]]
  .map(([ax, ay, bx, by], i, all) => [x + ax * rx, y + ay * ry, x + bx * rx, y + by * ry, x + all[(i + 1) % 4][0] * rx, y + all[(i + 1) % 4][1] * ry]);
const SIX = [[0.85, 0.05, 0, 0.05, 0, 0.67], ...oval(0.5, 0.69, 0.5, 0.31)];
/** The digits as curves [x0, y0, x1, y1, x2, y2] in a box from 0 to 1, y down; x1, y1 bends. */
const DIGITS = [
  oval(0.5, 0.5, 0.5, 0.5),
  [[0.15, 0.25, 0.4, 0.18, 0.55, 0], [0.55, 0, 0.55, 0.5, 0.55, 1], [0.15, 1, 0.5, 1, 0.95, 1]],
  [[0, 0.28, 0.02, 0, 0.5, 0], [0.5, 0, 1, 0, 1, 0.3], [1, 0.3, 1, 0.5, 0, 1], [0, 1, 0.5, 1, 1, 1]],
  [[0.03, 0.12, 0.25, 0, 0.5, 0], [0.5, 0, 0.95, 0, 0.95, 0.24], [0.95, 0.24, 0.95, 0.47, 0.4, 0.47], [0.4, 0.47, 1, 0.47, 1, 0.73], [1, 0.73, 1, 1, 0.5, 1], [0.5, 1, 0.2, 1, 0, 0.86]],
  [[0.7, 0, 0.35, 0.35, 0, 0.7], [0, 0.7, 0.5, 0.7, 1, 0.7], [0.7, 0, 0.7, 0.5, 0.7, 1]],
  [[0.95, 0, 0.5, 0, 0.12, 0], [0.12, 0, 0.1, 0.2, 0.06, 0.45], [0.06, 0.45, 0.3, 0.36, 0.5, 0.36], [0.5, 0.36, 1, 0.36, 1, 0.68], [1, 0.68, 1, 1, 0.5, 1], [0.5, 1, 0.2, 1, 0, 0.88]],
  SIX,
  [[0, 0, 0.5, 0, 1, 0], [1, 0, 0.5, 0.45, 0.35, 1]],
  [...oval(0.5, 0.24, 0.42, 0.24), ...oval(0.5, 0.74, 0.5, 0.26)],
  SIX.map((curve) => curve.map((value) => 1 - value)), // upside down
];
/** What brings color into the world, as parts of all of it: the flowers that were filled (full: so many
 *  are enough), the song, and what stands at the end of the road, see worldColor(). */
const WORLD = { flowers: 0.2, song: 0.3, boss: 0.5, full: 10 };
/** The color of the song, as [seconds, amount]; in the New Year's Eve edition it is YEAR_COLORS. */
const SONG_COLORS = [[106, 0], [148, 1]];
/** The same for the end of the road where there is nothing to shoot at. */
const ROAD_COLORS = [[150, 0], [165, 0.5], [181, 0.5], [184, 1]];
/** The part of the flowers the little one has filled by itself until a time in the song, for a jump there. */
const ALONE_COLORS = [[51, 0], [106, 0.6], [213, 1]];
/** The forest at the end is in color in any case. */
const LAST_COLORS = [[213, 0], [222, 1]];
/** How much of its color the world lets fall on the ground, the grass and the hills. */
const SOAK = 0.65;
/** A filled flower: how fast the color spreads from its heart (radii per second) and how far it has
 *  to go, how high it jumps for joy and then hops on every beat, as parts of a jump. */
const FILL = { speed: 2.6, all: 1.5, joy: 0.55, hop: 0.2 };
/** Distance from the camera at which things are drawn at half size, when seen from behind. */
const FOCUS = 800;
/** How far the camera stands back behind the middle of the way. */
const STAND_BACK = 330;
/** Looking around after the song: how fast held keys turn (radians per second) and zoom (times per
 *  second), how much of a full turn a drag across the window is, how close and how far it goes, how
 *  fast the view follows, and for how long the words step back after the last touch (seconds). */
const LOOK = { turn: 1.5, zoom: 2.2, drag: 0.5, zooms: [0.5, 2.4], follows: 9, back: 3 };
const LOOK_KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'closer', ArrowDown: 'away', '+': 'closer', '=': 'closer', '-': 'away',
};
/** Grass all around, only for looking around: how many blades, and how far it reaches (px). */
const MEADOW = 700;
const MEADOW_REACH = 1500;
/** How far beside the road the deer walk (px). */
const DEER_BESIDE = 300;
/** The same for the monster, which has to leave the road to the little flower. */
const MONSTER_BESIDE = 170;
/** Lanes side by side that the flowers walk in; from the side they look like one. */
const LANES = 5;
const MIDDLE_LANE = 2;
/** The little flower in the center: its yellow heart, and how tall it is at the end, as a
 *  part of the window's height. */
const YELLOW = [1, 0.8, 0.1];
/** What there is to collect gets the green of the monster (MONSTER_GREEN in monster-face.js); it is white before. */
const GREEN = [0.18, 0.82, 0.18];
const HERO_TALL = 0.36;

/** The big stars are small round equalizers that move only when the camera turns: one ray for each band,
 *  longer the louder it is, and where there is room the same again on the other side. Top and bottom of their sky, as parts of the height;
 *  their size, the smallest and the largest; how fast the rays grow and shrink, per second. */
const SKY = [0.17, 0.56];
const STAR_SIZES = [46, 78];
const SKY_RISE = 40;
const SKY_SINK = 7;

/** Room around the little flower, in sizes of its head: no light of the fireworks closer than
 *  the first, all of it from the second on. */
const ROOM = [1.3, 2.3];

/** Beats a rocket flies before it bursts. */
const FLIGHT_BEATS = 3;
/** The flowers open one after the other, this many beats apart, from the first bar on. */
const OPENING_BEATS = 1.5;

const DAISY = 0, ROSE = 1, DAHLIA = 2, DANDELION = 3, TULIP = 4, LILY = 5;
/** The flower of each band of the spectrum, from the bass to the treble. */
const KINDS = [DAHLIA, ROSE, LILY, DAISY, DANDELION, TULIP, LILY, DANDELION];
/** Head size of the lowest and the highest band. */
const HEAD_SIZES = [92, 56];
/** How far the music opens and closes a flower: its size, silent and at full level. */
const BLOOM = [0.2, 1.5];
/** How fast a bloom follows its band up and down, per second: quick to jump, slow to sink. */
const RISE = 45;
const SINK = 9;

/** Width of a cell at the start, before the game gets faster. */
const CELL = 130;
/** How fast the game is over the song, as [seconds, times the speed at the start]. */
const PACE = [[0, 1], [33.8, 1], [35.2, 1.75], [67, 1.9], [100, 2.2], [118, 1.3], [149.7, 1.3], [149.8, 5], [152, 5], [166.2, 7.8], [168, 1.3], [181.2, 1.3], [182.4, 11.1], [212, 17], [217, 1.5], [243, 1]];
/** The pace at the start and at the end of the warp, between which it only gets faster. */
const RUSH = [5, 17];
const PACE_CALM = 1.4; // the most with reduced motion
/** The larger the little flower, the longer its strides when it runs: from a part of its full
 *  size on, it takes only every second or fourth step, but at least one per beat. */
const LONG_STRIDES = [[0, 1], [0.25, 2], [0.6, 4]];
const LONGEST = 0.75; // how much further its legs reach at full size
/** Steps per beat and how much of a run they are (0 to 1), as [from second, steps, run]:
 *  walking, running from the beat on which the melody sets off, slowing down for the wait, warp,
 *  a walk in the break, warp again, and calming down. */
const CADENCE = [[0, 1, 0], [33.8, 2, 0.75], [116, 1, 0], [150, 4, 1], [166.7, 1, 0], [181, 4, 1], [214, 2, 0.35], [229, 1, 0]];
/** The other flowers come toward the little one and want color: a shot in the bloom. How large
 *  and bright they are (from the side, from behind), how fast they walk themselves (px per
 *  beat), how far apart they come (beats), and how far they can be seen coming from behind. */
const FOE_SCALE = 0.72;
const FOE_LIGHT = [0.95, 1];
const FOE_WALK = 45;
const FOE_GAP = [10, 16];
const FOE_SIGHT = 2600;
/** How high their blooms are above that of the little flower, as parts of its jump: always too
 *  high to hit from the ground. */
const FOE_ABOVE = [0.34, 0.74];
/** How far the lower edge of a bloom stays above the highest shot from the ground (px). */
const FOE_CLEAR = 8;
/** Shots: px per second from the side and from behind, seconds between two of them, and the
 *  least size of a bloom to hit (px). */
const SHOT_SPEED = [1500, 4600];
const SHOT_EVERY = 0.2;
const EASY_HIT = 36;
/** How far above or below a coin or pollen a shot still hits it (px). */
const EASY_FIND = 26;
/** Their sounds fall on sixteenths. One that is late by less than this part of a sixteenth still
 *  counts as on time. */
const SHOT_GRID = 4;
const SHOT_LATE = 0.1;
/** Shots on the beat are asked for this much ahead (seconds), more than a frame, to be in time. */
const SHOT_AHEAD = 0.05;
/** The tempo for what moves; it varies a little, so what is heard goes by BEATS. */
const BEAT_SECONDS = 60 / 121.6;
/** Steering: seconds without a key until the flower walks by itself again, how long its own
 *  jump takes, how long a jump asked for in the air is remembered, and its speed sideways. */
const AUTO_AFTER = 10;
const JUMP_SECONDS = 0.9;
const JUMP_MEMORY = 0.25;
const SIDE_SPEED = 460;
/** Touch: how far a finger may move (px) and how long it may rest (ms) to count as a tap, and
 *  how far it moves for a swipe up or down, or to the next lane. */
const TAP_MOVE = 14;
const TAP_TIME = 300;
const SWIPE = 36;
const SWIPE_LANE = 48;
/** A hue that stands for white, for dust. */
const WHITE = 90;
/** And one for the green of what is collected, also when all else is black and white. */
const COLLECTED = 100;
/** From this one up it is a hue again, but in full color, however little the world has: the color the
 *  little flower shoots. */
const PAINT = 200;
/** A hue in full color. Turned into 0 to 1 first, because one below 0 would come out as another meaning. */
const painted = (hue) => PAINT + hue - Math.floor(hue);
/** Room under the ground for the player's controls. */
const GROUND_HEIGHT = 74;
/** Every how many cells something stands in the way, about. */
const OBSTACLE_EVERY = 4;
/** The game: points for what the little flower gets, and how much each feeds it. FULL is the
 *  food that makes it as big as it can be; a crash costs some. */
const POLLEN = { points: 5, food: 1 };
const COIN = { points: 10, food: 2 };
const STOMP = { points: 25, food: 3 };
const SHOT = { points: 50, food: 3 };
const SHIP_HIT = { points: 10, food: 0 };
const SHIP_BEATEN = { points: 1000, food: 10 };
const CRASH_FOOD = 4;
const FULL = 345;
/** Every so many things in a row without a crash multiply the points once more, up to a most.
 *  Only for those who steer: the flower alone does not play for the best score. */
const STREAK = 8;
const MOST_TIMES = 5;
/** The points that rise stay this far from the sides and from the top, where the score is (px). */
const WON_EDGE = 50;
const WON_TOP = 70;
// The names in the browser's storage are from when the page was bloom.html, so that nobody loses a best score.
const BEST_KEY = 'bloom-best';
/** Whether the characters glow, in the browser's storage. */
const GLOW_KEY = 'bloom-glow';
/** Where the browser keeps the name of the player, and who plays without one. */
const PLAYER_KEY = 'bloom-player';
const DEFAULT_PLAYER = 'human';
/** The most letters of a name, as people count them, see lettersOf(). The width of the field in migration-v1.css is the same. */
const NAME_MOST = 15;
/** Beats per second of the stroll before the song has started. */
const STROLL = 1.1;
/** The GIF of the end screen, see also migration-v1-reel.js for the endless video. beats: how many steps the little flower takes until it starts again, a multiple of 8,
 *  so that all legs and the sway are back in place; delay: of a frame (hundredths of a second); settle: seconds
 *  before the first one, until everything swings evenly; and every how many of those frames the colors are counted. */
const LOOP = { beats: 8, delay: 8, settle: 3.2, count: 5 };
/** How much of the beat is seen in the endless video: the loop is quieter than the song. */
const REEL_PULSE = 0.6;
/** Its size (px), wide and upright, and where the year and the words are, as parts of its height: above the daisy at its full size. */
const GIF_SIZES = [{ width: 960, height: 540 }, { width: 540, height: 960 }];
const GIF_WORDS = { year: 0.1, tall: 0.12, wide: 0.6, words: 0.24, alone: 0.15, px: 0.034, most: 0.9 };

const MAX_SPARKS = 7000;
/** Pointer left alone this long: its pull lets go, and the controls fade while playing (s). */
const POINTER_REST = 5;
const CONTROLS_REST = 3;

const $ = (id) => document.getElementById(id);
/** The song. A link that starts it by itself gets a video element, without a picture: browsers let that one
 *  start silent, but no audio element. Otherwise it is audio, which goes on when a phone is locked. */
const song = (() => {
  const audio = $('song');
  if (!new URLSearchParams(location.search).has('autoplay')) return audio;
  const video = document.createElement('video');
  Object.assign(video, { id: audio.id, preload: 'auto', playsInline: true, disablePictureInPicture: true, tabIndex: -1, ariaHidden: 'true' });
  audio.replaceWith(video);
  video.src = audio.src;
  audio.removeAttribute('src');
  audio.load(); // or it would go on loading the song as well
  return video;
})();
const stage = $('stage');
let screen = createScreen(stage); // while a GIF or an endless video is made, another one: see walkOn()

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (x) => { const k = clamp(x); return k * k * (3 - 2 * k); };
const random = (a = 1, b = 0) => b + Math.random() * (a - b);
/** Moves a value toward a target at the same pace whatever the frame rate. */
const ease = (value, target, rate, dt) => target + (value - target) * Math.exp(-rate * dt);

/** Bright, slightly pastel colors around the circle of hues, as [r, g, b] from 0 to 1. */
const HUES = Array.from({ length: 256 }, (_, i) => [0, 0.33, 0.67]
  .map((shift) => 0.14 + 0.86 * (0.5 + 0.5 * Math.cos(TAU * (i / 256 - shift))) ** 0.85));
/** The colors of the New Year's Eve edition, from yellow to purple and back, so that the circle
 *  has no seam; its trees and its streaks at warp speed. */
const WARM = [[1, 0.85, 0.12], [1, 0.5, 0.08], [1, 0.14, 0.14], [0.72, 0.2, 1], [1, 0.14, 0.14], [1, 0.5, 0.08]];
const WARM_HUES = HUES.map((_, i) => {
  const at = (i / HUES.length) * WARM.length;
  const from = Math.floor(at);
  return WARM[from].map((value, k) => mix(value, WARM[(from + 1) % WARM.length][k], at - from));
});
const WARM_TREE = [0.62, 0.22, 0.8];
const WARM_STREAK = [1, 0.8, 0.62];
/** The same hues as colorful as the world is right now, see worldColor(). */
const SHADES = HUES.map((rgb) => [...rgb]);
const hueAt = (hues, hue) => hues[Math.floor((hue - Math.floor(hue)) * 256) & 255];
const fullColor = (hue) => hueAt(edition === 'newyear' ? WARM_HUES : HUES, hue);
const color = (hue) => {
  if (hue >= PAINT) return fullColor(hue);
  if (hue >= COLLECTED) return GREEN;
  return hue >= WHITE ? [0.8, 0.8, 0.8] : hueAt(SHADES, hue);
};
/** A color as far as the world has any; before that it is as bright, but gray. */
const toned = (rgb, amount = colorful) => rgb.map((value) => mix(Math.max(...rgb), value, amount));

// ---------------------------------------------------------------- state

let width = 0;
let height = 0;
let flowers = []; // that come, without color
let friends = []; // that were filled with it, and walk on
let blades = [];
let meadow = [];
let stars = [];
let dust = []; // tiny stars between them, only points
const skyLevels = SPECTRUM.map(() => 0);
let rockets = [];
let blossoms = [];
let lights = [];
let clock = 0; // seconds since the page opened
let time = 0; // position in the song, smoothed between the audio element's updates
let lastBeat = -1;
let colorful = 0; // how much color the world has, 0 to 1, see worldColor()
let size = 1; // scale of everything for the window
let ground = 0; // height of the ground on the screen
let swung = 0; // by the song: 0 from the side, 1 from behind
let view = 0; // how much depth there is: as much as it has turned, or all of it while looking around
let camera = {
  cos: 1, sin: 0, near: 0, back: 0, stretch: 1, horizon: 0, eye: 0, lane: 0, zoom: 1, rest: 1, wider: 1,
  turned: 0, pivot: 0, pivotRight: 0, pivotAway: 0, ahead: 0,
};
let orbit = 0; // how far the camera has gone round the little flower, as an angle
let orbiting = 0; // 0 to 1 while it does
let spin = 0; // how far it went in this frame
/** Looking around after the song. depth: how much of it there is, 0 to 1; yaw and zoom follow
 *  toYaw and toZoom; used: since when nobody has touched it. */
const gaze = { on: false, depth: 0, yaw: 0, toYaw: 0, zoom: 1, toZoom: 1, used: -Infinity };
const lookKeys = new Set(); // that are held, by what they do
let walk = 0; // how far the little flower has walked, in beats, in step with the music
let walked = 0; // and how far in this frame
let step = 0; // the whole part of walk
let going = 0; // 0 standing, 1 walking
let pace = 1; // width of a cell compared to the start
let cellWidth = CELL; // width of a cell on the screen, from the side
let distance = 0; // way covered on the screen, for what has no place in a cell
let farDistance = 0; // the same for what is far off, which stays in place while looking around
let cadence = 1; // steps per beat
let running = 0; // how much of a run they are
let run = 0; // 0 walking, 1 racing
let waiting = false; // for the bridge to end
let charge = 0; // 0 to 1 while they crouch for the warp
let dance = { on: 0, hop: 0, crouch: 0 }; // to the hits while they wait, see danceAt()
let warp = 0;
let rush = 0; // 0 to 1, how close to the top speed of the warp
let warpStars = [];
/** The editions, by their name in the address, and what is said about them below the choice. */
const EDITIONS = {
  standard: 'Shoot color into the big flowers, and fill the giant Flaky Test Monster starship at the end of the road with it.',
  supernova: 'Shoot color into the big flowers, and fly to the supernova at the end of the road.',
  christmas: 'Shoot color into the big flowers, and run to the tree at the end of the road.',
  newyear: 'Shoot color into the big flowers, clear the smoke off the old year until it turns into the new one, and stay for the fireworks at the end.',
};
const DEFAULT_EDITION = 'newyear';
/** The last words of an edition. */
const WISHES = { christmas: 'Merry Xmas!', newyear: 'Happy New Year!' };
const wish = () => WISHES[edition] ?? '';
let edition = Object.keys(EDITIONS).find((name) => new URLSearchParams(location.search).has(name)) ?? DEFAULT_EDITION;
/** The year to welcome: the next one, and in January the one that has just begun. */
const today = new Date();
const nextYear = today.getFullYear() + (today.getMonth() === 0 ? 0 : 1);
const [oldYear, newYear] = [nextYear - 1, nextYear].map((year) => [...String(year)].map(Number));
let ended = 0; // the clock when the song came to its end; 0 while it plays, and before
let sky = 0; // how far the stars have moved to the left, on the screen
let novaX = 0; // where the end of the road is, and what stands there
const broken = new Set(); // obstacles the little flower ran into
const strides = { hero: 0, others: 0 }; // steps taken, in pairs
const taken = new Map(); // coins and pollen that have their color, by cell and lane, and since when
const squashed = new Map(); // obstacles it landed on, and when
const game = { score: 0, food: 0, streak: 0, best: 0, filled: 0 }; // filled: how many flowers
let hueDrift = Math.random();
/** While a GIF or an endless video of the end screen is made: { part, beats, seconds, pulses, … }, see walkOn(). part is
 *  where it is in the loop, 0 to 1. All that moves has to be back where it was at the end of the loop, so what goes by the clock goes by part instead. */
let loop = null;
/** The angle of something that swings by the clock, so many radians a second. In a loop it is a whole number of turns. */
const swingAt = (rate) => (loop ? TAU * Math.max(1, Math.round((rate * loop.seconds) / TAU)) * loop.part : clock * rate);
/** How far the ground goes by in a loop, on the screen. */
const loopWay = () => (loop.beats / 2) * cellWidth;

const pointer = { x: 0, y: 0, tx: 0, ty: 0, wind: 0, pull: 0, moved: -99, trail: 0 };

const spark = {
  x: new Float32Array(MAX_SPARKS), y: new Float32Array(MAX_SPARKS),
  vx: new Float32Array(MAX_SPARKS), vy: new Float32Array(MAX_SPARKS),
  age: new Float32Array(MAX_SPARKS).fill(1), life: new Float32Array(MAX_SPARKS).fill(1),
  hue: new Float32Array(MAX_SPARKS), drag: new Float32Array(MAX_SPARKS),
  fall: new Float32Array(MAX_SPARKS), glow: new Float32Array(MAX_SPARKS), shy: new Uint8Array(MAX_SPARKS),
};
let nextSpark = 0;

/** Lays out the garden for the window. Flowers keep their state when only the size changes. */
function plant() {
  const old = new Map(flowers.map((flower) => [flower.id, flower]));
  const count = Math.round(clamp(width / 500, 2, 3));
  size = clamp(Math.min(width / 900, height / 760), 0.62, 1.35);
  ground = height - GROUND_HEIGHT;
  cellWidth = CELL * size * pace;
  let next = width / 2 + 150 * size; // where the next one starts
  flowers = Array.from({ length: count }, (_, i) => {
    const depth = [1, 0.62, 0.84, 0.7][i % 4];
    // The golden ratio spreads heights evenly without a visible pattern.
    const tall = (i * 0.618 + 0.3) % 1;
    // Side by side like the bars of an equalizer, from the bass to the treble.
    const bands = [Math.floor((i * SPECTRUM.length) / count), Math.floor(((i + 1) * SPECTRUM.length) / count)];
    const band = Math.floor((bands[0] + bands[1]) / 2);
    const kind = KINDS[band];
    return {
      id: i,
      ahead: old.get(i)?.ahead ?? (next += 520 * size), // of the middle, along the way
      above: old.get(i)?.above ?? random(...FOE_ABOVE),
      lane: old.get(i)?.lane ?? MIDDLE_LANE,
      // One that is already past the little flower must not run into it a second time.
      passed: old.get(i)?.passed ?? false, before: old.get(i)?.before ?? Infinity,
      x: 0, z: 0, up: 0, stalk: 0, headUp: 0, // along and across the way, and height of the hip
      scale: 1, small: 1, air: 0, crouch: 0, dir: -1, // it walks to the left
      leg: 0,
      longLeg: mix(56, 72, tall) * size * mix(0.8, 1, depth),
      radius: mix(...HEAD_SIZES, band / (SPECTRUM.length - 1)) * size * mix(0.75, 1, depth) * (kind === TULIP ? 0.8 : 1),
      depth, kind, bands, level: old.get(i)?.level ?? 0,
      petals: 8 + (i * 3) % 6,
      phase: i * 1.7,
      order: (i * 7) % count,
      squash: mix(0.72, 0.98, (i * 0.53) % 1),
      lean: old.get(i)?.lean ?? 0, leanSpeed: 0,
      grown: old.get(i)?.grown ?? 0,
      open: old.get(i)?.open ?? 0, openSpeed: 0,
      tipX: 0, tipY: 0, angle: 0,
    };
  }).sort((a, b) => a.depth - b.depth);
  blades = Array.from({ length: Math.round(width / 5) }, (_, i) => ({
    x: i * 5 + random(4), across: random(2.6, -2.6), tall: random(24, 6) * size * (0.7 + 0.3 * Math.sin(i * 0.09)), phase: random(TAU), shade: random(0.34, 0.14),
  }));
  meadow = Array.from({ length: MEADOW }, () => ({
    x: random(MEADOW_REACH, -MEADOW_REACH), z: random(MEADOW_REACH, -MEADOW_REACH), tall: random(26, 8), phase: random(TAU), shade: random(0.6, 0.25),
  }));
  dust = Array.from({ length: Math.round((width * height) / 11000) }, () => ({
    x: random(width), y: random(height * 0.7), phase: random(TAU), shade: random(0.3, 0.1),
  }));
  stars = [];
  const many = Math.round(clamp((width * height) / 160000, 4, 10));
  for (let i = 0; i < many; i++) {
    // The best of some places is the one farthest from the others, so they never touch.
    let best = null;
    for (let k = 0; k < 30; k++) {
      const x = random(width * 0.95, width * 0.05);
      const y = random(height * SKY[1], height * SKY[0]);
      const free = Math.min(1e9, ...stars.map((star) => Math.hypot(star.x - x, star.y - y)));
      if (!best || free > best.free) best = { x, y, free };
    }
    stars.push({
      x: best.x, y: best.y, radius: mix(...STAR_SIZES, (i * 0.618) % 1) * size,
      turn: random(TAU), hue: i * 0.17, phase: random(TAU),
    });
  }
  // So far behind that each gets its place as soon as it is drawn.
  warpStars = Array.from({ length: WARP_STARS }, () => ({ x: 0, y: 0, z: -Infinity, shade: 1 }));
}

// ---------------------------------------------------------------- the way

/** A number from 0 to 1 that is always the same for a cell, so the way needs no storing. */
const chance = (cell, salt = 0) => {
  const x = Math.sin(cell * 127.1 + salt * 311.7) * 43758.5453;
  return x - Math.floor(x);
};
/** From behind, a row of obstacles has gaps, but never in the little flower's lane. */
const hasLane = (cell, lane) => lane === MIDDLE_LANE || chance(cell, lane + 20) < 0.3;
/** What lies on the way from a cell on. A new section starts beyond the edge of the window, so
 *  that nothing appears or goes away in sight. */
let way = [{ from: -Infinity, has: ON_THE_WAY[0][1] }];
let builtAt = 0; // the time in the song at the last frame
let resized = false; // whether the window has a new size since then
let seeked = false; // whether someone moved to another place in the song since then, however near
let firstJump = null; // the cell of the first jump, see FIRST_JUMP_BEAT
const wayAt = (cell) => {
  let i = way.length - 1;
  while (i > 0 && cell < way[i].from) i--;
  return way[i].has;
};
const isComing = (flower) => flower.order < Math.ceil(COMING.findLast(([from]) => time >= from)[1] * flowers.length);
/** Where a flower waits until its section starts: out of sight, one behind the other. */
const waitingPlace = (flower) => sight() + 60 * size + flower.order * FOE_GAP[1] * foeStep();

/** How far the walk is behind the music, in beats. A cell starts on an even beat, so jumps start
 *  and land on those, and what lies in the middle of a cell is reached on an odd one. Until the
 *  first jump is over, it has to be the cell of that jump that comes on its beat. */
function beatsOff() {
  const beat = beatAt(time);
  if (firstJump !== null && beat < FIRST_JUMP_BEAT + 2) return firstJump * 2 + beat - FIRST_JUMP_BEAT - walk;
  const off = beat - walk;
  return off - 2 * Math.round(off / 2);
}

/** Keeps what is on the way in step with the song. */
function build() {
  const has = ON_THE_WAY.findLast(([from]) => time >= from)[1];
  // When the sound starts late or stutters, the time goes back a little; that is no jump.
  const jumped = seeked || time < builtAt - 0.5 || time > builtAt + 1;
  const again = jumped || resized;
  // The song also goes on while nothing is drawn, as in a hidden tab. What came in that time is past.
  if (jumped) {
    missFight();
    friends = [];
  }
  builtAt = time;
  resized = seeked = false;
  if (jumped) firstJump = null;
  // Until there is something on the way, and after a jump in the song, nobody sees it move.
  if (jumped || (!song.paused && time < ON_THE_WAY[1][0])) {
    const off = beatsOff();
    if (Math.abs(off) > 0.5) {
      walk += off;
      hero.at += off;
    }
  }
  // Its place stays the same from then on, also over a pause; the walk goes by it.
  const toGo = FIRST_JUMP_BEAT - beatAt(time);
  // On the start screen the walk goes on without the music, so there it has none yet.
  if ((!song.paused || time > 0) && firstJump === null && toGo > -0.25) firstJump = Math.round((walk + toGo) / 2);
  if (again) {
    // After a jump in the song, or with a new edge, everything is as it would be there.
    way = [{ from: -Infinity, has }];
    for (const flower of flowers) if (!isComing(flower)) flower.ahead = waitingPlace(flower);
  } else if (way.at(-1).has !== has) {
    way = [...way.slice(-2), { from: Math.ceil(walk / 2 + sight() / cellWidth) + 1, has }];
  }
}

/** Never two in a row, so there is always a cell to land and step in. */
const isObstacle = (cell) => wayAt(cell).obstacles && cell % 2 === 0 && chance(cell) < 2 / OBSTACLE_EVERY;
/** Where the little flower jumps by itself. */
const isJump = (cell) => isObstacle(cell) || cell === firstJump;
const cellX = (cell) => width / 2 + (cell - walk / 2) * cellWidth;

// ---------------------------------------------------------------- camera

let monster = null; // the walking one and the starship, once they are loaded

/** Where the camera should be at a time in the song. With reduced motion it stays put. */
const viewAt = (t) => (REDUCED.matches ? 0
  : smooth((t - TURN_BEHIND[0]) / (TURN_BEHIND[1] - TURN_BEHIND[0])) - smooth((t - TURN_BACK[0]) / (TURN_BACK[1] - TURN_BACK[0])));

/** How much of the way round is done, 0 to 1. The speed is p ** GAIN * (1 - p ** STOP), from zero
 *  to zero, and this is the sum of it. */
function whirl(p) {
  const sum = (x) => x ** (ORBIT_GAIN + 1) / (ORBIT_GAIN + 1) - x ** (ORBIT_GAIN + ORBIT_STOP + 1) / (ORBIT_GAIN + ORBIT_STOP + 1);
  return sum(clamp(p)) / sum(1);
}

/** Goes round in step with the song, so that it is back exactly on the beat. */
function moveOrbit() {
  const [from, to] = ORBIT;
  const beat = beatAt(time);
  const on = !REDUCED.matches && beat > from && beat < to;
  const before = orbit;
  orbit = on ? TAU * ORBIT_TURNS * whirl((beat - from) / (to - from)) : 0;
  // A jump in the song is no turn.
  spin = on && Math.abs(orbit - before) < 0.6 ? orbit - before : 0;
  orbiting = on ? smooth(Math.min(beat - from, to - beat) / ORBIT_FADE) : 0;
}

/** How close the camera is at a beat, by the song: 1 is its usual place, 0.5 twice as far. It moves
 *  evenly in the distance, as something that flies along the road does. */
function diveAt(beat) {
  let close = 1;
  for (const [from, takes, to, moves] of DIVE) {
    if (beat <= from) break;
    close = 1 / mix(1 / close, 1 / to, moves(clamp((beat - from) / takes)));
  }
  return close;
}

/** Turns and zooms the view as the keys ask, and back to the side when a new game starts. */
function lookAround(dt) {
  if (!ended) {
    lookKeys.clear();
    if (gaze.on) {
      // Back the short way, however often it went round.
      gaze.yaw = Math.atan2(Math.sin(gaze.yaw), Math.cos(gaze.yaw));
      gaze.on = false;
      gaze.toYaw = 0;
      gaze.toZoom = 1;
    }
  }
  const turn = lookKeys.has('right') - lookKeys.has('left');
  const zoom = lookKeys.has('closer') - lookKeys.has('away');
  if (turn || zoom) lookBy(turn * LOOK.turn * dt, LOOK.zoom ** (zoom * dt));
  gaze.yaw = ease(gaze.yaw, gaze.toYaw, LOOK.follows, dt);
  gaze.zoom = ease(gaze.zoom, gaze.toZoom, LOOK.follows, dt);
  gaze.depth = ease(gaze.depth, gaze.on ? 1 : 0, 3.5, dt);
  if (!gaze.on && gaze.depth < 0.002) Object.assign(gaze, { depth: 0, yaw: 0, zoom: 1 });
  document.body.classList.toggle('looking', gaze.on && clock - gaze.used < LOOK.back);
}

/** @param {number} yaw how much further to the right @param {number} [zoom] how many times closer */
function lookBy(yaw, zoom = 1) {
  gaze.on = true;
  gaze.used = clock;
  gaze.toYaw += yaw;
  gaze.toZoom = clamp(gaze.toZoom * zoom, ...LOOK.zooms);
}

function moveCamera(dt) {
  moveOrbit();
  swung = ease(swung, viewAt(time), 1.6, dt);
  if (swung < 0.0005) swung = 0;
  lookAround(dt);
  view = Math.max(swung, gaze.depth);
  // From behind, the pointer looks around a little.
  const byPointer = swung * (Math.PI / 2 + (pointer.x / width - 0.5) * 0.22 * pointer.pull);
  const yaw = byPointer + gaze.yaw;
  // At warp speed, a wider lens, the wider the faster: what is near rushes past.
  const near = view / mix(FOCUS, FOCUS * mix(0.72, 0.5, rush), warp);
  const rest = 1 / (1 + STAND_BACK * view * near); // the scale in the middle without any zoom
  const dived = REDUCED.matches ? 1 : diveAt(beatAt(time)) ** swung;
  const zoom = gaze.zoom * dived;
  const back = zoom === 1 || !near ? STAND_BACK * view : (1 / (rest * zoom) - 1) / near;
  const horizon = height * (0.47 + 0.05 * swung * pointer.pull * (0.5 - pointer.y / height));
  const eye = ground - horizon;
  // Zooming keeps the little flower, not its feet, where it is in the window.
  const middle = (hero.leg + hero.tall) * 0.55;
  camera = {
    cos: Math.cos(yaw + orbit), sin: Math.sin(yaw + orbit), near, back, eye, rest,
    // By the song it only moves along the road, at the same height: so the road looks the same from
    // far back as in the run, and the little flower stands further along it.
    zoom: gaze.zoom * dived,
    // How much more of the road is in the picture ahead.
    wider: 1 / dived,
    // Away from the end of the road, by the pointer and on the way round.
    turned: byPointer - (swung * Math.PI) / 2 + orbit,
    // It goes round the little flower, which stays at its place on the screen, in any lane.
    pivot: hero.z, pivotRight: -hero.z * Math.sin(byPointer), pivotAway: hero.z * Math.cos(byPointer),
    // Which way the road leads on the screen: 1 to the right, -1 to the left, 0 away or closer.
    ahead: gaze.depth ? Math.cos(yaw) : -Math.sin(orbit),
    // A narrow window has a short way; from behind it needs the depth all the same.
    stretch: mix(1, Math.max(1.1, 1200 / width), swung),
    horizon: horizon + (eye - middle) * rest * (1 - gaze.zoom),
    lane: Math.min(width * 0.18, 230 * size),
  };
  // The sky is too far off for perspective: it only turns, with the look of the pointer too.
  const look = swung > 0 ? Math.tan(byPointer - swung * Math.PI / 2) * swung / camera.near : 0;
  sky = swung * width * SKY_TURN + look;
  novaX = width / 2 + width * SKY_TURN - sky;
  if (orbit) {
    // The end of the road goes with the road. The stars go round a whole number of times, as fast
    // as that in the middle of the window, so that they are back in place as well.
    novaX = Math.cos(camera.turned) > 0.1 ? width / 2 + width * SKY_TURN * (1 - swung) - Math.tan(camera.turned) / camera.near : width * 9;
    sky += (orbit / TAU) * skyRound() * Math.max(1, Math.round((TAU * FOCUS) / skyRound()));
  }
  if (gaze.depth) {
    // Where the lines of the road meet, and out of sight while that is behind the camera.
    novaX = camera.sin > 0.1 ? width / 2 + camera.cos / camera.sin / camera.near : width * 9;
    // The new year is not at the end of the road any more, but behind the little flower.
    if (edition === 'newyear') novaX = camera.sin < -0.1 ? project(width / 2 - YEAR_WAY.behind, 0, 0).x : width * 9;
    sky += gazeShift(skyRound());
  }
}

/**
 * How far something that repeats every so many pixels moves to the left when the visitor looks
 * around: after a full turn it is in its place again, as fast as the ground turns or nearly so.
 */
const gazeShift = (round) => gaze.yaw * Math.max(1, Math.round((TAU * FOCUS) / round)) * (round / TAU);

/**
 * Puts a point of the world on the screen. From the side there is no perspective at all, so
 * the picture is the flat one; it grows in as the camera turns.
 * @param {number} x along the way @param {number} up above the ground
 * @param {number} z across the way, away from the viewer at first
 * @returns {{ x: number, y: number, s: number }} s is the scale, 0 behind the camera
 */
function project(x, up, z) {
  const along = (x - width / 2) * camera.stretch;
  const across = z - camera.pivot;
  const right = along * camera.cos - across * camera.sin + camera.pivotRight;
  const away = 1 + (along * camera.sin + across * camera.cos + camera.pivotAway + camera.back) * camera.near;
  const s = away < 0.4 ? 0 : 1 / away;
  return { x: width / 2 + right * s, y: camera.horizon + (camera.eye - up) * s, s };
}

/** Things fade in the distance, and when they come too close to the camera. */
const haze = (s) => mix(1, clamp((s / camera.zoom - 0.27) * 1.7) * clamp((2.1 - s) * 2), view);
const laneZ = (lane) => (lane - MIDDLE_LANE) * camera.lane;

/** The dance at a beat: how much of it there is, how high the hop is, and how deep the knees bend
 *  after it has landed. */
function danceAt(beat) {
  const on = smooth(beat - DANCE.from) * smooth((DANCE.to - beat) / 2);
  let [hop, crouch] = [0, 0];
  for (const [hit, strong] of HITS) {
    const p = beat - hit + 1;
    if (p > 0 && p < 1) hop = 4 * p * (1 - p) * strong * DANCE.hop;
    if (p >= 1) crouch = Math.exp((1 - p) * 3) * strong;
  }
  return { on, hop, crouch };
}

/** Takes the flowers forward in step with the beat, and lets them stop on both feet. */
function advance(dt, music) {
  build();
  const before = walk;
  const beatNow = beatAt(time);
  const waited = waiting;
  waiting = !song.paused && !REDUCED.matches && time >= WAIT_FROM && beatNow < WARP_BEAT;
  charge = waiting ? smooth((beatNow - WARP_BEAT + CHARGE_BEATS) / CHARGE_BEATS) : 0;
  // In a pause a hop comes down softly from where it is.
  const danced = waiting ? danceAt(beatNow) : { ...dance, on: 0 };
  dance = { ...danced, on: ease(dance.on, danced.on, 12, dt) };
  warp = REDUCED.matches || song.paused ? ease(warp, 0, 3, dt) : ease(warp, along(WARP, time), 6, dt);
  if ((!song.paused && !waiting) || time === 0) {
    const onward = dt * (loop ? loop.beats / loop.seconds : song.paused ? STROLL : 1 / BEAT_SECONDS);
    walk += onward;
    if (!song.paused) {
      // After a pause it can be a beat or two off. It catches up without a lurch, or stands
      // until the music is there, but never walks backward.
      const off = beatsOff();
      const most = Math.abs(off) > 0.5 ? dt : Infinity;
      walk += clamp(off * (1 - Math.exp(-7 * dt)), -onward, most);
    }
  } else {
    // Finish the step or the jump that was begun. The little flower's jumps take two beats.
    const end = Math.ceil((walk - 0.01) / 2) * 2;
    walk = end - walk < 0.004 ? end : ease(walk, end, 5, dt);
  }
  going = ease(going, clamp((walk - before) / dt / STROLL), 8, dt);

  const moved = walk - before;
  walked = moved;
  const fastest = REDUCED.matches ? PACE_CALM : Infinity;
  pace = ease(pace, Math.min(fastest, along(PACE, time)), 2.5, dt);
  rush = warp * clamp((pace - RUSH[0]) / (RUSH[1] - RUSH[0]));
  cellWidth = CELL * size * pace;
  distance += (moved * cellWidth) / 2;
  if (!loop) farDistance += ((moved * cellWidth) / 2) * (1 - gaze.depth); // there loop.part says how far
  const setsOff = waited && !waiting && !song.paused; // on the beat of the warp

  const now = Math.floor(walk);
  if (now !== step || setsOff) {
    step = now;
    const [, steps, asRun] = CADENCE.findLast(([from]) => time >= from);
    running = asRun;
    cadence = REDUCED.matches ? Math.min(steps, 2) : steps;
    for (const gone of [taken, squashed]) for (const key of gone.keys()) if (key / LANES < walk / 2 - 20) gone.delete(key);
    for (const key of broken) if (key / LANES < walk / 2 - 20) broken.delete(key);
  }
  // From the wait it is in full run at once.
  run = setsOff ? running : ease(run, REDUCED.matches || waiting ? 0 : running, 3.5, dt);
  // A foot comes down on every beat, also right after the steps have become faster.
  const longer = LONG_STRIDES.findLast(([from]) => hero.grown >= from)[1];
  for (const [who, pairs] of [['hero', Math.max(Math.min(1, cadence), cadence / longer) / 2], ['others', Math.max(1, cadence / 2)]]) {
    const off = strides[who] + moved * pairs - (walk - step) * pairs;
    strides[who] += moved * pairs - (off - Math.round(off * 2) / 2) * (1 - Math.exp(-6 * dt));
  }

  // The others come closer, by the way that goes by and by their own steps.
  for (const flower of flowers) {
    flower.stepped = moved * foeStep();
    if (!isComing(flower) && (gaze.depth || flower.ahead > sight() + 50 * size)) {
      // It does not move at all while it waits, or a slow frame could carry it into view.
      flower.stepped = 0;
      flower.ahead = waitingPlace(flower);
      continue;
    }
    flower.ahead -= flower.stepped;
    if (flower.ahead < wayOut()) sendAgain(flower);
  }
  for (const friend of friends) friend.ahead -= moved * foeStep();
  friends = friends.filter((friend) => friend.ahead >= wayOut());
}

/** How far behind the little flower the others are out of the picture (px, negative). */
const wayOut = () => -mix(width / 2 + 160 * size, mix(420, ORBIT_SIGHT, orbiting) * size, view);

/** A value from a table of [seconds, value], in a straight line between its rows. */
function along(table, t) {
  const next = table.findIndex(([at]) => at > t);
  const i = next < 0 ? table.length - 1 : Math.max(1, next);
  const [t0, v0] = table[i - 1];
  const [t1, v1] = table[i];
  return mix(v0, v1, clamp((t - t0) / (t1 - t0)));
}

/**
 * Where the flower is in its own jump, over an obstacle or for the first pollen up high, when it walks by itself.
 * @param {number} at how far along the way, in beats; a jump takes two
 * @param {number | null} [leap] a cell it jumps in all the same, to shoot
 * @param {number} bend how long the knees are bent before and after, in the same beats
 */
function jumpAt(at, bend, leap = null) {
  const cell = Math.floor(at / 2);
  const part = at / 2 - cell; // in the cell, whose middle is the obstacle
  const air = isJump(cell) || cell === leap ? 4 * part * (1 - part) : 0;
  let crouch = 0;
  if (part * 2 < bend && isJump(cell - 1)) crouch = Math.sin(((part * 2) / bend) * Math.PI);
  if ((1 - part) * 2 < bend && isJump(cell + 1)) crouch = Math.sin((((1 - part) * 2) / bend) * Math.PI);
  return { cell, part, air, crouch };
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

/** The things in the way: how high they are, and which: a pipe, a crate or a mushroom. */
const lookOf = (cell) => Math.floor(chance(cell, 3) * 3);
const highOf = (cell) => mix(34, 54, chance(cell, 1)) * size * (lookOf(cell) === 2 ? 1.5 : 1);

/** Where there is pollen: between the obstacles, in a fixed rhythm of three cells and a rest, so it
 *  is taken on the beat; from behind in one lane for a few cells. The first jump always has some. */
const hasPollen = (cell, lane) => (cell === firstJump && lane === MIDDLE_LANE)
  || (wayAt(cell).pollen && !isObstacle(cell) && cell % 4 !== 2
    && (view < 0.3 || lane === Math.floor(chance(Math.floor(cell / 4), 81) * LANES)));
/** Some of it hangs high, so only a jump gets it. The flower alone leaves that, but for the first. */
const isHigh = (cell) => cell === firstJump || chance(cell, 82) < 0.35;
const pollenUp = (cell) => (isHigh(cell) ? coinUp() : 30 * size);

/** Gives the coin or pollen of a cell its color, in sparks. It stays where it is.
 *  @param {boolean} [shot] whether a shot did it, so that the points rise from there */
function collect(cell, lane, thing, shot = false) {
  const key = cell * LANES + lane;
  if (taken.has(key)) return;
  taken.set(key, clock);
  const at = project(cellX(cell + 0.5), thing === COIN ? coinUp() : pollenUp(cell), laneZ(lane));
  const count = thing === COIN ? 26 : 12;
  for (let i = 0; i < count * haze(at.s); i++) {
    const a = (i / count) * TAU;
    const speed = random(190, 120) * size * at.s * (thing === COIN ? 1 : 0.6);
    addSpark(at.x, at.y, Math.cos(a) * speed, Math.sin(a) * speed - 40, random(1, 0.5), COLLECTED, 2.4, 160, 1);
  }
  reward(thing, shot ? at : undefined);
}

/** The color of a coin or pollen, white until the little flower or a shot gets it, and how much larger
 *  it is right after that. */
function lookOfFind(cell, lane) {
  const since = taken.get(cell * LANES + lane);
  return since === undefined ? { rgb: [1, 1, 1], pop: 1 } : { rgb: GREEN, pop: 1 + 0.9 * Math.exp((since - clock) * 5) };
}

/** Colors what a shot passes on its way from one place to another. It flies on. What it passes came closer
 *  in the same frame, so the way starts from where the road was before. */
function shootFinds({ up, z }, from, to) {
  const lane = view > 0.3 ? MIDDLE_LANE + Math.round(z / camera.lane) : MIDDLE_LANE;
  const cellAt = (x, way) => (x - width / 2) / cellWidth + way / 2 - 0.5;
  for (let cell = Math.ceil(cellAt(from, walk - walked)); cell <= cellAt(to, walk); cell++) {
    const isCoin = isObstacle(cell);
    if (isCoin ? view >= 0.3 && !hasLane(cell, lane) : !hasPollen(cell, lane)) continue;
    if (Math.abs((isCoin ? coinUp() : pollenUp(cell)) - up) < EASY_FIND * size) collect(cell, lane, isCoin ? COIN : POLLEN, true);
  }
}

/**
 * Whether it only walks behind the start screen, for show. In a pause it still counts what the
 * little flower meets, since it finishes the step or the jump that was begun.
 */
const isShow = () => song.paused && time === 0;

/**
 * Points on the screen, and food for the little flower.
 * @param {{ points: number, food: number }} thing that it got
 * @param {{ x: number, y: number }} [hit] where on the screen a flower was shot; without it the
 *   points rise from the little flower
 */
function reward({ points, food }, hit) {
  if (isShow()) return;
  game.food = Math.min(FULL, game.food + food);
  if (food) hero.gulp = 1;
  game.streak = hero.steered ? game.streak + 1 : 0;
  const won = points * times();
  game.score += won;
  showScore();
  floatUp(`+${won}`, hit);
}

const times = () => Math.min(MOST_TIMES, 1 + Math.floor(game.streak / STREAK));

/** A word that rises and fades, from where a flower was hit or else from the little flower. */
function floatUp(text, hit) {
  const x = hit ? clamp(hit.x, WON_EDGE, width - WON_EDGE) : hero.headX;
  const y = Math.max(WON_TOP, hit ? hit.y : hero.headY - hero.head * 1.3);
  if (film) {
    // The page is hidden while it records, so there the word would never fade and go.
    film.picture.addWord(text, x, y);
    return;
  }
  const word = document.createElement('span');
  word.className = 'won';
  word.textContent = text;
  word.style.left = `${x}px`;
  word.style.top = `${y}px`;
  word.addEventListener('animationend', () => word.remove());
  $('won').append(word);
}

const digits = (number) => String(number).padStart(5, '0');

function showScore() {
  $('points').textContent = digits(game.score);
  $('times').textContent = times() > 1 ? `x${times()}` : '';
  if (game.score > game.best) {
    game.best = game.score;
    // Storage can be switched off; the best score then lasts as long as the page.
    try { localStorage.setItem(BEST_KEY, game.best); } catch { /* not kept */ }
  }
  $('best').textContent = digits(game.best);
}

function newGame() {
  Object.assign(ship, { falls: 0, taken: 0, takenEarly: 0, beaten: false });
  resetShip();
  foeYear.taken = 0;
  foeYear.beaten = false;
  resetYear();
  friends = [];
  Object.assign(game, { score: 0, food: 0, streak: 0, filled: 0 });
  showScore();
}

// ---------------------------------------------------------------- the little flower

/**
 * A small white daisy with a yellow heart, the one flower in front. It walks one step per
 * beat, then runs, then flies at warp speed, and grows with what it collects. It never goes up as a firework, and no light colors it. It walks by itself, jumps
 * and all, until somebody presses a key.
 */
const hero = {
  kind: DAISY, petals: 9, heart: YELLOW, core: 0.4, order: 0, foot: 0,
  x: 0, z: 0, up: 0, leg: 0, tall: 0, radius: 0, small: 1, reach: 0, air: 0, crouch: 0, lean: 0, grown: 0,
  headX: 0, headY: 0, head: 0, footY: 0, // on the screen
  steered: false, offset: 0, lane: 0, jump: 1, at: 0, stumble: 0, gulp: 0,
  entered: 0, leap: null, reload: 0, recoil: 0, // for shooting
  lookX: 0, lookY: 0, // see LOOKS
  barrage: null, // the beat of its last shot in fireBarrage()
  dances: 0, hopped: 0, // how much it dances, and how high the hop was a frame ago
  bounce: 0, // how high it bobs at a step
  within: 0, // the width of the garden at its last step
};
let shots = [];
const keys = { left: false, right: false, down: false, fire: false, mouse: false, fired: null, aimed: null, last: -Infinity, jumpAsked: -Infinity };
/** Fingers on the garden, by pointer id, and how far they still have to drag the flower. */
const fingers = new Map();
let drag = 0;

/** How far ahead the flowers that come can be seen. */
const sight = () => mix(width / 2 + 90 * size, FOE_SIGHT * size * (1 + rush), view);

/** The next flower to come, if it is in sight and there is still time to shoot it. */
function nearestFoe() {
  let nearest = null;
  for (const flower of flowers) {
    const rel = flower.x - hero.x;
    if (rel > 60 * size && rel < sight() - 60 * size && !(nearest && nearest.x < flower.x)) nearest = flower;
  }
  return nearest;
}

/** Shots come out of its bloom. */
const muzzle = () => hero.up + hero.tall;

const sound = createSound();
let lastSound = -1;

/** The place in the song, in beats, for which shots on the beat are asked now. */
const beatAhead = () => beatAt(time + sound.latency + SHOT_AHEAD);

/**
 * The next place for a sound in the song.
 * @param {number} parts of a beat it may fall on
 * @returns {{ wait: number, step: number, notes: object }} seconds until then, its number in
 *   the song, and what is sung there, as from notesAt()
 */
function onGrid(parts) {
  // The first one that can still be heard in time.
  const step = Math.max(0, Math.ceil(beatAt(time + sound.latency) * parts - SHOT_LATE));
  const beat = Math.min(step / parts, BEATS.length - 1.001);
  const whole = Math.floor(beat);
  const at = mix(BEATS[whole], BEATS[whole + 1], beat - whole);
  return { wait: at - time, step, notes: notesAt(beat) };
}

function shoot() {
  if (hero.reload > 0 || song.paused) return;
  hero.reload = SHOT_EVERY;
  hero.recoil = 1;
  // The shot is seen at once and heard on the next sixteenth, an eighth of a second later or so.
  const { wait, step: at, notes } = onGrid(SHOT_GRID);
  if (at !== lastSound) sound.shot(wait, notes, at);
  lastSound = at;
  shots.push({ x: hero.x + hero.radius * 0.6, up: muzzle(), z: hero.z, hue: pickHue() });
}

/** Fills a flower with color. It walks on as a friend, out of the way of the little one, and another
 *  one without color comes in its place. */
function fillFlower(flower, hue) {
  const { tipX: x, tipY: y, lane } = flower;
  const aside = lane === 0 || (lane < LANES - 1 && Math.random() < 0.5) ? lane + 1 : lane - 1;
  friends.push({ ...flower, paint: fullColor(hue), filled: 0, joy: 0, lane: lane === heroLane() ? aside : lane });
  if (!isShow()) game.filled++;
  const reach = flower.reach * flower.scale / flower.small;
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * TAU;
    const fast = (reach + 30 * size) * random(3.6, 1.8);
    addSpark(x + Math.cos(a) * reach * 0.5, y + Math.sin(a) * reach * 0.5, Math.cos(a) * fast, Math.sin(a) * fast,
      random(1.1, 0.5), painted(hue + random(0.08, -0.08)), 2.6, 50, random(1.4, 0.8), 1);
  }
  // Its color falls on what is around it for a moment.
  lights.push({ x, y, hue: painted(hue), power: 0.8, age: 0 });
  sendAgain(flower);
}

/** The first bloom in the way of a shot that was at from before this frame. */
function bloomHit(shot, from) {
  // The flower came closer as well, so look at both sides of its last step.
  const hit = flowers.filter((flower) => !flower.passed && flower.x <= shot.x && Math.max(flower.x, flower.x + flower.stepped) >= from - 4
    && (view <= 0.3 || Math.abs(flower.z - shot.z) <= camera.lane * 0.55)
    // A flower that has just been planted and has no size yet is not hit.
    && Math.abs(flower.headUp - shot.up) <= flower.reach);
  return hit.sort((a, b) => a.x - b.x)[0];
}

/** Moves the shots, and fills a bloom that is hit. */
function moveShots(dt) {
  if (ended || isShow()) shots = [];
  if (song.paused) {
    // They hang in the air over the same place, while the step that was begun is finished.
    for (const shot of shots) shot.x -= (walked / 2) * cellWidth;
    return;
  }
  for (const shot of shots) {
    const before = shot.x;
    shot.x += mix(...SHOT_SPEED, view) * (1 + rush * 1.6) * size * dt;
    const flower = bloomHit(shot, before);
    // It gets no farther than the bloom.
    shootFinds(shot, before, flower ? Math.max(before, flower.x) : shot.x);
    if (!flower) continue;
    shot.x = Infinity;
    const { wait, notes } = onGrid(SHOT_GRID);
    sound.hit(wait, notes);
    reward(SHOT, { x: flower.tipX, y: flower.tipY });
    fillFlower(flower, shot.hue);
  }
  const atShip = isShipThere() && isShipInWindow() && !ship.falls && time > SHIP.fights[0][0];
  if (atShip || isYearInReach()) {
    for (const shot of shots) {
      if (shot.x === Infinity || shot.x < width / 2 + sight() * BOLT.from) continue;
      const { x, y, s } = project(shot.x, shot.up, shot.z);
      if (s && atShip) ship.bolts.push({ x, y, hue: shot.hue, age: 0, aim: random(0.3, -0.3) });
      else if (s) foeYear.bolts.push({ x, y, hue: shot.hue, age: 0, digit: Math.floor(random(oldYear.length)), part: random() });
      shot.x = Infinity;
    }
  }
  shots = shots.filter((shot) => shot.x < width / 2 + sight() + 60 * size);
}

// ---------------------------------------------------------------- the starship

const ship = {
  early: 0, hits: SHIP.hits, falls: 0, gone: 0, // falls and gone: the time in the song when it turns into the supernova, and when it did
  flash: 0, shield: 0, x: 0, y: 0, tall: 0, roll: 0, // the middle of it on the screen, its height
  bolts: [], crosses: [], sparked: 0,
  taken: 0, takenEarly: 0, beaten: false, // in this game, also after a jump in the song: the hits, and whether it was filled
};
/** The last fight, the only one that can fill it. */
const FINALE = SHIP.fights.length - 1;

/** Only from behind there is a road for it to be at the end of. */
const isShipThere = () => edition === 'standard' && monster && !ship.gone && view > 0.01 && (ship.falls || sceneTime() < SHIP.flees[1]);
/** Not while the camera goes round and looks away from it. With room for the shield around it. */
const isShipInWindow = () => Math.abs(ship.x - width / 2) <= width / 2 + ship.tall * SHIP_SHAPE * 0.55;
/** The fight that goes on at a time in the song, or -1. */
const fightAt = (t) => (ship.falls ? -1 : SHIP.fights.findIndex(([from, to]) => t >= from && t < to));
const fightNow = () => fightAt(time);

/** After a jump in the song, it is as if the little flower had fought alone until there. What it
 *  took in this game stays, so that no points are there to be won again. */
function resetShip() {
  if (ship.falls) explodeShip(false); // beaten all the same
  const alone = SHIP.fights.map(([from, to]) => Math.max(0, Math.round(beatAt(Math.min(time, to)) - beatAt(from))));
  const hits = Math.max(0, SHIP.hits - alone[FINALE]);
  const early = Math.max(ship.takenEarly, alone.slice(0, FINALE).reduce((sum, beats) => sum + beats));
  Object.assign(ship, { early, hits: Math.max(1, Math.min(hits, SHIP.hits - ship.taken)), falls: 0, gone: 0, flash: 0, bolts: [], crosses: [] });
  // Near the end of its fight it is gone already.
  if (!hits || ship.beaten) ship.gone = Math.max(0.001, time - 10);
}

/** What was in the air while nothing was drawn hits nobody; the fight itself goes on as it was. */
function missFight() {
  ship.bolts = [];
  foeYear.bolts = [];
  ship.crosses = ship.crosses.filter(({ due }) => due > beatAt(time));
}

/** How much of the starship is in color, 0 to 1. */
const shipFilled = () => (ship.gone ? 1 : 1 - (1 - earlyColor(ship.early)) * (ship.hits / SHIP.hits));

/** A shot arrives. */
function hitShip({ x, y, hue }) {
  const fight = fightNow();
  const { wait, step: at, notes } = onGrid(SHOT_GRID);
  sound.clang(wait, notes, at, fight >= 0);
  const many = fight >= 0 ? 14 : 5;
  for (let i = 0; i < many; i++) {
    const a = random(TAU);
    const fast = random(260, 60) * size;
    addSpark(x, y, Math.cos(a) * fast, Math.sin(a) * fast, random(0.6, 0.25), fight >= 0 ? painted(hue) : WHITE, 2.6, 120, 1.2);
  }
  if (fight < 0) {
    ship.shield = 1;
    return;
  }
  ship.flash = 1;
  reward(SHIP_HIT);
  if (fight < FINALE) {
    ship.early++;
    ship.takenEarly++;
    return;
  }
  ship.hits--;
  ship.taken++;
  if (ship.hits > 0) return;
  // All in color, it dances for a bar, and turns into the supernova on a beat.
  const beat = Math.min(BEATS.length - 1, Math.ceil(beatAt(time)) + SHIP_FALLS);
  ship.falls = BEATS[beat];
  ship.crosses = [];
  ship.sparked = time;
  sound.cancel(); // of a cross that does not come any more
  soundShip();
}

/** Sets what is to be heard of it on a coming beat: a cross that it throws, or its end. */
function soundShip() {
  if (ship.falls) sound.strike(ship.falls - time, notesAt(Math.round(beatAt(ship.falls))));
  const next = ship.crosses.find((cross) => !isThrown(cross));
  if (next) sound.hurl(BEATS[next.due - CROSS.beats] - time, notesAt(next.due - CROSS.beats));
}

/** It turns into light. @param {boolean} [seen] in fireworks, unless the moment for them is over */
function explodeShip(seen = true) {
  const { x, y, tall } = ship;
  for (let i = 0; seen && i < 6; i++) {
    const a = (i / 5) * TAU;
    const out = i < 5 ? tall * 0.55 : 0;
    burst({ target: { x: x + Math.cos(a) * out * 1.4, y: y + Math.sin(a) * out * 0.7 }, kind: i, petals: 8, power: i < 5 ? 0.6 : 1.2, hue: PAINT + hueDrift + i * 0.17, angle: a });
  }
  ship.gone = ship.falls;
  ship.falls = 0;
  ship.beaten = true;
  ship.bolts = [];
  reward(SHIP_BEATEN);
}

/** It throws a cross on some beats of a fight. That is settled a beat ahead, so that its sound is
 *  exactly on the beat. */
function armShip(index) {
  const from = index + 1;
  const fight = fightAt(BEATS[from]);
  if (fight < 0 || !isShipThere() || !SHIP.every[fight] || from % SHIP.every[fight] || BEATS[from + CROSS.beats] > SHIP.fights[fight][1]) return;
  ship.crosses.push({ due: from + CROSS.beats, lane: MIDDLE_LANE, passed: false, x: 0, y: 0 });
  soundShip();
}
const isThrown = ({ due }) => beatAt(time) >= due - CROSS.beats;

/** Where a cross is: it comes out of the monster's mouth and down onto the road. */
function crossPlace({ due, lane, x, y }) {
  const p = 1 - (due - beatAt(time)) / CROSS.beats; // 1 when it is there
  const road = project(hero.x + (1 - p) * CROSS.from * size, CROSS.size * size * 1.2, laneZ(lane));
  const down = smooth(p * 2.2);
  return { p, x: mix(x, road.x, down), y: mix(y, road.y, down), s: mix(0.25, road.s, down) };
}

function moveShip(dt, music, jump) {
  ship.flash = ease(ship.flash, 0, 9, dt);
  ship.shield = ease(ship.shield, 0, 4, dt);
  // Before anything else: after a hidden tab the song may be far behind its last moment.
  if (ship.falls && time >= ship.falls) explodeShip(time - ship.falls < 1);
  if (!isShipThere()) {
    ship.bolts = [];
    ship.crosses = [];
    return;
  }
  const calm = smooth((time - SHIP.fights[0][0]) / 3) * (ship.falls ? 0.3 : 1);
  const sway = Math.sin((music.beat * Math.PI) / 8);
  const flees = smooth((time - SHIP.flees[0]) / (SHIP.flees[1] - SHIP.flees[0])) * (ship.falls ? 0 : 1);
  ship.tall = Math.min(height * along(SHIP.grows, time), (width * SHIP.wide) / SHIP_SHAPE, camera.horizon - height * SHIP.up - SHIP.top);
  ship.x = novaX + sway * width * SHIP.weaves * calm;
  ship.y = camera.horizon - height * SHIP.up - ship.tall / 2 + Math.sin(clock * 1.7) * 5 * size - flees * height;
  // It leans into its curves.
  ship.roll = -Math.cos((music.beat * Math.PI) / 8) * 0.13 * calm;
  if (ship.falls) {
    // It hops and rocks from side to side, on the beat.
    ship.y -= Math.abs(Math.sin(music.beat * Math.PI)) * ship.tall * 0.12;
    ship.roll = Math.sin(music.beat * Math.PI) * 0.2;
    if (time - ship.sparked > BEAT_SECONDS / 2) {
      ship.sparked = time;
      burst({ target: { x: ship.x + random(0.8, -0.8) * ship.tall, y: ship.y + random(0.35, -0.35) * ship.tall }, kind: DAISY, petals: 7, power: 0.3, hue: painted(pickHue()), angle: 0 });
    }
  }
  // The more color it has, the more of it sprays off.
  if (!song.paused && Math.random() < shipFilled() * dt * 40) {
    addSpark(ship.x + random(1, -1) * ship.tall, ship.y + random(0.2, -0.2) * ship.tall, random(30, -30), random(-20, -90) * size, random(1, 0.4), PAINT + random(), 1.2, -30, 0.9);
  }

  for (const bolt of ship.bolts) {
    // In a pause they hang in the air, so that nothing is hit.
    if (song.paused) break;
    bolt.age += dt;
    if (bolt.age >= BOLT.seconds) hitShip({ hue: bolt.hue, x: ship.x + bolt.aim * ship.tall, y: ship.y + bolt.aim * 0.4 * ship.tall });
  }
  ship.bolts = ship.falls || !isShipInWindow() ? [] : ship.bolts.filter((bolt) => bolt.age < BOLT.seconds);

  for (const cross of ship.crosses) {
    // It aims at the little flower until it throws.
    if (!isThrown(cross)) Object.assign(cross, { lane: heroLane(), x: ship.x, y: ship.y });
    const { p } = crossPlace(cross);
    if (p < 1 || cross.passed) continue;
    cross.passed = true;
    if (Math.abs(laneZ(cross.lane) - hero.z) > camera.lane * 0.5 || hero.air * jump > CROSS.high * size) continue;
    crash();
    const at = project(hero.x, CROSS.size * size, hero.z);
    for (let i = 0; i < 40; i++) addSpark(at.x, at.y, random(300, -300) * size, random(60, -340) * size, random(1, 0.4), random(0.06, -0.03), 1.6, 420, 1);
  }
  ship.crosses = ship.crosses.filter(({ due }) => beatAt(time) < due + 0.5);
}

/** The lane the little flower goes to by itself, out of the way of a cross. */
function dodge(lane) {
  const beat = beatAt(time);
  const isHit = (at) => ship.crosses.some((cross) => !cross.passed && cross.due - beat < 1.8 && cross.lane === MIDDLE_LANE - at);
  if (!isHit(lane)) return lane;
  return lane > 0 ? lane - 1 : lane + 1;
}

/** The starship with its shield, and over it how much color it has. */
function drawShip(music) {
  const { x, y, tall } = ship;
  const wide = tall * SHIP_SHAPE;
  if (!isShipInWindow()) return;
  const look = { turn: clamp((pointer.x - x) / width, -0.5, 0.5) * 0.3 * pointer.pull - ship.roll * 0.8, roll: ship.roll, filled: shipFilled(), flash: ship.flash * 0.35 };
  screen.picture(x - wide / 2, y - tall / 2, wide, tall, (across, down) => monster.ship(look, across, down));
  // The fire of its engine, longer on the beat.
  for (let i = -3; i <= 3; i++) {
    const long = tall * (0.05 + 0.09 * music.pulse + 0.04 * Math.random()) * (1 - Math.abs(i) / 5);
    const from = y + tall * 0.44;
    stroke(x + i * tall * 0.035, from, x + i * tall * 0.035, from + long / 2, x + i * tall * 0.03, from + long, toned([1, 0.6, 0.2], clamp(shipFilled() * 6)), 0.8);
  }
  if (time < SHIP.fights[0][0]) return;
  if (fightNow() < 0 && !ship.falls) drawRing(x, y, wide * 0.52, toned([0.5, 0.8, 1]), 0.25 + 0.2 * music.pulse + ship.shield);
  drawBar(x, y - tall / 2 - 10, Math.min(wide * 0.6, width * 0.5), shipFilled());
}

/** How much color something has, as a bar around x that fills up. @param {number} filled 0 to 1 */
function drawBar(x, top, bar, filled) {
  const line = (from, to, rgb, light) => {
    for (const dy of [-2, 1]) screen.curve(x + (from - 0.5) * bar, top + dy, x + ((from + to) / 2 - 0.5) * bar, top + dy, x + (to - 0.5) * bar, top + dy, ...rgb, light);
  };
  line(0, 1, [1, 1, 1], 0.2);
  const parts = 24;
  for (let i = 0; i < filled * parts; i++) line(i / parts, Math.min(filled, (i + 1) / parts), fullColor((i / parts) * 0.8), 1);
}

function drawBolt({ x, y, age, hue }, [toX, toY]) {
  const p = age / BOLT.seconds;
  const [a, b] = [Math.max(0, p - 0.3), p];
  screen.curve(mix(x, toX, a), mix(y, toY, a), mix(x, toX, (a + b) / 2), mix(y, toY, (a + b) / 2), mix(x, toX, b), mix(y, toY, b), ...fullColor(hue), 1.2);
}

/** What flies between the two of them, in front of the road. */
function drawFight(music) {
  for (const bolt of foeYear.bolts) drawBolt(bolt, yearPoint(bolt));
  if (!isShipThere()) return;
  for (const bolt of ship.bolts) drawBolt(bolt, [ship.x + bolt.aim * ship.tall, ship.y + bolt.aim * 0.4 * ship.tall]);
  const red = toned(RED);
  for (const cross of ship.crosses) {
    const { x, y, s, p } = crossPlace(cross);
    if (!s || p < 0) continue;
    const arm = CROSS.size * size * s * (1 + 0.25 * music.pulse);
    const light = clamp(1.3 - Math.max(0, p - 1) * 4);
    for (const off of [-0.18, 0, 0.18]) {
      for (const side of [-1, 1]) screen.curve(x - side * arm + off * arm, y - arm, x + off * arm, y, x + side * arm + off * arm, y + arm, ...red, light);
    }
  }
}

/** A flower that is gone comes again from far ahead, behind the last one on its way. */
function sendAgain(flower) {
  const last = Math.max(sight() + 60 * size, ...flowers.map((other) => (other === flower || !isComing(other) ? 0 : other.ahead + random(...FOE_GAP) * foeStep())));
  Object.assign(flower, {
    ahead: last, above: random(...FOE_ABOVE), passed: false, before: Infinity, open: 0.4,
    // Half of them in the lane of the little flower, so that they cannot be ignored.
    lane: Math.random() < 0.5 ? heroLane() : Math.floor(random(LANES)),
  });
}

/** Way that a flower comes closer in a beat. */
const foeStep = () => cellWidth / 2 + FOE_WALK * size;

/** Draws the shots, each in the color it brings, as fast as they are long. */
function drawShots() {
  for (const shot of shots) {
    const a = project(shot.x - 70 * size * (1 + view * 2), shot.up, shot.z);
    const b = project(shot.x, shot.up, shot.z);
    if (!a.s || !b.s) continue;
    const rgb = fullColor(shot.hue);
    for (const wide of [-2, 2]) {
      screen.curve(a.x, a.y + wide * a.s, (a.x + b.x) / 2, (a.y + b.y) / 2 + wide * b.s, b.x, b.y + wide * b.s, ...rgb, 1);
    }
    for (let i = 0; i < 6; i++) screen.dot(b.x + Math.cos(i) * 5 * b.s, b.y + Math.sin(i) * 5 * b.s, ...rgb, 1);
  }
}

/** The shots that clear the last smoke off the old year, see YEAR_BARRAGE. */
function fireBarrage() {
  if (song.paused) return; // somebody may move through the song meanwhile, and that must not hit anything
  const beat = beatAhead();
  const rate = isYearFought(beat) ? YEAR_BARRAGE.findLast(([from]) => beat >= from)?.[1] ?? 0 : 0;
  const slot = rate ? Math.floor(beat * rate) / rate : null; // the beat of the shot
  if (rate && slot !== hero.barrage) {
    hero.reload = 0; // faster than it could otherwise
    shoot();
    // As soon as the camera is back, they go straight for the digits: along the road the last ones
    // would come too late.
    if (beat >= YEAR_TURN - 2 && isYearInReach()) {
      const { hue } = shots.pop();
      foeYear.bolts.push({ x: hero.headX, y: hero.headY, hue, age: 0, digit: Math.floor(random(oldYear.length)), part: random() });
    }
  }
  hero.barrage = slot;
}

/** Steers with the keys, or walks by itself. Sets how high it is in a jump, from 0 to 1. */
function steer(dt) {
  const firing = keys.fire || keys.mouse;
  if (keys.left || keys.right || keys.down || firing || fingers.size) keys.last = clock;
  const wanted = clock - keys.last < AUTO_AFTER;
  // By itself it also jumps to shoot. It decides that as it enters a cell, to stay on the beat.
  const entered = Math.floor(hero.at / 2);
  const foe = nearestFoe();
  if (entered !== hero.entered) {
    hero.entered = entered;
    if (!hero.steered && going > 0.5) hero.leap = foe && Math.abs(foe.z - hero.z) < camera.lane ? entered : null;
  }
  const own = jumpAt(hero.at, 0.3, hero.steered ? null : hero.leap);
  // Change hands only with both feet on the ground, and not in front of an obstacle.
  if (wanted && !hero.steered && own.air === 0) hero.steered = true;
  // Back in the center first, since only there its own jumps are on the beat.
  if (!wanted && hero.steered && hero.jump >= 1) {
    if (isJump(own.cell)) {
      if (own.part > 0.05 && own.part < 0.4) keys.jumpAsked = clock;
    } else if (Math.abs(hero.offset) < 3 && Math.abs(hero.z) < 3) {
      hero.steered = false;
      hero.offset = 0;
    }
  }

  // In a pause it stays where it is, or it could go and collect things meanwhile.
  const sideways = hero.steered && (!song.paused || isShow()) ? keys.right - keys.left : 0;
  if (view < 0.3) {
    hero.lane = 0;
    // It follows a finger with a little delay, which hides the steps between touch events.
    const pulled = hero.steered ? drag * (1 - Math.exp(-22 * dt)) : 0;
    drag -= pulled;
    if (sideways || pulled) hero.offset = clamp(hero.offset + pulled + sideways * SIDE_SPEED * size * dt, -width * 0.4, width * 0.4);
    if (!wanted) hero.offset = ease(hero.offset, 0, 1.2, dt);
  } else {
    drag = 0;
    hero.offset = ease(hero.offset, 0, 2, dt);
    if (!wanted) hero.lane = 0;
  }
  hero.reload -= dt;
  // Held down, it fires on every half beat.
  const half = Math.floor(beatAhead() * 2);
  if (firing && half !== keys.fired) {
    keys.fired = half;
    shoot();
  }
  if (!firing) keys.fired = null;
  fireBarrage();
  if (!hero.steered) {
    if (foe && Math.abs(foe.headUp - muzzle()) < foe.reach * 0.6 && Math.abs(foe.z - hero.z) < camera.lane * 0.4) shoot();
    if (view >= 0.3) hero.lane = dodge(foe ? MIDDLE_LANE - foe.lane : hero.lane);
    // One shot on every beat for the starship, or for the old year, whose fight begins on one: what
    // counts is whether it is there on that beat, not yet now.
    const beat = Math.floor(beatAhead());
    if (((isShipThere() && fightNow() >= 0) || (isYearInReach(beat) && beat < YEAR_FIGHT.to)) && beat !== keys.aimed) shoot();
    keys.aimed = beat;
    hero.jump = 1;
    hero.air = own.air;
    hero.crouch = own.crouch;
    return;
  }
  hero.jump = Math.min(1, hero.jump + (dt / JUMP_SECONDS) * (keys.down ? 2.2 : 1));
  if (hero.jump >= 1 && clock - keys.jumpAsked < JUMP_MEMORY) {
    hero.jump = 0;
    keys.jumpAsked = -Infinity;
    kickDust(hero.x, hero.z, 1);
  }
  hero.air = 4 * hero.jump * (1 - hero.jump);
  hero.crouch = ease(hero.crouch, keys.down && hero.air === 0 ? 1 : 0, 14, dt);
}

/** The lane it is in; from the side there is only the one in the middle. */
const heroLane = () => (view > 0.3 ? MIDDLE_LANE + Math.round(hero.z / camera.lane) : MIDDLE_LANE);
const inTheWay = (cell, lane) => isObstacle(cell) && (view < 0.3 || hasLane(cell, lane))
  && !broken.has(cell * LANES + lane) && !squashed.has(cell * LANES + lane);

/** Coming down on an obstacle squashes it and throws the flower up again. */
function land(jump) {
  if (!hero.steered || hero.jump <= 0.5 || hero.jump >= 1) return;
  const cell = Math.floor(hero.at / 2);
  const lane = heroLane();
  // At speed an obstacle is under it for a moment only, so a bit of the way counts as well.
  const near = Math.abs(hero.at / 2 - cell - 0.5) < Math.max(0.13, (45 * size) / cellWidth);
  if (!near || !inTheWay(cell, lane) || hero.air * jump > highOf(cell) + 16 * size) return;
  squashed.set(cell * LANES + lane, clock);
  // On from where it is, on the way up.
  hero.jump = (1 - Math.sqrt(1 - hero.air)) / 2;
  kickDust(hero.x, hero.z, 1);
  kickDust(hero.x, hero.z, 1);
  reward(STOMP);
}

/** It stumbles, shrinks a little and loses its streak. */
function crash() {
  hero.stumble = 1;
  if (isShow()) return;
  game.food = Math.max(0, game.food - CRASH_FOOD);
  game.streak = 0;
  showScore();
}

/** What happens as it passes the middle of a cell: a find, or a crash that breaks things. */
function meet(cell, jump) {
  const lane = heroLane();
  if (hasPollen(cell, lane)) {
    if (isHigh(cell) === hero.air > 0.5) collect(cell, lane, POLLEN);
    return;
  }
  if (hero.air * jump > 34 * size) {
    // The coin is still there when what was under it is broken or flat.
    if (hero.air > 0.45 && isObstacle(cell) && (view < 0.3 || hasLane(cell, lane))) collect(cell, lane, COIN);
    return;
  }
  if (!inTheWay(cell, lane)) return;
  broken.add(cell * LANES + lane);
  crash();
  const at = project(cellX(cell + 0.5), 20 * size, hero.z);
  for (let i = 0; i < 40; i++) addSpark(at.x, at.y, random(260, -200) * size, random(60, -320) * size, random(1.1, 0.4), WHITE, 1.6, 420, 1);
}

function moveHero(dt, music, jump) {
  hero.grown = ease(hero.grown, game.food / FULL, 2.5, dt);
  hero.gulp = ease(hero.gulp, 0, 6, dt);
  hero.recoil = ease(hero.recoil, 0, 14, dt);
  const [lookX, lookY] = orbit ? LOOKS[Math.floor((beatAt(time) - ORBIT[0]) / LOOK_BEATS)] ?? LOOKS[0] : LOOKS[0];
  hero.lookX = ease(hero.lookX, lookX, 7, dt);
  hero.lookY = ease(hero.lookY, lookY, 7, dt);
  steer(dt);
  // Who steers it decides how it moves.
  hero.dances = ease(hero.dances, hero.steered ? 0 : dance.on, 9, dt);
  hero.air = Math.max(hero.air, dance.hop * hero.dances);
  if (hero.hopped > 0 && !dance.hop && hero.dances > 0.5) for (let i = 0; i < 3; i++) kickDust(hero.x, hero.z, 1);
  hero.hopped = dance.hop;
  if (gaze.depth) hero.lane = 0; // the view turns around it
  hero.x = width / 2 + hero.offset;
  hero.z = ease(hero.z, -hero.lane * camera.lane * smooth(view * 2), 11, dt);
  // It keeps its size on the screen when the camera stands back, so it never seems to shrink.
  const fit = size / camera.rest;
  hero.leg = mix(20, 74, hero.grown) * fit;
  hero.tall = mix(26 * size, height * HERO_TALL, hero.grown) * (fit / size);
  hero.radius = mix(25, 92, hero.grown) * fit * (1 + hero.gulp * 0.16);
  hero.core = mix(0.42, 0.3, hero.grown);
  hero.small = hero.leg / (64 * size);
  hero.reach = Math.min(cellWidth / 4, hero.leg * mix(0.75, 1.05, run) * (1 + LONGEST * hero.grown * run));

  const before = Math.floor(hero.at / 2 + 0.5);
  hero.at = walk + (hero.offset / cellWidth) * 2;
  const passed = Math.floor(hero.at / 2 + 0.5);
  land(jump);
  // A fast drag can take it past several cells in one frame. A new window size moves it too, but
  // that is no way it has gone.
  if (hero.within === width) for (let cell = before; cell < passed; cell++) meet(cell, jump);
  hero.within = width;

  hero.stumble = Math.max(0, hero.stumble - dt * 1.5);
  // Waiting, it bends its knees to the beat, and crouches deep before the start.
  if (waiting) hero.crouch = Math.max(hero.crouch, mix(music.pulse * 0.4, 1.1, charge), dance.crouch * hero.dances);
  hero.bounce = mix(7, 12 + 14 * hero.grown, run) * hero.small * size;
  const bob = Math.abs(Math.sin(strides.hero * TAU)) * hero.bounce * going * (1 - hero.air);
  // Dust at every step once it runs.
  const steps = Math.floor(strides.hero * 2);
  if (steps !== hero.foot && run > 0.2 && !hero.air && going > 0.5) kickDust(hero.x - hero.reach * 0.5, hero.z, mix(0.4, 1, run) * mix(0.6, 1, hero.grown));
  if (charge > 0.3 && Math.random() < charge * 0.5) kickDust(hero.x, hero.z, charge);
  hero.foot = steps;
  hero.up = hero.leg * (1 - 0.4 * hero.crouch) + hero.air * jump + bob;
  const toward = clamp((pointer.x - hero.x) / 400, -1, 1) * pointer.pull * 0.3 * (hero.steered ? 0 : 1);
  const bank = hero.steered ? clamp((-hero.lane * camera.lane - hero.z) / -camera.lane, -1, 1) * 0.5 * view + (keys.right - keys.left) * 0.22 * (1 - view) : 0;
  const sway = Math.sin((music.beat * Math.PI) / 2) * mix(mix(0.16, 0.07, run), DANCE.sway, hero.dances);
  hero.lean = ease(hero.lean, (sway + toward + bank + run * 0.34 * (1 - view + view * camera.ahead) - hero.recoil * 0.12 + hero.lookX * 0.22) * hero.tall, 7, dt)
    + Math.sin(clock * 24) * hero.stumble * 5 * size + random(1, -1) * charge * 2 * size;
  const hip = project(hero.x, hero.up, hero.z);
  hero.headX = hip.x + hero.lean * hip.s;
  hero.headY = hip.y - hero.tall * hip.s;
  hero.footY = Math.max(hero.headY + 1, project(hero.x, 0, hero.z).y);
  hero.head = Math.max(1, hero.radius * hip.s);
}

/** How much light may be at a point of the screen, 0 to 1, to keep the little flower clear. */
function room(x, y) {
  // Down to the feet, the room around the stem is half as wide as around the head.
  const below = clamp((y - hero.headY) / (hero.footY - hero.headY));
  const wide = hero.head * (1 - 0.5 * below);
  const away = Math.hypot(x - hero.headX, y - clamp(y, hero.headY, hero.footY)) / wide;
  return smooth((away - ROOM[0]) / (ROOM[1] - ROOM[0]));
}

function drawHero(music) {
  const hip = project(hero.x, hero.up, hero.z);
  const { s } = hip;
  const tall = hero.tall * (1 + music.pulse * 0.05 + hero.air * 0.06 - hero.crouch * 0.12) * s;
  const tipX = hip.x + hero.lean * s;
  const tipY = hip.y - tall;
  drawLegs(hero, 1, 1, 1, 1);
  const bendY = mix(hip.y, tipY, 0.6);
  for (const wide of hero.grown > 0.25 ? [0, 3.5] : [0]) screen.curve(hip.x + wide, hip.y, hip.x + wide, bendY, tipX, tipY, 1, 1, 1, 0.8);
  for (const side of [-1, 1]) {
    const at = side < 0 ? 0.3 : 0.46;
    const arm = Math.sin(strides.hero * TAU) * side * mix(0.25, 0.5, run) * going * (1 - hero.air) + hero.air * 0.6
      // Dancing, the leaves swing up and down in turn, and both go up in a hop.
      + hero.dances * (Math.sin(music.beat * Math.PI) * side * 0.45 + hero.air);
    const long = hero.radius * 0.8 * s;
    screen.leaf(mix(hip.x, tipX, at * at), mix(hip.y, tipY, at), side * long, -long * (0.3 + arm), 1, 1, 1, 0.75);
  }
  screen.flower(hero, tipX, tipY, hero.radius * s * (1 + music.pulse * 0.14), hero.lean * 0.004 / hero.small + Math.sin(clock * 20) * hero.stumble * 0.5, 0.96, 1, 1, 1, 1, Math.cos(hero.lookX));
}

// ---------------------------------------------------------------- music

const actAt = (t) => (edition === 'newyear' ? NEW_YEAR_ACTS : ACTS).findLast((act) => t >= act.from) ?? ACTS[0];

/** A loudness curve at a time, between its samples. */
function level(curve, t) {
  const at = clamp(t * LEVEL_RATE, 0, curve.length - 2);
  const i = Math.floor(at);
  return mix(curve[i], curve[i + 1], at - i);
}

/** Position in beats: 12.25 is a quarter of the way from beat 12 to beat 13. */
function beatAt(t) {
  if (t <= BEATS[0]) return (t - BEATS[0]) / BEAT_SECONDS;
  let low = 0;
  let high = BEATS.length - 1;
  if (t >= BEATS[high]) return high + (t - BEATS[high]) / BEAT_SECONDS;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (BEATS[middle] <= t) low = middle; else high = middle;
  }
  return low + (t - BEATS[low]) / (BEATS[high] - BEATS[low]);
}

/** How strong the beat is felt, 0 to 1, and more on the first one of a bar. */
function pulseAt(beat) {
  const part = beat - Math.floor(beat);
  // Swells just before the beat and rings out after it, so nothing ever jumps.
  const pulse = Math.exp(-part * 4) + smooth((part - 0.85) / 0.15) * (1 - Math.exp(-4 * part));
  return pulse * (Math.round(beat) % 4 === 0 ? 1 : 0.72) * (REDUCED.matches ? 0.35 : 1);
}

/** What the frame needs to know about the music. Paused, the garden breathes on its own. */
function listen() {
  if (loop) return { beat: loop.part * loop.beats, pulse: loop.pulses * pulseAt(loop.part * loop.beats), low: 0.25, mid: 0.3, high: 0.3 };
  if (song.paused) {
    return { beat: clock * 0.8, pulse: 0, low: 0.25, mid: 0.3, high: 0.3 };
  }
  const beat = beatAt(time);
  const low = level(LOW, time);
  return {
    beat, low, mid: level(MID, time), high: level(HIGH, time),
    pulse: pulseAt(beat) * mix(0.45, 1, low),
  };
}

// ---------------------------------------------------------------- fireworks

/** Hue of the next burst: the pointer picks it from left to right, the song drifts it. */
const pickHue = () => hueDrift + (pointer.x / width) * 0.8 + random(0.22, -0.22);

/**
 * Sends a flower up from the grass.
 * @param {number} flight seconds until it bursts
 * @param {{ x: number, y: number } | null} [aim] where it bursts; without it, near the pointer
 * @param {number} [power]
 */
function launch(flight, aim = null, power = 1) {
  const x = random(width);
  // From the grass; seen from behind, from far away.
  const base = mix(ground, camera.horizon + 30, view);
  const target = aim ?? openSky(burstRadius(power));
  rockets.push({
    x, y: base, fromX: x, fromY: base, target,
    kind: KINDS[Math.floor(random(KINDS.length))],
    petals: 5 + Math.floor(random(7)),
    radius: random(40, 26),
    angle: 0,
    spin: random(5, 2) * (Math.random() < 0.5 ? -1 : 1),
    age: 0, flight, due: time + flight, power, hue: pickHue(),
  });
}

/** The place of each digit of the year, with the middle at x: its left edge and its width. open
 *  widens the gap in the middle, in widths of a digit. */
function yearPlaces(x, tall, open = 0, year = newYear) {
  const wide = tall * DIGIT_WIDE;
  const step = wide * (1 + DIGIT_SPACE);
  const { length } = year;
  return year.map((digit, i) => ({
    digit, wide, left: x - (length * step - wide * DIGIT_SPACE) / 2 + i * step + (i < length / 2 ? -0.5 : 0.5) * open * wide,
  }));
}

/** The height of the year in a window: as given, or less where it would be too wide. */
const yearTall = ({ tall, wide, open = 0 }) => Math.min(height * tall,
  (width * wide) / (DIGIT_WIDE * (newYear.length * (1 + DIGIT_SPACE) - DIGIT_SPACE + open)));

/** Fireworks around the middle: large ones at the edges of the sky, small ones lower and closer. */
function launchBeside(flight, power, left, small) {
  const x = small ? random(0.34, 0.26) : random(0.18, 0.05);
  const y = small ? random(0.52, 0.46) : random(0.42, 0.24);
  launch(flight, { x: width * (left ? x : 1 - x), y: height * y }, power * (small ? 0.42 : 0.85));
}

/** Points along the curves of a digit in a box, as far apart on a long curve as on a short one. */
function digitPoints(digit, left, top, wide, tall, many) {
  const curves = DIGITS[digit];
  const lengths = curves.map(([x0, y0, x1, y1, x2, y2]) => Math.hypot((x1 - x0) * wide, (y1 - y0) * tall) + Math.hypot((x2 - x1) * wide, (y2 - y1) * tall));
  const all = lengths.reduce((sum, long) => sum + long, 0);
  return curves.flatMap(([x0, y0, x1, y1, x2, y2], c) => {
    const count = Math.round((many * lengths[c]) / all);
    return Array.from({ length: count }, (_, k) => {
      const t = (k + 0.5) / count;
      const [a, b, d] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      return [left + (a * x0 + b * x1 + d * x2) * wide, top + (a * y0 + b * y1 + d * y2) * tall];
    });
  });
}

/** Size of a burst: the higher the pointer, the wider it opens. */
const burstRadius = (power) => Math.min(width * 0.32, height * 0.24) * power * mix(1, 1.3 - 0.55 * (pointer.y / height), pointer.pull);

/** A place for a burst of this size, near the pointer if it moves, beside the little flower
 *  and the bursts already on their way rather than on top of them. */
function openSky(radius) {
  let best = null;
  for (let i = 0; i < 14; i++) {
    const x = random(width * 0.95, width * 0.05);
    const y = random(height * 0.5, height * 0.1);
    let score = random(0.2);
    score -= clamp(1 - (Math.hypot(x - width / 2, y - hero.headY) - hero.head * ROOM[0]) / radius) * 3;
    for (const { target } of rockets) score -= clamp(1 - Math.hypot(x - target.x, y - target.y) / (radius * 1.6));
    score -= (Math.hypot(x - pointer.x, y - pointer.y) / width) * pointer.pull * 0.8;
    if (!best || score > best.score) best = { x, y, score };
  }
  return best;
}

/** @param {number} [shy] 1 for light that keeps away from the little flower, see room() */
function addSpark(x, y, vx, vy, life, hue, drag, fall, glow, shy = 0) {
  const i = nextSpark;
  nextSpark = (nextSpark + 1) % MAX_SPARKS;
  spark.x[i] = x; spark.y[i] = y; spark.vx[i] = vx; spark.vy[i] = vy;
  spark.age[i] = 0; spark.life[i] = life; spark.hue[i] = hue;
  spark.drag[i] = drag; spark.fall[i] = fall; spark.glow[i] = glow; spark.shy[i] = shy;
}

/** Bursts a rocket into sparks that draw the flower it was. */
function burst(rocket) {
  const { target: { x, y }, kind, petals, power, hue, angle } = rocket;
  const radius = burstRadius(power) * random(1.12, 0.85);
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
    addSpark(x, y, (ux * c - uy * s) * speed, (ux * s + uy * c) * speed, life, hue + tint, drag, fall, random(1.5, 0.9), 1);
  }
  lights.push({ x, y, hue, power: Math.min(1, power), age: 0 });
}

/** Everything that happens on a beat, once for each. */
function onBeat(index) {
  turnYear(index);
  armShip(index);
  soundYear(index);
  const due = index + FLIGHT_BEATS;
  if (due >= BEATS.length) return;
  const act = actAt(BEATS[due] + 0.05);
  // With reduced motion the fireworks are fewer.
  const every = REDUCED.matches && act.every ? Math.max(act.every, 8) : act.every;
  if (every && due % every === 0) {
    const flight = BEATS[due] - time;
    if (edition === 'newyear' && due === YEAR_TURN) {
      // One on each side of the year as it turns, small enough to leave the digits free.
      for (const x of [0.08, 0.92]) launch(flight, { x: width * x, y: height * 0.14 }, act.power * 0.45);
      return;
    }
    if (edition === 'newyear' && due === LAST_PEAK) {
      launch(flight, { x: width / 2, y: height * 0.24 }, act.power * 1.2);
      return;
    }
    if (edition === 'newyear' && due >= WISH_CLEAR) {
      const turn = Math.floor(due / every) % 2;
      launchBeside(flight, act.power, turn === 0, false);
      if (!REDUCED.matches) {
        launchBeside(flight, act.power, turn === 1, false);
        launchBeside(flight, act.power, turn === 0, true);
      }
      return;
    }
    // Each four bars of the big acts open with a fan across the whole sky, open in the middle.
    const fan = due % 16 === 0 && !REDUCED.matches ? act.fan ?? 0 : 0;
    for (let i = 0; i < fan; i++) {
      const out = i < fan / 2 ? i : fan - 1 - i; // 0 at the edges
      const x = 0.08 + 0.17 * out;
      launch(flight, { x: width * (i < fan / 2 ? x : 1 - x), y: height * (0.36 - 0.18 * out) }, act.power * 0.7);
    }
    const count = REDUCED.matches ? 1 : act.count;
    if (!fan) for (let i = 0; i < count; i++) launch(flight, null, act.power * (due % 4 === 0 ? 1.12 : 0.9));
  }
}

// ---------------------------------------------------------------- movement

function move(dt, music) {
  const calm = REDUCED.matches ? 0.4 : 1;
  if (!loop) hueDrift = (hueDrift + dt * 0.012) % 1; // from WHITE on, a hue has another meaning

  // Pointer: a soft follower, and the wind it makes.
  const rested = clock - pointer.moved > POINTER_REST;
  pointer.pull = ease(pointer.pull, rested ? 0 : 1, rested ? 0.6 : 5, dt);
  const before = pointer.x;
  pointer.x = ease(pointer.x, pointer.tx, 9, dt);
  pointer.y = ease(pointer.y, pointer.ty, 9, dt);
  pointer.wind = ease(pointer.wind, clamp((pointer.x - before) / Math.max(dt, 0.004), -1600, 1600) * calm, 4, dt);

  moveCamera(dt);
  colorful = ease(colorful, worldColor(), 8, dt);
  (edition === 'newyear' ? WARM_HUES : HUES).forEach((rgb, i) => rgb.forEach((value, k) => { SHADES[i][k] = mix(0.72, value, colorful); }));

  const opened = song.paused && time === 0 ? -1 : beatAt(time);
  advance(dt, music);
  const jump = jumpUp();
  moveHero(dt, music, jump);
  moveShots(dt);
  moveShip(dt, music, jump);
  moveYear(dt);
  const sway = Math.sin((music.beat * Math.PI) / 2);
  for (const flower of [...flowers, ...friends]) {
    flower.x = width / 2 + flower.ahead;
    flower.z = ease(flower.z, laneZ(flower.lane) * smooth(view * 2), 11, dt);
    flower.small = FOE_SCALE;
    flower.leg = flower.longLeg * flower.small;
    // They jump over what is in the way too, just high enough.
    const over = jumpAt(walk + (flower.ahead / cellWidth) * 2, 0.3);
    flower.air = Math.max(over.air, dance.hop * dance.on);
    if (flower.paint) {
      flower.filled = Math.min(FILL.all, flower.filled + dt * FILL.speed);
      flower.joy = Math.min(1, flower.joy + dt / BEAT_SECONDS);
      const hop = flower.joy < 1 ? 4 * flower.joy * (1 - flower.joy) * FILL.joy : Math.abs(Math.sin(music.beat * Math.PI)) * FILL.hop;
      if (!REDUCED.matches && !song.paused) flower.air = Math.max(flower.air, hop);
    }
    flower.crouch = Math.max(over.crouch, waiting ? mix(music.pulse * 0.4, 0.9, charge) : 0, dance.crouch * dance.on);
    const bob = Math.abs(Math.sin(strides.others * TAU)) * mix(5, 10, run) * size * flower.small * going * (1 - flower.air);
    flower.up = flower.leg * (1 - 0.4 * flower.crouch) + flower.air * 95 * size + bob;
    const foot = project(flower.x, 0, flower.z);
    flower.scale = foot.s * flower.small;
    // It ran into the little flower, which should have given it color. A friend goes by.
    const rel = flower.x - hero.x;
    if (!flower.paint && !flower.passed && flower.before > 0 && rel <= 0) {
      flower.passed = true;
      if (!isShow() && (view < 0.3 || Math.abs(flower.z - hero.z) < camera.lane * 0.5)) crash();
    }
    flower.before = rel;
    // Its part of the spectrum opens and closes the flower; smooth() pushes soft and loud
    // further apart. Paused, it breathes.
    const [low, high] = flower.bands;
    let loud = 0;
    for (let band = low; band < high; band++) loud += level(SPECTRUM[band], time) / (high - low);
    const heard = song.paused ? 0.4 + 0.15 * Math.sin(clock * 1.4 + flower.phase) : smooth(loud * 1.15);
    const wanted = REDUCED.matches ? mix(0.5, heard, 0.35) : heard;
    flower.level = ease(flower.level, wanted, wanted > flower.level ? RISE : SINK, dt);
    const awake = opened > 3 + flower.order * OPENING_BEATS;
    flower.grown = ease(flower.grown, awake ? 1 : 0.5, 1.5, dt);
    // A spring, a little loose, so a bud pops open and settles.
    const near = Math.exp(-(((flower.tipX - pointer.x) / 190) ** 2) - ((flower.tipY - pointer.y) / 230) ** 2) * pointer.pull;
    const target = (awake ? 1 : 0.3) + near * 0.24;
    flower.openSpeed += ((target - flower.open) * 38 - flower.openSpeed * 7.5) * dt;
    flower.open = Math.max(0, flower.open + flower.openSpeed * dt);

    const distance = (pointer.x - foot.x) / 260;
    const toward = distance * Math.exp(-distance * distance * 0.5) * 95 * pointer.pull;
    const gust = pointer.wind * 0.16 * Math.exp(-distance * distance * 0.35);
    const rhythm = (sway * mix(12, 34, music.low) + Math.sin(clock * 0.7 + flower.phase) * 9) * calm;
    const lean = (rhythm * (flower.order % 2 ? 1 : 0.75) + toward * 0.4 + gust - run * 30 * (1 - view + view * camera.ahead)) * mix(0.6, 1, flower.depth);
    flower.leanSpeed += ((lean - flower.lean) * 30 - flower.leanSpeed * 6) * dt;
    flower.lean += flower.leanSpeed * dt;
    flower.tipX = foot.x + flower.lean * flower.scale;
    const wantedUp = hero.leg + hero.tall + flower.above * jump;
    flower.reach = Math.max(EASY_HIT * size, flower.radius * flower.small * Math.min(1, flower.open) * mix(...BLOOM, flower.level));
    // The stem stretches a little, but always holds the whole bloom out of reach from the ground.
    flower.stalk = Math.max(
      (wantedUp - flower.leg) * mix(0.8, 1, flower.grown) * mix(0.95, 1.05, flower.level),
      hero.leg + hero.tall + hero.bounce + flower.reach + FOE_CLEAR * size - flower.up,
    );
    flower.headUp = flower.up + flower.stalk;
    flower.tipY = foot.y - flower.headUp * foot.s;
    flower.angle = flower.lean * 0.006 + Math.sin(clock * 0.3 + flower.phase) * 0.12;
  }

  // They burst on a beat, so they go by the time of the song, not by the frames: those can be
  // slow, and in a pause they wait. After the song the last ones still burst.
  for (const rocket of song.paused && !over ? [] : rockets) {
    rocket.age = over ? rocket.age + dt : Math.max(rocket.age, rocket.flight - (rocket.due - time));
    const p = clamp(rocket.age / rocket.flight);
    const rise = 1 - (1 - p) ** 2.2;
    const x = mix(rocket.fromX, rocket.target.x, smooth(p)) + Math.sin(p * 9 + rocket.hue * 20) * 10 * (1 - p);
    const y = mix(rocket.fromY, rocket.target.y, rise);
    rocket.angle += rocket.spin * dt * (0.4 + p);
    for (let i = 0; i < 2; i++) {
      addSpark(mix(rocket.x, x, i / 2) + random(4, -4), mix(rocket.y, y, i / 2) + random(4, -4),
        random(24, -24), random(50, 10), random(0.8, 0.3), rocket.hue + 0.08, 1.5, 40, 0.5 * p + 0.15, 1);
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

/** How much color there should be in the world, 0 to 1: that of the flowers that were filled, of the
 *  song, and of the starship or the old year. */
function worldColor() {
  const now = sceneTime();
  const byRoad = () => {
    if (edition === 'newyear') return beatAt(now) >= YEAR_TURN ? 1 : yearFilled();
    return edition === 'standard' && monster && !REDUCED.matches ? shipFilled() : along(ROAD_COLORS, now);
  };
  const bySong = edition === 'newyear' ? YEAR_COLORS.reduce((sum, _, i) => sum + yearColor(i), 0) / YEAR_COLORS.length : along(SONG_COLORS, now);
  const sum = WORLD.flowers * Math.min(1, game.filled / WORLD.full) + WORLD.song * bySong + WORLD.boss * byRoad();
  return Math.max(sum, along(LAST_COLORS, now));
}

/** The light on something: white, plus the fireworks above it, plus its own hue as the world gets color. */
function tintAt(x, y, own) {
  let [r, g, b] = [1, 1, 1];
  const add = (hue, k) => {
    const c = color(hue);
    r = mix(r, c[0], k); g = mix(g, c[1], k); b = mix(b, c[2], k);
  };
  add(own, SOAK * colorful);
  for (const light of lights) {
    const near = Math.exp(-(((x - light.x) ** 2 + (y - light.y) ** 2) / (width * width * 0.09)));
    add(light.hue, near * light.power * smooth(light.age / 0.12) * (1 - light.age / 2) * 0.85);
  }
  return [r, g, b];
}

/** Height of the coins above the ground: where a jumping flower's stem passes. */
const coinUp = () => jumpUp() + 34 * size;
/** How high the little flower jumps: high enough for the blooms of the others. */
const jumpUp = () => clamp(height * 0.29, 90, 280) * (REDUCED.matches ? 0.7 : 1);

/** From far back all that is on the road would lie on top of the tiny flower: how much of it is
 *  left, 1 to 0, until there is only the bare road. */
const clearRoad = () => 1 - smooth((camera.wider - 1.4) / 1.6);

/** Hills far away, the ground, and in every few cells something to jump over. */
function drawWay(music) {
  const [r, g, b] = tintAt(width / 2, ground, hueDrift + 0.3);
  // The hills are too far off for perspective: they slide past as the camera turns, and
  // stand on the horizon once it is behind.
  const foot = mix(ground, camera.horizon + 14 * size, view);
  const slide = swung * width * SKY_TURN;
  // All the waves below fit into this way a whole number of times, so once round they are back in place.
  const round = ((orbit + gaze.yaw) / TAU) * HILLS_ROUND;
  // At warp speed only what shows the speed is left: the road, the streaks and who is on it.
  const calm = 1 - warp;
  const hills = calm * amountOf(BUILD.hills);
  const farHill = (x) => 70 + 34 * Math.sin(x * 0.006) + 16 * Math.sin(x * 0.017);
  const nearHill = (x) => 34 + 20 * Math.sin(x * 0.009 + 2) + 8 * Math.sin(x * 0.023);
  /** The height of a hill that goes by at a part of the speed of the ground. */
  const passing = (hill, x, speed) => {
    const at = x + farDistance * speed * (1 - swung);
    if (!loop) return hill(at);
    // They would take minutes to come round. So on their way they slowly turn into those one loop further back.
    const goes = loopWay() * speed * (1 - gaze.depth);
    return mix(hill(at + goes * loop.part), hill(at + goes * (loop.part - 1)), smooth(loop.part));
  };
  for (let x = 0; x < width && hills > 0.02; x += 2.5) {
    screen.dot(x, foot - passing(farHill, x + slide + round, 0.25) * size, r, g, b, 0.17 * hills);
    screen.dot(x, foot - passing(nearHill, x + slide * 1.4 + round, 0.5) * size, r, g, b, 0.24 * hills);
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
  // When the camera goes round or stands far back, the way behind comes into view too.
  const behind = Math.max(mix(width / 2, sight(), Math.max(orbiting, gaze.depth)), camera.wider > 1 ? camera.back : 0);
  const first = Math.floor(walk / 2 - behind / cellWidth) - 1 - Math.ceil(view);
  const last = Math.ceil(walk / 2 + (mix(width / 2, sight(), view) * camera.wider) / cellWidth) + 1;
  const clear = clearRoad();
  const parts = 8; // of a cell, every other one a dash on the road
  const edge = (LANES / 2) * camera.lane;
  for (let cell = first; cell <= last; cell++) {
    const start = cellX(cell);
    const end = cellX(cell + 1);
    line(start, -2, 0, end, -2, 0, 0.75 * (1 - depth));
    if (depth > 0) {
      for (let lane = 0; lane <= LANES; lane++) {
        const z = lane * camera.lane - edge;
        // A line that passes the camera is not drawn at all, so seen from beside it has to be in pieces.
        const pieces = orbit ? Math.ceil(cellWidth / 140) : 1;
        for (let i = 0; i < pieces; i++) {
          line(cellX(cell + i / pieces), -2, z, cellX(cell + (i + 1) / pieces), -2, z, (lane % LANES ? 0.1 * calm * clear : 0.45) * depth);
        }
        // Dashes, that rush by at speed.
        for (let i = 0; i < parts && run > 0.1; i += 2) {
          line(cellX(cell + i / parts), -2, z, cellX(cell + (i + 1) / parts), -2, z, (lane % LANES ? 0.5 * clear : 0.7) * depth * run);
        }
      }
      // One line across per beat, coming toward the viewer.
      // In pieces while looking around: one end may then be behind the camera.
      const pieces = gaze.depth ? LANES : 1;
      // Where they are close together, around the tiny flower, they step back as well.
      const apart = mix(smooth((project(start, 0, 0).s - 0.25) / 0.3), 1, clear);
      for (let i = 0; i < pieces; i++) {
        line(start, -2, mix(-edge, edge, i / pieces), start, -2, mix(-edge, edge, (i + 1) / pieces), (0.17 + music.pulse * 0.2) * depth * calm * apart);
      }
    }
    // Pebbles in the earth show how fast the way goes by.
    for (let i = 0; i < 7 && depth < 1; i++) {
      const every = loop?.beats / 2;
      const own = loop ? ((cell % every) + every) % every : cell; // in a loop the same ones come again, also before cell 0
      screen.dot(cellX(cell + (i + chance(own, i)) / 7), ground + 10 + chance(own, i + 9) * 40, r, g, b, 0.35 * (1 - depth) * hills);
    }
    if (!isObstacle(cell)) {
      for (let lane = 0; lane < LANES; lane++) {
        if ((view < 0.3 && lane !== MIDDLE_LANE) || !hasPollen(cell, lane)) continue;
        const at = project(cellX(cell + 0.5), pollenUp(cell) + Math.sin(clock * 3 + cell) * 4 * size, laneZ(lane));
        const light = at.s ? haze(at.s) * clear : 0;
        if (light < 0.02) continue;
        const { rgb, pop } = lookOfFind(cell, lane);
        const wide = (8 + music.pulse * 3) * size * at.s * pop;
        for (const side of [-1, 1]) screen.curve(at.x, at.y - wide, at.x + side * wide * 1.6, at.y, at.x, at.y + wide, ...rgb, light);
        screen.dot(at.x, at.y, ...rgb, light);
      }
      continue;
    }
    for (let lane = 0; lane < LANES; lane++) {
      // With depth, a row has gaps, and steps back so that the flowers stand out.
      const there = hasLane(cell, lane) ? 1 : 0;
      const light = mix(lane === MIDDLE_LANE ? 1 : 0, there * 0.55, depth) * clear;
      if (light < 0.02) continue;
      if (!broken.has(cell * LANES + lane)) drawObstacle(cell, lane, light, music, line, [r, g, b]);
      drawCoin(cell, lane, light, music);
    }
  }
}

/** A pipe, a crate or a mushroom. A row of them crosses all lanes. */
function drawObstacle(cell, lane, light, music, line, [r, g, b]) {
  const x = cellX(cell + 0.5);
  const z = laneZ(lane);
  const at = project(x, 0, z);
  const seen = at.s ? light * haze(at.s) : 0;
  if (seen < 0.02) return;
  const { s } = at;
  // Flat, once the little flower has landed on it, with a wobble.
  const since = clock - (squashed.get(cell * LANES + lane) ?? Infinity);
  const press = since >= 0 ? 0.28 + Math.exp(-since * 7) * 0.5 * Math.cos(since * 26) : 1;
  const high = mix(34, 54, chance(cell, 1)) * size * press;
  const wide = mix(17, 25, chance(cell, 2)) * size;
  const look = lookOf(cell);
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
}

/** The coin over an obstacle, also when that is broken. It turns, once every two beats. */
function drawCoin(cell, lane, light, music) {
  const at = project(cellX(cell + 0.5), 0, laneZ(lane));
  const seen = at.s ? light * haze(at.s) : 0;
  if (seen < 0.02) return;
  const { rgb, pop } = lookOfFind(cell, lane);
  const turn = Math.cos(music.beat * Math.PI) * 22 * size * at.s * pop;
  const y = at.y - (coinUp() + music.pulse * 5) * at.s;
  const tall = 15 * size * at.s * pop;
  for (const side of [-1, 1]) screen.curve(at.x, y - tall, at.x + turn * side, y, at.x, y + tall, ...rgb, 0.9 * seen);
}

/** Two legs with feet. A foot on the ground stays where it is while the body passes over it. */
function drawLegs(flower, r, g, b, light) {
  // The little flower takes longer steps in time, and its legs are drawn to its size.
  const { reach = Math.min(cellWidth / 4, flower.leg * mix(0.6, 0.95, run)), small = 1 } = flower;
  const stride = flower.stride ?? (flower === hero ? strides.hero : strides.others);
  const unit = size * small;
  const { dir = 1 } = flower; // 1 to the right, -1 to the left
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
    const z = flower.z + (side ? 13 : -13) * unit * view;
    const hip = project(flower.x, flower.up, flower.z);
    const knee = project(flower.x + dir * (ahead / 2 + (10 + flower.crouch * 16) * unit), (flower.up + footUp) / 2, z);
    const foot = project(flower.x + dir * ahead, footUp, z);
    if (!foot.s || !hip.s) return;
    for (const wide of small < 0.5 ? [0] : [0, 3 * foot.s]) screen.curve(hip.x + wide, hip.y, knee.x + wide, knee.y, foot.x + wide, foot.y - 2, r, g, b, light * 0.8);
    // Shoes: long from the side, short and round from behind.
    const behind = view * (1 - Math.abs(camera.ahead));
    const toward = view > 0.5 && camera.ahead < 0 ? -dir : dir;
    const heel = mix(3 * small, 6 * unit, behind) * foot.s;
    for (const high of small < 0.5 ? [1] : [1, 5]) {
      const toe = mix((high > 1 ? 9 : 14) * unit, 7 * unit, behind) * foot.s;
      screen.curve(foot.x - toward * heel, foot.y - high * foot.s, foot.x + toward * 2, foot.y - high * foot.s, foot.x + toward * toe, foot.y - high * foot.s, r, g, b, light);
    }
  }
}

/** The flowers that come. */
function drawOthers(music) {
  // The far ones first: from the side by their given depth, from behind by the real one.
  const near = (flower) => mix(flower.depth, flower.scale, view);
  [...flowers, ...friends].sort((a, b) => near(a) - near(b)).forEach((flower) => {
    const { tipX, tipY, depth, grown, scale } = flower;
    const { x, y } = project(flower.x, flower.up, flower.z);
    const lit = Math.exp(-((tipX - pointer.x) ** 2 + (tipY - pointer.y) ** 2) / 52000) * pointer.pull;
    const light = (mix(...FOE_LIGHT, view) * mix(0.75, 1, (depth - 0.6) / 0.4) * mix(0.6, 1.3, flower.level) + lit * 0.2) * clamp(2.4 - scale)
      // Behind the little flower they are over, and too close to the camera from behind.
      * mix(flower.passed && !flower.paint ? 0.4 : 1, Math.max(orbiting, clamp(1 + (flower.x - hero.x) / (200 * size))), view) * mix(1, clamp((scale - 0.12) * 9), view);
    if (light < 0.02) return;
    // Whatever color the world has, it is white. A hit fills only the bloom; stem, leaves and legs stay so.
    const [r, g, b] = [1, 1, 1];
    const bendY = mix(y, tipY, 0.62);
    drawLegs(flower, r, g, b, light);
    screen.curve(x, y, x, bendY, tipX, tipY, r, g, b, light * 0.62);
    if (view > 0.5) screen.curve(x + 3.5, y, x + 3.5, bendY, tipX, tipY, r, g, b, light * 0.4);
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
    screen.flower(flower, tipX, tipY, head, flower.angle, flower.squash, r, g, b, light);
  });
}

/** The way round the sky, in which the stars come again. */
const skyRound = () => width + Math.max(width * 0.1, 90 * size) * 2;

/** Where a star is while the sky turns; what leaves on the left comes in again on the right. */
function skyX(x) {
  const round = skyRound();
  const edge = (round - width) / 2;
  return ((((x - sky + edge) % round) + round) % round) - edge;
}

/**
 * The supernova: rays around a bright heart, as long as their part of the sound is loud, and a
 * shell of light that leaves it on every beat. It stays at warp speed, as the place they fly to.
 */
function drawNova(music) {
  if (edition === 'christmas') {
    drawTree(music);
    return;
  }
  if (edition === 'newyear') {
    drawYear(music);
    return;
  }
  if (isShipThere()) {
    drawShip(music);
    return;
  }
  // When it got away, there is nothing left of it; only after the song the road needs an end.
  if (edition === 'standard' && monster && !ship.gone && !ended && time >= SHIP.flees[1]) return;
  const x = novaX;
  const y = camera.horizon - height * NOVA_UP;
  const full = Math.min(width * NOVA_SIZE[0], height * NOVA_SIZE[1]) * mix(0.85, 1.1, rush) * amountOf(BUILD.nova)
    // In the standard edition it is what is left of the starship.
    * (edition === 'standard' && ship.gone ? smooth((sceneTime() - ship.gone) / 2) : 1);
  if (view < 0.01 || Math.abs(x - width / 2) > width / 2 + full * 1.3) return;
  const bands = SPECTRUM.length;
  const heart = full * (0.2 + 0.1 * skyLevels[0] + 0.06 * music.pulse);
  /** A stroke along a ray, from one distance to another. */
  const ray = (a, from, to, [r, g, b], light) => {
    const [c, d] = [Math.cos(a), Math.sin(a)];
    const middle = (from + to) / 2;
    const seen = light * mix(0.12, 1, room(x + c * middle, y + d * middle));
    screen.curve(x + c * from, y + d * from, x + c * middle, y + d * middle, x + c * to, y + d * to, r, g, b, seen);
  };
  for (let i = 0; i < NOVA_RAYS; i++) {
    // Up and down through the bands, so that it is as round as the sound is full.
    const a = Math.PI / 2 + ((i + 0.5) / NOVA_RAYS) * TAU + (loop ? 0 : clock * 0.03);
    const place = i % (bands * 2);
    const band = place < bands ? place : bands * 2 - 1 - place;
    const loud = skyLevels[band];
    const tint = color(hueDrift + 0.05 + (band / bands) * 0.45).map((value) => mix(1, value, 0.75));
    // A gap around the heart keeps the bars apart; every other one starts further out.
    const root = heart + full * (i % 2 ? 0.3 : 0.16);
    ray(a, root, root + full * (0.05 + 0.75 * loud), tint, mix(0.4, 1, loud));
    // The heart is all light, and warm at its edge.
    ray(a, 0, heart * 0.55, [1, 1, 1], 0.2 + 0.2 * music.pulse);
    ray(a, heart * 0.55, heart, toned([1, 0.85, 0.6]), 0.4 + 0.3 * music.pulse);
  }
  // The shell, in short pieces across the rays.
  const phase = ((music.beat % 1) + 1) % 1;
  const shell = mix(heart, full * 1.25, 1 - (1 - phase) ** 2);
  const light = song.paused ? 0 : 0.45 * (1 - phase) ** 1.5 * (REDUCED.matches ? 0 : 1);
  for (let i = 0; i < NOVA_RAYS && light > 0.02; i++) {
    const [a, b, c] = [i, i + 0.5, i + 1].map((at) => (at / NOVA_RAYS) * TAU);
    screen.curve(x + Math.cos(a) * shell, y + Math.sin(a) * shell, x + Math.cos(b) * shell, y + Math.sin(b) * shell,
      x + Math.cos(c) * shell, y + Math.sin(c) * shell, ...toned([0.8, 0.88, 1]), light * mix(0.1, 1, room(x + Math.cos(b) * shell, y + Math.sin(b) * shell)));
  }
}

/**
 * The Christmas tree at the end of the road: its tiers are as wide as their part of the sound is
 * loud, bass at the bottom and treble at the top, with a star that shines on every beat.
 */
function drawTree(music) {
  const x = novaX;
  const full = Math.min(width * NOVA_SIZE[0], height * NOVA_SIZE[1]) * mix(0.85, 1.1, rush) * amountOf(BUILD.nova);
  if (view < 0.01 || Math.abs(x - width / 2) > width / 2 + full * 1.3) return;
  const foot = camera.horizon;
  // The star has to stay in the picture, so from some height on the tree only grows wider.
  const tall = Math.min(full * 1.9, foot * 0.74) * (1 + 0.05 * music.pulse);
  const trunk = tall * 0.1;
  const tiers = SPECTRUM.length;
  /** A stroke, dimmer where the little flower is. */
  const stroke = (x0, y0, x1, y1, x2, y2, [r, g, b], light) => screen.curve(x0, y0, x1, y1, x2, y2, r, g, b, light * mix(0.12, 1, room(x1, y1)));
  for (const side of [-1, 0, 1]) stroke(x + side * full * 0.05, foot, x + side * full * 0.05, foot - trunk / 2, x + side * full * 0.05, foot - trunk, toned([0.75, 0.45, 0.2]), 0.7);

  const beat = Math.floor(music.beat);
  for (let tier = 0; tier < tiers; tier++) {
    const loud = skyLevels[tier];
    // The color rises through it from the bottom to the top.
    const filled = clamp(along(ROAD_COLORS, sceneTime()) * (tiers + 1) - tier);
    const up = tier / tiers;
    const low = foot - trunk - (tall - trunk) * up;
    const high = low - ((tall - trunk) / tiers) * 1.5;
    const wide = full * TREE_WIDE * (1 - up * 0.85) * (0.5 + 0.7 * loud);
    // Branches fan out from the trunk and hang a little; the outer ones are the brightest.
    const branches = 5;
    for (const side of [-1, 1]) {
      for (let i = 1; i <= branches; i++) {
        const out = (i / branches) * wide * side;
        const down = low - (low - high) * 0.12 * (1 - i / branches);
        stroke(x, high, x + out * 0.4, mix(high, down, 0.65), x + out, down, toned(TREE_GREEN, filled), mix(0.22, 0.75, loud) * mix(0.5, 1, i / branches));
      }
      // Baubles: one at the tip and one further in, every other one lit with each beat.
      for (const at of tier < tiers - 2 ? [1, 0.45] : [1]) {
        const color = BAUBLES[(tier + (side > 0 ? 1 : 0) + (at < 1 ? 2 : 0)) % BAUBLES.length];
        const lit = (tier + (side > 0 ? 1 : 0) + (at < 1 ? 1 : 0) + beat) % 2 ? 0.55 : 0.75 + 0.6 * music.pulse;
        const bx = x + side * wide * at;
        const by = low + full * 0.02;
        const round = Math.max(3, full * 0.028);
        for (const dy of [-0.6, 0, 0.6]) stroke(bx - round, by + dy * round, bx, by + dy * round, bx + round, by + dy * round, toned(color, filled), lit);
      }
    }
  }

  // The star: five long rays and five short ones, and a shine that grows with the beat.
  const top = foot - tall - full * 0.06;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i / 10) * TAU;
    const long = full * (i % 2 ? 0.08 : 0.17) * (1 + 0.5 * music.pulse);
    const [c, d] = [Math.cos(a) * long, Math.sin(a) * long];
    stroke(x, top, x + c / 2, top + d / 2, x + c, top + d, toned(YELLOW, along(ROAD_COLORS, sceneTime())), 0.8 + 0.4 * music.pulse);
  }
  drawShell(music, x, top, full * 0.2, full * 0.8);
}

/** A ring of light that leaves a point on every beat, the warmer the more colorful. */
function drawShell(music, x, y, from, to) {
  const phase = ((music.beat % 1) + 1) % 1;
  const light = song.paused || REDUCED.matches ? 0 : 0.4 * (1 - phase) ** 1.5;
  const shell = mix(from, to, 1 - (1 - phase) ** 2);
  drawRing(x, y, shell, toned([1, 0.9, 0.6]), light);
}

function drawRing(x, y, shell, [r, g, b2], light) {
  for (let i = 0; i < NOVA_RAYS && light > 0.02; i++) {
    const [a, b, c] = [i, i + 0.5, i + 1].map((at) => (at / NOVA_RAYS) * TAU);
    const [bx, by] = [x + Math.cos(b) * shell, y + Math.sin(b) * shell];
    screen.curve(x + Math.cos(a) * shell, y + Math.sin(a) * shell, bx, by, x + Math.cos(c) * shell, y + Math.sin(c) * shell, r, g, b2, light * mix(0.12, 1, room(bx, by)));
  }
}

/** Where the year stands on the road: its middle, its foot and its height, which swells before the
 *  year turns and jumps when it does. */
function yearOnRoad() {
  const turned = beatAt(sceneTime()) - YEAR_TURN; // in beats, negative before
  const swell = turned < 0 ? 0.2 * tensionAt(turned) : 0.4 * Math.exp(-turned * 1.2);
  const tall = yearTall(YEAR_ROAD) * mix(0.85, 1.1, rush) * Math.min(1, amountOf(BUILD.nova)) * (1 + swell);
  return {
    turned, x: novaX, foot: camera.horizon - 6 * size,
    // It never outgrows the window.
    tall: Math.min(tall, yearTall({ ...YEAR_ROAD, tall: 1, wide: 0.97 })),
  };
}

/** How much color the beat at this place in YEAR_COLORS has brought, 0 to 1: nearly all at once. */
const yearColor = (i) => smooth((beatAt(sceneTime()) - YEAR_COLORS[i]) * 3);
/** How far ahead of the little flower the year is on the road (px), negative behind it; and how much
 *  it has left the end of the road for a place in the world, 0 to 1. */
function yearAhead() {
  const left = YEAR_PASS.beat - beatAt(sceneTime()); // in beats
  const { from, behind, speed } = YEAR_WAY;
  // As fast as the road when it passes, slower the further away it is.
  const sofar = (beats, all) => 1 - Math.exp((-speed * beats) / all);
  const ahead = left > 0 ? (from * sofar(left, from)) / sofar(YEAR_PASS.takes, from) : -behind * sofar(-left, behind);
  return { ahead: Math.min(from, ahead), near: smooth((YEAR_PASS.takes - left) / 3) };
}

/** Puts points of the year where they are now: given as at the end of the road, they come closer with
 *  the road. For each it gives its place and how many times larger the year is there, or null
 *  when it is behind the camera. */
function yearPlacer({ x, foot, tall }) {
  const { ahead, near } = yearAhead();
  if (!near) return (px, py) => ({ x: px, y: py, s: 1 });
  const large = (yearTall(YEAR_ROAD) * 1.1 * YEAR_NEARER) / tall;
  // It can be read from both sides: after the song it is seen from the other one.
  const side = gaze.depth && ahead < 0 ? 1 : -1;
  const along = width / 2 + ahead / camera.stretch;
  return (px, py) => {
    const at = project(along, (foot - py) * large, side * (px - x) * large);
    return at.s ? { x: mix(px, at.x, near), y: mix(py, at.y, near), s: mix(1, large * at.s, near) } : null;
  };
}

// The old year as something to shoot at, see YEAR_FIGHT.

const foeYear = {
  hits: 0, flash: 0, bolts: [],
  filled: null, // the pieces that are in color, or null if nobody has seen them get it
  taken: 0, beaten: false, // in this game, also after a jump in the song: the hits, and whether it was filled
};
const isYearFought = (beat = beatAt(time)) => edition === 'newyear' && !ended && view > 0.01 && beat >= YEAR_FIGHT.from && beat < YEAR_TURN;
/** Not while the camera goes round and looks away from it. */
const isYearInReach = (beat) => isYearFought(beat) && Math.abs(novaX - width / 2) < width / 2;
/** How much of its smoke is left, 0 to 1. Whatever that is, it is gone at the turn. */
const yearLeft = () => (1 - earlyColor(foeYear.hits)) * (1 - tensionAt(beatAt(time) - YEAR_TURN));
/** Its digits in pieces, in a box from 0 to 1 like DIGITS. at: how soon a piece gets its color, 0 to 1:
 *  in a mixed order, but every digit gets it as fast as the others. */
const piecesOf = (year) => year.map((digit, i) => DIGITS[digit].flatMap(([x0, y0, x1, y1, x2, y2], c) => {
  const long = Math.hypot((x1 - x0) * DIGIT_WIDE, y1 - y0) + Math.hypot((x2 - x1) * DIGIT_WIDE, y2 - y1);
  const count = Math.max(1, Math.round(long / YEAR_PIECE));
  /** The point of the curve for two places on it: the bend between them, or the place itself. */
  const point = (s, e) => [[x0, x1, x2], [y0, y1, y2]].map(([a, b, d]) => (1 - s) * (1 - e) * a + ((1 - s) * e + s * (1 - e)) * b + s * e * d);
  return Array.from({ length: count }, (_, k) => {
    const [s, e] = [k / count, (k + 1) / count];
    return { key: `${i} ${c} ${k}`, first: k === 0, at: chance(c * 10 + k, i + 80), curve: [...point(s, s), ...point(s, e), ...point(e, e)] };
  });
}).map((piece, _, all) => ({ ...piece, at: (all.filter(({ at }) => at < piece.at).length + 0.5) / all.length })));
const yearPieces = piecesOf(oldYear);
const newPieces = piecesOf(newYear);
const yearFilled = () => (1 - yearLeft()) * YEAR_COLOR;
const isFilled = (piece) => piece.at < yearFilled();
/** How much it smokes, 0 to 1. */
const yearSmokes = () => (edition === 'newyear' && beatAt(sceneTime()) < YEAR_TURN ? yearLeft() : 0);

/** After a jump in the song, it is as if the little flower had fought alone until there, as in resetShip(). */
function resetYear() {
  const fought = clamp(beatAt(time), YEAR_FIGHT.from, YEAR_FIGHT.to) - YEAR_FIGHT.from;
  Object.assign(foeYear, { hits: Math.max(Math.round(fought), foeYear.taken), flash: 0, bolts: [], filled: null });
}

/** Points along a digit of the old year on the road, about as it is drawn. */
function yearPoints(i, many) {
  const { x, foot, tall } = yearOnRoad();
  const { digit, wide, left } = yearPlaces(x, tall, YEAR_ROAD.open, oldYear)[i];
  return digitPoints(digit, left, foot - tall * 0.9, wide, tall * 0.9, many);
}
/** The one that a shot goes for. */
function yearPoint({ digit, part }) {
  const points = yearPoints(digit, 40);
  return points[Math.floor(part * points.length)];
}

/** A shot arrives. */
function hitYear(bolt) {
  const [x, y] = yearPoint(bolt);
  const { wait, step: at, notes } = onGrid(SHOT_GRID);
  sound.clang(wait, notes, at, true);
  for (let i = 0; i < 14; i++) {
    const a = random(TAU);
    const fast = random(260, 60) * size;
    addSpark(x, y, Math.cos(a) * fast, Math.sin(a) * fast, random(0.6, 0.25), painted(bolt.hue), 2.6, 120, 1.2);
  }
  foeYear.flash = 1;
  foeYear.hits++;
  foeYear.taken++;
  reward(SHIP_HIT);
}

function moveYear(dt) {
  // Not in explodeYear(), which does not come when the turn passes in a hidden tab.
  if (edition === 'newyear' && !song.paused && beatAt(time) >= YEAR_TURN) settleYear();
  foeYear.flash = ease(foeYear.flash, 0, 9, dt);
  if (!isYearInReach()) {
    foeYear.bolts = [];
    return;
  }
  // In a pause the shots hang in the air, and nothing changes.
  if (song.paused) return;
  for (const bolt of foeYear.bolts) {
    bolt.age += dt;
    if (bolt.age >= BOLT.seconds) hitYear(bolt);
  }
  foeYear.bolts = foeYear.bolts.filter((bolt) => bolt.age < BOLT.seconds);
  fillPieces();
  // Specks of smoke between the puffs.
  const { tall } = yearOnRoad();
  const many = yearSmokes() * YEAR_SMOKE.bits * dt;
  for (let i = Math.floor(many + Math.random()); i > 0 && many; i--) {
    const [x, y] = yearPoint({ digit: Math.floor(random(oldYear.length)), part: random() });
    addSpark(x + random(12, -12) * size, y - tall * random(0.45, 0.2), random(50, -20) * size, random(-30, -80) * size, random(2.6, 1.2), WHITE, 0.6, -25, random(0.5, 0.25), 1);
  }
}

/** Lets the pieces that get their color sparkle. */
function fillPieces() {
  const seen = foeYear.filled !== null; // after a jump in the song they have it already
  foeYear.filled ??= new Set();
  const { x, foot, tall } = yearOnRoad();
  yearPlaces(x, tall, YEAR_ROAD.open, oldYear).forEach(({ wide, left }, i) => {
    for (const piece of yearPieces[i]) {
      if (!isFilled(piece) || foeYear.filled.has(piece.key)) continue;
      foeYear.filled.add(piece.key);
      const [x0, y0, , , x2, y2] = piece.curve;
      for (let k = 0; seen && k < 14; k++) {
        const part = random();
        addSpark(left + mix(x0, x2, part) * wide + random(3, -3), foot - tall * 0.9 * (1 - mix(y0, y2, part)) + random(3, -3),
          random(60, -60) * size, random(-10, -90) * size, random(1.3, 0.6), PAINT + random(), 1.2, -20, 1.3);
      }
    }
  });
}

/** Gray puffs that rise from a digit, grow, drift and thin out. x is its middle, top its upper edge. */
function drawSmoke(i, x, top, tall, smokes) {
  for (let k = 0; k < YEAR_SMOKE.many; k++) {
    if (chance(k, i + 40) > smokes) continue;
    const p = (time * YEAR_SMOKE.often * mix(0.8, 1.2, chance(k, i + 50)) + chance(k, i + 60)) % 1;
    const round = tall * mix(...YEAR_SMOKE.size, p);
    const px = x + (chance(k, i + 70) - 0.5) * tall * 0.5 + Math.sin(p * 5 + k * 2) * tall * 0.1 * p + p * tall * 0.15;
    const py = top + tall * 0.1 - p * tall * YEAR_SMOKE.rises;
    const light = YEAR_SMOKE.gray * smooth(smokes * 1.6) * smooth(p * 5) * (1 - p) ** 0.5;
    const puff = (x0, y0, x1, y1, x2, y2, part) => screen.mist(x0, y0, x1, y1, x2, y2, light * part * mix(0.15, 1, room(x1, y1)));
    // Lobes around the middle, as a cloud is drawn, that slowly turn.
    for (let lobe = 0; lobe < 6; lobe++) {
      const [a, b, c] = [0, 0.5, 1].map((part) => ((lobe + part) / 6) * TAU + time * 0.4 + k);
      puff(px + Math.cos(a) * round, py + Math.sin(a) * round * 0.8, px + Math.cos(b) * round * 1.7, py + Math.sin(b) * round * 1.36,
        px + Math.cos(c) * round, py + Math.sin(c) * round * 0.8, 1);
      // And a second line further in, so that it is not only an outline.
      puff(px, py, px + Math.cos(a) * round * 0.4, py + Math.sin(a) * round * 0.3, px + Math.cos(b) * round * 0.8, py + Math.sin(b) * round * 0.65, 0.75);
    }
  }
}

/** How close the turn of the year is, 0 to 1. */
const tensionAt = (turned) => (turned < 0 ? clamp(1 + turned / YEAR_TENSE) : 0);

/**
 * The year at the end of the road, two digits on each side of the little flower: the old one until
 * the finale (YEAR_TURN), the next one from then on. Each digit grows from the horizon with its part of the
 * sound, bass on the left and treble on the right, and lights run along it like bulbs, every other
 * one lit with each beat. The old year is white at first, and one digit after the other
 * jumps as the song brings a little color (YEAR_COLORS). Bands of color run through the new one (YEAR_SHOW), and in the end
 * the little flower runs through it (YEAR_PASS). The old year
 * is there to be filled with color: it smokes, less with every hit, and a few of its pieces get color. The bar over it shows
 * how much of the smoke is gone. Before the turn it is hit on every beat and shakes, and the last smoke goes; on the beat it
 * bursts into light, and the new one jumps out.
 */
function drawYear(music) {
  const { turned, x, foot, tall } = yearOnRoad();
  const onTheWay = beatAt(sceneTime()) >= YEAR_PASS.beat - YEAR_PASS.takes;
  // The view may still turn back when a new game has begun, and there is no year behind that one yet.
  if (gaze.depth && !onTheWay) return;
  // Once it has gone by, it is only there for those who look back.
  if (view < 0.01 || (!onTheWay && Math.abs(x - width / 2) > width / 2 + tall * 2)) return;
  const place = yearPlacer({ x, foot, tall });
  const beat = Math.floor(music.beat);
  const perDigit = SPECTRUM.length / newYear.length;
  const tension = tensionAt(turned);
  const smokes = yearSmokes();
  const flash = turned < 0 ? foeYear.flash * 0.5 : Math.exp(-turned * 0.9);
  // Behind the digits.
  if (smokes) yearPlaces(x, tall, YEAR_ROAD.open, oldYear).forEach(({ wide, left }, i) => drawSmoke(i, left + wide / 2, foot - tall * 0.9, tall, smokes));
  yearPlaces(x, tall, YEAR_ROAD.open, turned < 0 ? oldYear : newYear).forEach(({ digit, wide, left }, i) => {
    const heard = skyLevels.slice(Math.floor(i * perDigit), Math.floor((i + 1) * perDigit));
    const loud = heard.reduce((sum, value) => sum + value, 0) / heard.length;
    const high = tall * (0.72 + 0.35 * loud + 0.05 * music.pulse);
    let grown = 1;
    let shake = 0;
    if (turned < 0) {
      grown = (1 + 0.3 * tension * Math.exp(-(turned - Math.floor(turned)) * 5)) * (1 - 0.95 * smooth(turned * 2 + 1));
      shake = Math.sin(time * 75) * tall * 0.035 * tension ** 2;
    } else {
      grown = 1 + 1.4 * Math.exp(-turned * 4) * Math.cos(turned * 5);
    }
    const pop = yearColor(i) * Math.exp(-(beatAt(sceneTime()) - YEAR_COLORS[i]) * 1.5);
    grown *= 1 + 0.35 * pop;
    // They grow around their middle.
    const [across, down] = [wide * grown, high * grown];
    const from = left + (wide - across) / 2 + shake;
    const top = foot - high / 2 - down / 2;
    const own = WARM[(i + 3) % WARM.length]; // purple, red, orange, yellow
    const tint = own.map((value) => mix(1, value, 0.85 * (1 - flash * 0.8)));
    const light = mix(0.5, 1, loud) * (1 + tension) * (1 + flash + pop);
    const thick = Math.max(2.5, tall * 0.022);
    let bulbs = 0;
    for (const piece of (turned < 0 ? yearPieces : newPieces)[i]) {
      const k = piece.first ? bulbs++ : bulbs;
      const colored = turned >= 0 || isFilled(piece);
      const rgb = turned < 0 ? tint : fullColor((i + piece.curve[2]) * YEAR_SHOW.bands + piece.curve[3] * 0.12 - clock * YEAR_SHOW.runs);
      const [x0, y0, x1, y1, x2, y2] = piece.curve;
      const [a, b, c] = [[x0, y0], [x1, y1], [x2, y2]].map(([px, py]) => place(from + px * across, top + py * down));
      if (!a || !b || !c) continue;
      if (Math.max(a.x, b.x, c.x) < -thick * a.s || Math.min(a.x, b.x, c.x) > width + thick * a.s) continue;
      drawBold([a.x, a.y, b.x, b.y, c.x, c.y], thick * a.s, colored ? rgb : [1, 1, 1], light, colored ? rgb.map((value) => mix(1, value, 0.7)) : [1, 1, 1]);
      if (!piece.first) continue;
      const lit = (k + i + beat) % 2 ? 0.4 : 0.8 + 0.6 * music.pulse;
      const round = thick * 2 * a.s;
      for (const dy of [-0.6, 0, 0.6]) stroke(a.x - round, a.y + dy * round, a.x, a.y + dy * round, a.x + round, a.y + dy * round, colored ? YELLOW : [1, 1, 1], lit);
    }
  });
  if (isYearFought()) drawBar(x, Math.max(YEAR_BAR_TOP, foot - tall * 1.2 - 10), Math.min(tall * 2.4, width * 0.5), 1 - yearLeft());
  if (!onTheWay) drawShell(music, x, foot - tall * 0.5, tall * 0.4, tall * 2);
  // The turn itself sends out strong rings, half a beat apart.
  for (let i = 0; i < 8 && turned >= 0; i++) {
    const p = (turned - i / 2) / 3;
    if (p > 0 && p < 1) drawRing(x, foot - tall * 0.5, mix(tall * 0.3, width * 0.7, 1 - (1 - p) ** 2), WARM[i % WARM.length], 1.1 * (1 - p) ** 1.5);
  }
}

/** Three strokes side by side, so that it reads as part of a bold digit; the middle one is white, or as given. Up
 *  close there are more between them, so that they do not fall apart into lines. */
function drawBold([x0, y0, x1, y1, x2, y2], thick, tint, light, middle = [1, 1, 1]) {
  const beside = Math.max(1, Math.round(thick / BOLD_APART));
  for (let i = -beside; i <= beside; i++) {
    const off = (i / beside) * thick;
    stroke(x0 + off, y0 + off * 0.5, x1 + off, y1 + off * 0.5, x2 + off, y2 + off * 0.5, off ? tint : middle, light);
  }
}

/** How large it is, and where its middle is, as parts of the place of the title, and of the width of the window. Below it is room before the wish. */
const CARD_YEAR = { tall: 0.64, middle: 0.43, wide: 0.72 };
/** The new year in the sky, right after the wish: in the place of
 *  the title, which steps back for it. It jumps out digit by digit. */
function drawCardYear() {
  if (loop ? edition !== 'newyear' : !card.name || film) return;
  const box = document.querySelector('#intro h1').getBoundingClientRect();
  const tall = loop ? yearTall(GIF_WORDS) : Math.min(box.height * CARD_YEAR.tall, yearTall({ tall: 1, wide: CARD_YEAR.wide }));
  // In a small window the words may be scrolled away, but not in the picture.
  const middle = loop ? height * GIF_WORDS.year : box.top + box.height * CARD_YEAR.middle + (card.wanted ? $('intro').scrollTop : 0);
  yearPlaces(width / 2, tall).forEach(({ digit, wide, left }, i) => {
    // A picture always has all of it.
    const age = card.wanted || loop ? 10 : clock - (card.since + GREETING.year) - i * 0.12;
    if (age < 0) return;
    const grown = REDUCED.matches ? 1 : smooth(age * 6) * (1 + 0.35 * Math.exp(-age * 4) * Math.cos(age * 9));
    const [across, down] = [wide * grown, tall * grown];
    const [from, top] = [left + (wide - across) / 2, middle - down / 2];
    const tint = WARM[(i + 3) % WARM.length].map((value) => mix(1, value, 0.85)); // as in drawYear()
    for (const [x0, y0, x1, y1, x2, y2] of DIGITS[digit]) {
      drawBold([from + x0 * across, top + y0 * down, from + x1 * across, top + y1 * down, from + x2 * across, top + y2 * down], Math.max(2.5, tall * 0.022), tint, 1);
    }
  });
}

/** On the start screen the name comes as ghosts of flowers: they are built and walk like the flowers of the garden, with a letter in
 *  the heart of each, but white and transparent. They come from the other direction, one behind the other, and fade out
 *  while they jump over the little flower: when the page opens and while the name is typed. No two are alike, see
 *  nameFlower(). They are about as tall as the little flower. This is the size of a letter, as a part of that height, and
 *  at least in px. */
const NAME_SIZE = 0.42;
const NAME_LEAST = 20;
/** As parts of the size of a letter: the legs, how high they bob at a step, the heart of the flower with the letter in it,
 *  and the head with its petals. At this size the characters of
 *  the garden are too coarse for a letter, so it is written over them, see writeName(). */
const NAME_LEG = 0.34;
const NAME_BOB = 0.05;
const NAME_HEART = 0.46;
const NAME_HEAD = 0.92;
/** The line of a letter, down from its middle, as a part of its size. */
const NAME_MIDDLE = 0.36;
/** The flowers they are the ghosts of. */
const NAME_KINDS = [DAHLIA, ROSE, LILY, DAISY, DANDELION];
/** How much of a letter, and of the flower around it, there is to see: what is behind them shines through. It comes and
 *  goes a little. */
const NAME_SEEN = 0.85;
const NAME_BODY = 0.36;
const NAME_FLICKER = 0.12;
/** How much of its petals the heart hides, so that the letter can be read. */
const NAME_HIDES = 0.8;
/** How fast they come: seconds through the window, and the limits in px a second. */
const NAME_CROSSES = 5.5;
const NAME_SPEED = [110, 240];
/** The highest jump, as a part of the height of the little flower. */
const NAME_JUMP = 1.5;
/** The hands the letters are written in. */
const NAME_FONTS = [(font) => font, () => 'Georgia, "DejaVu Serif", serif', () => '"Arial Black", Verdana, "DejaVu Sans", sans-serif'];
/** px: the size they have now; letters: those on their way, each with its place x on the screen, see sendName(). */
const nameWalk = { text: '', px: 0, letters: [] };

/** As people count letters: an emoji or an accent of its own belongs to one. */
const lettersOf = (text) => (Intl.Segmenter ? Array.from(new Intl.Segmenter().segment(text), ({ segment }) => segment) : [...text]);

/** How tall the little flower is on the screen. */
const heroTall = () => hero.footY - hero.headY + hero.head;

/** How large the letters are, before each gets a size of its own. */
const nameSize = () => Math.max(NAME_LEAST, heroTall() * NAME_SIZE);

/** What a letter looks like and how it moves: by chance, but each leans to the other side than the one before it. */
function nameFlower(place) {
  const side = place % 2 ? 1 : -1;
  return {
    size: random(1.15, 0.9),
    font: NAME_FONTS[Math.floor(random(NAME_FONTS.length))],
    italic: Math.random() < 0.3,
    kind: NAME_KINDS[Math.floor(random(NAME_KINDS.length))],
    petals: Math.round(random(10, 5)),
    squash: random(1, 0.82),
    stem: random(0.4, 0.12),
    lean: side * random(0.35, 0.05), // of the stem, and of the letter on it (radians)
    tilt: side * random(0.5, 0.12),
    sways: random(0.22, 0.06),
    drifts: random(0.14), // how far it runs ahead and falls back, as a part of its size
    pace: random(3.2, 1.4),
    phase: random(TAU),
    jumps: random(NAME_JUMP, 1.1),
    spins: -side * random(1, 0.25), // turns in the jump
  };
}

/** Sends the letters of a name on their way. Those that are in it already walk on, and those that no longer are fade out. */
function sendName(text) {
  const [before, now] = [lettersOf(nameWalk.text), lettersOf(text)];
  let same = 0;
  while (same < now.length && before[same] === now[same]) same++;
  for (const each of nameWalk.letters) if (each.place >= same) each.leaves = true;
  nameWalk.text = text;
  const px = nameSize();
  if (!nameWalk.letters.length) nameWalk.px = px;
  // The end of the last one that stays, so that the next begins behind it.
  let end = Math.max(-Infinity, ...nameWalk.letters.filter(({ leaves }) => !leaves).map(({ x, apart }) => x + (apart * px) / 2));
  now.slice(same).forEach((letter, i) => {
    const look = nameFlower(same + i);
    const apart = NAME_HEAD * 2 * look.size * random(1.1, 0.9);
    const x = Math.max(width + apart * px, end + (apart * px) / 2);
    end = x + (apart * px) / 2;
    if (letter.trim()) nameWalk.letters.push({ letter, look, apart, place: same + i, x, stride: random(1), light: 1, leaves: false, written: null });
  });
}

/** Writes the letters into the hearts of their flowers, where drawName() has put them. */
function writeName(ctx) {
  ctx.save();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  for (const { letter, look, written } of nameWalk.letters) {
    if (!written) continue;
    const { x, y, px, angle, light } = written;
    ctx.save();
    ctx.globalAlpha = clamp(light * NAME_SEEN);
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.font = `${look.italic ? 'italic ' : ''}700 ${px}px ${look.font(pageFont)}`;
    ctx.fillText(letter, 0, px * NAME_MIDDLE);
    ctx.restore();
  }
  ctx.restore();
}

function drawName(dt) {
  if (!nameWalk.letters.length || film || loop) return;
  nameWalk.px = ease(nameWalk.px, nameSize(), 6, dt);
  const speed = clamp(width / NAME_CROSSES, ...NAME_SPEED);
  const [middle, beside] = [project(width / 2, 0, 0), project(width / 2 + 1, 0, 0)];
  const high = heroTall();
  // They stay below the buttons, also in the jump.
  const room = middle.y - $('ways').getBoundingClientRect().bottom - 10;
  for (const each of nameWalk.letters) {
    const { look } = each;
    each.x -= speed * dt;
    // Also those that are not in the picture yet, or they would still come.
    if (each.leaves) each.light -= dt * 2.5;
    if (each.x > width + nameWalk.px * 2) continue;
    const tall = NAME_LEG + look.stem + NAME_HEAD * 2;
    const px = Math.max(NAME_LEAST, Math.min(nameWalk.px * look.size, (room - look.jumps * high) / tall));
    // The jump is as long as it has to be to get over the head of the little flower with all of the letter. It has faded
    // out before it lands.
    const off = (each.x - hero.headX) / ((hero.head + (each.apart * nameWalk.px) / 2) * 1.6);
    const jumped = clamp((1 - off) / 2);
    const left = each.light * (1 - smooth((jumped - 0.1) / 0.75));
    if (left <= 0) {
      each.light = 0;
      continue;
    }
    const calm = REDUCED.matches;
    const air = calm ? 0 : Math.max(0, 1 - off * off);
    const swing = calm ? 0 : Math.sin(clock * look.pace + look.phase);
    const x = each.x + swing * look.drifts * px;
    const light = left * (1 + (calm ? 0 : NAME_FLICKER * Math.sin(clock * look.pace * 1.7 + look.phase * 3)));
    const leg = px * NAME_LEG;
    const reach = leg * 0.75;
    // Its feet stay where they stand on the ground, so its steps are as fast as it is.
    if (!air) each.stride += (speed * dt) / (4 * reach);
    const up = leg + (air ? air * high * look.jumps : Math.abs(Math.sin(each.stride * TAU)) * NAME_BOB * px);
    const lean = look.lean + swing * look.sways * 0.5 + air * look.spins * 0.4;
    const angle = lean + look.tilt + swing * look.sways + (calm ? 0 : smooth(jumped) * look.spins * TAU);
    const hip = middle.y - up;
    const toMiddle = (look.stem + NAME_HEAD) * px;
    const [midX, midY] = [x + Math.sin(lean) * toMiddle, hip - Math.cos(lean) * toMiddle];
    const body = light * NAME_BODY;
    // From here on as in drawOthers(): legs, a stem that bends, two leaves that swing like arms, and the head.
    drawLegs({
      x: width / 2 + (x - middle.x) / (beside.x - middle.x), z: 0, up: up / middle.s, leg: leg / middle.s, order: 0, dir: -1,
      stride: each.stride, air, crouch: 0, reach, small: clamp(px / (90 * size), 0.3, 1),
    }, 1, 1, 1, body);
    screen.curve(x, hip, x, mix(hip, midY, 0.5), midX, midY, 1, 1, 1, body);
    for (const side of [-1, 1]) {
      const at = (side < 0 ? 0.3 : 0.5) * (look.stem / (look.stem + NAME_HEAD)) * 1.4;
      const arm = Math.sin(each.stride * TAU) * side * 0.3 * (1 - air) + air * 0.5;
      const long = px * NAME_HEAD * 0.7;
      screen.leaf(mix(x, midX, at * at), mix(hip, midY, at), side * long, -long * (0.3 + arm), 1, 1, 1, body);
    }
    screen.flower(look, midX, midY, px * NAME_HEAD, angle, look.squash, 1, 1, 1, body);
    // The petals step back in the heart, for the letter.
    const heart = NAME_HEART * px;
    screen.picture(midX - heart, midY - heart, heart * 2, heart * 2, (across, down) => Float32Array.from({ length: across * down * 4 }, (_, k) => {
      const [column, row] = [(k >> 2) % across, Math.floor((k >> 2) / across)];
      return k % 4 === 3 && Math.hypot((column + 0.5) / across - 0.5, (row + 0.5) / down - 0.5) < 0.5 ? NAME_HIDES * left : 0;
    }));
    each.written = { x: midX, y: midY, px, angle, light };
  }
  nameWalk.letters = nameWalk.letters.filter(({ light }) => light > 0);
}

/** Sparks off the old year: some on every beat before the turn, all of it at the turn. */
function shatterYear(share) {
  const { x, foot, tall } = yearOnRoad();
  yearPlaces(x, tall, YEAR_ROAD.open, oldYear).forEach(({ digit, wide, left }) => {
    const [midX, midY] = [left + wide / 2, foot - tall / 2];
    for (const [atX, atY] of digitPoints(digit, left, foot - tall, wide, tall, Math.round(YEAR_SHARDS * share))) {
      // Fast and short, so that they are out of the way of the digits at once.
      const fast = random(13, 5);
      addSpark(atX, atY, (atX - midX) * fast + random(60, -60), (atY - midY) * fast + random(20, -90), random(1.3, 0.5) * mix(0.5, 1, share),
        PAINT + random(), 1.8, 110, random(1.5, 0.7), 1);
    }
    if (share === 1) lights.push({ x: midX, y: midY, hue: PAINT + 0.1, power: 1, age: 0 });
  });
}

/** The turn of the year on the road, beat by beat: its sparks. */
function turnYear(index) {
  // There is no road with reduced motion.
  if (edition !== 'newyear' || REDUCED.matches) return;
  const turned = index - YEAR_TURN;
  if (turned >= -YEAR_TENSE && turned < 0) shatterYear(0.04 + 0.12 * tensionAt(turned));
  // After a jump into the middle of the beat it is too late.
  else if (turned === 0 && time - BEATS[index] < 0.3) explodeYear();
  else if (turned > 0 && index < YEAR_PASS.beat - YEAR_PASS.takes) shineYear(turned);
}

/** The new year on a beat: sparks fly off it in all colors, and at first fireworks go up beside it. */
function shineYear(turned) {
  const { x, foot, tall } = yearOnRoad();
  yearPlaces(x, tall, YEAR_ROAD.open).forEach(({ digit, wide, left }, i) => {
    for (const [atX, atY] of digitPoints(digit, left, foot - tall, wide, tall, YEAR_SHOW.sparks)) {
      addSpark(atX, atY, random(170, -170) * size, random(40, -240) * size, random(1.2, 0.5), PAINT + i * YEAR_SHOW.bands + random(0.2), 1.6, 160, random(1.6, 0.8), 1);
    }
  });
  if (turned > YEAR_SHOW.fireworks) return;
  const side = turned % 2 ? 1 : -1;
  const away = random(2.4, 1.6);
  burst({ target: { x: clamp(x + side * away * tall, width * 0.06, width * 0.94), y: Math.max(height * 0.1, foot - random(1.7, 0.8) * tall) },
    kind: turned % 5, petals: 8, power: 0.6, hue: PAINT + turned * 0.17, angle: turned });
}

/** The points for the old year, once in a game and only for hits that were made in it: after a jump
 *  in the song it can be in color without them. */
function settleYear() {
  if (foeYear.beaten || foeYear.taken < YEAR_FIGHT.enough) return;
  foeYear.beaten = true;
  reward(SHIP_BEATEN);
}

/** The old year bursts into light and color. */
function explodeYear() {
  shatterYear(1);
  const { x, foot, tall } = yearOnRoad();
  // Around the digits, so that the new ones can be read at once.
  for (const [i, [across, up]] of [[-2.1, 0.9], [-1, 1.5], [1, 1.5], [2.1, 0.9], [-2.6, 1.7], [2.6, 1.7], [0, 1.9]].entries()) {
    burst({ target: { x: x + across * tall, y: foot - up * tall }, kind: i, petals: 8, power: 0.65, hue: PAINT + i * 0.13, angle: i });
  }
}

/** Sets the sound of the beat after this one, before and at the turn of the year, so that it is
 *  exactly on it. */
function soundYear(index) {
  if (edition !== 'newyear' || REDUCED.matches) return;
  const next = index + 1 - YEAR_TURN;
  const wait = Math.max(0, BEATS[index + 1] - time);
  const notes = notesAt(index + 1);
  if (next >= -YEAR_TENSE && next < 0) sound.tick(wait, notes, tensionAt(next));
  else if (next === 0) sound.strike(wait, notes);
}

// ---------------------------------------------------------------- the forest at the end

/** The time that decides what there is to see. After the song the forest stays. */
const sceneTime = () => (ended ? songLength() : time);
const amountOf = (table) => along(table, sceneTime());

/** A stroke of something in the background, dimmer around the little flower. */
function stroke(x0, y0, x1, y1, x2, y2, [r, g, b], light) {
  screen.curve(x0, y0, x1, y1, x2, y2, r, g, b, light * mix(0.15, 1, room(x1, y1)));
}

/** Trees, deer and birds. Everything follows from the time alone, so a jump in the song fits. */
function drawForest(music) {
  const now = sceneTime();
  if (now < FOREST.trees[0]) return;
  // Like the hills they are too far off for perspective, and slide past as the camera turns.
  const foot = mix(ground, camera.horizon + 14 * size, view);
  const deer = deerPlaces(now, foot);
  drawTrees(now, foot, music, deer);
  drawDeer(deer, music);
  if (edition !== 'newyear') drawBirds(now); // they stay away from the big fireworks
}

function drawTrees(now, foot, music, deer) {
  /** Light adds up here, so a tree is darker behind a deer; otherwise the two would melt. */
  const branch = (x0, y0, x1, y1, x2, y2, color, light) => {
    let behind = 1;
    for (const { x, u, base } of deer) {
      const away = Math.hypot((x1 - x - u * 0.05) / (u * 0.62), (y1 - base + u * 0.6) / (u * 0.75));
      behind = Math.min(behind, mix(0.16, 1, smooth((away - 0.8) / 0.45)));
    }
    stroke(x0, y0, x1, y1, x2, y2, color, light * behind);
  };
  // Looking down the road, what stands at its end is not behind trees.
  const clearing = Math.min(width * NOVA_SIZE[0], height * NOVA_SIZE[1]) * (edition === 'newyear' ? 2.2 : 1.1);
  const edge = 90 * size;
  const round = width + edge * 2;
  if (loop && !gaze.depth) {
    drawPassingTrees(foot, edge, music, branch);
    return;
  }
  const count = Math.round(clamp(width / 75, 7, 18));
  for (let i = 0; i < count; i++) {
    // They come up one after the other in no order: the golden ratio spreads any number of them.
    const start = mix(...FOREST.trees, (i * 0.618) % 1);
    const grown = smooth((now - start) / FOREST.grows);
    if (!grown) continue;
    const near = chance(i, 90); // 0 far, 1 near
    const x = ((((i + chance(i, 91) * 0.7) / count) * round - swung * width * SKY_TURN - gazeShift(round) - farDistance * mix(0.2, 0.55, near)) % round + round) % round - edge;
    const base = foot - mix(20, 2, near) * size * (1 - view);
    const tall = height * mix(0.16, 0.36, near) * mix(0.8, 1.15, chance(i, 92)) * grown;
    const open = gaze.depth ? smooth((Math.abs(x - novaX) / clearing - 1) / 0.4) : 1;
    drawTreeAt({ i, x, base, tall, near, grown, light: open }, music, branch);
  }
}

/**
 * The trees in a loop. After it each stands where another one of its row was, so it has to look like that by then:
 * how tall a tree is, and how far off its place in the row, goes by where it is on the screen.
 */
function drawPassingTrees(foot, edge, music, branch) {
  for (const [row, near] of [0.45, 0.95].entries()) {
    // As far as in the GIF, so in a longer loop each goes on to the one after the next.
    const apart = (LOOP.beats / 2) * cellWidth * mix(0.2, 0.55, near);
    for (let at = apart * (1 - ((loop.part * loop.beats) / LOOP.beats) % 1) - edge - apart * chance(row, 91); at < width + edge; at += apart) {
      const wave = Math.sin((at / width) * 17 + row * 2.1) + Math.sin((at / width) * 29 + row);
      const x = at + wave * apart * 0.12;
      const tall = height * mix(0.16, 0.36, near) * (1 + 0.1 * Math.sin((at / width) * 23 + row * 1.3) + 0.06 * wave);
      drawTreeAt({ i: row * 5, x, base: foot - mix(20, 2, near) * size * (1 - view), tall, near, grown: 1, light: 1 }, music, branch);
    }
  }
}

/** One tree. i is which one it is, near from 0 (far) to 1, grown how much of it is there; light dims it. */
function drawTreeAt({ i, x, base, tall, near, grown, light: dimmed }, music, branch) {
  const band = i % SPECTRUM.length;
  const wide = tall * 0.3 * mix(0.8, 1.15, skyLevels[band]);
  const sway = Math.sin((music.beat * Math.PI) / 2 + i) * tall * 0.012;
  const light = mix(0.22, 0.55, near) * mix(0.8, 1.2, skyLevels[band]) * dimmed;
  if (light < 0.01) return;
  const green = edition === 'newyear' ? WARM_TREE : [mix(0.6, 0.35, near), 0.9, mix(0.65, 0.45, near)];
  branch(x, base, x, base - tall * 0.08, x, base - tall * 0.16, [0.7, 0.5, 0.3], light);
  const tiers = near > 0.4 ? 5 : 4;
  for (let tier = 0; tier < tiers; tier++) {
    const low = base - tall * (0.12 + (0.8 * tier) / tiers);
    const high = base - tall * Math.min(1, 0.12 + (0.8 * (tier + 1.6)) / tiers);
    const out = wide * (1 - tier / (tiers + 0.6));
    const lean = sway * tier;
    for (const side of [-1, 1]) {
      for (const part of [0.35, 0.7, 1]) {
        branch(x + lean, high, x + lean + side * out * part * 0.4, mix(high, low, 0.6), x + lean + side * out * part, low, green, light * mix(0.5, 1, part));
      }
      if (edition === 'christmas' && near > 0.3) {
        const lit = (tier + i + (side > 0 ? 1 : 0) + Math.floor(music.beat)) % 2 ? 0.5 : 0.8 + 0.5 * music.pulse;
        branch(x + lean + side * out - 2, low + 2, x + lean + side * out, low + 2, x + lean + side * out + 2, low + 2, BAUBLES[(tier + i) % BAUBLES.length], lit * grown);
      }
    }
  }
  if (edition === 'christmas' && near > 0.3) {
    for (const [dx, dy] of [[1, 0], [0, 1]]) {
      const long = tall * 0.035 * (1 + 0.5 * music.pulse);
      branch(x + sway * tiers - dx * long, base - tall - dy * long, x + sway * tiers, base - tall, x + sway * tiers + dx * long, base - tall + dy * long, YELLOW, 0.9 * grown);
    }
  }
}

/**
 * Gives something beside the road a place in the world, for looking around. As far away as it is,
 * it is larger, so that nothing changes in the first moment.
 * @param {number} x where it is on the screen from the side @param {number} z how far beside the road
 * @returns {{ along: number, large: number }} its x in the world, and how many times larger it is
 */
function placeBeside(x, z) {
  const large = 1 + (z + STAND_BACK * view) * camera.near;
  return { along: width / 2 + (x - width / 2) * large, large };
}
/** What stands beside the road fades when it comes too close to the camera. */
const seenAt = (s) => clamp((2.1 - s) * 2);

/** Where each deer is that has come: its feet, and u, its height at the head. While looking around
 *  they have a place in the world too: at is a point of one on the screen, in its own measure. */
function deerPlaces(now, foot) {
  // On both sides of the little flower, with room around it and for the monster.
  const homes = width < NARROW ? [0.83] : [0.76, 0.14, 0.93];
  return homes.flatMap((home, i) => {
    const come = clamp((now - FOREST.deer - i * FOREST.apart) / FOREST.walksIn);
    if (!come) return [];
    const u = Math.min(height * 0.24, width * 0.26) * DEER[i];
    const from = home < 0.5 ? -u : width + u;
    const x = mix(from, home * width, 1 - (1 - come) ** 2);
    const above = (1 - DEER[i]) * 30 * size;
    if (!gaze.depth) return [{ i, u, x, base: foot - above, seen: 1, at: (x0, y0) => ({ x: x + x0 * u, y: foot - above - y0 * u }) }];
    const z = DEER_BESIDE * size;
    const { along: alongX, large } = placeBeside(x, z);
    const tall = u * large;
    const at = (x0, y0, z0) => project(alongX + x0 * tall, above * (1 - gaze.depth) + y0 * tall, z + z0 * tall);
    const feet = at(0, 0, 0);
    if (!feet.s) return [];
    return [{ i, u: tall * feet.s, x: feet.x, base: feet.y, seen: seenAt(feet.s), at }];
  });
}

/** Deer that walk along with the little flower, in step with it. */
function drawDeer(deer, music) {
  for (const { i, at, seen } of deer) {
    const light = mix(0.45, 0.8, DEER[i]) * seen;
    const coat = [1, 0.8, 0.58];
    const step = strides.others + i * 0.3;
    const bob = Math.abs(Math.sin(step * TAU)) * 0.02 * going;
    /** A stroke in the deer's own measure: 1 is its height at the head, x to the right, z away. */
    const line = (x0, y0, x1, y1, x2, y2, bright = 1, color = coat, z = 0) => {
      const [a, b, c] = [at(x0, y0 + bob, z), at(x1, y1 + bob, z), at(x2, y2 + bob, z)];
      if (a.s !== 0 && b.s !== 0 && c.s !== 0) stroke(a.x, a.y, b.x, b.y, c.x, c.y, color, light * bright);
    };
    // Legs: two pairs, each with a knee; a foot on the ground goes back as the body passes.
    for (const [hip, off] of [[-0.36, 0], [-0.3, 0.5], [0.2, 0.25], [0.26, 0.75]]) {
      const swing = Math.sin((step + off) * TAU) * 0.13 * going;
      const lift = Math.max(0, Math.cos((step + off) * TAU)) * 0.07 * going;
      line(hip, 0.42, hip + swing * 0.3 + 0.03, 0.22, hip + swing, lift - bob, 0.85, coat, off % 0.5 ? 0.07 : -0.07);
    }
    // The body, from the back down to the belly, and a short white tail.
    for (let row = 0; row <= 4; row++) {
      const p = row / 4;
      // Round, so that from behind it is not just a line; from the side both halves are one.
      const round = gaze.depth * 0.09 * Math.sin((p * 0.8 + 0.1) * Math.PI);
      for (const side of round ? [-0.5, 0.5] : [1]) {
        line(-0.42 + p * 0.03, 0.6 - p * 0.18, -0.08, 0.6 - p * 0.24, 0.3 - p * 0.04, 0.62 - p * 0.2, (row % 4 ? 0.55 : 0.9) * Math.abs(side), coat, round * side * 2);
      }
    }
    line(-0.42, 0.6, -0.48, 0.64, -0.5, 0.56, 1.2, [1, 1, 1]);
    // Neck and head nod with the beat.
    const nod = Math.sin((music.beat + i) * Math.PI) * 0.018;
    line(0.18, 0.62, 0.32, 0.72, 0.4, 0.9 + nod);
    line(0.3, 0.5, 0.42, 0.66, 0.47, 0.84 + nod);
    line(0.25, 0.56, 0.37, 0.7, 0.43, 0.87 + nod, 0.7);
    line(0.4, 0.92 + nod, 0.5, 0.93 + nod, 0.62, 0.84 + nod, 1.1);
    line(0.44, 0.84 + nod, 0.52, 0.83 + nod, 0.62, 0.82 + nod);
    line(0.4, 0.91 + nod, 0.33, 0.95 + nod, 0.29, 0.93 + nod);
    // Antlers, two beams with three points each. The smallest is a fawn and has none.
    for (const back of DEER[i] > 0.5 ? [0, 0.09] : []) {
      const [ax, ay] = [0.42 - back * 0.5, 0.93 + nod];
      line(ax, ay, ax - 0.14 - back, ay + 0.12, ax - 0.04 - back, ay + 0.34, 0.9, coat, back ? 0.06 : -0.06);
      line(ax - 0.07 - back * 0.6, ay + 0.12, ax + 0.02 - back * 0.6, ay + 0.15, ax + 0.06 - back * 0.6, ay + 0.24, 0.8, coat, back ? 0.06 : -0.06);
      line(ax - 0.09 - back, ay + 0.21, ax - 0.16 - back, ay + 0.24, ax - 0.17 - back, ay + 0.33, 0.8, coat, back ? 0.06 : -0.06);
    }
    // In the Christmas edition the first one is known for its nose.
    if (edition === 'christmas' && i === 0) {
      for (const dy of [-0.02, 0, 0.02]) line(0.61, 0.83 + nod + dy, 0.63, 0.83 + nod + dy, 0.66, 0.83 + nod + dy, 1.4 + music.pulse, [1, 0.15, 0.15]);
    }
  }
}

let monsterAsked = null; // the promise of it, while it loads and after

/** Loads the monster, once. @returns {Promise<void>} over when it is there, or has failed to load */
function askMonster() {
  // Without it, there is a supernova in place of the starship, and the others walk on alone.
  monsterAsked ??= loadMonster().then((loaded) => { monster = loaded; }, (error) => {
    console.warn(error);
    setTimeout(() => { monsterAsked = null; }, MONSTER.retry * 1000);
  });
  return monsterAsked;
}

/** The Flaky Test Monster walks in from the left and goes along with them, in step with the deer. */
function drawFlaky() {
  const now = sceneTime();
  if (now > MONSTER.loads && !loop) askMonster(); // it must not come in halfway through a GIF
  const come = clamp((now - FOREST.monster) / FOREST.walksIn);
  if (!come || !monster) return;
  const tall = Math.min(height * MONSTER.tall[0], width * MONSTER.tall[1]);
  const x = mix((-tall * MONSTER_WIDE) / 2, width * MONSTER.home[width < NARROW ? 1 : 0], 1 - (1 - come) ** 2);
  const { along, large } = placeBeside(x, MONSTER_BESIDE * size);
  const place = gaze.depth ? project(along, 0, MONSTER_BESIDE * size)
    // While the camera still turns back, it comes down from the horizon with the deer.
    : { x, y: mix(ground, camera.horizon + 14 * size, view), s: 1 };
  const seen = gaze.depth ? seenAt(place.s) : 1;
  if (!place.s || !seen) return;
  const scale = tall * (gaze.depth ? large * place.s : 1);
  const [wide, high] = [scale * MONSTER_WIDE, scale * MONSTER_HIGH];
  screen.picture(place.x - wide / 2, place.y - high * MONSTER_FEET, wide, high, (across, down) => {
    const pixels = monster.walk(strides.others, going, across, down, gaze.yaw);
    return seen < 1 ? pixels.map((part) => part * seen) : pixels;
  });
}

/** A flock that crosses the sky, its wings on the beat. */
function drawBirds(now) {
  const count = Math.round(clamp(width / 90, 6, 14));
  const come = now - FOREST.birds;
  if (come < 0) return;
  // Behind the wish and the words of the end screen they are only faint.
  const light = ended ? 0.25 : mix(0.8, 0.2, shownWish(time));
  // After the song the clock goes on, so they fly on.
  const flown = (come + (ended ? clock - ended : 0)) * 46 * size;
  const round = width * 1.5;
  for (let i = 0; i < count; i++) {
    const row = i % 7; // two loose arrows, one after the other
    const wing = Math.ceil(row / 2) * (row % 2 ? 1 : -1);
    let along = flown - Math.floor(i / 7) * width * 0.62 - Math.abs(wing) * 44 * size + chance(i, 95) * 14 * size;
    if (gaze.depth) along = ((along - gazeShift(round)) % round) + round;
    const x = (along % round) - 40 * size;
    if (x < -40 * size) continue;
    const y = height * (i < 7 ? 0.2 : 0.32) + wing * 21 * size + Math.sin(swingAt(0.9) + i) * 7 * size;
    const span = mix(15, 21, chance(i, 96)) * size;
    const flap = Math.sin(strides.others * TAU + i * 0.7);
    for (const side of [-1, 1]) stroke(x, y, x + side * span * 0.45, y - span * (0.35 + 0.4 * flap), x + side * span, y - span * 0.45 * flap, [1, 1, 1], light);
    stroke(x - 3 * size, y + 1, x, y + 1, x + 5 * size, y + 1, [1, 1, 1], light);
  }
}

/** The stars: each a round equalizer, bass on one end, treble on the other. */
function drawStars(dt, music) {
  SPECTRUM.forEach((curve, band) => {
    const heard = song.paused ? 0.3 + 0.2 * Math.sin(swingAt(1.1) + band * 0.8) : level(curve, time) ** 1.4 * (0.85 + 0.45 * music.pulse);
    const wanted = REDUCED.matches ? mix(0.4, heard, 0.4) : heard;
    skyLevels[band] = ease(skyLevels[band], wanted, wanted > skyLevels[band] ? SKY_RISE : SKY_SINK, dt);
  });
  // Too much beside the streaks, but when the camera goes round, they show that it does.
  const seen = Math.max(1 - warp, orbiting);
  // In the whirlwind the small ones are drawn out along the way they go.
  const smear = spin * FOCUS * 1.5;
  for (const speck of dust) {
    const [x, light] = [skyX(speck.x), seen * amountOf(BUILD.dust) * speck.shade * (0.7 + 0.3 * Math.sin(swingAt(1.3) + speck.phase))];
    if (smear < 8) screen.dot(x, speck.y, 1, 1, 1, light);
    else screen.curve(x, speck.y, x + smear / 2, speck.y, x + smear, speck.y, 1, 1, 1, light);
  }
  const bands = SPECTRUM.length;
  if (seen < 0.05) return;
  const nova = novaX;
  // They light up one after the other.
  const lit = amountOf(BUILD.stars) * stars.length;
  for (const [i, star] of stars.entries()) {
    if (lit <= i) break;
    const x = skyX(star.x);
    // Next to the supernova there is no other star.
    const across = edition === 'newyear' ? 0.5 : 1; // the year is wider than it is high
    const beside = smooth((Math.hypot((x - nova) * across, star.y - camera.horizon + height * NOVA_UP) / Math.min(width * NOVA_SIZE[0], height * NOVA_SIZE[1]) - 1.2) / 0.5);
    // They keep to the background: dim, gone at warp speed, dimmer around the little flower.
    const light = 0.5 * mix(0.2, 1, room(x, star.y)) * beside * seen * smooth(lit - i);
    const [r, g, b] = color(star.hue + hueDrift).map((value) => mix(1, value, 0.5));
    const inner = star.radius * 0.36;
    // Characters are coarse: around a small star there is only room for half the rays.
    const rays = star.radius < 44 ? bands : bands * 2;
    for (let ray = 0; ray < rays; ray++) {
      const loud = skyLevels[ray < bands ? ray : bands * 2 - 1 - ray];
      const a = star.turn + ((ray + 0.5) / rays) * TAU;
      const outer = inner + star.radius * 0.85 * loud;
      const [c, d] = [Math.cos(a), Math.sin(a)];
      const middle = (inner + outer) / 2;
      screen.curve(x + c * inner, star.y + d * inner, x + c * middle, star.y + d * middle, x + c * outer, star.y + d * outer,
        r, g, b, light * mix(0.35, 1, loud));
    }
    screen.dot(x, star.y, 1, 1, 1, light * (0.5 + music.pulse));
  }
}

/** Stars that come out of the vanishing point and stretch into streaks. */
function drawWarp(dt) {
  if (warp < 0.02) return;
  if (orbit) {
    drawWarpAround(dt);
    return;
  }
  const center = project(width / 2 + 1e6, 0, 0);
  const many = amountOf(BUILD.streaks) * warpStars.length;
  const [r, g, b] = toned(edition === 'newyear' ? WARM_STREAK : [0.72, 0.86, 1]);
  for (const [i, star] of warpStars.entries()) {
    if (many <= i) break;
    star.z -= dt * warp * mix(0.7, 3.2, rush);
    const tail = star.z + 0.03 + mix(0.12, 0.55, rush) * warp;
    const x = center.x + star.x / star.z;
    const y = center.y + star.y / star.z;
    if (star.z < 0.06 || x < 0 || x > width || y < 0 || y > height) {
      // Most of them in the sky; the few below the horizon pass beside the road.
      star.x = random(width * 0.6, -width * 0.6);
      star.y = random(height * 0.08, -height * 0.5);
      star.z = random(1.7, 0.7);
      star.shade = random(1, 0.4);
      continue;
    }
    const x0 = center.x + star.x / tail;
    const y0 = center.y + star.y / tail;
    screen.curve(x0, y0, (x0 + x) / 2, (y0 + y) / 2, x, y, r, g, b, star.shade * warp * clamp(many - i) * clamp((1.6 - star.z) * 1.4, 0.15, 0.9) * room(x0, y0));
  }
}

/** Grass on both sides of the way and all around, for looking around. It goes by with the ground. */
function drawMeadow(music) {
  const [r, g, b] = tintAt(width / 2, ground, hueDrift + 0.3);
  const field = loop ? loopWay() * Math.ceil((MEADOW_REACH * 2) / loopWay()) : MEADOW_REACH * 2;
  const thin = Math.min(1, camera.zoom); // from further away the blades are closer together
  for (const blade of meadow) {
    const x = ((((blade.x - distance) % field) + field) % field) - MEADOW_REACH;
    // Round, so that it ends in the same distance everywhere.
    const rim = clamp((1 - Math.hypot(x, blade.z) / MEADOW_REACH) * 4);
    if (!rim) continue;
    const root = project(width / 2 + x, 0, blade.z);
    const light = root.s ? blade.shade * rim * haze(root.s) * gaze.depth * thin : 0;
    if (light < 0.02 || root.x < 0 || root.x > width) continue;
    const bend = Math.sin(x * 0.009 - (music.beat * Math.PI) / 2 + blade.phase * 0.12) * 7 * root.s;
    const tall = blade.tall * size * root.s;
    screen.curve(root.x, root.y, root.x, root.y - tall * 0.6, root.x + bend, root.y - tall, r, g, b, light);
  }
}

/** The same stars while the camera goes round: they fly by on all sides, also behind. */
function drawWarpAround(dt) {
  const many = mix(amountOf(BUILD.streaks), 0.6, orbiting) * warpStars.length;
  const [r, g, b] = toned(edition === 'newyear' ? WARM_STREAK : [0.72, 0.86, 1]);
  const [cos, sin] = [Math.cos(camera.turned), Math.sin(camera.turned)];
  const [near, far] = [0.06, 1.7]; // as in drawWarp()
  for (const [i, star] of warpStars.entries()) {
    if (many <= i) break;
    star.z -= dt * warp * mix(0.7, 3.2, rush);
    if (star.z < -far) {
      star.x = random(width * 0.6, -width * 0.6);
      star.y = random(height * 0.08, -height * 0.5);
      star.z = random(far, far * 0.7);
      star.shade = random(1, 0.4);
    }
    const beside = star.x * camera.near; // in the measure of z
    /** A point of the streak on the screen, or null behind the camera. */
    const place = (z) => {
      const away = z * cos + beside * sin;
      return away < near ? null : { x: width / 2 + (beside * cos - z * sin) / away / camera.near, y: camera.horizon + star.y / away, away };
    };
    const head = place(star.z);
    const tail = place(star.z + 0.03 + mix(0.12, 0.55, rush) * warp);
    if (!head || !tail || Math.max(head.x, tail.x) < 0 || Math.min(head.x, tail.x) > width) continue;
    const [x, y] = [(head.x + tail.x) / 2, (head.y + tail.y) / 2];
    screen.curve(tail.x, tail.y, x, y, head.x, head.y, r, g, b, star.shade * warp * clamp(many - i) * clamp((1.6 - head.away) * 1.4, 0.15, 0.9) * room(x, y));
  }
}

function draw(dt, music) {
  screen.begin(dt);

  drawStars(dt, music);
  drawNova(music);
  drawWarp(dt);
  drawForest(music);
  drawCardYear();
  drawName(dt);
  if (!gaze.depth) drawOthers(music); // after the song none are left
  drawWay(music);
  drawShots();
  drawFight(music);

  // Grass, in waves that travel across the window once a bar.
  const shift = distance;
  // In a loop the same grass comes again every time.
  const field = loop ? loopWay() * Math.ceil((width + 40) / loopWay()) : blades.length * 5;
  const grass = amountOf(BUILD.grass);
  for (const blade of blades) {
    const x = (((blade.x - shift) % field) + field) % field;
    const wave = Math.sin(x * 0.009 - (music.beat * Math.PI) / 2 + blade.phase * 0.12);
    const root = project(x, 0, blade.across * camera.lane);
    const light = root.s ? blade.shade * haze(root.s) * (1 - view * 0.5) * (1 - warp) * (1 - gaze.depth) * grass * clearRoad() : 0; // the meadow takes over
    if (light < 0.02) continue;
    const distance = (root.x - pointer.x) / 200;
    const bend = (wave * mix(4, 10, music.low) + pointer.wind * 0.03 * Math.exp(-distance * distance)) * root.s;
    const tall = blade.tall * root.s;
    const [r, g, b] = tintAt(root.x, ground, hueDrift + 0.3);
    screen.curve(root.x, root.y, root.x, root.y - tall * 0.6, root.x + bend, root.y - tall * (1 + music.pulse * 0.12), r, g, b, light);
  }

  if (gaze.depth) drawMeadow(music);

  for (const blossom of blossoms) {
    const p = blossom.age / blossom.life;
    const [r, g, b] = tintAt(blossom.x, blossom.y, blossom.hue);
    screen.flower(blossom, blossom.x, blossom.y, blossom.radius * smooth(p * 5) * (1 + music.pulse * 0.2), blossom.angle, 0.9, r, g, b, 0.85 * (1 - p) ** 0.8);
  }

  // Looking around, either of them can be the one in front.
  const isMonsterInFront = gaze.depth
    && (MONSTER.home[width < NARROW ? 1 : 0] - 0.5) * width * camera.sin + MONSTER_BESIDE * size * camera.cos < 0;
  if (!isMonsterInFront) drawFlaky();
  drawHero(music);
  if (isMonsterInFront) drawFlaky();

  for (const rocket of rockets) {
    const p = rocket.age / rocket.flight;
    const c = color(rocket.hue);
    const k = smooth(p * 1.3);
    screen.flower(rocket, rocket.x, rocket.y, rocket.radius * mix(1, 0.4, smooth(p)), rocket.angle, 0.92, mix(1, c[0], k), mix(1, c[1], k), mix(1, c[2], k), mix(0.15, 1, room(rocket.x, rocket.y)));
  }

  for (let i = 0; i < MAX_SPARKS; i++) {
    const p = spark.age[i] / spark.life[i];
    if (p >= 1) continue;
    const c = color(spark.hue[i] + p * 0.05);
    const hot = Math.max(0, 1 - spark.age[i] * 5);
    let glow = spark.glow[i] * (1 - p) ** 0.9;
    if (spark.shy[i]) glow *= room(spark.x[i], spark.y[i]);
    if (glow < 0.01) continue;
    if (p > 0.55) glow *= 0.65 + 0.35 * Math.sin(clock * 22 + i * 2.4);
    screen.ember(spark.x[i], spark.y[i], mix(c[0], 1, hot), mix(c[1], 1, hot), mix(c[2], 1, hot), glow);
  }

  screen.end();
}

// ---------------------------------------------------------------- loop

let lastFrame = 0;
let movedTo = 0; // where the song was last seen to move, and when
let movedAt = 0;
/** After so long without moving the song stands (seconds). readyState does not tell: Safari can play on
 *  while it says that there is no more to play. */
const SONG_STANDS = 0.3;

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = (now - lastFrame) / 1000;
  lastFrame = now;
  if (loop) return; // the garden belongs to the GIF or the video, see walkOn()
  const dt = clamp(elapsed, 0.001, 0.05);
  clock += dt;
  if (!song.paused) {
    // currentTime moves in steps; run on our own clock and lean toward it. After a jump, or on a slow
    // connection, the song stands until it has loaded, and so does the garden.
    if (goesTo !== null) arrived(); // sooner than the next timeupdate
    const at = placeInSong();
    if (at !== movedTo) [movedTo, movedAt] = [at, clock];
    const runs = goesTo === null && !song.seeking && clock - movedAt < SONG_STANDS;
    if (runs) time += Math.min(elapsed, 0.25);
    const off = at - time;
    time = Math.abs(off) > 0.15 ? at : time + off * 0.06;
    const beat = Math.floor(beatAt(time));
    // After a seek or a hidden tab, go on from here instead of catching up. A beat sets the sounds of the
    // next one, so it has to wait until the song runs, and does not come twice when the clock is put right.
    if (runs && (beat > lastBeat || beat < lastBeat - 1)) {
      if (beat >= 0) onBeat(beat);
      lastBeat = beat;
    }
  }
  const music = listen();
  move(dt, music);
  draw(dt, music);
  if (card.wanted) takePicture();
  if (film) filmFrame(dt);
  else showOpening();
  if (screen.adapt(elapsed)) layout();
  document.body.classList.toggle('idle', !song.paused && clock - pointer.moved > CONTROLS_REST && !shell.isOpen());
}

/** The font of the page. */
const pageFont = getComputedStyle(document.body).fontFamily;
const openingCanvas = $('opening');
const openingContext = openingCanvas.getContext('2d');
let opening = false; // whether something may be on that canvas

/** The opening, over the start of the song, and the wish at the end of an edition. It follows the song, so a pause or a jump fits. */
function showOpening() {
  if (greets() === $('card').hidden) showCard();
  const now = document.body.classList.contains('playing') ? time : Infinity;
  const on = now < OPENING_ENDS || shownWish(now) > 0;
  const named = nameWalk.letters.length > 0;
  if (on || named || opening) {
    const density = Math.min(devicePixelRatio || 1, 2);
    // A new size empties the canvas too.
    openingCanvas.width = Math.round(innerWidth * density);
    openingCanvas.height = Math.round(innerHeight * density);
    openingContext.scale(density, density);
    const size = { width: innerWidth, height: innerHeight };
    const look = { font: pageFont };
    if (on) {
      drawOpening(openingContext, size, now, { title: TITLE, ...look });
      // The wish to the player is on the page, see showCard().
      if (shownWish(now) > 0 && !greets()) drawWish(openingContext, size, now, { wish: wish(), ...look });
    }
    if (named) writeName(openingContext);
  }
  opening = on || named;
  const seen = String(scoreAfter(now));
  for (const id of ['score', 'won']) if ($(id).style.opacity !== seen) $(id).style.opacity = seen;
}

function layout() {
  ({ width, height } = film ? film.picture.size : { width: innerWidth, height: innerHeight });
  screen.resize(width, height, film?.picture.size.density);
  plant();
  showPosition();
}

// ---------------------------------------------------------------- a picture with the name of the player

/** The wish of the New Year's Edition goes to the player: after the song the new year stands in the sky, and
 *  the picture of that can be shared. The name stays in the page. name: empty while the wish is not there;
 *  since: the clock when the wish came; wanted: gets the picture of the next frame, see takePicture(). */
const card = { name: '', since: 0, wanted: null };
/** A name as a part of the name of a file. */
const fileWord = (name) => name.replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'card';
const cardWords = (name = card.name) => `Happy New Year, ${name}!`;

/** Whether the wish to the player is on the page. film comes last: it is not there yet
 *  when the page loads. */
const greets = () => edition === 'newyear'
  && (ended > 0 || (time >= GREETING.from && document.body.classList.contains('playing'))) && !film;

/** How much of the wish is seen at this time in the song, 0 to 1: that to the player is on the page only from
 *  GREETING.from on. */
const shownWish = (at) => (!wish() || (edition === 'newyear' && !film && at < GREETING.from) ? 0 : wishAt(at));

/** Shows the wish to the player where it belongs, and hides the field for the name there. */
function showCard() {
  const offered = greets();
  if (offered && !card.name) card.since = clock;
  card.name = offered ? playerName() : '';
  if (offered) $('cardName').textContent = card.name;
  $('card').hidden = !offered;
  // The name is for the start screen. It goes with the wish already, so that that stays in its place when the song is over.
  $('player').hidden = offered || ended > 0;
  document.body.classList.toggle('greets', offered);
  letThrough();
}

/** The words in what is shared. */
const sharedWords = () => (card.name ? cardWords() : wish() || document.title);
/** The name of a file that is shared. */
const sharedFile = (type) => `${edition === 'newyear' ? `happy-new-year-${newYear.join('')}` : `migrate-elias2-1-${edition}`}${card.name && `-${fileWord(card.name)}`}.${type}`;

/** Makes an image of the garden with the words over it. It has to come right after the garden was drawn: its
 *  canvas is empty later on. */
function takePicture() {
  const { wanted: done } = card;
  card.wanted = null;
  const picture = document.createElement('canvas');
  // At least as sharp as twice the window, for the words.
  const density = Math.max(2, stage.width / width);
  picture.width = Math.round(width * density);
  picture.height = Math.round(height * density);
  const ctx = picture.getContext('2d', { alpha: false });
  ctx.drawImage(stage, 0, 0, picture.width, picture.height);
  ctx.scale(density, density);
  const words = card.name ? $('card') : document.querySelector('#intro h1');
  const box = words.getBoundingClientRect();
  drawWords(ctx, sharedWords(), {
    x: width / 2, y: box.top + box.height / 2 + $('intro').scrollTop, px: parseFloat(getComputedStyle(words).fontSize), wide: width * 0.92, font: pageFont,
  });
  picture.toBlob((blob) => done(blob && new File([blob], sharedFile('png'), { type: 'image/png' })), 'image/png');
}

// ---------------------------------------------------------------- the end screen as a GIF and as an endless video

let gifMaker = null; // gif.js, once it is needed
let reelMaker = null; // migration-v1-reel.js, the same
let loopStage = null; // { canvas, screen }: the loop is not drawn on the page, which stands still meanwhile
let leaveLoop = null; // gives the garden back to the page
const LOOP_LOST = 'The browser has stopped drawing, as it can when you switch to another app. Close this and try again.';

/** Keeps all that the frames of a loop change in the garden. @returns {() => void} puts it back, so that the page goes on where it stood */
function keepGarden() {
  const kept = {
    screen, width, height, blades, meadow, dust, stars, warpStars, flowers, friends, rockets, blossoms, lights, way, resized, size, ground, cellWidth, camera,
    walk, walked, step, going, pace, distance, cadence, running, run, dance, warp, rush, swung, view, orbit, orbiting, spin, sky, novaX, colorful,
  };
  // These are changed in place, so they are copied.
  const copies = [hero, gaze, pointer, strides].map((all) => [all, { ...all }]);
  const levels = [...skyLevels];
  const sparks = Object.entries(spark).map(([key, values]) => [key, values.slice()]);
  return () => {
    ({
      screen, width, height, blades, meadow, dust, stars, warpStars, flowers, friends, rockets, blossoms, lights, way, resized, size, ground, cellWidth, camera,
      walk, walked, step, going, pace, distance, cadence, running, run, dance, warp, rush, swung, view, orbit, orbiting, spin, sky, novaX, colorful,
    } = kept);
    for (const [all, copy] of copies) Object.assign(all, copy);
    Object.assign(skyLevels, levels);
    for (const [key, values] of sparks) spark[key].set(values);
  };
}

/** Lays the garden out for a loop, on a canvas of its own, with everything gone that does not repeat. For its options see walkOn(). */
function enterLoop({ size: asked, glow = false, reads = false, ...options }) {
  if (!loopStage) {
    const canvas = document.createElement('canvas');
    loopStage = { canvas, screen: createScreen(canvas) };
  }
  const restore = keepGarden();
  const window = `${innerWidth} ${innerHeight}`;
  // Before anything is changed, so that the garden also comes back when a step below fails.
  leaveLoop = () => {
    leaveLoop = loop = null;
    restore();
    if (window === `${innerWidth} ${innerHeight}`) return;
    // The page did not follow the new size meanwhile.
    layout();
    resized = true;
    letThrough();
  };
  screen = loopStage.screen;
  ({ width, height } = asked);
  const { density = 1 } = asked;
  const picture = document.createElement('canvas');
  Object.assign(picture, { width: width * density, height: height * density });
  screen.setGlow(glow);
  screen.resize(width, height, density);
  loop = { part: 0, density, ctx: picture.getContext('2d', { alpha: false, willReadFrequently: reads }), ...options };
  // The loop begins on a step.
  walk = Math.round(walk / 2) * 2 - ((loop.settle + 1) * loop.beats) / loop.frames;
  [pace, run, running, swung, warp, rush] = [1, 0, 0, 0, 0, 0];
  plant();
  resized = true;
  // The same grass again and again, over the whole field.
  const again = (all, from, reach) => {
    const way = loopWay();
    const own = all.slice(0, Math.round((all.length * way) / reach)).map((blade) => ({ ...blade, x: from + random(way) }));
    return Array.from({ length: Math.ceil(reach / way) }, (_, i) => own.map((blade) => ({ ...blade, x: blade.x + i * way }))).flat();
  };
  blades = again(blades, 0, width + 40);
  meadow = again(meadow, -MEADOW_REACH, MEADOW_REACH * 2);
  friends = []; // that were still on their way out
  rockets = [];
  blossoms = [];
  lights = [];
  spark.age.set(spark.life);
  // It walks by itself, in the middle, and the view stays as the visitor has turned it.
  Object.assign(hero, { steered: false, offset: 0, grown: game.food / FULL, stumble: 0, leap: null });
  Object.assign(gaze, { depth: gaze.on ? 1 : 0, toYaw: gaze.yaw, toZoom: gaze.zoom });
}

/** Draws a frame of the loop, with the words over it. */
function drawLoop(part, words) {
  loop.part = part;
  // Nobody steers, turns or blows meanwhile.
  keys.last = -Infinity;
  lookKeys.clear();
  blossoms = [];
  Object.assign(pointer, { x: width / 2, tx: width / 2, y: height / 3, ty: height / 3, wind: 0, pull: 0, moved: -Infinity });
  const music = listen();
  const dt = loop.seconds / loop.frames;
  move(dt, music);
  draw(dt, music);
  // Then the frames would be empty. Next time it gets a new canvas. Without WebGL there is no such context.
  if (loopStage.canvas.getContext('webgl2')?.isContextLost()) {
    loopStage = null;
    throw new Error(LOOP_LOST);
  }
  const { ctx, density } = loop;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(loopStage.canvas, 0, 0);
  ctx.scale(density, density);
  drawWords(ctx, words, {
    x: width / 2, y: height * (edition === 'newyear' ? GIF_WORDS.words : GIF_WORDS.alone), px: Math.max(width, height) * GIF_WORDS.px, wide: width * GIF_WORDS.most, font: pageFont,
  });
}

/**
 * Lets them walk once round the loop, so that it can go on forever.
 * @param {object} kind
 * @param {{ width: number, height: number, density?: number }} kind.size
 * @param {number} kind.beats how many steps they take, a multiple of 8, and kind.seconds: how long that is
 * @param {number} kind.frames of the loop, and kind.settle: before it, until everything swings evenly
 * @param {number} kind.pulses how much of the beat is seen, 0 to 1
 * @param {boolean} [kind.glow] soft characters @param {boolean} [kind.reads] whether the pixels are read
 * @param {() => boolean} goesOn whether it is still wanted
 * @param {(done: number) => void} show gets how far it is, 0 to 1
 * @param {(i: number, ctx: CanvasRenderingContext2D) => void | Promise<void>} take gets every frame; i: which one,
 *   from 0, and below that those before the loop
 * @returns {Promise<boolean>} false if it is no longer wanted
 */
async function walkOn(kind, goesOn, show, take) {
  const words = sharedWords();
  // It must not come in while they walk already.
  if (!monster) await askMonster();
  if (!goesOn()) return false;
  leaveLoop?.(); // the one before, if it has not noticed yet
  enterLoop(kind);
  const own = loop; // closed and opened again, there is another one
  const { frames, settle } = kind;
  for (let i = -settle; i < frames; i++) {
    drawLoop(((i + frames) % frames) / frames, words);
    await take(i, own.ctx);
    show((i + settle + 1) / (frames + settle));
    await new Promise((resolve) => { setTimeout(resolve); }); // for the page to show how far it is
    if (loop !== own) return false;
    if (!goesOn()) {
      leaveLoop();
      return false;
    }
  }
  leaveLoop();
  return true;
}

/** Makes a GIF of the end screen. For goesOn and show see walkOn(). @returns {Promise<File | null>} null if it is no longer wanted */
async function makeGif(goesOn, show) {
  const file = sharedFile('gif');
  gifMaker ??= await import('../js/gif.js');
  const colors = gifMaker.createColorCount();
  let gif = null;
  const seconds = LOOP.beats / STROLL;
  const size = GIF_SIZES[innerWidth > innerHeight ? 0 : 1];
  const kind = { size, beats: LOOP.beats, seconds, frames: Math.round((seconds * 100) / LOOP.delay), settle: Math.round((LOOP.settle * 100) / LOOP.delay), pulses: 0, reads: true };
  const whole = await walkOn(kind, goesOn, show, (i, ctx) => {
    if (i < 0 && i % LOOP.count) return;
    const pixels = ctx.getImageData(0, 0, size.width, size.height).data;
    if (i < 0) {
      colors.count(pixels);
    } else {
      gif ??= gifMaker.createGif({ ...size, palette: colors.palette(), delay: LOOP.delay });
      gif.add(pixels);
    }
  });
  return whole ? new File([gif.finish()], file, { type: 'image/gif' }) : null;
}

/** Makes an upright video of it in which they walk to the loop the song starts with. As makeGif(). */
async function makeReel(goesOn, show, format) {
  const file = sharedFile('mp4').replace(/\.mp4$/, `-endless-${format}$&`);
  reelMaker ??= await import('./migration-v1-reel.js');
  const reel = await reelMaker.createReel(format);
  try {
    const { FORMATS } = exporter; // it is there: the format was chosen in its dialog
    const { REEL_BEATS: beats, REEL_SECONDS: seconds, REEL_FRAMES: frames } = reelMaker;
    const kind = { size: FORMATS[format], beats, seconds, frames, settle: Math.round((LOOP.settle / seconds) * frames), pulses: REEL_PULSE, glow: $('optionGlow').checked };
    const whole = await walkOn(kind, goesOn, show, (i, ctx) => (i < 0 ? undefined : reel.add(ctx.canvas)));
    return whole ? new File([await reel.finish()], file, { type: 'video/mp4' }) : null;
  } finally {
    reel.close();
  }
}

// ---------------------------------------------------------------- sharing the end screen

/** The files that can be shared, and what an empty one of each is, to ask the browser about it. */
const TYPES = { gif: 'image/gif', video: 'video/mp4', image: 'image/png' };
const NAMES = { gif: 'GIF', video: 'video' };
const MAKERS = { gif: makeGif, video: makeReel };
/** What can be shared, by the values of the choice in the dialog. file: for one of TYPES, once it is made; order: { format } of the endless video, once it was asked for, and asked: whether the GIF was; asks: whether the choices for one are shown, and why: what is said if they cannot be;
 *  over: whether nothing is to be done for it any more;
 *  address: of that file for the preview, or the link itself; done: how much of it is made, 0 to 1; says: the line below the preview. */
let goods = {};
let shareRun = 0; // counts how often the dialog was opened: only the last one goes on
let makeGoods = null; // makes what is not there yet

const chosen = () => document.querySelector('#shareWhat input:checked').value;

/** What the browser hands to other apps; not all can take files, and none without https. */
const packed = (what) => (what === 'link' ? { title: document.title, url: goods.link.address } : { files: [goods[what].file] });
function canSend(what) {
  if (what === 'video' && goods.video.asks) return false;
  try {
    // What is not made yet is asked about with an empty one.
    const file = goods[what].file ?? new File([''], `it.${TYPES[what]?.split('/')[1]}`, { type: TYPES[what] });
    return navigator.canShare(what === 'link' ? packed(what) : { files: [file] });
  } catch {
    return false;
  }
}
/** Browsers copy images as PNG, but no GIF. */
const canCopy = (what) => Boolean(what === 'link' ? navigator.clipboard?.writeText : what === 'image' && navigator.clipboard?.write && window.ClipboardItem);

/** Shows what is chosen, and how it can be shared. */
function showGoods() {
  const what = chosen();
  const { file, address, done = 0, words } = goods[what];
  const asks = what === 'video' && goods.video.asks;
  const says = asks ? goods.video.why : goods[what].says;
  const cells = 28;
  $('shareProgress').hidden = what === 'link' || asks || Boolean(address) || done === null;
  $('shareProgress').textContent = `[${'#'.repeat(Math.round(done * cells)).padEnd(cells, '.')}] ${Math.floor(done * 100)}%`;
  const moves = what === 'video';
  $('sharePicture').hidden = !file || moves;
  if (file && !moves && $('sharePicture').src !== address) $('sharePicture').src = address;
  $('shareVideo').hidden = !file || !moves;
  if (!file || !moves) $('shareVideo').pause();
  else if ($('shareVideo').src !== address) $('shareVideo').src = address;
  $('sharePicture').alt = words ?? '';
  $('shareAddress').hidden = what !== 'link';
  $('shareAddress').textContent = goods.link.address;
  $('sharePreview').hidden = asks;
  $('shareOptions').hidden = !asks;
  $('shareOther').hidden = what !== 'video' || asks;
  if ($('shareHow').contains($('videoStart'))) $('videoStart').hidden = !asks;
  // Only a new line is read out.
  if ($('shareStatus').textContent !== says) $('shareStatus').textContent = says;
  $('shareStatus').hidden = asks && !says;
  $('shareSend').hidden = !canSend(what);
  $('shareCopy').hidden = !canCopy(what);
  $('shareLoad').hidden = what === 'link' || asks;
  for (const how of ['shareSend', 'shareCopy', 'shareLoad']) $(how).disabled = !address;
}

/** Opens the dialog and makes what can be shared: the image at once, the GIF once it is chosen, and an
 *  endless video once its format is, before the GIF. Both go on while something else is chosen. Closing the dialog stops it. */
async function openShare() {
  const run = ++shareRun;
  const goesOn = () => $('shareDialog').open && run === shareRun;
  for (const { file, address } of Object.values(goods)) if (file) URL.revokeObjectURL(address);
  const link = new URL(location.href);
  link.search = edition;
  link.hash = '';
  const own = {
    gif: { says: 'Making the GIF…' },
    image: { says: 'Making the image…' },
    video: { asks: true, why: '' },
    link: { address: link.href, says: 'It opens this edition, without your name.' },
  };
  goods = own;
  makeGoods = null; // first the image
  document.querySelector('#shareWhat [value="image"]').checked = true;
  showGoods();
  $('shareDialog').showModal();
  const words = sharedWords();
  /** Offers what is made; done is null without it. */
  const offer = (what, file, says, alt) => {
    Object.assign(own[what], file ? { file, address: URL.createObjectURL(file), says, words: alt } : { done: null, says });
    if (run === shareRun) showGoods();
  };
  const megabytes = (file) => `${(file.size / 1e6).toFixed(1)} MB`;
  // The page stands still for the GIF, so the image comes first.
  const image = await new Promise((resolve) => { card.wanted = resolve; });
  if (!goesOn()) return;
  offer('image', image, image ? `${megabytes(image)}.` : 'The image could not be made. Close this and try again.', words);
  const alt = `${words} The daisy walks through the forest with the deer and the Flaky Test Monster.`;
  /** What is to be made now. */
  const next = () => (!goesOn() ? null : own.video.order && !own.video.over ? 'video' : own.gif.asked && !own.gif.over ? 'gif' : null);
  let making = false;
  makeGoods = async () => {
    if (chosen() === 'gif') own.gif.asked = true;
    if (making) return; // it looks for what is next by itself
    making = true;
    for (let what = next(); what; what = next()) {
      const { order } = own[what];
      const current = () => own[what].order === order; // another one may be asked for meanwhile, up to the end
      try {
        const file = await MAKERS[what](() => next() === what && current(), (done) => {
          own[what].done = done;
          if (goesOn() && chosen() === what) showGoods();
        }, order?.format);
        if (file && goesOn() && current()) {
          own[what].over = true;
          offer(what, file, `${megabytes(file)}.${what === 'video' ? ' Its end runs into its start.' : ''}`, alt);
        } else {
          own[what].done = 0; // something else came first
        }
      } catch (error) {
        console.warn(error);
        if (run !== shareRun) return;
        leaveLoop?.();
        if (!current()) continue; // it was for the one before
        own[what].over = true;
        offer(what, null, error.message === LOOP_LOST ? LOOP_LOST
          : reelMaker && error instanceof reelMaker.NoEncoder ? 'This browser cannot make an endless video. Choose the whole video, or try Chrome, Edge or Safari.'
            : `The ${NAMES[what]} could not be made. Check the connection, close this and try again.`);
      }
    }
    making = false;
  };
  makeGoods();
}

/** Has the endless video made in a format, and shows in the dialog for sharing how far it is. */
function orderVideo(format) {
  const { address } = goods.video;
  if (address) URL.revokeObjectURL(address);
  Object.assign(goods.video, { order: { format }, asks: false, file: null, address: null, over: false, done: 0, says: 'Making the video…' });
  showGoods();
  $('shareOther').focus(); // the button that was pressed is gone
  makeGoods?.();
}

/** Says below the preview how it went. */
function sayShared(what, says) {
  goods[what].says = says;
  showGoods();
}

$('share').addEventListener('click', openShare);
$('shareWhat').addEventListener('change', () => {
  if (chosen() === 'video') {
    goods.video.asks = !goods.video.order;
    if (goods.video.asks) askVideo();
  }
  showGoods();
  // Only now, so that it stays paused when somebody has paused it. The browser may not want to; there are controls.
  if (!$('shareVideo').hidden) $('shareVideo').play().catch(() => {});
  makeGoods?.();
});
$('shareDialog').addEventListener('close', () => {
  leaveLoop?.();
  $('shareVideo').pause();
});
$('shareSend').addEventListener('click', async () => {
  const what = chosen();
  try {
    await navigator.share(packed(what));
  } catch (error) {
    // Closing the menu again is no failure.
    if (error.name !== 'AbortError') sayShared(what, `That did not work. ${what === 'link' ? 'Copy' : 'Download'} it instead.`);
  }
});
$('shareCopy').addEventListener('click', async () => {
  const what = chosen();
  const { file, address } = goods[what];
  try {
    if (file) await navigator.clipboard.write([new ClipboardItem({ [file.type]: file })]);
    else await navigator.clipboard.writeText(address);
    sayShared(what, 'Copied.');
  } catch {
    sayShared(what, `That did not work. ${file ? 'Download it instead.' : 'Select the link above and copy it.'}`);
  }
});
$('shareOther').addEventListener('click', async () => {
  goods.video.asks = true;
  showGoods();
  if (await askVideo()) $('videoForm').querySelector('[name="format"]:checked').focus();
});
$('shareLoad').addEventListener('click', () => {
  const what = chosen();
  const { file, address } = goods[what];
  const link = document.createElement('a');
  link.href = address;
  link.download = file.name;
  link.click();
  sayShared(what, `${file.name} is in your downloads.`);
});

// ---------------------------------------------------------------- player

const clockText = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const songLength = () => (Number.isFinite(song.duration) ? song.duration : 243.24);
const ruler = document.createElement('canvas').getContext('2d');

/** Where a finger or the mouse holds the seek bar right now (seconds), or null. */
let slidTo = null;
/** Draws the seek bar in characters, as the progress of a migration: [####*.....], with a flower where the fireworks peak. */
function showPosition() {
  const place = slidTo ?? placeInSong();
  // Before the song there is nothing to show yet.
  document.body.classList.toggle('fresh', place === 0);
  const bar = $('bar');
  ruler.font = getComputedStyle(bar).font;
  const cells = Math.max(4, Math.floor(bar.clientWidth / ruler.measureText('=').width));
  const at = Math.round((place / songLength()) * (cells - 1));
  const peaks = (edition === 'newyear' ? [...PEAKS, BEATS[LAST_PEAK]] : PEAKS).map((peak) => Math.round((peak / songLength()) * (cells - 1)));
  bar.textContent = Array.from({ length: cells }, (_, i) => {
    if (i === 0) return '[';
    if (i === cells - 1) return ']';
    if (peaks.includes(i)) return '*';
    return i <= at ? '#' : '.';
  }).join('');
  const percent = Math.floor((place / songLength()) * 100);
  $('percent').firstElementChild.textContent = percent < 100 ? 'migrating ' : 'migrated  ';
  $('percent').lastElementChild.textContent = `${percent}%`;
  $('elapsed').textContent = clockText(place);
  $('total').textContent = clockText(songLength());
  $('seek').value = place;
  $('seek').setAttribute('aria-valuetext', `${percent}% migrated, ${clockText(place)} of ${clockText(songLength())}`);
}

async function play() {
  sound.unlock();
  try {
    await song.play();
  } catch (error) {
    // An AbortError is only a pause that came before the song had started.
    if (error.name !== 'AbortError') say('The song could not be played. Check the connection and try again.');
  }
}

let muted = false;
let volume = 1;
/** How many characters the bar of the volume has in the options. */
const VOLUME_CELLS = 10;
let over = false; // the song has ended, so the next start is a new game

const toggle = () => (song.paused ? play() : song.pause());

/** Where the song has to be, from a jump on until it is heard to play there; else null. Safari can lose a
 *  jump made while the song is loading or paused: it reports the new place, and then plays from the old one. */
let goesTo = null;
let goesAgain = 0; // how often it was sent there again
/** Some web servers cannot jump at all, so it is not tried forever. */
const MOST_AGAIN = 4;
/** This close behind the place, the song is there (seconds). */
const IS_THERE = 1.5;
/** Whether the song has moved since it was started, and where it stood then. A jump between play() and the
 *  first move can make Safari stop at 0:00, so until then a jump is only noted. */
let moves = false;
let stoodAt = 0;
const placeInSong = () => goesTo ?? song.currentTime;
song.addEventListener('play', () => { [moves, stoodAt] = [false, song.currentTime]; });
song.addEventListener('loadedmetadata', () => { if (goesTo !== null && song.paused) song.currentTime = goesTo; });
song.addEventListener('timeupdate', () => {
  // Only a time that moves is a true one.
  if (song.paused || song.seeking || song.currentTime === stoodAt || song.currentTime === goesTo) return;
  moves = true;
  if (goesTo === null || arrived()) return;
  if (goesAgain >= MOST_AGAIN) {
    goesTo = null;
  } else {
    goesAgain++;
    song.currentTime = goesTo;
  }
});
/** Whether the song plays where it was sent to; then it leads again. */
function arrived() {
  const past = song.currentTime - goesTo;
  if (song.paused || song.seeking || past <= 0 || past > IS_THERE) return false;
  goesTo = null;
  return true;
}

function seekTo(seconds) {
  if (film?.rolling) return; // a video has no jumps
  ended = 0;
  showChoices();
  const to = clamp(seconds, 0, songLength() - 0.1);
  goesTo = to;
  goesAgain = 0;
  // Before the song is known, and right after its start, this is only noted; see the events above.
  if (song.readyState >= HTMLMediaElement.HAVE_METADATA && (song.paused || moves)) song.currentTime = to;
  time = to;
  seeked = true;
  resetShip(); // at once, before the next beat makes it throw something
  resetYear();
  // As if the little flower had filled those on the way there by itself.
  game.filled = Math.max(game.filled, along(ALONE_COLORS, to) * WORLD.full);
  rockets = [];
  // The sounds set for the next beat are off, and this beat sets them again from the new place.
  sound.cancel();
  lastBeat = -1;
  // Back at the beginning it is a new game, also when the song just plays on.
  if (seconds <= 0) newGame();
  showPosition();
}

try { game.best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* storage is switched off */ }
showScore();

/** Reads a volume such as 50 or 50%, as a part of 1; null if it is none. */
function percentOf(text) {
  const [, number] = /^\s*(\d{1,3})\s*%?\s*$/.exec(text) ?? [];
  return number === undefined || Number(number) > 100 ? null : Number(number) / 100;
}

/**
 * What `migrate` on the command line does. A switch whose flag is missing goes off, so that the line
 * says it all; without the flag of an edition it is the default one. Without --from a song that plays just goes on.
 * @returns {string | undefined} what is wrong with the flags, if nothing was done
 */
function playWith(flags) {
  const from = flags.from === undefined ? null : seconds(flags.from);
  if (from !== null && !(from < songLength())) return `migrate: --from ${flags.from}: a time in the song is needed, such as 2:31. It ends at ${clockText(songLength())}.`;
  if (flags.full && !document.fullscreenEnabled) return 'migrate: --full: this browser has no full screen for pages.';
  const loud = flags.volume === undefined ? 1 : percentOf(flags.volume);
  if (loud === null) return `migrate: --volume ${flags.volume}: a number from 0 to 100 is needed, such as 50.`;
  const player = cleanName(flags.for ?? '');
  if (lettersOf(player).length > NAME_MOST) return `migrate: --for: a name can have ${NAME_MOST} characters.`;
  setEdition(Object.keys(EDITIONS).find((name) => flags[name]) ?? DEFAULT_EDITION);
  setPlayer(player);
  showCard(); // the wish may be there already, with the name before
  setGlow(Boolean(flags.glow));
  setMuted(Boolean(flags.mute));
  setVolume(loud);
  if (from !== null) seekTo(from);
  if (flags.video) {
    openVideo(from);
  } else if (song.paused) {
    play();
  }
  if (Boolean(flags.full) !== Boolean(document.fullscreenElement)) $('full').click();
  return undefined;
}
/** Whether this is the installed app, which has no other way back to its menu than the prompt. */
const INSTALLED = matchMedia('(display-mode: standalone), (display-mode: minimal-ui)').matches || navigator.standalone === true;
const shell = createShell({
  form: $('shell'),
  without: document.fullscreenEnabled ? [] : ['full'],
  play: playWith,
  pause: () => song.pause(),
  options: () => $('optionsDialog').showModal(),
  info: () => $('infoDialog').showModal(),
  leave: () => { location.href = $('home').href; },
});

$('start').addEventListener('click', () => {
  // With the flags that are in the line, but a typo there does not keep the song from playing.
  if (shell.plays()) shell.run();
  else play();
  $('start').blur();
});

/** The name in the title of the start screen; without one it is the default. */
const cleanName = (text) => text.trim().replace(/\s+/g, ' ') || DEFAULT_PLAYER;
const playerName = () => cleanName($('playerName').value);
/** Puts the blinking cursor behind the name. While the name is edited, the browser shows its own where that is. */
function showCursor() {
  const field = $('playerName');
  const cursor = field.nextElementSibling;
  const { value, selectionStart: from, selectionEnd: to } = field;
  cursor.hidden = document.activeElement === field && !(value && from === 0 && to === value.length);
  // Not every letter is as wide as the others, such as Chinese ones.
  ruler.font = `100px ${pageFont}`;
  cursor.style.setProperty('--at', `${ruler.measureText(value || field.placeholder).width / 100}em`);
}
/** After every change of the name: puts it into the prompt, where it has no spaces, as in other terminals, and
 *  into the command line, and keeps it. */
function showPlayer() {
  const name = playerName();
  showCursor();
  $('user').textContent = name.replaceAll(' ', '-');
  $('home').setAttribute('aria-label', `${$('home').textContent}, back to the ${INSTALLED ? 'start' : 'music'} page`);
  shell.set('for', name !== DEFAULT_PLAYER, name === DEFAULT_PLAYER ? undefined : name);
  try { localStorage.setItem(PLAYER_KEY, name); } catch { /* not kept */ }
}
function setPlayer(name) {
  $('playerName').value = name;
  showPlayer();
}
let keptPlayer = null;
try { keptPlayer = localStorage.getItem(PLAYER_KEY); } catch { /* storage is switched off */ }
setPlayer(lettersOf(keptPlayer || DEFAULT_PLAYER).slice(0, NAME_MOST).join(''));
/** Takes back what was typed beyond the longest name. The field's own maxlength would count an accent or the parts of an emoji too. */
function limitName() {
  const field = $('playerName');
  const { value, selectionStart: at } = field;
  const over = lettersOf(value).length - NAME_MOST;
  if (over <= 0) return;
  const before = lettersOf(value.slice(0, at)).slice(0, -over).join('');
  field.value = lettersOf(before + value.slice(at)).slice(0, NAME_MOST).join('');
  field.setSelectionRange(before.length, before.length);
}
// While a letter is put together from several keys, the field must not be changed.
$('playerName').addEventListener('compositionend', () => { limitName(); showPlayer(); });
$('playerName').addEventListener('input', (event) => {
  if (!event.isComposing) limitName();
  showPlayer();
  sendName($('playerName').value.trim());
});
/** Whether the name has lost the keys only because the window did: then it is still the active element. */
let nameWaits = false;
// Selected as a whole, so that typing replaces the name, but not when somebody comes back to the window in the middle of it.
$('playerName').addEventListener('focus', () => {
  if (!nameWaits) $('playerName').select();
  nameWaits = false;
  showCursor();
});
// A click puts the cursor into the name, but nobody wants to add to the default: it stays selected.
$('playerName').addEventListener('mousedown', (event) => {
  if (document.activeElement === event.target && event.target.value === DEFAULT_PLAYER) event.preventDefault();
});
$('playerName').addEventListener('click', () => { if ($('playerName').value === DEFAULT_PLAYER) $('playerName').select(); });
// Not every browser tells the first of these for a field.
for (const type of ['selectionchange', 'keyup', 'pointerup']) document.addEventListener(type, showCursor);
$('playerName').addEventListener('blur', () => {
  nameWaits = document.activeElement === $('playerName');
  if (!nameWaits) setPlayer(playerName());
});
$('player').addEventListener('submit', (event) => {
  event.preventDefault();
  $('start').click();
});

/** The words above the buttons: none on the start screen, after the song its wish. What the edition is about
 *  stands below the choice of it. In the New Year's Edition that has a line of its own, with the name of the player. */
function showWords() {
  if (ended) $('message').textContent = edition === 'newyear' ? '' : wish();
  else $('message').textContent = '';
  $('editionAbout').textContent = EDITIONS[edition];
}
/** Shows a message on the start screen, and has screen readers read it out. */
function say(text) {
  $('message').textContent = $('news').textContent = text;
  letThrough();
}
$('toggle').addEventListener('click', toggle);
$('info').addEventListener('click', () => $('infoDialog').showModal());
$('options').addEventListener('click', () => $('optionsDialog').showModal());
$('optionGlow').addEventListener('change', (event) => setGlow(event.target.checked));
$('optionMute').addEventListener('change', (event) => setMuted(event.target.checked));
$('optionVolume').addEventListener('input', (event) => setVolume(event.target.valueAsNumber / 100));
// The bar takes the pointer itself, as the seek bar does: an iPhone moves a slider only by its thumb, which nobody sees here.
// It has every volume that --volume can set; the arrow keys go from one character of the bar to the next.
$('optionVolume').addEventListener('keydown', (event) => {
  const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[event.key];
  if (!step || event.ctrlKey || event.metaKey || event.altKey) return;
  event.preventDefault();
  setVolume(clamp(Math.round(volume * 100 + step * (100 / VOLUME_CELLS)) / 100));
});
function slideVolume(event) {
  const box = $('volumeBar').getBoundingClientRect();
  const bracket = box.width / (VOLUME_CELLS + 2);
  setVolume(Math.round(clamp((event.clientX - box.left - bracket) / (box.width - 2 * bracket)) * VOLUME_CELLS) / VOLUME_CELLS);
}
$('volume').addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  $('volume').setPointerCapture(event.pointerId);
  slideVolume(event);
});
$('volume').addEventListener('pointermove', (event) => { if ($('volume').hasPointerCapture(event.pointerId)) slideVolume(event); });
$('optionFull').addEventListener('change', () => $('full').click());

$('return').addEventListener('click', (event) => {
  seekTo(0);
  showEdition();
  $('intro').scrollTop = 0;
  // The button is gone now, so the keyboard goes on at the next one. detail is 0 for the keyboard.
  if (!event.detail) $('start').focus();
});

/** The choice of the edition, in the options. It is kept in the address, so it can be shared. */
const choices = [...document.querySelectorAll('#editions input')];
function showEdition() {
  for (const choice of choices) choice.checked = choice.value === edition;
  showWords();
  showCard();
  for (const name of Object.keys(EDITIONS)) shell.set(name, name === edition && name !== DEFAULT_EDITION);
  letThrough();
  showPosition(); // the bar marks the fireworks of the edition
}
function setEdition(name) {
  if (name === edition) return;
  edition = name;
  const address = new URL(location.href);
  for (const each of Object.keys(EDITIONS)) address.searchParams.delete(each);
  address.searchParams.set(edition, '');
  // Not possible everywhere, such as in a sandboxed frame; the choice works all the same.
  try { history.replaceState(null, '', address.href.replace(new RegExp(`([?&]${edition})=(?=[&#]|$)`), '$1')); } catch { /* not kept */ }
  showEdition();
}
for (const choice of choices) {
  choice.addEventListener('change', () => {
    setEdition(choice.value);
  });
  // Tab stops at every edition, space chooses it, Enter starts it, and the arrow keys go through them.
  choice.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || !song.paused) return;
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (step) {
      const next = choices.at((choices.indexOf(choice) + step) % choices.length);
      next.focus();
      next.click();
      event.preventDefault();
    } else if (event.key === 'Enter') {
      event.preventDefault(); // or it would press the button that gets the focus back
      choice.click();
      $('optionsDialog').close();
      $('start').click();
    }
  });
}
showEdition();

/** Hard characters or soft ones with a glow, by the options or the flag on the command line. The browser remembers it. */
let glow = false;
try { glow = localStorage.getItem(GLOW_KEY) === 'on'; } catch { /* storage is switched off */ }
function showGlow() {
  screen.setGlow(glow);
  $('optionGlow').checked = glow;
  shell.set('glow', glow);
}
function setGlow(on) {
  if (on === glow) return; // so what a link switched on is not remembered, see followLink()
  glow = on;
  try { localStorage.setItem(GLOW_KEY, glow ? 'on' : 'off'); } catch { /* not kept */ }
  showGlow();
}
showGlow();

// The slider itself is for the keyboard and screen readers. On an iPhone a tap beside its thumb does nothing,
// and here nobody sees where that is; so the bar takes the pointer, and the song jumps when it is let go.
$('seek').addEventListener('input', (event) => seekTo(Number(event.target.value)));
const seekBar = $('seek').parentElement;
function slide(event) {
  const box = seekBar.getBoundingClientRect();
  slidTo = clamp((event.clientX - box.left) / box.width) * songLength();
  pointer.moved = clock; // so that the controls stay
  showPosition();
}
seekBar.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !event.isPrimary) return;
  event.preventDefault(); // the keys stay with the garden
  seekBar.setPointerCapture(event.pointerId);
  slide(event);
});
seekBar.addEventListener('pointermove', (event) => { if (slidTo !== null && event.isPrimary) slide(event); });
for (const type of ['pointerup', 'pointercancel']) {
  seekBar.addEventListener(type, (event) => {
    if (slidTo === null || !event.isPrimary) return;
    const to = slidTo;
    slidTo = null;
    if (type === 'pointerup') seekTo(to);
    else showPosition();
  });
}
/** Makes the song and the sounds as loud as they are to be. */
function showVolume() {
  sound.setVolume(volume);
  song.volume = sound.hasSong ? 1 : volume;
  // An iPhone keeps its elements at full volume. There the song has to go through Web Audio, which is
  // silent before the first click or key; so this is done again when the song starts.
  if (song.volume !== 1 || volume === 1 || sound.hasSong || !navigator.userActivation?.hasBeenActive) return;
  sound.unlock();
  sound.carry(song);
  song.muted = muted && !sound.hasSong;
}
/** @param {number} loud 0 to 1 */
function setVolume(loud) {
  volume = loud;
  showVolume();
  $('optionVolume').value = volume * 100;
  const filled = Math.round(volume * VOLUME_CELLS);
  $('volumeBar').textContent = `[${'#'.repeat(filled)}${'.'.repeat(VOLUME_CELLS - filled)}]`;
  $('volumeNow').textContent = `${Math.round(volume * 100)}%`;
  shell.set('volume', volume !== 1, volume === 1 ? undefined : String(Math.round(volume * 100)));
}
function setMuted(on) {
  muted = on;
  // Once the song goes through Web Audio, muting it there keeps it in the video.
  song.muted = muted && !sound.hasSong;
  sound.mute(muted);
  $('optionMute').checked = muted;
  shell.set('mute', muted);
}
if (document.fullscreenEnabled) {
  $('full').addEventListener('click', () => {
    const change = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen();
    change.catch(() => {});
  });
  const showFull = () => {
    const full = Boolean(document.fullscreenElement);
    $('full').setAttribute('aria-pressed', full);
    $('optionFull').checked = full;
    shell.set('full', full);
  };
  document.addEventListener('fullscreenchange', showFull);
  document.addEventListener('fullscreenerror', showFull); // the box goes back to what is so
} else {
  $('full').hidden = true;
  $('optionFull').parentElement.hidden = true;
  $('full').style.display = 'none';
}

song.addEventListener('play', () => {
  $('shareDialog').close(); // such as with a media key
  leaveLoop?.(); // its close event comes only after this, and would put the old flowers into the new game
  invited = false;
  if (over || placeInSong() < 0.5) newGame();
  over = false;
  for (const each of nameWalk.letters) each.leaves = true; // the opening has the picture to itself
  // From the end screen without a fade, or what is on the start screen would show up in it.
  document.body.classList.toggle('again', ended > 0);
  ended = 0;
  showChoices();
  sound.unlock();
  showVolume();
  document.body.classList.add('playing');
  if (!shell.isOpen()) shell.close(); // from here on the keys are for the daisy
  // From here on the keys are for the daisy.
  if ($('intro').contains(document.activeElement)) document.activeElement.blur();
  $('toggle').textContent = 'pause';
  // The beat goes on where it was, only its sounds are gone.
  if (lastBeat >= 0) soundYear(lastBeat);
  soundShip();
  film?.recorder?.resume();
});
song.addEventListener('pause', () => {
  sound.cancel(); // playing on sets them again
  $('toggle').textContent = 'play';
  film?.recorder?.pause();
});
/** After the song there is only a line of small links: again, share (see openShare()), and back to the start screen,
 *  which has the options and what it is about. */
let menuTimer = 0;
function showChoices() {
  clearTimeout(menuTimer);
  document.body.classList.toggle('ended', ended > 0);
  document.body.classList.toggle('resting', ended > 0);
  if (ended) menuTimer = setTimeout(() => document.body.classList.remove('resting'), (greets() ? GREETING.links : MENU_WAIT) * 1000);
  $('start').textContent = ended ? 'play again' : 'play';
  $('start').classList.toggle('first', !ended);
  $('return').hidden = $('share').hidden = !ended;
  $('options').hidden = $('info').hidden = ended > 0;
  showCard();
}
/** The garden takes the pointer through the words of the start screen, to look around, unless they
 *  have to scroll, as in a small window. There a drag to the side still turns it, see below. */
function letThrough() {
  const intro = $('intro');
  intro.classList.toggle('scrolls', intro.scrollHeight > intro.clientHeight);
  intro.classList.toggle('turns', ended > 0);
}
song.addEventListener('ended', () => {
  if (ship.falls) explodeShip(false); // in a hidden tab nothing else has done it
  if (edition === 'newyear') settleYear();
  time = 0;
  goesTo = null;
  lastBeat = -1;
  over = true;
  ended = clock;
  // Only for screen readers: the score is not on the page.
  $('news').textContent = `The song is over. Your score: ${game.score}${game.score && game.score >= game.best ? ', the best so far!' : `, best: ${game.best}.`}${wish() && ` ${wish()}`}`;
  showWords();
  document.body.classList.remove('playing', 'again');
  showChoices();
  if (film) finishFilm();
});
for (const type of ['timeupdate', 'loadedmetadata']) song.addEventListener(type, showPosition);

/** Arrow keys steer the little flower and space shoots. Space also starts a song that is not playing. */
function steerKey(key, down, repeated) {
  if (key === 'ArrowLeft') keys.left = down;
  else if (key === 'ArrowRight') keys.right = down;
  else if (key === 'ArrowDown') keys.down = down;
  else if (key === ' ') keys.fire = down && !song.paused;
  else if (key !== 'ArrowUp') return false;
  // Letting go is no steering: the key may have been pressed on the seek bar.
  if (!down) return true;
  keys.last = clock;
  if (repeated) return true;
  if (key === ' ' && song.paused) play();
  else if (key === 'ArrowUp') keys.jumpAsked = clock;
  // From behind, left and right change the lane.
  if (view >= 0.3 && (key === 'ArrowLeft' || key === 'ArrowRight')) changeLane(key === 'ArrowRight' ? 1 : -1);
  return true;
}

/** After the song the arrow keys look around instead. */
function lookKey(key, down) {
  const does = LOOK_KEYS[key];
  if (!does || (down && !ended)) return false;
  if (down) lookKeys.add(does); else lookKeys.delete(does);
  return down;
}

function changeLane(by) {
  // Also while the camera goes round: the flower keeps its place on the screen, see moveCamera().
  hero.lane = clamp(hero.lane + by, -MIDDLE_LANE, MIDDLE_LANE);
}

addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey || document.querySelector('dialog[open]')) return;
  if ($('shell').contains(event.target)) {
    pointer.moved = clock; // the controls stay for a moment after Return
    return; // it has keys of its own
  }
  if (event.target === $('playerName')) return; // letters, not shortcuts
  const control = event.target.closest?.('button, a, input');
  if (control?.tagName !== 'INPUT' && lookKey(event.key, true)) {
    event.preventDefault();
    return;
  }
  // Buttons keep the space bar and the seek bar its arrows.
  if ((!control || (control.tagName !== 'INPUT' && event.key !== ' ')) && steerKey(event.key, true, event.repeat)) {
    event.preventDefault();
    return;
  }
  pointer.moved = clock;
  if (event.key === 'p') toggle();
  else if (event.key === 'l') seekTo(placeInSong() + 5);
  else if (event.key === 'j') seekTo(placeInSong() - 5);
  else if (event.key === 'm') setMuted(!muted);
  else if (event.key === 'f' && !$('full').hidden) $('full').click();
  else if (event.key === '-' && !film) {
    event.preventDefault(); // the line has the hyphens already
    shell.typeFlag();
  } else if (event.key === 'Enter' && !control && !event.repeat && song.paused && !film) shell.run();
});
// Browsers allow sounds only from a key or a tap on, and may take that back; so every one asks again.
for (const type of ['keydown', 'pointerup', 'touchend']) addEventListener(type, () => sound.unlock());
addEventListener('keyup', (event) => { lookKey(event.key, false); steerKey(event.key, false, false); });
addEventListener('blur', () => { fingers.clear(); lookKeys.clear(); looksWithMouse = false; keys.left = keys.right = keys.down = keys.fire = keys.mouse = false; });
// After a click on a control the keys go back to the flower. detail is 0 for the keyboard.
for (const control of document.querySelectorAll('.chrome button')) {
  control.addEventListener('click', (event) => { if (event.detail) control.blur(); });
}

/** Where the pointer is in the garden, which is smaller or larger while a video is recorded. */
function placeOf({ clientX, clientY }) {
  if (!film) return { x: clientX, y: clientY };
  const box = $('film').getBoundingClientRect();
  const scale = Math.min(box.width / width, box.height / height);
  return { x: (clientX - box.left - (box.width - width * scale) / 2) / scale, y: (clientY - box.top - (box.height - height * scale) / 2) / scale };
}

addEventListener('pointermove', (event) => {
  const { x, y } = placeOf(event);
  const distance = Math.hypot(x - pointer.tx, y - pointer.ty);
  pointer.tx = x;
  pointer.ty = y;
  pointer.moved = clock;
  // Every so often along the way, the pointer drops a small blossom.
  pointer.trail += Math.min(distance, 120);
  if (pointer.trail > 70 && blossoms.length < 36 && !REDUCED.matches) {
    pointer.trail = 0;
    blossoms.push({
      x, y, kind: Math.random() < 0.6 ? DAISY : LILY, petals: 5 + Math.floor(random(3)),
      radius: random(30, 15), angle: random(TAU), spin: random(1.4, -1.4), phase: random(TAU),
      vx: random(26, -26), vy: random(34, 8), age: 0, life: random(3, 1.8), hue: pickHue(),
    });
  }
});

function pressGarden(event) {
  if (shell.close()) return; // only a tap beside the list of flags
  const { x, y } = placeOf(event);
  pointer.tx = x;
  pointer.ty = y;
  pointer.moved = clock;
  if (event.pointerType === 'touch') {
    fingers.set(event.pointerId, { x, y, fromX: x, fromY: y, since: event.timeStamp, tap: true, ducks: false, onWords: event.currentTarget !== stage });
    // Two fingers after the song are a pinch, not a tap that starts it again.
    if (ended && fingers.size > 1) for (const finger of fingers.values()) finger.tap = false;
  } else if (ended) {
    looksWithMouse = event.button === 0;
    stage.setPointerCapture(event.pointerId);
  } else {
    keys.last = clock;
    // At once, so that a short click counts too; steer() goes on while the button is held.
    shoot();
    keys.mouse = event.button === 0 && !song.paused;
    keys.fired = Math.floor(beatAt(time) * 2);
  }
}
stage.addEventListener('pointerdown', pressGarden);
// Words that scroll keep the pointer. After the song, a drag that starts on them turns the garden
// as well, but not one on a button, an edition or the scroll bar.
$('intro').addEventListener('pointerdown', (event) => {
  if (ended && !event.target.closest('button, label, input, a') && event.clientX < $('intro').clientWidth) pressGarden(event);
});
// The button may come up anywhere, also over a control.
for (const type of ['pointerup', 'pointercancel']) {
  addEventListener(type, (event) => { if (event.pointerType !== 'touch') keys.mouse = looksWithMouse = false; });
}

// After the song: dragging turns the garden, and the wheel zooms. Browsers report a pinch on a
// touchpad as a wheel with ctrl, Safari on the Mac with events of its own.
let looksWithMouse = false;
const lookDrag = (dx) => lookBy((-dx / width) * TAU * LOOK.drag);
stage.addEventListener('pointermove', (event) => {
  if (looksWithMouse && ended && event.pointerType !== 'touch') lookDrag(event.movementX);
});
stage.addEventListener('wheel', (event) => {
  if (!ended) return;
  event.preventDefault();
  const lines = event.deltaMode ? 16 : 1; // some mice count in lines
  lookBy(0, Math.exp(clamp(-event.deltaY * lines * (event.ctrlKey ? 0.01 : 0.002), -0.5, 0.5)));
}, { passive: false });
let gesture = 1;
stage.addEventListener('gesturestart', (event) => { event.preventDefault(); gesture = event.scale; });
stage.addEventListener('gesturechange', (event) => {
  event.preventDefault();
  // On a touch screen the fingers do it, below.
  if (ended && !fingers.size) lookBy(0, event.scale / gesture);
  gesture = event.scale;
});

/** How far apart the first two fingers are, or 0 if there is only one. */
function fingerSpan() {
  const [a, b] = fingers.values();
  return b ? Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)) : 0;
}

// Touch: a tap on the left jumps and on the right shoots, dragging moves the little flower, or changes the lane from behind, and
// swiping up or down jumps or ducks. Every finger counts, so one can drag while another taps.
function moveFinger(event) {
  const finger = fingers.get(event.pointerId);
  if (!finger) return;
  const { x, y } = placeOf(event);
  if (finger.tap && Math.hypot(x - finger.fromX, y - finger.fromY) < TAP_MOVE) return;
  // Up and down scrolls the words; the browser then takes the finger away.
  if (finger.tap && finger.onWords && Math.abs(y - finger.fromY) >= Math.abs(x - finger.fromX)) return;
  finger.tap = false;
  if (ended) {
    // One finger turns. Two pinch, and turn by how far the middle between them moves.
    const before = fingerSpan();
    const dx = (x - finger.x) / fingers.size;
    finger.x = x;
    finger.y = y;
    lookDrag(dx);
    if (before) lookBy(0, fingerSpan() / before);
    return;
  }
  if (song.paused) return;
  if (view < 0.3) drag += x - finger.x;
  finger.x = x;
  finger.y = y;
  // Swipes are measured from the last one, so a finger can stay down for the next.
  const across = x - finger.fromX;
  const down = y - finger.fromY;
  const upright = Math.abs(down) > Math.abs(across);
  if (upright ? Math.abs(down) < SWIPE : Math.abs(across) < SWIPE_LANE) return;
  finger.fromX = x;
  finger.fromY = y;
  if (upright) {
    finger.ducks = down > 0;
    if (down < 0) keys.jumpAsked = clock;
  } else if (view >= 0.3) {
    changeLane(Math.sign(across));
  }
  keys.down = [...fingers.values()].some((other) => other.ducks);
}

function liftFinger(event) {
  const finger = fingers.get(event.pointerId);
  if (!finger) return;
  fingers.delete(event.pointerId);
  keys.last = clock;
  keys.down = [...fingers.values()].some((other) => other.ducks);
  if (event.type !== 'pointerup' || !finger.tap || event.timeStamp - finger.since > TAP_TIME) return;
  if (song.paused) {
    // Before the start and after the end it may be a tap that missed one of the editions.
    startsSong = placeInSong() > 0 && !over;
    return;
  }
  // One thumb for each: the left side jumps, the right side shoots.
  if (placeOf(event).x < width / 2) keys.jumpAsked = clock;
  else shoot();
}
let startsSong = false;
let invited = false; // whether the next tap anywhere starts the song, see followLink()
for (const place of [stage, $('intro')]) {
  place.addEventListener('pointermove', moveFinger);
  place.addEventListener('pointerup', liftFinger);
  place.addEventListener('pointercancel', liftFinger);
}
// A tap also goes on with a paused song. Browsers allow sound from touchend, not from
// every pointerup. Without the default there is no click either, which could hit a control
// that has just come back into view.
stage.addEventListener('touchend', (event) => {
  if (event.cancelable) event.preventDefault();
  if (startsSong || invited) play();
  startsSong = false;
});

// ---------------------------------------------------------------- saving a video

/** The parts of the song to choose from, as [name, from, to] (seconds; none: to its end). */
const PARTS = [['the whole song', 0], ['turn to 3D and warp', 106, 213.5], ['the warp', 147, 213.5], ['the finale', 180, 213.5], ['the last minute', 181.5]];
/** The choice next to these, on the end screen: that one goes on forever, see migration-v1-reel.js. */
const ENDLESS = 'endless';
/** The song starts this much earlier (seconds), so that the garden is as it should be. */
const LEAD = 3;

let film = null; // while a video is made: { picture, start, end, format, recorder, rolling }
let exporter = null; // migration-v1-export.js, once it is needed
let videoUrl = null;

const seconds = (text) => {
  const [, minutes, rest] = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(text) ?? [];
  return rest === undefined ? NaN : Number(minutes ?? 0) * 60 + Number(rest);
};

/** The range that is chosen, or null if it makes no sense. */
function videoRange() {
  const part = PARTS[$('videoPart').value];
  const start = part ? part[1] : seconds($('videoFrom').value);
  const end = Math.min(part ? part[2] ?? Infinity : seconds($('videoTo').value), songLength());
  return end - start >= 1 ? { start, end } : null;
}

function showVideoHint() {
  const endless = $('videoPart').value === ENDLESS;
  $('videoRange').hidden = $('videoPicture').hidden = endless;
  $('videoStart').textContent = endless ? 'make' : 'record';
  if (endless) {
    $('videoStart').disabled = false;
    $('videoHint').textContent = 'They walk on forever to the loop the song starts with: 7.9 seconds, whose end runs into its start.';
    return;
  }
  const range = videoRange();
  const type = exporter.videoType();
  for (const id of ['videoFrom', 'videoTo']) $(id).setAttribute('aria-invalid', !range);
  $('videoStart').disabled = !type || !range;
  $('videoHint').textContent = !type ? 'This browser cannot record video. Chrome, Edge, Safari and Firefox can.'
    : !range ? 'From and to are times like 2:27, at least a second apart.'
      : `It records while the song plays: ${clockText(range.end - range.start)}. Watch, or play it yourself. Keep this tab in front.`
        + (type.ext === 'mp4' ? '' : ' This browser saves WebM; Chrome, Edge and Safari save MP4.')
        + (REDUCED.matches ? ' Your device asks for less motion, so there is no 3D part.' : '');
}

function showPart() {
  const part = PARTS[$('videoPart').value];
  if (part) {
    $('videoFrom').value = clockText(part[1]);
    $('videoTo').value = clockText(part[2] ?? songLength());
  } else if (!$('videoFrom').value) {
    $('videoFrom').value = clockText(0);
    $('videoTo').value = clockText(songLength());
  }
  showVideoHint();
}

const EXPORT_LOST = 'The video export could not be loaded. Check the connection and try again.';

/** Puts the choices for a video where they are needed: in the dialog of their own, or in the one for
 *  sharing, where it is the whole video or an endless one. @param {boolean} shares */
function placeVideoForm(shares) {
  $(shares ? 'shareOptions' : 'videoDialog').append($('videoForm'));
  $(shares ? 'shareHow' : 'videoActions').append($('videoStart'));
  $('videoStart').hidden = false;
  const part = $('videoPart');
  if (!part.length) $('videoForm').elements.format.value = innerWidth > innerHeight && !shares ? 'landscape' : 'reel';
  const { value } = part;
  part.replaceChildren(...(shares ? [new Option('the whole video', 0), new Option('this screen, endless', ENDLESS)]
    : [...PARTS.map(([name], i) => new Option(name, i)), new Option('from … to …', 'own')]));
  // What was chosen before stays, where it is offered.
  part.value = value;
  if (!part.value) part.value = shares ? ENDLESS : '0';
  $('videoStatus').textContent = '';
  showPart();
}

/** Shows the choices in the dialog for sharing. @returns {Promise<boolean>} whether they are there */
async function askVideo() {
  const run = shareRun;
  const left = () => !$('shareDialog').open || run !== shareRun; // while this was loading
  if (!exporter) goods.video.why = 'Loading…';
  try {
    exporter ??= await import('./migration-v1-export.js');
  } catch {
    if (left()) return false;
    goods.video.why = EXPORT_LOST;
    showGoods();
    return false;
  }
  if (left()) return false;
  placeVideoForm(true);
  goods.video.why = '';
  showGoods();
  return true;
}

/** Opens the dialog for videos. @param {number | null} from where the video is to start, if that was asked for (seconds) */
async function openVideo(from = null) {
  song.pause();
  try {
    exporter ??= await import('./migration-v1-export.js');
  } catch {
    say(EXPORT_LOST);
    // The message is on the start screen; play goes on from the same place.
    document.body.classList.remove('playing');
    return;
  }
  placeVideoForm(false);
  if (from !== null) {
    $('videoPart').value = 'own';
    $('videoFrom').value = clockText(from);
    $('videoTo').value = clockText(songLength());
    showVideoHint();
  }
  if (!$('videoDialog').open) $('videoDialog').showModal();
}

/** Plays the song from a little before the part, so that recording can start at its first frame. */
async function startFilm() {
  const { start, end } = videoRange();
  const { format, title, score } = $('videoForm').elements;
  $('videoDialog').close();
  sound.unlock();
  const track = sound.track(song);
  song.muted = false;
  sound.mute(muted);
  showVolume();
  const picture = new exporter.Picture($('film'), stage, {
    format: format.value, score: score.checked, font: pageFont,
    title: title.checked ? TITLE : '',
    // The card is not on the page while it records, so the name comes from its field.
    wish: edition === 'newyear' ? cardWords(playerName()) : wish(),
    start, length: end - start,
  });
  seekTo(Math.max(0, start - LEAD));
  newGame();
  // In the middle of the song the daisy is as large, and the world as colorful, as it would be by then.
  game.filled = along(ALONE_COLORS, start) * WORLD.full;
  game.food = FULL * 0.9 * clamp((start - 40) / 190);
  over = false;
  film = { picture, track, start, end, format: format.value, recorder: null, rolling: false, food: game.food, filled: game.filled };
  document.body.classList.add('filming');
  $('film').hidden = $('rec').hidden = false;
  $('recStop').focus({ preventScroll: true });
  $('recStop').blur(); // the keys are for the daisy
  pointer.tx = picture.size.width / 2;
  pointer.ty = picture.size.height / 3;
  layout();
  resized = true; // what waits out of sight has to move with the new edge
  try {
    await song.play();
    // A start at 0:00 has just made a new game.
    Object.assign(game, { food: film?.food ?? 0, filled: film?.filled ?? 0 });
  } catch (error) {
    finishFilm(new Error('the song could not be played', { cause: error }));
  }
}

/** Every frame while a video is made, right after the garden was drawn. */
function filmFrame(dt) {
  const { picture, start, end } = film;
  if (!film.rolling && !song.paused && time >= start) {
    film.rolling = true;
    game.score = game.streak = 0;
    showScore();
    picture.words = [];
    try {
      film.recorder = exporter.record($('film'), film.track, film.format, finishFilm);
    } catch (error) {
      finishFilm(error);
      return;
    }
  }
  const at = Math.max(0, time - start);
  const light = film.rolling ? exporter.fadeAt(at, end - start, start > 0) : start > 0 ? 0.35 : 1;
  sound.fade(film.rolling ? light : 0);
  picture.draw({ at, time, dt, light, score: digits(game.score), times: times() > 1 ? `x${times()}` : '' });
  $('recTime').textContent = `${film.rolling ? 'rec' : 'get ready'} ${clockText(at)} / ${clockText(end - start)}`;
  if (film.rolling && time >= end) finishFilm();
}

/** Ends the video and saves what there is, also when it was stopped early. */
async function finishFilm(error = null) {
  if (!film) return;
  const { recorder, format } = film;
  film = null;
  // Before anything else, or the way back to the start screen would still be recorded.
  const saved = recorder?.stop();
  song.pause();
  // Back to the start screen, where the next video or game begins.
  seekTo(0);
  over = true;
  ended = 0;
  document.body.classList.remove('filming', 'playing');
  $('film').hidden = $('rec').hidden = true;
  layout();
  await openVideo();
  if (error || !recorder) {
    $('videoStatus').textContent = error ? `The video could not be recorded: ${error.message}.` : 'Stopped before the recording began.';
    return;
  }
  $('videoStatus').textContent = 'Saving…';
  const { blob, ext } = await saved;
  if (videoUrl) URL.revokeObjectURL(videoUrl);
  videoUrl = URL.createObjectURL(blob);
  const link = $('videoLink');
  link.href = videoUrl;
  link.download = `migrate-elias2-1-${edition}-${format}.${ext}`;
  link.hidden = false;
  link.click();
  $('videoStatus').textContent = `Done: ${link.download} (${(blob.size / 1e6).toFixed(0)} MB) is in your downloads.`;
}

$('videoPart').addEventListener('change', showPart);
for (const id of ['videoFrom', 'videoTo']) {
  $(id).addEventListener('input', () => { $('videoPart').value = 'own'; showVideoHint(); });
}
$('videoClose').addEventListener('click', () => $('videoDialog').close());
$('videoForm').addEventListener('submit', (event) => {
  event.preventDefault();
  if ($('videoPart').value === ENDLESS) {
    orderVideo($('videoForm').elements.format.value);
    return;
  }
  if ($('shareDialog').open) {
    $('shareDialog').close();
    leaveLoop?.(); // the close event comes later, and the garden is needed now
  }
  startFilm();
});
$('recStop').addEventListener('click', () => finishFilm());
// Hidden pages are not drawn, so the video waits until the tab is back.
document.addEventListener('visibilitychange', () => {
  if (!film) return;
  if (document.hidden) {
    film.away = !song.paused;
    song.pause();
  } else if (film.away) {
    play();
  }
});

// Nobody has to touch the screen to watch, so keep it from going dark while the song plays.
let awake = null;
async function keepAwake() {
  const wanted = () => !song.paused && document.visibilityState === 'visible';
  if (!wanted()) {
    awake?.release().catch(() => {});
    awake = null;
  } else if (!awake || awake.released) {
    // Not every browser can, and a low battery refuses.
    awake = await navigator.wakeLock?.request('screen').catch(() => null);
    if (awake && !wanted()) keepAwake();
  }
}
for (const type of ['play', 'pause', 'ended']) song.addEventListener(type, keepAwake);
document.addEventListener('visibilitychange', keepAwake);

addEventListener('resize', () => {
  if (film || loop) return; // both do it at their end
  layout();
  resized = true; // build() then puts everything in place again
  letThrough();
});
pointer.x = pointer.tx = innerWidth / 2;
pointer.y = pointer.ty = innerHeight / 3;
layout();
requestAnimationFrame((now) => {
  lastFrame = now;
  frame(now);
  // Now the little flower has its place. When a link starts the song by itself, the name would be in the way.
  if (!new URLSearchParams(location.search).has('autoplay')) sendName(playerName());
});
// Elsewhere the prompt and the link in the options lead to the music page.
if (INSTALLED) {
  $('home').href = $('back').href = '../start.html';
  $('back').textContent = 'menu';
  $('back').removeAttribute('aria-label');
}
// From the second visit on, the garden and its song need no network. The best score and the name are only on the device anyway.
keepSong(song.src, () => { $('kept').hidden = false; });
// Whoever has a keyboard can type a name at once, and Return plays. On a touch screen it waits for a tap.
if (matchMedia('(hover: hover) and (pointer: fine)').matches) $('playerName').focus({ preventScroll: true });

/**
 * What a link asks for besides the edition, such as ?newyear&autoplay&from=3:28: autoplay starts the song by
 * itself, from is where, and mute, volume and glow are the flags of the command line. Most browsers play
 * sound only after a click or a key. Then the song starts silent, and the first of those turns the sound on;
 * where not even that is allowed, the garden waits at that place for it.
 */
async function followLink() {
  const asked = new URLSearchParams(location.search);
  if (asked.has('glow')) {
    glow = true; // only for this visit, so the browser does not remember it
    showGlow();
  }
  if (asked.has('mute')) setMuted(true);
  const loud = percentOf(asked.get('volume') ?? '');
  if (loud !== null) setVolume(loud);
  const from = seconds(asked.get('from') ?? '');
  if (from > 0 && from < songLength()) seekTo(from);
  if (!asked.has('autoplay')) return;
  // The sounds of the game need a click or a key too, even when the song does not.
  for (const type of HEARD_FROM) addEventListener(type, hear, { capture: true });
  // It has to have jumped before it plays, or Safari may lose the jump or stand still. Some phones
  // load nothing before it plays, so this does not wait forever.
  const event = (type) => new Promise((resolve) => { song.addEventListener(type, resolve, { once: true }); });
  const jumped = async () => {
    if (song.readyState < HTMLMediaElement.HAVE_METADATA) await event('loadedmetadata');
    if (song.seeking) await event('seeked');
    if (song.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) await event('canplay');
  };
  let started = false; // by someone, who may have paused it again since
  song.addEventListener('play', () => { started = true; }, { once: true });
  await Promise.race([jumped(), new Promise((resolve) => { setTimeout(resolve, LOAD_WAIT * 1000); })]);
  if (started) return;
  try {
    await song.play();
    return;
  } catch (error) {
    if (error.name === 'AbortError' || started) return;
    if (error.name !== 'NotAllowedError') {
      say('The song could not be played. Check the connection and try again.');
      return;
    }
  }
  try {
    hushed = song.muted = true;
    await song.play();
    if (hushed) $('hear').hidden = false;
  } catch {
    hushed = false;
    song.muted = muted;
    if (started) return;
    invited = true;
    say('Tap anywhere or press Return to start.');
  }
}
/** How long a link waits for the song before it starts it all the same (seconds). */
const LOAD_WAIT = 4;
/** After these the browser allows sound. */
const HEARD_FROM = ['click', 'touchend', 'keydown'];
let hushed = false; // whether the song plays silent only because the browser wants it so
function hear(event) {
  // Escape and the like do not count for the browser, and with sound it would pause the song.
  if (navigator.userActivation?.isActive === false || ['Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
  sound.unlock();
  if (!hushed) {
    // It may still be loading, and start silent later. Or it plays already, as with ?autoplay&mute: then
    // a volume that had to wait for a click or key (see showVolume) is set now, before it is unmuted.
    showVolume();
    return;
  }
  for (const type of HEARD_FROM) removeEventListener(type, hear, { capture: true });
  hushed = false;
  $('hear').hidden = true;
  song.muted = muted;
  showVolume();
}
// Buttons, links and the command line keep doing what they do. A tap on the garden itself is no click, see touchend.
document.addEventListener('click', (event) => {
  if (invited && !event.target.closest('a, button, input, label, dialog, #shell')) play();
});
followLink();
