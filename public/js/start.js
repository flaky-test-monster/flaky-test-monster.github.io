/**
 * The terminal start page (start.html, an unlisted experiment): a menu to walk with the
 * keyboard, and the Flaky Test Monster as ASCII 3D (ascii-monster.js) to turn with the mouse, a
 * finger or the arrow keys. The menu is plain links, so the page works without any of this.
 */

import { GLYPHS, REGIONS_X, REGIONS_Y, createAsciiRenderer, decodeMesh } from './ascii-monster.js';
import { installApp, setUpApp } from './install.js';
import { createTerminal } from './terminal.js';

const MESH_URL = new URL('../media/monster/flaky.mesh', import.meta.url);
const FRAME_MS = 1000 / 30;
/** The swaying: how far to each side, up and down (radians), and how long there and back. */
const SWAY_YAW = 0.7;
const SWAY_PITCH = 0.1;
const SWAY_MS = 11000;
/** How much of the way back to the sway is made up per second after the monster was turned. */
const EASE_PER_SECOND = 2.5;
/** Where it stands when it does not move: a little to the side, so it is not flat. */
const STILL = { yaw: -0.45, pitch: 0.12 };
/** Turning by hand: radians per pixel dragged, and per second a key is held. */
const DRAG_SPEED = 0.009;
const KEY_SPEED = 2.2;
const PITCH_LIMIT = 1.2;
/** A tap on a key turns at least this long, so it shows. */
const KEY_MIN_SECONDS = 0.05;
/** How much of its speed the monster keeps per second after a throw. */
const SPIN_KEPT = 0.08;
/** The canvas size glyphs are measured at. */
const MEASURE_FONT_PX = 48;
const MEASURE_CHARS = 100;

const $ = (id) => document.getElementById(id);
const links = [...document.querySelectorAll('#menu a')];
const stage = $('stage');
const picture = $('monster');
const swayButton = $('sway');
const linesButton = $('lines');
/** The monster is drawn in lines; ?filled in the address opens it filled in, so either look can
 * be linked to. */
const FILLED_PARAM = 'filled';

// ---- The menu ----

let selected = 0;

/** Highlights a page; with focus, Enter opens it and screen readers read it. */
function select(index, focus = true) {
  selected = (index + links.length) % links.length;
  links.forEach((link, i) => link.classList.toggle('selected', i === selected));
  if (focus) links[selected].focus();
}

links.forEach((link, i) => {
  link.addEventListener('focus', () => select(i, false));
  // The highlight follows the mouse, so there is only ever one.
  link.addEventListener('pointerenter', (event) => {
    if (event.pointerType !== 'mouse') return;
    if (links.includes(document.activeElement)) select(i);
    else select(i, false);
  });
});
select(0, false);

// ---- The monster ----

const view = { ...STILL };
/** Radians per second, from a throw. */
const spin = { yaw: 0, pitch: 0 };
/** Arrow keys held down: name to the direction it turns, as [yaw, pitch]. */
const held = new Map();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
let swaying = !calm.matches;
let swayTime = 0;
let drag = null;
let draw = null;
let mesh = null;
let lines = !new URLSearchParams(location.search).has(FILLED_PARAM);
let lastFrame = 0;
let frameRequest = 0;

const clampPitch = (pitch) => Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, pitch));

/** Lets the monster sway on its own, or holds it where it is. */
function setSwaying(on) {
  swaying = on;
  if (on) {
    spin.yaw = spin.pitch = 0;
    // The short way back to the front.
    view.yaw = Math.atan2(Math.sin(view.yaw), Math.cos(view.yaw));
  }
  $('sway-label').textContent = on ? 'hold still' : 'let it sway';
  wake();
}

/** Draws the monster as lines only, or filled in. */
function setLines(on) {
  lines = on;
  $('lines-label').textContent = on ? 'fill it in' : 'only lines';
  const url = new URL(location.href);
  if (on) url.searchParams.delete(FILLED_PARAM);
  else url.searchParams.set(FILLED_PARAM, '');
  history.replaceState(history.state, '', url);
  layout();
}

