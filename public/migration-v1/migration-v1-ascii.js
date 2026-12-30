/**
 * The ASCII screen of migration-v1/index.html. Things are drawn as light into a buffer with 2 x 3 samples
 * per character; each character is then the one whose shape is closest to its six samples.
 * That is what makes slow movement look smooth: a line that crosses a cell goes through
 * several characters on its way instead of jumping from cell to cell. WebGL puts the
 * characters on the canvas, without WebGL a 2D canvas does. Normally they are
 * hard: each pixel is either the color of its character or black. With setGlow() they are
 * antialiased and have a soft glow (only WebGL draws the glow itself).
 */

/** Characters to choose from; the first must be the space. */
const GLYPHS = " .'`,:;-_~=+*^\"/\|()<>!ilvxcoszea0%&8#@$";
const ACROSS = 2;
const DOWN = 3;
/** Steps of brightness each sample is rounded to when looking up a character. */
const LEVELS = 5;
const FONT = "ui-monospace, 'SF Mono', SFMono-Regular, Menlo, Consolas, 'DejaVu Sans Mono', monospace";
/** Font size in CSS pixels, on phones and elsewhere, and the most columns worth computing. */
const FONT_SMALL = 8.5;
const FONT_LARGE = 10.5;
const MAX_COLUMNS = 260;
/** The most canvas pixels per CSS pixel. Up to here the canvas has exactly the pixels of the
 *  display: scaling it would make the hard edges uneven. */
const MAX_DENSITY = 4;
/** The same with the glow, which costs a lot more per pixel and has no hard edges to keep. */
const MAX_DENSITY_GLOW = 2;
/** A pixel belongs to a character from this part of its strongest pixel on. It is measured per
 *  character, so that the thin ones do not vanish at small sizes. */
const INK_FROM = 0.5;
/** How fast the trails behind the sparks fade, per second. */
const TRAIL_FADE = 3.4;
/** Slower than this per frame on average (seconds), the characters get larger. Above 1/30, so
 *  that a display held at 30 frames a second to save power keeps its detail. */
const SLOW_FRAME = 0.04;
const MAX_COARSE = 1.8;

