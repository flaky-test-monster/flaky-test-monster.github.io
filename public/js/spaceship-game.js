/* DIY Spaceship, the game, and the radio on top of it: flying saucers out of a 1960s sky
 * attack the makerspace, and its one defense is the laser cutter on its gantry rail. The
 * radio's Play starts the song and the game together, Pause holds both, Stop ends both; its
 * dial shows how far the song is and moves through it. Hold fire for a beam that cuts saucers in
 * two, and the plywood sheets you hide behind as well, so mind the aim. The beam heats the laser
 * tube; an overheated tube needs a moment to cool down. Plain canvas 2D, no libraries. */

const W = 640;
const H = 480;
const MAX_DPR = 2;
/** Longest step of one frame, in seconds, so a stalled tab does not teleport the saucers. */
const MAX_STEP = 0.05;
const TAU = Math.PI * 2;

const RAIL_Y = 432;
const HEAD_W = 40;
const HEAD_H = 28;
const HEAD_SPEED = 280;
/** Where the beam leaves the nozzle, on top of the cutter head. */
const BEAM_Y = RAIL_Y - HEAD_H - 8;

/** Saucer hit points the beam burns per second; a saucer has 1, the top row 1.5. */
const BEAM_DAMAGE = 7;
/** Tube heat per second of firing; at 1 the tube is overheated. */
const HEAT_UP = 0.75;
const HEAT_DOWN = 0.55;
/** An overheated tube fires again once it has cooled below this. */
const HEAT_RESUME = 0.35;

const COLS = 8;
const ROWS = 4;
const CELL_X = 56;
const CELL_Y = 40;
const SAUCER_W = 40;
const SAUCER_H = 22;
const FORMATION_TOP = 72;
const FORMATION_STEP = 10;
const EDGE = 14;
const DROP = 16;
/** Marching speed of a full formation in wave 1, in px/s; it speeds up as saucers fall. */
const MARCH_SPEED = 26;
const ROW_POINTS = [40, 30, 20, 10];
const RIM_COLORS = ['#ff5d73', '#ffb000', '#5fdc7a', '#6ec8ff'];

const BOLT_SPEED = 150;
const BOLT_W = 6;
const BOLT_H = 14;

const MOTHER_W = 68;
const MOTHER_H = 30;
const MOTHER_Y = 34;
const MOTHER_SPEED = 90;
const MOTHER_HP = 2;
const MOTHER_POINTS = [100, 150, 200, 300];

const SHIELD_COUNT = 3;
const SHIELD_COLS = 18;
const SHIELD_ROWS = 6;
const SHIELD_CELL = 4;
const SHIELD_Y = 352;
/** Seconds of beam it takes to cut through one cell of plywood. */
const CELL_BURN = 0.06;

const LIVES = 3;
const INVULNERABLE = 2;
const WAVE_PAUSE = 1.6;
const BEST_KEY = 'flaky-spaceship-best';
/** How long Play waits for the song to start before the game starts without it. */
const LOAD_TIMEOUT = 10000;

/** The canvas's lettering: the page's headline font (spaceship-1963.css loads it). */
const FONT = '"Archivo Black", Impact, "Arial Black", sans-serif';
const CREAM = '#f4e9c8';
const LASER = '#ff8a3d';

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