/** Turns the view on by some seconds; says whether anything still moves. */
function advance(seconds) {
  if (drag) return true;
  if (held.size) {
    for (const [yaw, pitch] of held.values()) turn(yaw * KEY_SPEED * seconds, pitch * KEY_SPEED * seconds);
    return true;
  }
  if (swaying) {
    swayTime += seconds * 1000;
    const phase = (swayTime / SWAY_MS) * 2 * Math.PI;
    const ease = 1 - Math.exp(-EASE_PER_SECOND * seconds);
    view.yaw += (Math.sin(phase) * SWAY_YAW - view.yaw) * ease;
    view.pitch += (Math.sin(phase * 2) * SWAY_PITCH + SWAY_PITCH - view.pitch) * ease;
    return true;
  }
  turn(spin.yaw * seconds, spin.pitch * seconds);
  const kept = SPIN_KEPT ** seconds;
  spin.yaw *= kept;
  spin.pitch *= kept;
  return Math.hypot(spin.yaw, spin.pitch) > 0.02;
}

function turn(yaw, pitch) {
  view.yaw += yaw;
  view.pitch = clampPitch(view.pitch + pitch);
}

function frame(now) {
  frameRequest = 0;
  if (!draw || terminal.isOpen()) return;
  const elapsed = now - lastFrame;
  let moving = true;
  if (elapsed >= FRAME_MS - 2) {
    lastFrame = now;
    // After a pause (a tab in the background), go on from where it was.
    moving = advance(Math.min(elapsed, 100) / 1000);
    picture.textContent = draw(view);
  }
  if (moving) wake();
}

/** Draws again, and keeps drawing while something moves. */
function wake() {
  if (!frameRequest) frameRequest = requestAnimationFrame(frame);
}

/** How much ink each glyph has in each region of its cell, in the page's own font. */
function measureGlyphs(style, cellWidth, cellHeight) {
  const zoom = MEASURE_FONT_PX / parseFloat(style.fontSize);
  const width = Math.round(cellWidth * zoom);
  const height = Math.round(cellHeight * zoom);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  context.font = `${style.fontWeight} ${MEASURE_FONT_PX}px ${style.fontFamily}`;
  context.textBaseline = 'alphabetic';
  const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = context.measureText('M');
  const baseline = (height + ascent - descent) / 2;
  const ink = [...GLYPHS].map((glyph) => {
    context.clearRect(0, 0, width, height);
    context.fillText(glyph, 0, baseline);
    const { data } = context.getImageData(0, 0, width, height);
    const regions = new Float32Array(REGIONS_X * REGIONS_Y);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        regions[Math.floor((y / height) * REGIONS_Y) * REGIONS_X + Math.floor((x / width) * REGIONS_X)] += data[(y * width + x) * 4 + 3];
      }
    }
    return regions;
  });
  // Even the fullest glyph leaves paper around it: call the most ink there is white.
  const most = Array.from({ length: REGIONS_X * REGIONS_Y }, (_, r) => Math.max(...ink.map((regions) => regions[r])) || 1);
  return ink.map((regions) => regions.map((value, r) => value / most[r]));
}

/** Makes the renderer for as many characters as fit the pane. */
function layout() {
  if (!mesh || !stage.clientWidth || !stage.clientHeight) return;
  const style = getComputedStyle(picture);
  const probe = document.createElement('span');
  probe.textContent = 'M'.repeat(MEASURE_CHARS);
  probe.style.cssText = 'position:absolute;visibility:hidden;white-space:pre';
  picture.append(probe);
  const cellWidth = probe.getBoundingClientRect().width / MEASURE_CHARS;
  probe.remove();
  const cellHeight = parseFloat(style.lineHeight);
  draw = createAsciiRenderer(mesh, {
    columns: Math.floor(stage.clientWidth / cellWidth),
    rows: Math.floor(stage.clientHeight / cellHeight),
    cellAspect: cellHeight / cellWidth,
  }, measureGlyphs(style, cellWidth, cellHeight), lines);
  picture.textContent = draw(view);
  wake();
}