const TAU = Math.PI * 2;

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
uniform sampler2D cells;   // color, and the character's number in alpha
uniform sampler2D light;   // the same, read smoothly for the glow
uniform sampler2D glyphs;
uniform ivec2 cell;        // size of a character in pixels
uniform float canvasHeight;
uniform bool glowing;
out vec4 result;
void main() {
  // Whole numbers only, so that every pixel of a character lands on one pixel of the canvas.
  ivec2 at = ivec2(gl_FragCoord.x, canvasHeight - gl_FragCoord.y);
  vec4 here = texelFetch(cells, at / cell, 0);
  int glyph = int(here.a * 255.0 + 0.5);
  ivec2 inside = at % cell;
  float ink = texelFetch(glyphs, ivec2(glyph * cell.x + inside.x, inside.y), 0).r;
  result = vec4(here.rgb * ink, 1.0);
  if (!glowing) return;
  vec2 middle = vec2(gl_FragCoord.x, canvasHeight - gl_FragCoord.y) / vec2(cell);
  vec2 grid = vec2(textureSize(light, 0));
  vec3 glow = vec3(0.0);
  for (int i = 0; i < 12; i++) {
    float turn = float(i) * 2.39996;
    float reach = 0.7 + float(i) * 0.3;
    vec2 offset = vec2(cos(turn) * reach * 1.7, sin(turn) * reach);
    glow += texture(light, (middle + offset) / grid).rgb * (1.0 - float(i) / 14.0);
  }
  result.rgb = result.rgb * 1.12 + glow * glow * 0.012 + glow * 0.012;
}`;

/** How far the center of a flower moves when it looks to the side, as a part of its radius. */
const LOOK_SHIFT = 0.42;

/** @param {HTMLCanvasElement} canvas */
export function createScreen(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
  const flat = gl ? null : canvas.getContext('2d', { alpha: false });
  const atlas = document.createElement('canvas');
  const lookup = new Uint8Array(LEVELS ** (ACROSS * DOWN));

  let coarse = 1; // grows on slow machines
  let slow = 0;
  let columns = 0, rows = 0, cellWidth = 0, cellHeight = 0;
  let across = 0, down = 0; // size of the light buffers
  let scaleX = 1, scaleY = 1; // CSS pixels to samples
  let scene, trail, cells;
  let ink; // the atlas as numbers: how much of a character is in each pixel, 0 to 255
  let picture; // the pixels of the 2D canvas
  let where = null; // WebGL uniform locations
  let glowing = false;
  let lastSize = null; // what resize() was called with

  // ---------------- characters

  /** Makes every pixel of the atlas black or white: canvas text is always antialiased. */
  function harden(pixels) {
    for (let i = 0; i < GLYPHS.length; i++) {
      const spots = [];
      for (let y = 0; y < cellHeight; y++) {
        for (let x = 0; x < cellWidth; x++) spots.push(y * atlas.width + i * cellWidth + x);
      }
      const most = spots.reduce((max, spot) => Math.max(max, pixels[spot * 4]), 0);
      for (const spot of spots) {
        pixels.fill(most && pixels[spot * 4] >= most * INK_FROM ? 255 : 0, spot * 4, spot * 4 + 3);
      }
    }
  }

  /** Draws the characters into the atlas and works out which one fits which samples. */
  function prepareGlyphs() {
    atlas.width = cellWidth * GLYPHS.length;
    atlas.height = cellHeight;
    const pen = atlas.getContext('2d', { willReadFrequently: true });
    pen.fillStyle = '#000';
    pen.fillRect(0, 0, atlas.width, atlas.height);
    pen.fillStyle = '#fff';
    pen.font = `600 ${cellHeight / 1.08}px ${FONT}`;
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    for (let i = 0; i < GLYPHS.length; i++) {
      pen.save();
      pen.beginPath();
      pen.rect(i * cellWidth, 0, cellWidth, cellHeight);
      pen.clip();
      pen.fillText(GLYPHS[i], (i + 0.5) * cellWidth, cellHeight * 0.54);
      pen.restore();
    }
    const image = pen.getImageData(0, 0, atlas.width, atlas.height);
    if (!glowing) {
      harden(image.data);
      pen.putImageData(image, 0, 0);
    }
    ink = Uint8Array.from({ length: atlas.width * atlas.height }, (_, i) => image.data[i * 4]);
    const shapes = Array.from(GLYPHS, (_, i) => {
      const shape = new Float32Array(ACROSS * DOWN);
      for (let y = 0; y < cellHeight; y++) {
        for (let x = 0; x < cellWidth; x++) {
          const part = Math.floor((y * DOWN) / cellHeight) * ACROSS + Math.floor((x * ACROSS) / cellWidth);
          shape[part] += ink[y * atlas.width + i * cellWidth + x];
        }
      }
      return shape;
    });
    // Even the fullest character leaves most of its cell black: stretch to the full range.
    const most = Math.max(...shapes.map((shape) => Math.max(...shape)));
    for (const shape of shapes) for (let k = 0; k < shape.length; k++) shape[k] /= most;
    for (let key = 0; key < lookup.length; key++) {
      let best = 0;
      let bestDistance = Infinity;
      for (let i = 0; i < shapes.length; i++) {
        let distance = 0;
        let rest = key;
        for (let k = 0; k < ACROSS * DOWN; k++) {
          const wanted = (rest % LEVELS) / (LEVELS - 1);
          rest = Math.floor(rest / LEVELS);
          distance += (wanted - shapes[i][k]) ** 2;
        }
        if (distance < bestDistance) { bestDistance = distance; best = i; }
      }
      lookup[key] = best;
    }
  }

  // ---------------- WebGL

  function prepareGl() {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return;
      throw new Error(gl.getProgramInfoLog(program) || 'The shader did not link.');
    }
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    where = Object.fromEntries(['cells', 'light', 'glyphs', 'cell', 'canvasHeight', 'glowing']
      .map((name) => [name, gl.getUniformLocation(program, name)]));
    [gl.NEAREST, gl.LINEAR, gl.NEAREST].forEach((filter, unit) => {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
    gl.uniform1i(where.cells, 0);
    gl.uniform1i(where.light, 1);
    gl.uniform1i(where.glyphs, 2);
  }

  function sizeGl() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2i(where.cell, cellWidth, cellHeight);
    gl.uniform1f(where.canvasHeight, canvas.height);
    gl.uniform1i(where.glowing, glowing ? 1 : 0);
    gl.activeTexture(gl.TEXTURE2);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas);
  }

  if (gl) {
    prepareGl();
    canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); where = null; });
    canvas.addEventListener('webglcontextrestored', () => { prepareGl(); sizeGl(); });
  }

  // ---------------- light

  /** Adds light at a point, shared between the four samples around it. */
  function add(buffer, x, y, r, g, b) {
    const left = Math.floor(x);
    const top = Math.floor(y);
    if (left < 0 || top < 0 || left >= across - 1 || top >= down - 1) return;
    const fx = x - left;
    const fy = y - top;
    const i = (top * across + left) * 3;
    const j = i + across * 3;
    const a = (1 - fx) * (1 - fy), c = fx * (1 - fy), d = (1 - fx) * fy, e = fx * fy;
    buffer[i] += r * a; buffer[i + 1] += g * a; buffer[i + 2] += b * a;
    buffer[i + 3] += r * c; buffer[i + 4] += g * c; buffer[i + 5] += b * c;
    buffer[j] += r * d; buffer[j + 1] += g * d; buffer[j + 2] += b * d;
    buffer[j + 3] += r * e; buffer[j + 4] += g * e; buffer[j + 5] += b * e;
  }

  /**
   * How bright a flower is at a point inside it, or -1 where it has a gap. (u, v) runs from
   * -1 to 1 over the flower, v downward.
   */
  function petal(kind, petals, u, v, r) {
    if (kind === 4) { // tulip, from the side
      const y = (v + 1) / 2;
      const w = 0.82 * Math.sin(Math.PI * (0.24 + 0.72 * y)) ** 0.7;
      const x = u / w;
      const side = Math.abs(x);
      if (side > 1 || y < 0.2 * Math.abs(Math.sin(x * Math.PI * 1.5 + Math.PI / 2 + Math.PI / 2))) return -1;
      const middle = side < 0.5 * Math.sin(Math.PI * Math.min(1, 0.25 + y * 0.6));
      return middle ? 0.35 + 0.65 * (1 - y) + (side < 0.06 ? -0.3 : 0) : 0.1 + 0.45 * side * (1.1 - y * 0.6);
    }
    const angle = Math.atan2(v, u) / TAU + 0.5;
    /** 0 on the middle line of the nearest of n petals, 1 halfway to the next. */
    const off = (n, shift = 0) => Math.abs((((angle * n + shift) % 1) + 1) % 1 - 0.5) * 2;
    if (kind === 1) { // rose: petals wound in a spiral
      if (r > 1 - 0.07 * (1 - Math.cos(angle * TAU * 5)) * 0.8) return -1;
      const turn = r * 3.4 - angle;
      const along = turn - Math.floor(turn);
      return 0.05 + 0.95 * along ** 2.4 * (0.82 + 0.18 * Math.cos(angle * TAU * 3 + Math.floor(turn) * 2));
    }
    if (kind === 2) { // dahlia: three rings of pointed petals
      let inner = 0;
      for (let ring = 0; ring < 3; ring++) {
        const outer = 0.4 + ring * 0.3;
        const gap = off(8 + ring * 3, ring * 0.5);
        const tip = outer * (1 - 0.3 * gap ** 1.6);
        if (r < tip) return Math.max(0.06, (0.08 + 0.92 * Math.max(0, (r - inner * 0.7) / (outer - inner * 0.7)) ** 2) * (1 - 0.55 * gap ** 3));
        inner = outer;
      }
      return -1;
    }
    if (kind === 3) { // dandelion clock: rays with a tuft at each end
      if (r < 0.13) return 1;
      if (r > 0.8) return off(18) < 0.5 && r < 0.98 ? 1 : -1;
      if (r > 0.5 && r < 0.62 && off(12, 0.5) < 0.42) return 0.85;
      return off(18) < 0.1 / r ? 0.36 : -1;
    }
    if (kind === 5) { // lily: six pointed petals with a bright rib
      const q = r;
      const gap = off(6);
      if (r < 0.1) return 1;
      const w = (1 - q) ** 0.62 * Math.min(1, 0.45 + q * 1.5);
      if (gap > w) return -1;
      return gap < 0.09 / (r + 0.2) ? 1 : 0.14 + 0.75 * (gap / w) ** 2 + 0.1 * q;
    }
    // Daisy
    if (r < 0.25) return 0.42 + 0.5 * (Math.sin(u * 34) * Math.sin(v * 34) > 0 ? 1 : 0);
    const q = (r - 0.25) / 0.75;
    const w = q > 0.5 ? Math.sqrt(1 - ((q - 0.5) / 0.5) ** 2) : 0.62 + 0.38 * (q / 0.5);
    const gap = off(petals);
    if (gap > w * 0.76) return -1;
    return (0.12 + 0.88 * q ** 1.2) * (gap < 0.16 && q < 0.75 ? 0.5 : 1);
  }

  const screen = {
    /**
     * @param {number} width @param {number} height size of the window in CSS pixels
     * @param {number} [density] pixels of the canvas for each of them; a video sets its own
     */
    resize(width, height, density) {
      lastSize = [width, height, density];
      density ??= Math.min(devicePixelRatio || 1, glowing ? MAX_DENSITY_GLOW : MAX_DENSITY);
      let size = (width < 700 ? FONT_SMALL : FONT_LARGE) * coarse;
      size = Math.max(size, width / MAX_COLUMNS / 0.6);
      cellWidth = Math.max(4, Math.round(size * 0.6 * density));
      cellHeight = Math.max(7, Math.round(size * 1.08 * density));
      canvas.width = Math.round(width * density);
      canvas.height = Math.round(height * density);
      columns = Math.ceil(canvas.width / cellWidth);
      rows = Math.ceil(canvas.height / cellHeight);
      across = columns * ACROSS;
      down = rows * DOWN;
      scaleX = (ACROSS * density) / cellWidth;
      scaleY = (DOWN * density) / cellHeight;
      scene = new Float32Array(across * down * 3);
      trail = new Float32Array(across * down * 3);
      cells = new Uint8Array(columns * rows * 4);
      prepareGlyphs();
      if (flat) picture = flat.createImageData(canvas.width, canvas.height);
      if (where) sizeGl();
    },

    /**
     * Chooses between hard characters and antialiased ones with a glow, at any time.
     * @param {boolean} on
     */
    setGlow(on) {
      glowing = on;
      // Hard edges, also where the canvas does not have exactly the pixels of the display.
      canvas.style.imageRendering = on ? 'auto' : 'pixelated';
      if (lastSize) screen.resize(...lastSize);
    },

    /**
     * Makes the characters larger when the machine cannot keep up.
     * @param {number} seconds the last frame took
     * @returns {boolean} whether the screen needs a resize()
     */
    adapt(seconds) {
      // A long gap is a hidden tab or a hiccup, not a slow machine.
      if (seconds > 0.25) return false;
      slow += (seconds - slow) * 0.015;
      if (slow < SLOW_FRAME || coarse >= MAX_COARSE) return false;
      coarse *= 1.2;
      slow = 0;
      return true;
    },

    begin(dt) {
      scene.fill(0);
      const keep = Math.exp(-TRAIL_FADE * dt);
      for (let i = 0; i < trail.length; i++) trail[i] = trail[i] > 0.004 ? trail[i] * keep : 0;
      screen.deposit = Math.min(1, dt * 10);
    },

    dot(x, y, r, g, b, light) {
      add(scene, x * scaleX, y * scaleY, r * light, g * light, b * light);
    },

    /** A spark: a bright point that leaves a fading trail. */
    ember(x, y, r, g, b, light) {
      const left = light * screen.deposit;
      add(scene, x * scaleX, y * scaleY, r * light, g * light, b * light);
      add(trail, x * scaleX, y * scaleY, r * left, g * left, b * left);
    },

    /** A line from (x0, y0) to (x2, y2), bent toward (x1, y1). */
    curve(x0, y0, x1, y1, x2, y2, r, g, b, light) {
      const steps = Math.ceil(Math.hypot((x2 - x0) * scaleX, (y2 - y0) * scaleY)) + 1;
      for (let i = 0; i <= steps; i++) {
        const p = i / steps;
        const q = 1 - p;
        screen.dot(q * q * x0 + 2 * q * p * x1 + p * p * x2, q * q * y0 + 2 * q * p * y1 + p * p * y2, r, g, b, light);
      }
    },

    /** A line like curve() in gray, that does not add up where it crosses others: it is never brighter than light. */
    mist(x0, y0, x1, y1, x2, y2, light) {
      const steps = Math.ceil(Math.hypot((x2 - x0) * scaleX, (y2 - y0) * scaleY)) + 1;
      for (let i = 0; i <= steps; i++) {
        const p = i / steps;
        const q = 1 - p;
        const px = Math.round((q * q * x0 + 2 * q * p * x1 + p * p * x2) * scaleX);
        const py = Math.round((q * q * y0 + 2 * q * p * y1 + p * p * y2) * scaleY);
        if (px < 0 || py < 0 || px >= across || py >= down) continue;
        const at = (py * across + px) * 3;
        for (let k = 0; k < 3; k++) scene[at + k] = Math.max(scene[at + k], light);
      }
    },

    /** A leaf from (x, y) to (x + dx, y + dy): two edges and a fainter rib. */
    leaf(x, y, dx, dy, r, g, b, light) {
      const bulge = 0.34;
      for (const side of [-1, 0, 1]) {
        const cx = x + dx * 0.5 - dy * bulge * side;
        const cy = y + dy * 0.5 + dx * bulge * side;
        screen.curve(x, y, cx, cy, x + dx, y + dy, r, g, b, light * (side ? 1 : 0.4));
      }
    },

    /**
     * A flower head, over whatever is behind it. turn squeezes it sideways, as when it is
     * turned: 1 faces the viewer, 0 is edge-on, -1 faces away. A flower with a heart color
     * has a center of that color, core wide, and hides what is behind its gaps. The center
     * stands out, so it moves to where the flower looks (lookX, lookY, -1 to 1). One that is
     * painted has the color paint from the middle out to filled, in radii, and r, g, b beyond.
     */
    flower({ kind, petals, heart, core, lookX = 0, lookY = 0, paint, filled = 0 }, x, y, radius, angle, squash, r, g, b, light, turn = 1) {
      if (radius < 2) return;
      const facing = (turn < 0 ? -1 : 1) * Math.max(0.16, Math.abs(turn));
      const cx = x * scaleX;
      const cy = (kind === 4 ? y - radius * 0.8 : y) * scaleY;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const left = Math.max(0, Math.floor(cx - radius * scaleX));
      const right = Math.min(across - 1, Math.ceil(cx + radius * scaleX));
      const top = Math.max(0, Math.floor(cy - radius * scaleY));
      const bottom = Math.min(down - 1, Math.ceil(cy + radius * scaleY));
      const cover = Math.min(1, light * 1.4);
      for (let py = top; py <= bottom; py++) {
        const dy = (py - cy) / scaleY / radius;
        for (let px = left; px <= right; px++) {
          const dx = (px - cx) / scaleX / radius / facing;
          const u = dx * cos + dy * sin;
          const v = (dy * cos - dx * sin) / squash;
          const away = Math.sqrt(u * u + v * v);
          if (kind === 4 ? Math.abs(u) > 1 || Math.abs(v) > 1 : away > 1) continue;
          let shade = petal(kind, petals, u, v, away);
          const i = (py * across + px) * 3;
          if (heart) {
            const off = lookX || lookY ? Math.hypot(dx - lookX * LOOK_SHIFT, dy / squash - lookY * LOOK_SHIFT) : away;
            if (off < core) {
              const glow = 1.05 - 0.35 * (off / core) ** 2;
              for (let k = 0; k < 3; k++) scene[i + k] = heart[k] * glow;
              continue;
            }
            shade = shade < 0 ? 0 : Math.max(shade, 0.7);
          }
          if (shade < 0) continue;
          const lit = shade * light;
          const painted = paint && away < filled;
          scene[i] += ((painted ? paint[0] : r) * lit - scene[i]) * cover;
          scene[i + 1] += ((painted ? paint[1] : g) * lit - scene[i + 1]) * cover;
          scene[i + 2] += ((painted ? paint[2] : b) * lit - scene[i + 2]) * cover;
        }
      }
    },

    /**
     * A picture over whatever is behind it.
     * @param {number} left @param {number} top @param {number} width @param {number} height
     *   where it is, in CSS pixels
     * @param {(across: number, down: number) => Float32Array} draw gives it in samples: red,
     *   green, blue (already as strong as they are covered) and how much is covered
     */
    picture(left, top, width, height, draw) {
      const wide = Math.max(1, Math.round(width * scaleX));
      const high = Math.max(1, Math.round(height * scaleY));
      const [x0, y0] = [Math.round(left * scaleX), Math.round(top * scaleY)];
      if (x0 >= across || x0 + wide <= 0) return;
      const pixels = draw(wide, high);
      for (let y = Math.max(0, -y0); y < high && y0 + y < down; y++) {
        for (let x = Math.max(0, -x0); x < wide && x0 + x < across; x++) {
          const from = (y * wide + x) * 4;
          const behind = 1 - pixels[from + 3];
          if (behind === 1) continue;
          const i = ((y0 + y) * across + x0 + x) * 3;
          for (let k = 0; k < 3; k++) scene[i + k] = scene[i + k] * behind + pixels[from + k];
        }
      }
    },

    /** Turns the light into characters and shows them. */
    end() {
      const samples = ACROSS * DOWN;
      const seen = new Float32Array(samples);
      let out = 0;
      for (let row = 0; row < rows; row++) {
        for (let column = 0; column < columns; column++, out += 4) {
          let r = 0, g = 0, b = 0, most = 0;
          for (let k = 0; k < samples; k++) {
            const i = ((row * DOWN + ((k / ACROSS) | 0)) * across + column * ACROSS + (k % ACROSS)) * 3;
            const sr = scene[i] + trail[i];
            const sg = scene[i + 1] + trail[i + 1];
            const sb = scene[i + 2] + trail[i + 2];
            r += sr; g += sg; b += sb;
            const light = Math.max(sr, sg, sb);
            seen[k] = light;
            if (light > most) most = light;
          }
          if (most < 0.035) {
            cells[out] = cells[out + 1] = cells[out + 2] = cells[out + 3] = 0;
            continue;
          }
          // The shape comes from how the samples compare, the weight from how bright they are.
          const bright = Math.min(1, most);
          const gain = bright ** 0.85 / most;
          let key = 0;
          for (let k = samples - 1; k >= 0; k--) key = key * LEVELS + Math.round(Math.min(1, seen[k] * gain) * (LEVELS - 1));
          const full = Math.max(r, g, b);
          // With the glow, very bright light burns toward white.
          const burn = glowing ? Math.min(0.6, Math.max(0, most - 1.5) * 0.25) : 0;
          const level = Math.min(1, (most - 0.035) * 12) * (0.2 + 0.8 * bright ** 0.8) * 255;
          cells[out] = (r / full + (1 - r / full) * burn) * level;
          cells[out + 1] = (g / full + (1 - g / full) * burn) * level;
          cells[out + 2] = (b / full + (1 - b / full) * burn) * level;
          cells[out + 3] = lookup[key];
        }
      }
      if (where) {
        for (const unit of glowing ? [0, 1] : [0]) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, columns, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, cells);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else if (flat) {
        const { data } = picture;
        for (let y = 0, i = 0; y < canvas.height; y++) {
          const line = Math.floor(y / cellHeight) * columns;
          const inside = (y % cellHeight) * atlas.width;
          for (let x = 0; x < canvas.width; x++, i += 4) {
            const cell = (line + Math.floor(x / cellWidth)) * 4;
            const on = ink[inside + cells[cell + 3] * cellWidth + (x % cellWidth)] / 255;
            data[i] = on * cells[cell];
            data[i + 1] = on * cells[cell + 1];
            data[i + 2] = on * cells[cell + 2];
            data[i + 3] = 255;
          }
        }
        flat.putImageData(picture, 0, 0);
      }
    },
  };
  return screen;
}