/** The sky, the planet, the hills and the makerspace: drawn once, then copied every frame. */
function paintBackground(c) {
  const sky = c.createLinearGradient(0, 0, 0, RAIL_Y);
  sky.addColorStop(0, '#06101c');
  sky.addColorStop(0.6, '#0f2f3d');
  sky.addColorStop(1, '#1d4a4f');
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);

  const random = seeded(1961);
  for (let i = 0; i < 110; i++) {
    c.globalAlpha = 0.3 + random() * 0.7;
    c.fillStyle = random() < 0.15 ? '#ffd9a0' : '#ffffff';
    c.beginPath();
    c.arc(random() * W, random() * (RAIL_Y - 60), 0.4 + random() * 1.1, 0, TAU);
    c.fill();
  }
  c.globalAlpha = 1;

  // A ringed planet: the ring's back half behind it, the front half over it.
  const [px, py, pr] = [548, 118, 42];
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

  // A small moon with craters.
  c.fillStyle = '#d9dccf';
  c.beginPath();
  c.arc(92, 168, 14, 0, TAU);
  c.fill();
  c.fillStyle = '#b3b7a8';
  for (const [x, y, r] of [[87, 164, 3], [97, 172, 2.5], [95, 161, 1.5]]) {
    c.beginPath();
    c.arc(x, y, r, 0, TAU);
    c.fill();
  }

  // Hills on the horizon.
  c.fillStyle = '#0b232b';
  c.beginPath();
  c.moveTo(0, RAIL_Y);
  const hills = [[0, 404], [60, 388], [130, 398], [200, 380], [280, 400], [360, 392], [440, 376], [520, 396], [590, 384], [W, 394]];
  for (const [x, y] of hills) c.lineTo(x, y);
  c.lineTo(W, RAIL_Y);
  c.fill();

  // The makerspace: a workshop with a sawtooth roof and warm windows.
  const [bx, by, bw] = [252, 398, 136];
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

/** A flying saucer: a silver body, a blinking rim, a glass dome with a green alien in it. */
function drawSaucer(c, x, y, w, h, rim, t) {
  const cx = x + w / 2;
  const bodyY = y + h * 0.62;
  const domeR = w * 0.22;

  c.strokeStyle = '#c9d3dc';
  c.lineWidth = 1.5;
  c.beginPath();
  c.moveTo(cx, bodyY - domeR);
  c.lineTo(cx, bodyY - domeR - 6);
  c.stroke();
  c.fillStyle = rim;
  c.beginPath();
  c.arc(cx, bodyY - domeR - 7, 2, 0, TAU);
  c.fill();

  c.fillStyle = 'rgb(150 230 255 / .3)';
  c.beginPath();
  c.arc(cx, bodyY - 1, domeR, Math.PI, 0);
  c.fill();
  const head = domeR * 0.48;
  c.fillStyle = '#5fdc7a';
  c.beginPath();
  c.arc(cx, bodyY - domeR * 0.45, head, 0, TAU);
  c.fill();
  c.fillStyle = '#ffffff';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(cx + side * head * 0.42, bodyY - domeR * 0.5, head * 0.32, 0, TAU);
    c.fill();
  }
  c.fillStyle = '#17130e';
  for (const side of [-1, 1]) {
    c.beginPath();
    c.arc(cx + side * head * 0.42, bodyY - domeR * 0.5, head * 0.14, 0, TAU);
    c.fill();
  }
  c.strokeStyle = 'rgb(255 255 255 / .6)';
  c.lineWidth = 1;
  c.beginPath();
  c.arc(cx, bodyY - 1, domeR - 1.5, Math.PI * 1.15, Math.PI * 1.45);
  c.stroke();

  const metal = c.createLinearGradient(0, bodyY - h * 0.22, 0, bodyY + h * 0.22);
  metal.addColorStop(0, '#f2f5f7');
  metal.addColorStop(0.5, '#9aa6b0');
  metal.addColorStop(1, '#4d5862');
  c.fillStyle = metal;
  c.beginPath();
  c.ellipse(cx, bodyY, w / 2, h * 0.22, 0, 0, TAU);
  c.fill();
  c.fillStyle = rim;
  c.beginPath();
  c.ellipse(cx, bodyY + h * 0.03, w * 0.42, h * 0.07, 0, 0, TAU);
  c.fill();
  const blink = Math.floor(t * 4);
  for (let i = 0; i < 5; i++) {
    c.fillStyle = (blink + i) % 2 ? '#fff6a8' : '#30363c';
    c.beginPath();
    c.arc(cx + (i - 2) * w * 0.17, bodyY + h * 0.03, 1.6, 0, TAU);
    c.fill();
  }
}