stage.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || !draw) return;
  drag = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
  spin.yaw = spin.pitch = 0;
  if (swaying) setSwaying(false);
  stage.setPointerCapture(event.pointerId);
  stage.classList.add('dragging');
  wake();
});
stage.addEventListener('pointermove', (event) => {
  if (event.pointerId !== drag?.id) return;
  const yaw = (event.clientX - drag.x) * DRAG_SPEED;
  const pitch = (event.clientY - drag.y) * DRAG_SPEED;
  const seconds = Math.max(1, event.timeStamp - drag.time) / 1000;
  turn(yaw, pitch);
  spin.yaw = (spin.yaw + yaw / seconds) / 2;
  spin.pitch = (spin.pitch + pitch / seconds) / 2;
  Object.assign(drag, { x: event.clientX, y: event.clientY, time: event.timeStamp });
});
/** Lets go; the monster keeps turning if it was thrown rather than put down. */
function drop(event) {
  if (event.pointerId !== drag?.id) return;
  if (calm.matches || event.type === 'pointercancel' || event.timeStamp - drag.time > 80) spin.yaw = spin.pitch = 0;
  drag = null;
  stage.classList.remove('dragging');
  wake();
}
stage.addEventListener('pointerup', drop);
stage.addEventListener('pointercancel', drop);

swayButton.addEventListener('click', () => setSwaying(!swaying));
linesButton.addEventListener('click', () => setLines(!lines));

// ---- The terminal ----

const terminal = createTerminal({
  section: $('terminal'),
  pages: links.map((link) => ({
    name: link.querySelector('.name').textContent,
    href: link.getAttribute('href'),
    about: link.querySelector('.about').textContent,
  })),
  monster: () => picture.textContent,
  install: installApp,
  onToggle(open) {
    held.clear();
    if (open) return;
    select(selected);
    wake();
  },
});
$('terminal-open').addEventListener('click', terminal.toggle);
$('terminal-close').addEventListener('click', terminal.toggle);
$('terminal-open').hidden = false;

// ---- The app ----

setUpApp((available) => { $('install').hidden = !available; });
$('install').addEventListener('click', installApp);

// ---- The keyboard ----

/** Holds a turning key down until keyup. */
function hold(key, direction) {
  if (!draw || held.has(key)) return;
  if (swaying) setSwaying(false);
  spin.yaw = spin.pitch = 0;
  held.set(key, direction);
  turn(direction[0] * KEY_SPEED * KEY_MIN_SECONDS, direction[1] * KEY_SPEED * KEY_MIN_SECONDS);
  wake();
}

addEventListener('keydown', (event) => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const { key } = event;
  // Escape also closes an input method's suggestions; that one is not for the page.
  if (key === 'Escape' && !event.isComposing) {
    event.preventDefault();
    if (!event.repeat) terminal.toggle();
    return;
  }
  if (terminal.isOpen()) return;
  const onControl = document.activeElement?.tagName === 'BUTTON';
  if (key === 'ArrowLeft') hold(key, [-1, 0]);
  else if (key === 'ArrowRight') hold(key, [1, 0]);
  else if (key === 'ArrowUp' && event.shiftKey) hold(key, [0, -1]);
  else if (key === 'ArrowDown' && event.shiftKey) hold(key, [0, 1]);
  // Without anything focused yet, the first arrow key picks up the highlighted page.
  else if (key === 'ArrowUp') select(selected - 1);
  else if (key === 'ArrowDown') select(links.includes(document.activeElement) ? selected + 1 : selected);
  else if (key === 'Home') select(0);
  else if (key === 'End') select(links.length - 1);
  else if (links[Number(key) - 1]) select(Number(key) - 1);
  else if (key === ' ' && !onControl && draw) { if (!event.repeat) setSwaying(!swaying); }
  else if (key.toLowerCase() === 'l' && draw) { if (!event.repeat) setLines(!lines); }
  else if (key.toLowerCase() === 'i' && !$('install').hidden) { if (!event.repeat) installApp(); }
  else if (key === 'Enter' && document.activeElement === document.body) links[selected].click();
  else return;
  event.preventDefault();
});
addEventListener('keyup', (event) => held.delete(event.key));
addEventListener('blur', () => held.clear());

// ---- Start ----

try {
  const response = await fetch(MESH_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  mesh = decodeMesh(await response.arrayBuffer());
  new ResizeObserver(layout).observe(stage);
  setSwaying(swaying);
  setLines(lines);
  swayButton.hidden = linesButton.hidden = false;
} catch (err) {
  console.error('The monster did not load:', err);
  $('stage-note').textContent = 'The monster did not load. Flaky, as ever: reload the page to try again.';
  $('stage-note').hidden = false;
  picture.hidden = true;
}