/**
 * Sets up the game in its section of the page.
 * @param {HTMLElement} root the element with data-game-root: radio, canvas, screen, pad,
 *   lyrics dialog and status; data-song names the audio element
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
  const dial = root.querySelector('[data-dial]');
  const volume = root.querySelector('[data-volume]');
  const radioTime = root.querySelector('[data-time]');
  const radioDisplay = root.querySelector('[data-display]');
  const radio = root.querySelector('[data-radio]');
  const song = document.getElementById(root.dataset.song ?? '');

  const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
  canvas.width = W * dpr;
  canvas.height = H * dpr;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const bg = document.createElement('canvas');
  bg.width = W * dpr;
  bg.height = H * dpr;
  const bgCtx = bg.getContext('2d');
  bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  paintBackground(bgCtx);

  const keys = { left: false, right: false, fire: false };
  let best = 0;
  try { best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch { /* private mode */ }

  const g = { state: 'title', t: 0 };
  /** Play was pressed and the song is still loading: the game waits for it. */
  let tuning = false;

  function newGame() {
    Object.assign(g, {
      score: 0, wave: 1, lives: LIVES, x: W / 2, heat: 0, overheated: false, beamEnd: null,
      invulnerable: 0, sparks: [], pieces: [], pops: [], waveTimer: 0,
    });
    makeWave();
  }

  function makeWave() {
    g.saucers = [];
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) g.saucers.push({ row, col, hp: row === 0 ? 1.5 : 1, alive: true });
    }
    g.fx = (W - ((COLS - 1) * CELL_X + SAUCER_W)) / 2;
    g.fy = FORMATION_TOP + Math.min(g.wave - 1, 5) * FORMATION_STEP;
    g.dir = 1;
    g.bolts = [];
    g.mother = null;
    g.motherTimer = rand(14, 24);
    g.boltTimer = 1.5;
    g.shields = makeShields();
    g.banner = `WAVE ${g.wave}`;
    g.bannerTime = WAVE_PAUSE;
  }

  const saucerX = (s) => g.fx + s.col * CELL_X;
  const saucerY = (s) => g.fy + s.row * CELL_Y + Math.sin(g.t * 3 + s.col * 0.8) * 2;
  /** The underside of a saucer's body, where the beam hits it. */
  const saucerBottom = (y, h) => y + h * 0.84;

  function announce(message) { status.textContent = message; }

  function sparks(x, y, count, color = LASER, speed = 120) {
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU);
      const v = rand(0.3, 1) * speed;
      g.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 30, life: rand(0.25, 0.6), color });
    }
  }

  /** Cuts a saucer in two along the beam: the halves tumble apart, the cut edge glowing. */
  function cutInTwo(kind, x, y, w, h, rim, cut) {
    for (const side of [-1, 1]) {
      g.pieces.push({
        kind, x, y, w, h, rim, cut: cut - x, side, dx: 0, dy: 0, rot: 0, life: 1,
        vx: side * rand(30, 70), vy: rand(-50, -10), vr: side * rand(1, 3),
      });
    }
    sparks(cut, y + h / 2, 16);
  }

  function addScore(points, x, y) {
    g.score += points;
    g.pops.push({ x, y, text: String(points), life: 1 });
  }

  function fireBeam(dt) {
    const bx = g.x;
    let hit = null;
    let hitY = -Infinity;
    const consider = (y, target) => {
      if (y < BEAM_Y && y > hitY) { hitY = y; hit = target; }
    };
    for (const s of g.saucers) {
      if (!s.alive) continue;
      const x = saucerX(s);
      if (bx > x + 3 && bx < x + SAUCER_W - 3) consider(saucerBottom(saucerY(s), SAUCER_H), { kind: 'saucer', s });
    }
    const m = g.mother;
    if (m && bx > m.x + 4 && bx < m.x + MOTHER_W - 4) consider(saucerBottom(MOTHER_Y, MOTHER_H), { kind: 'mother' });
    for (const b of g.bolts) {
      if (Math.abs(b.x - bx) < BOLT_W) consider(b.y + BOLT_H, { kind: 'bolt', b });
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
    if (Math.random() < 0.6) sparks(bx, hitY, 1, Math.random() < 0.5 ? LASER : '#fff2c4', 90);

    if (hit.kind === 'saucer') {
      const { s } = hit;
      s.hp -= BEAM_DAMAGE * dt;
      if (s.hp <= 0) {
        s.alive = false;
        const x = saucerX(s);
        const y = saucerY(s);
        cutInTwo('saucer', x, y, SAUCER_W, SAUCER_H, RIM_COLORS[s.row], bx);
        addScore(ROW_POINTS[s.row], x + SAUCER_W / 2, y);
      }
    } else if (hit.kind === 'mother') {
      m.hp -= BEAM_DAMAGE * dt;
      if (m.hp <= 0) {
        cutInTwo('mother', m.x, MOTHER_Y, MOTHER_W, MOTHER_H, LASER, bx);
        addScore(m.points, m.x + MOTHER_W / 2, MOTHER_Y);
        announce(`Mothership cut for ${m.points} points.`);
        g.mother = null;
        g.motherTimer = rand(14, 24);
      }
    } else if (hit.kind === 'bolt') {
      g.bolts.splice(g.bolts.indexOf(hit.b), 1);
      sparks(bx, hitY, 6, '#c6ff4d', 80);
    } else {
      hit.sh.burn[hit.i] += dt;
      if (hit.sh.burn[hit.i] >= CELL_BURN) hit.sh.cells[hit.i] = 0;
    }
  }

  /** A saucer ray blows a ragged hole into the plywood. */
  function blast(sh, col, row) {
    for (let r = row - 2; r <= row + 2; r++) {
      for (let c = col - 2; c <= col + 2; c++) {
        if (r < 0 || r >= SHIELD_ROWS || c < 0 || c >= SHIELD_COLS) continue;
        const d = Math.hypot(r - row, c - col);
        if (d < 1.2 || (d < 2.3 && Math.random() < 0.5)) sh.cells[r * SHIELD_COLS + c] = 0;
      }
    }
  }

  function march(dt, alive) {
    const speed = (MARCH_SPEED + (g.wave - 1) * 6) * (1 + 1.8 * (1 - alive.length / g.saucers.length));
    g.fx += g.dir * speed * dt;
    let minCol = COLS;
    let maxCol = -1;
    let maxRow = -1;
    for (const s of alive) {
      minCol = Math.min(minCol, s.col);
      maxCol = Math.max(maxCol, s.col);
      maxRow = Math.max(maxRow, s.row);
    }
    const left = g.fx + minCol * CELL_X;
    const right = g.fx + maxCol * CELL_X + SAUCER_W;
    if (g.dir > 0 && right > W - EDGE) {
      g.fx -= right - (W - EDGE);
      g.dir = -1;
      g.fy += DROP;
    } else if (g.dir < 0 && left < EDGE) {
      g.fx += EDGE - left;
      g.dir = 1;
      g.fy += DROP;
    }
    // Saucers flying through the plywood crush it.
    for (const s of alive) {
      const x = saucerX(s);
      const y = saucerY(s);
      if (y + SAUCER_H < SHIELD_Y || y > SHIELD_Y + SHIELD_ROWS * SHIELD_CELL) continue;
      for (const sh of g.shields) {
        for (let i = 0; i < sh.cells.length; i++) {
          const cx = sh.x + (i % SHIELD_COLS) * SHIELD_CELL;
          const cy = SHIELD_Y + Math.floor(i / SHIELD_COLS) * SHIELD_CELL;
          if (cx + SHIELD_CELL > x && cx < x + SAUCER_W && cy + SHIELD_CELL > y && cy < y + SAUCER_H) sh.cells[i] = 0;
        }
      }
    }
    if (g.fy + maxRow * CELL_Y + SAUCER_H >= RAIL_Y - HEAD_H) gameOver('The saucers landed in the makerspace.');
  }

  function alienFire(dt, alive) {
    g.boltTimer -= dt;
    if (g.boltTimer > 0 || g.bolts.length >= 3 + g.wave) return;
    const columns = [...new Set(alive.map((s) => s.col))];
    const col = columns[Math.floor(Math.random() * columns.length)];
    const shooter = alive.filter((s) => s.col === col).reduce((a, b) => (b.row > a.row ? b : a));
    g.bolts.push({ x: saucerX(shooter) + SAUCER_W / 2, y: saucerY(shooter) + SAUCER_H });
    g.boltTimer = Math.max(0.3, 1.25 - g.wave * 0.1) * rand(0.6, 1.4);
  }

  function moveBolts(dt) {
    const speed = BOLT_SPEED + g.wave * 10;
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
            sparks(b.x, tip, 5, '#d9a86c', 60);
            gone = true;
          }
        }
      }
      if (!gone && g.invulnerable <= 0 && tip > BEAM_Y && b.y < RAIL_Y && b.x + BOLT_W / 2 > headLeft && b.x - BOLT_W / 2 < headLeft + HEAD_W) {
        hitCutter();
        return;
      }
      if (!gone && tip >= RAIL_Y) {
        sparks(b.x, RAIL_Y, 4, '#c6ff4d', 50);
        gone = true;
      }
      if (gone) g.bolts.splice(i, 1);
    }
  }

  function hitCutter() {
    g.lives--;
    sparks(g.x, RAIL_Y - HEAD_H / 2, 40, LASER, 180);
    sparks(g.x, RAIL_Y - HEAD_H / 2, 20, '#c6ff4d', 140);
    g.bolts = [];
    g.invulnerable = INVULNERABLE;
    if (g.lives <= 0) gameOver('A saucer ray hit the laser cutter.');
    else announce(`Hit! ${g.lives} ${g.lives === 1 ? 'laser cutter' : 'laser cutters'} left.`);
  }

  function moveMother(dt, alive) {
    if (!g.mother) {
      g.motherTimer -= dt;
      if (g.motherTimer <= 0 && alive.length) {
        const dir = Math.random() < 0.5 ? 1 : -1;
        g.mother = { x: dir > 0 ? -MOTHER_W : W, dir, hp: MOTHER_HP, points: MOTHER_POINTS[Math.floor(Math.random() * MOTHER_POINTS.length)] };
      }
      return;
    }
    g.mother.x += g.mother.dir * MOTHER_SPEED * dt;
    if (g.mother.x > W + 4 || g.mother.x < -MOTHER_W - 4) {
      g.mother = null;
      g.motherTimer = rand(14, 24);
    }
  }

  function moveEffects(dt) {
    for (const p of g.sparks) {
      p.vy += 300 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    g.sparks = g.sparks.filter((p) => p.life > 0);
    for (const p of g.pieces) {
      p.vy += 220 * dt;
      p.dx += p.vx * dt;
      p.dy += p.vy * dt;
      p.rot += p.vr * dt;
      p.life -= dt * 0.9;
    }
    g.pieces = g.pieces.filter((p) => p.life > 0);
    for (const p of g.pops) {
      p.y -= 24 * dt;
      p.life -= dt;
    }
    g.pops = g.pops.filter((p) => p.life > 0);
  }

  function update(dt) {
    g.t += dt;
    g.invulnerable = Math.max(0, g.invulnerable - dt);
    g.bannerTime = Math.max(0, g.bannerTime - dt);

    const move = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    g.x = Math.min(W - HEAD_W / 2 - 4, Math.max(HEAD_W / 2 + 4, g.x + move * HEAD_SPEED * dt));

    let firing = false;
    if (g.overheated) {
      g.heat -= HEAT_DOWN * dt;
      if (g.heat <= HEAT_RESUME) g.overheated = false;
    } else if (keys.fire) {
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

    if (g.waveTimer > 0) {
      g.waveTimer -= dt;
      if (g.waveTimer <= 0) makeWave();
    } else {
      const alive = g.saucers.filter((s) => s.alive);
      if (!alive.length) {
        g.wave++;
        g.waveTimer = WAVE_PAUSE;
        g.bolts = [];
        g.mother = null;
        g.banner = 'WAVE CLEARED';
        g.bannerTime = WAVE_PAUSE;
        announce(`Wave cleared. Wave ${g.wave} is coming.`);
      } else {
        march(dt, alive);
        if (g.state !== 'playing') return;
        alienFire(dt, alive);
        moveMother(dt, alive);
      }
    }
    moveBolts(dt);
    moveEffects(dt);
  }

  function drawShields() {
    for (const sh of g.shields) {
      for (let i = 0; i < sh.cells.length; i++) {
        if (!sh.cells[i]) continue;
        const burnt = Math.min(1, sh.burn[i] / CELL_BURN);
        const col = i % SHIELD_COLS;
        const row = Math.floor(i / SHIELD_COLS);
        // Plywood grain: every other column a touch darker; burning chars it.
        ctx.fillStyle = burnt > 0 ? `rgb(${217 - burnt * 150} ${168 - burnt * 130} ${108 - burnt * 90})` : (col % 3 ? '#d9a86c' : '#c79558');
        ctx.fillRect(sh.x + col * SHIELD_CELL, SHIELD_Y + row * SHIELD_CELL, SHIELD_CELL, SHIELD_CELL);
      }
    }
  }

  function drawBolts() {
    for (const b of g.bolts) {
      for (const [width, color] of [[5, 'rgb(198 255 77 / .3)'], [2, '#c6ff4d']]) {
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
    const flicker = rand(0.8, 1.2);
    for (const [width, color] of [[10 * flicker, 'rgb(255 90 40 / .25)'], [4 * flicker, '#ff6a3d'], [1.5, '#fff6e0']]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(g.x, BEAM_Y);
      ctx.lineTo(g.x, g.beamEnd);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgb(255 246 200 / .9)';
    ctx.beginPath();
    ctx.arc(g.x, g.beamEnd, 3 * flicker, 0, TAU);
    ctx.fill();
  }

  function drawCutter() {
    const rail = ctx.createLinearGradient(0, RAIL_Y, 0, RAIL_Y + 8);
    rail.addColorStop(0, '#dfe5ea');
    rail.addColorStop(1, '#5d6871');
    ctx.fillStyle = rail;
    ctx.fillRect(0, RAIL_Y, W, 8);
    ctx.fillStyle = '#3a434b';
    for (let x = 16; x < W; x += 32) {
      ctx.beginPath();
      ctx.arc(x, RAIL_Y + 4, 1.5, 0, TAU);
      ctx.fill();
    }
    if (!g.saucers || (g.invulnerable > 0 && Math.floor(g.t * 10) % 2)) return;
    const x = g.x;
    const top = RAIL_Y - HEAD_H;
    ctx.fillStyle = '#2b3138';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(x + side * 12, RAIL_Y - 2, 4, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = LASER;
    ctx.beginPath();
    ctx.roundRect(x - HEAD_W / 2, top, HEAD_W, HEAD_H - 4, 5);
    ctx.fill();
    // The tube window shows the heat: dark when cold, red and then blinking when overheated.
    ctx.fillStyle = '#1b1f24';
    ctx.fillRect(x - HEAD_W / 2 + 5, top + 8, HEAD_W - 10, 7);
    const hot = g.overheated && Math.floor(g.t * 8) % 2 ? '#ffffff' : `rgb(255 ${Math.round(200 - g.heat * 170)} 60)`;
    ctx.fillStyle = hot;
    ctx.fillRect(x - HEAD_W / 2 + 6, top + 9, (HEAD_W - 12) * g.heat, 5);
    ctx.fillStyle = '#c9d3dc';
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
      drawSaucer(ctx, 0, 0, p.w, p.h, p.rim, g.t);
      // The cut edge, still glowing from the laser.
      ctx.strokeStyle = `rgb(255 138 61 / ${p.life})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p.cut, 0);
      ctx.lineTo(p.cut, p.h);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawHud() {
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillStyle = CREAM;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(`SCORE ${String(g.score ?? 0).padStart(6, '0')}`, 16, 20);
    ctx.textAlign = 'right';
    ctx.fillText(`BEST ${String(Math.max(best, g.score ?? 0)).padStart(6, '0')}`, W - 16, 20);
    if (!g.saucers) return;

    const y = RAIL_Y + 24;
    ctx.fillStyle = LASER;
    for (let i = 0; i < g.lives; i++) {
      ctx.beginPath();
      ctx.roundRect(16 + i * 24, y - 6, 18, 12, 3);
      ctx.fill();
    }
    ctx.fillText(`WAVE ${g.wave}`, W - 16, y);

    const barX = W / 2 - 60;
    ctx.textAlign = 'right';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillStyle = g.overheated ? '#ff5d73' : CREAM;
    ctx.fillText(g.overheated ? 'COOLING' : 'LASER TUBE', barX - 10, y);
    ctx.fillStyle = '#1b2329';
    ctx.fillRect(barX, y - 5, 120, 10);
    ctx.fillStyle = g.overheated ? '#ff5d73' : g.heat > 0.7 ? '#ffb000' : '#5fdc7a';
    ctx.fillRect(barX, y - 5, 120 * g.heat, 10);
    ctx.strokeStyle = CREAM;
    ctx.lineWidth = 1;
    ctx.strokeRect(barX + 0.5, y - 4.5, 119, 9);
  }

  function draw() {
    ctx.drawImage(bg, 0, 0, W, H);
    if (g.saucers) {
      drawShields();
      for (const s of g.saucers) {
        if (s.alive) drawSaucer(ctx, saucerX(s), saucerY(s), SAUCER_W, SAUCER_H, RIM_COLORS[s.row], g.t + s.col * 0.13);
      }
      if (g.mother) drawSaucer(ctx, g.mother.x, MOTHER_Y, MOTHER_W, MOTHER_H, LASER, g.t * 2);
      drawBolts();
      drawBeam();
    }
    drawCutter();
    if (g.saucers) {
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
        ctx.font = `italic bold 34px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillStyle = LASER;
        ctx.fillText(g.banner, W / 2 + 2, H / 2 - 38);
        ctx.fillStyle = CREAM;
        ctx.fillText(g.banner, W / 2, H / 2 - 40);
      }
    }
    drawHud();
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

  function showScreen(kicker, title, text, button) {
    screenKicker.textContent = kicker;
    screenTitle.textContent = title;
    screenText.textContent = text;
    startButton.hidden = !button;
    startButton.textContent = button ?? '';
    loadingBar.hidden = !tuning;
    screen.hidden = false;
  }

  function showTitle() {
    showScreen('1960-something, somewhere above Vienna', 'Attack of the flying saucers', 'Earth’s defense is a big wreck. Your laser cutter is not. Press Play on the radio.', 'Play');
  }

  const clock = (seconds) => {
    const s = Math.max(0, Math.floor(seconds || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };

  /** The radio shows what plays: the buttons that make sense now, the lamp, the dial, the time. */
  function updateRadio() {
    const songOn = song && !song.paused;
    const running = g.state === 'playing' || tuning;
    playButton.disabled = running && (songOn || !song);
    pauseButton.disabled = !running && !songOn;
    stopButton.disabled = g.state === 'title' && !songOn && !tuning && !(song?.currentTime > 0);
    radio.dataset.on = tuning ? 'tuning' : songOn || g.state === 'playing' ? 'on' : 'off';
    radioDisplay.textContent = tuning ? 'Tuning in…' : songOn ? 'DIY Spaceship' : g.state === 'paused' ? 'Paused' : 'DIY Radio';
    updateDial();
  }

  function updateDial() {
    const duration = song?.duration;
    if (!Number.isFinite(duration)) {
      radioTime.textContent = '0:00 / –:––';
      return;
    }
    if (document.activeElement !== dial) dial.value = String((song.currentTime / duration) * 1000);
    const text = `${clock(song.currentTime)} / ${clock(duration)}`;
    radioTime.textContent = text;
    dial.setAttribute('aria-valuetext', text);
  }

  function releaseKeys() {
    keys.left = keys.right = keys.fire = false;
  }

  function startGame() {
    tuning = false;
    if (g.state !== 'paused') newGame();
    g.state = 'playing';
    screen.hidden = true;
    announce(g.wave === 1 && g.score === 0 ? 'Wave 1. The saucers are coming.' : 'Back to cutting.');
    updateRadio();
    run();
  }

  /**
   * Play: the song and the game start together. A song still loading shows the loading state
   * on the radio and the screen; the game starts when the song does (or without it, if it
   * does not come).
   */
  function play() {
    if (lyricsDialog.open) lyricsDialog.close();
    if (!song) { startGame(); return; }
    const playing = song.play();
    if (song.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA) {
      playing.catch(() => {});
      startGame();
      return;
    }
    tuning = true;
    showScreen('Loading', 'Warming up the laser tube', 'Tuning in the song…', null);
    announce('Loading the song.');
    updateRadio();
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

  /** Pause: the song and the saucers wait, right where they are. */
  function pause() {
    song?.pause();
    if (tuning) {
      tuning = false;
      if (g.state === 'paused') showScreen('Intermission', 'Paused', 'The saucers wait for you. They are polite like that.', 'Play');
      else showTitle();
    }
    if (g.state === 'playing') {
      g.state = 'paused';
      releaseKeys();
      showScreen('Intermission', 'Paused', 'The saucers wait for you. They are polite like that.', 'Play');
      announce('Paused.');
    }
    updateRadio();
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
    g.saucers = null;
    showTitle();
    draw();
    updateRadio();
  }

  function gameOver(reason) {
    g.state = 'over';
    releaseKeys();
    const record = g.score > best;
    if (record) {
      best = g.score;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch { /* private mode */ }
    }
    const result = `${reason} You scored ${g.score} points and reached wave ${g.wave}.${record ? ' A new best!' : ''}`;
    showScreen('The end?', 'Game over', result, 'Cut again');
    announce(`Game over. ${result}`);
    updateRadio();
    startButton.focus();
  }

  startButton.addEventListener('click', play);
  playButton.addEventListener('click', play);
  pauseButton.addEventListener('click', pause);
  stopButton.addEventListener('click', stop);

  // The lyrics: opening them pauses the saucers, the song plays on.
  lyricsButton.addEventListener('click', () => {
    if (g.state === 'playing') {
      g.state = 'paused';
      releaseKeys();
      showScreen('Intermission', 'Paused', 'Reading the lyrics. The song plays on; Play brings the saucers back.', 'Play');
      updateRadio();
    }
    lyricsDialog.showModal();
  });

  // The dial: the song's progress, and dragging it moves through the song.
  dial.addEventListener('input', () => {
    if (Number.isFinite(song?.duration)) song.currentTime = (Number(dial.value) / 1000) * song.duration;
  });
  volume.addEventListener('input', () => {
    if (song) song.volume = Number(volume.value);
  });
  if (song) {
    for (const type of ['timeupdate', 'loadedmetadata', 'durationchange', 'seeked']) song.addEventListener(type, updateDial);
    for (const type of ['play', 'pause']) song.addEventListener(type, updateRadio);
    song.volume = Number(volume.value);
  }

  // Keys work anywhere on the page while the game runs, except in the lyrics. Space fires even
  // on a focused button; P or Escape pauses.
  window.addEventListener('keydown', (event) => {
    if (event.target.closest?.('dialog, input') || event.altKey || event.ctrlKey || event.metaKey) return;
    if (PAUSE_KEYS.has(event.key) && g.state === 'playing') {
      event.preventDefault();
      pause();
      startButton.focus();
      return;
    }
    const key = KEYS[event.key];
    if (key && g.state === 'playing') {
      event.preventDefault();
      keys[key] = true;
    }
  });
  window.addEventListener('keyup', (event) => {
    const key = KEYS[event.key];
    if (key) keys[key] = false;
  });
  window.addEventListener('blur', releaseKeys);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (g.state === 'playing' || tuning)) pause();
  });

  // The touch pad: hold a button to move or fire. preventDefault keeps the focus where it is.
  for (const button of root.querySelectorAll('[data-hold]')) {
    const key = button.dataset.hold;
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      if (g.state !== 'playing') return;
      keys[key] = true;
      button.setPointerCapture(event.pointerId);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(type, () => { keys[key] = false; });
    }
    button.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  showTitle();
  updateRadio();
  draw();
  // The canvas only uses the headline font once it has loaded: draw again then.
  document.fonts?.ready.then(() => { if (g.state !== 'playing') draw(); });
}

const root = document.querySelector('[data-game-root]');
if (root) initGame(root);
