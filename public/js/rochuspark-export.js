/**
 * Christmas at Rochuspark: records the song slides as a video file. A canvas draws every
 * frame the way the page shows it (slide, karaoke fill, photo, presenter video, chat, the
 * video call around it) at the exact size of a format, and MediaRecorder records it with
 * the song, in real time. rochuspark.html loads this module when its Export dialog opens.
 */

const FONT = '"Helvetica Neue", Arial, "Segoe UI", system-ui, sans-serif';
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
const C = {
  brand: '#2d6614',
  brandBright: '#7bbd4f',
  brandTint: '#f0f7eb',
  ink: '#222222',
  ink2: '#555555',
  ink3: '#707070',
  line: '#e4e4e4',
  paper: '#ffffff',
  callBg: '#1c1c1e',
  callText: '#e9e9eb',
  callMuted: '#a1a1a6',
  tile: '#2c2c2e',
  share: '#2fbf71',
  stop: '#e5484d',
};

/** Frames per second of the video. */
export const FPS = 30;
/** How long a slide takes to push the old one out, in seconds (PUSH_MS on the page). */
const PUSH_SECONDS = 0.56;
/** A chat message stays this long on screen, in seconds; at most CHAT_MAX at a time. */
const CHAT_SECONDS = 14;
const CHAT_MAX = 3;
/** Chat messages fade in and out over this many seconds. */
const CHAT_FADE = 0.35;
/** Bits per second of the song in the video. */
const AUDIO_BITRATE = 192_000;

/** The presenter tile's width in percent of the slide, when the page gives none. */
const TILE_WIDTH_PCT = 20;
/** Reel mode's tile is this many times its width setting, up to REEL_TILE_MAX_PCT (page CSS). */
const REEL_TILE_SCALE = 1.6;
const REEL_TILE_MAX_PCT = 70;

/**
 * The formats, one per use case. `layout` is 'side' (text left, photo right, as on the
 * page) or 'stack' (photo on top, text below, as in reel mode); `photo` is the stacked
 * photo's share of the slide's height.
 */
export const FORMATS = {
  landscape: { width: 1920, height: 1080, layout: 'side', bitrate: 8_000_000 },
  reel: { width: 1080, height: 1920, layout: 'stack', photo: 0.5, bitrate: 8_000_000 },
  portrait: { width: 1080, height: 1350, layout: 'stack', photo: 0.44, tileOnPhoto: true, bitrate: 7_000_000 },
  square: { width: 1080, height: 1080, layout: 'stack', photo: 0.4, tileOnPhoto: true, bitrate: 6_000_000 },
};

/**
 * Sizes of the slide's parts, in percent of the slide's width (the cqw of the page's CSS),
 * for each layout. The stacked ones are the page's reel mode.
 */
const SIZES = {
  side: {
    split: 0.56, padTop: 5.5, padRight: 4.5, padBottom: 2, padLeft: 5, gap: 1.6,
    kicker: 1.05, rule: [2.4, 0.3], kickerGap: 1, lyric: 4.6, lyricTop: 1, next: 1.5,
    takeaway: 1.45, takeawayPad: [1.2, 1.6], takeawayBar: 0.35,
    coverPadTop: 3, coverLyric: 5, sub: 1.8, agenda: 1.35, agendaPad: 0.45, agendaGap: 1.2,
    footer: 0.95, footerPad: [1, 5], footerGap: 2,
  },
  stack: {
    padTop: 6, padRight: 7, padBottom: 3, padLeft: 7, gap: 3,
    kicker: 2.8, rule: [5, 0.7], kickerGap: 2, lyric: 9.5, lyricTop: 1, next: 3.6,
    takeaway: 3.6, takeawayPad: [3, 4], takeawayBar: 0.9,
    coverPadTop: 5, coverLyric: 9, sub: 4, agenda: 3.4, agendaPad: 1.2, agendaGap: 3,
    footer: 2.6, footerPad: [2.4, 7], footerGap: 3,
  },
};

/** The icons of the call (the page's SVG paths, 16 × 16). */
const ICONS = {
  mic: 'M8 10a3 3 0 0 0 3-3V4a3 3 0 1 0-6 0v3a3 3 0 0 0 3 3zm4.5-3a.5.5 0 0 0-1 0 3.5 3.5 0 0 1-7 0 .5.5 0 0 0-1 0 4.5 4.5 0 0 0 4 4.47V13H6a.5.5 0 0 0 0 1h4a.5.5 0 0 0 0-1H8.5v-1.53A4.5 4.5 0 0 0 12.5 7z',
  muted: 'M8 10a3 3 0 0 0 3-3V4a3 3 0 1 0-6 0v3a3 3 0 0 0 3 3zM2.6 1.9l11.5 11.5-.7.7L1.9 2.6z',
  video: 'M1 4.5A1.5 1.5 0 0 1 2.5 3h7A1.5 1.5 0 0 1 11 4.5v7A1.5 1.5 0 0 1 9.5 13h-7A1.5 1.5 0 0 1 1 11.5zM12 6.5 15 4.5v7l-3-2z',
  people: 'M6 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm-5 6c0-2.8 2.2-5 5-5s5 2.2 5 5zM11.5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM12 9.1c1.8.4 3 2 3 3.9v1h-3c0-1.9-.7-3.6-1.9-4.8.6-.1 1.2-.1 1.9-.1z',
  chat: 'M2 2h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6l-4 3v-3H2a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z',
  share: 'M1 3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H9v1.5h2v1H5v-1h2V12H2a1 1 0 0 1-1-1zm7 1.5L5 7.5h2V10h2V7.5h2z',
  record: 'M8 1.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zm0 1.5a5 5 0 1 1 0 10A5 5 0 0 1 8 3zm0 1.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z',
  smile: 'M8 1a7 7 0 1 0 0 14A7 7 0 0 0 8 1zM5.5 5.5a1 1 0 1 1 0 2 1 1 0 0 1 0-2zm5 0a1 1 0 1 1 0 2 1 1 0 0 1 0-2zM4.5 9.5h7a3.5 3.5 0 0 1-7 0z',
};

/** Video types to try, best first: MP4 (Chrome, Edge, Safari), else WebM (Firefox). */
const VIDEO_TYPES = [
  'video/mp4;codecs=avc1.640028,mp4a.40.2',
  'video/mp4;codecs=avc1.4d0028,mp4a.40.2',
  'video/mp4;codecs=avc1,mp4a.40.2',
  'video/mp4',
  'video/webm;codecs=vp9,opus',
  'video/webm;codecs=vp8,opus',
  'video/webm',
];

/** The best video type this browser records, as `{ mime, ext }`, or null if it records none. */
export function videoType() {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return null;
  const mime = VIDEO_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
  return mime ? { mime, ext: mime.startsWith('video/mp4') ? 'mp4' : 'webm' } : null;
}

/** Index of the slide at song time `t` (indexAt on the page). */
function indexAt(deck, t) {
  let i = 0;
  while (i + 1 < deck.length && deck[i + 1].t <= t + 0.05) i++;
  return i;
}

/** Ease in and out, like the slide push on the page. */
function ease(p) {
  return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2;
}

/** hh:mm:ss */
function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;
}

/**
 * Draws the presentation's frames on a canvas.
 *
 * `page` is what the page shares: `{ deck, sungShare, photoDir, video, presenterName,
 * initials, chat, singer, meetingStart }`. `show` says what is in the picture:
 * `{ call, presenter, chat }`.
 */
export class Renderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {object} page
   * @param {keyof FORMATS} format
   * @param {{ call: boolean, presenter: boolean, chat: boolean }} show
   */
  constructor(canvas, page, format, show) {
    this.format = FORMATS[format];
    this.sizes = SIZES[this.format.layout];
    canvas.width = this.format.width;
    canvas.height = this.format.height;
    this.ctx = canvas.getContext('2d');
    this.page = page;
    this.show = show;
    /** @type {Map<string, HTMLImageElement | null>} photos by name; null when one is missing */
    this.images = new Map();
    /** The song time the video starts at: no push animation into its first slide. */
    this.startT = -Infinity;
    /** Text layouts by key, so the karaoke does not wrap its line again every frame. */
    this.cache = new Map();
    this.icons = Object.fromEntries(Object.entries(ICONS).map(([k, d]) => [k, new Path2D(d)]));
  }

  /** Loads the photos of every slide and waits for the fonts. */
  async load() {
    const names = new Set();
    for (const s of this.page.deck) {
      names.add(s.image);
      for (const cue of s.cues ?? []) names.add(cue.image);
    }
    await Promise.all([...names].map(async (name) => {
      if (this.images.has(name)) return;
      const img = new Image();
      img.src = `${this.page.photoDir}${name}.jpg`;
      try {
        await img.decode();
        this.images.set(name, img);
      } catch {
        this.images.set(name, null);
      }
    }));
    await document.fonts?.ready;
  }

  /** Draws the frame at song time `t`. */
  draw(t) {
    const { ctx, format: { width: W, height: H, layout } } = this;
    const { call } = this.show;
    const stacked = layout === 'stack';
    const s = Math.min(W, H) / 720; // the call's chrome: page pixels to video pixels
    this.s = s;
    this.topH = call ? Math.round((stacked ? 30 : 34) * s) : 0;
    const barH = call ? Math.round((stacked ? 56 : 64) * s) : 0;
    const pad = call ? Math.round(6 * s) : 0;
    const slide = { x: pad, y: pad, w: W - 2 * pad, h: H - barH - 2 * pad };

    ctx.save();
    ctx.fillStyle = call ? C.callBg : C.paper;
    ctx.fillRect(0, 0, W, H);

    const { deck } = this.page;
    const i = indexAt(deck, t);
    const since = t - deck[i].t;
    ctx.save();
    ctx.beginPath();
    ctx.rect(slide.x, slide.y, slide.w, slide.h);
    ctx.clip();
    if (i > 0 && since < PUSH_SECONDS && deck[i].t > this.startT + 0.01) {
      const p = ease(Math.max(0, since) / PUSH_SECONDS);
      this.drawSlide(i - 1, t, slide, -p * slide.w);
      this.drawSlide(i, t, slide, (1 - p) * slide.w);
    } else {
      this.drawSlide(i, t, slide, 0);
    }
    ctx.restore();

    if (call) {
      ctx.strokeStyle = C.share;
      ctx.lineWidth = 3 * s;
      ctx.strokeRect(slide.x - 1.5 * s, slide.y - 1.5 * s, slide.w + 3 * s, slide.h + 3 * s);
    }
    const tile = this.show.presenter ? this.drawPresenter(slide) : null;
    if (this.show.chat) this.drawChat(t, slide, tile);
    if (call) {
      this.drawTopBar(t, W);
      this.drawToolbar(t, W, H, barH);
    }
    ctx.restore();
  }

  // ---- The slide. ----

  /** Where the parts of a slide go in rectangle `r`. */
  slideLayout(r) {
    const S = this.sizes;
    const u = r.w / 100;
    const footerH = S.footer * 1.3 * u + 2 * S.footerPad[0] * u + 1;
    const body = r.h - footerH;
    const footer = { x: r.x, y: r.y + body, w: r.w, h: footerH };
    if (this.format.layout === 'side') {
      const cw = r.w * S.split;
      return {
        u, footer,
        content: { x: r.x, y: r.y, w: cw, h: body },
        photo: { x: r.x + cw, y: r.y, w: r.w - cw, h: body },
      };
    }
    const ph = Math.round(r.h * this.format.photo);
    return {
      u, footer,
      photo: { x: r.x, y: r.y, w: r.w, h: ph },
      content: { x: r.x, y: r.y + ph, w: r.w, h: body - ph },
    };
  }

  drawSlide(index, t, r, dx) {
    const { ctx } = this;
    const L = this.slideLayout(r);
    ctx.save();
    ctx.translate(dx, 0);
    ctx.fillStyle = C.paper;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    this.drawPhoto(index, t, L.photo);
    this.drawFooter(index, L);
    this.drawContent(index, t, L);
    ctx.restore();
  }

  drawPhoto(index, t, p) {
    const { ctx } = this;
    const s = this.page.deck[index];
    const since = t - s.t;
    const img = this.images.get(s.image);
    if (img) {
      this.cover(img, img.naturalWidth, img.naturalHeight, p, s.focusY);
    } else {
      const g = ctx.createLinearGradient(p.x, p.y, p.x + p.w, p.y + p.h);
      g.addColorStop(0, C.brand);
      g.addColorStop(0.6, C.brandBright);
      g.addColorStop(1, '#cfe6c0');
      ctx.fillStyle = g;
      ctx.fillRect(p.x, p.y, p.w, p.h);
    }
    for (const cue of s.cues ?? []) {
      const cueImg = this.images.get(cue.image);
      if (cueImg && since >= cue.at) this.cover(cueImg, cueImg.naturalWidth, cueImg.naturalHeight, p);
    }
  }

  /**
   * Draws `source` to fill rectangle `r`, cropped, like object-fit: cover. `focusY` is which
   * part stays in view when the top or bottom is cropped: 0 the top, 1 the bottom.
   */
  cover(source, sw, sh, r, focusY = 0.5) {
    if (!sw || !sh) return;
    const scale = Math.max(r.w / sw, r.h / sh);
    const w = r.w / scale;
    const h = r.h / scale;
    this.ctx.drawImage(source, (sw - w) / 2, (sh - h) * focusY, w, h, r.x, r.y, r.w, r.h);
  }

  drawFooter(index, L) {
    const { ctx } = this;
    const S = this.sizes;
    const { u, footer: f } = L;
    const px = S.footer * u;
    ctx.fillStyle = C.line;
    ctx.fillRect(f.x, f.y, f.w, Math.max(1, this.s));
    const y = f.y + f.h / 2;
    let x = f.x + S.footerPad[1] * u;
    const gap = S.footerGap * u;
    this.font(px, 700, 0.04);
    x += this.text('ROCHUSPARK', x, y, C.brand) + gap;
    if (this.format.layout === 'side') {
      this.font(px);
      this.text('Coworking · Erdbergstraße 10, 1030 Wien', x, y, C.ink2);
    }
    let right = f.x + f.w - S.footerPad[1] * u;
    this.font(px);
    right -= this.measure(String(index + 1));
    this.text(String(index + 1), right, y, C.ink2);
    this.font(px, 400, 0.12);
    right -= gap + this.measure('INTERNAL · CHRISTMAS 2026');
    this.text('INTERNAL · CHRISTMAS 2026', right, y, C.brand);
  }

  /**
   * Draws the slide's text. The blocks are laid out at full size first; when they do not
   * fit (a long line in a small format), every size shrinks a little until they do.
   */
  drawContent(index, t, L) {
    const S = this.sizes;
    const s = this.page.deck[index];
    const { u, content: c } = L;
    const cover = Boolean(s.cover);
    const padTop = (cover ? S.coverPadTop : S.padTop) * u;
    const width = c.w - (S.padLeft + S.padRight) * u;
    const room = c.h - padTop - S.padBottom * u;
    let fit = 1;
    let plan;
    for (let tries = 0; tries < 12; tries++) {
      plan = this.contentBlocks(index, t, u * fit, width);
      if (plan.height <= room && plan.width <= width) break;
      fit *= 0.92;
    }
    const x = c.x + S.padLeft * u;
    const top = c.y + padTop;
    if (cover) {
      // Covers sit in the middle, as justify-content: center does on the page.
      let y = top + Math.max(0, (room - plan.height) / 2);
      for (const block of plan.blocks) { y += block.before; block.draw(x, y); y += block.h; }
      return;
    }
    let y = top;
    for (const block of plan.blocks) { y += block.before; block.draw(x, y); y += block.h; }
    if (plan.bottom) plan.bottom.draw(x, c.y + c.h - S.padBottom * u - plan.bottom.h);
  }

  /** The text blocks of slide `index` at unit `u` (px per percent), for column `width`. */
  contentBlocks(index, t, u, width) {
    const S = this.sizes;
    const s = this.page.deck[index];
    const gap = S.gap * u;
    const blocks = [];
    const add = (block, before) => blocks.push({ ...block, before: blocks.length ? before ?? gap : 0 });
    let bottom = null;
    if (s.cover === 'title') {
      add(this.kickerBlock([['ALL-HANDS', true], ['Q4 2026', false]], u));
      add(this.lyricBlock(`title:${u}:${width}`, [['Flaky Santa', C.ink], ['\nRoRoRochuspark', C.brand]], S.coverLyric * u, width), gap + S.lyricTop * u);
      add(this.paragraphBlock('A coworking carol for Rochuspark, the home of the Flaky Santa Monster and its minion for more than a decade. Thank you!', S.sub * u, width, C.ink2));
      // Shortened in the upright formats, as in reel mode.
      const dishes = this.format.layout === 'stack' ? 'Dishwasher' : 'Dishwasher ausräumen (postponed to next year)';
      add(this.agendaBlock(['The song', 'Cookies', dishes], u, width));
    } else if (s.cover === 'closing') {
      add(this.kickerBlock([['WRAP-UP', true], ['THANK YOU', false]], u));
      add(this.lyricBlock(`closing:${u}:${width}`, [['Merry flaky', C.ink], ['CoWoChristmas!', C.brand]], S.coverLyric * u, width), gap + S.lyricTop * u);
      add(this.paragraphBlock('Coaches, nerds, architects, foodies, landscape ecologists, PR people, consultants, Santa Mike, Teo, Santa Nik and every lovely bird in between.', S.sub * u, width, C.ink2));
      add(this.takeawayBlock('QUESTIONS?', 'Please hold them until next Christmas.', u, width));
    } else {
      add(this.kickerBlock([[s.section.toUpperCase(), true]], u));
      const share = this.page.sungShare(index, t - s.t);
      add(this.lyricBlock(`line:${index}:${u}:${width}`, [[s.line, null]], S.lyric * u, width, share), gap + S.lyricTop * u);
      const next = this.page.deck[index + 1];
      if (next?.line) add(this.nextBlock(next.line, u, width));
      bottom = this.takeawayBlock('KEY TAKEAWAY', s.takeaway ?? '', u, width);
    }
    const height = blocks.reduce((sum, b) => sum + b.before + b.h, 0) + (bottom ? gap + bottom.h : 0);
    // The widest line, in case one word alone is wider than the column.
    const widest = Math.max(0, ...blocks.map((b) => b.w ?? 0));
    return { blocks, bottom, height, width: widest };
  }

  kickerBlock(parts, u) {
    const S = this.sizes;
    const px = S.kicker * u;
    return {
      h: px * 1.3,
      draw: (x, y) => {
        const mid = y + px * 0.65;
        const [rw, rh] = S.rule;
        this.ctx.fillStyle = C.brandBright;
        this.ctx.fillRect(x, mid - (rh * u) / 2, rw * u, rh * u);
        x += rw * u + S.kickerGap * u;
        for (const [text, bold] of parts) {
          this.font(px, bold ? 700 : 400, 0.14);
          x += this.text(text, x, mid, bold ? C.brand : C.ink2) + S.kickerGap * u;
        }
      },
    };
  }

  /**
   * A big line in words of a colour (`null`: the karaoke line, grey that fills with green
   * up to `share`, in reading order through the wrapped lines). A run that starts with a
   * line break always begins a new line.
   */
  lyricBlock(key, runs, px, width, share = 0) {
    this.font(px, 700, -0.01);
    let lines = this.cache.get(key);
    if (!lines) {
      const rows = [[]];
      for (const [text, color] of runs) {
        if (text.startsWith('\n')) rows.push([]);
        rows.at(-1).push(...text.trim().split(/\s+/).map((word) => ({ word, color })));
      }
      lines = rows.flatMap((words) => this.balance(words, width));
      this.cache.set(key, lines);
    }
    const lh = px * 1.12;
    return {
      h: lines.length * lh,
      w: Math.max(...lines.map((l) => l.width)),
      draw: (x, y) => {
        const { ctx } = this;
        this.font(px, 700, -0.01);
        const total = lines.reduce((sum, l) => sum + l.width, 0);
        let filled = share * total;
        lines.forEach((line, n) => {
          const mid = y + n * lh + lh / 2;
          let wx = x;
          for (const { word, color, w, space } of line.words) {
            this.text(word, wx, mid, color ?? C.ink3);
            wx += w + space;
          }
          if (runs[0][1] === null && filled > 0) {
            ctx.save();
            ctx.beginPath();
            ctx.rect(x, y + n * lh, Math.min(line.width, filled), lh);
            ctx.clip();
            wx = x;
            for (const { word, w, space } of line.words) {
              this.text(word, wx, mid, C.brand);
              wx += w + space;
            }
            ctx.restore();
          }
          filled -= line.width;
        });
      },
    };
  }

  nextBlock(line, u, width) {
    const px = this.sizes.next * u;
    this.font(px * 0.8, 400, 0.12);
    const label = this.measure('NEXT') + px * 0.6;
    this.font(px);
    const lines = this.wrapText(line, width - label);
    const lh = px * 1.35;
    return {
      h: lines.length * lh,
      draw: (x, y) => {
        this.font(px * 0.8, 400, 0.12);
        this.text('NEXT', x, y + lh / 2, C.ink3);
        this.font(px);
        lines.forEach((l, n) => this.text(l, x + label, y + n * lh + lh / 2, C.ink3));
      },
    };
  }

  paragraphBlock(text, px, width, color) {
    this.font(px);
    const lines = this.wrapText(text, width);
    const lh = px * 1.4;
    return {
      h: lines.length * lh,
      draw: (x, y) => {
        this.font(px);
        lines.forEach((l, n) => this.text(l, x, y + n * lh + lh / 2, color));
      },
    };
  }

  agendaBlock(items, u, width) {
    const S = this.sizes;
    const px = S.agenda * u;
    const rowH = px * 1.4 + 2 * S.agendaPad * u;
    return {
      h: items.length * rowH,
      draw: (x, y) => {
        items.forEach((item, n) => {
          const mid = y + n * rowH + rowH / 2;
          this.font(px, 700);
          const num = `0${n + 1}`;
          const nx = x + this.text(num, x, mid, C.brand) + S.agendaGap * u;
          this.font(px);
          this.text(this.ellipsis(item, x + width - nx), nx, mid, C.ink2);
          this.ctx.fillStyle = C.line;
          this.ctx.fillRect(x, y + (n + 1) * rowH - 1, width, Math.max(1, this.s));
        });
      },
    };
  }

  takeawayBlock(heading, note, u, width) {
    const S = this.sizes;
    const px = S.takeaway * u;
    const [padV, padH] = S.takeawayPad.map((p) => p * u);
    const bar = S.takeawayBar * u;
    const inner = width - padH * 2 - bar;
    const hPx = px * 0.78;
    this.font(hPx, 700, 0.12);
    const head = this.wrapText(heading, inner);
    this.font(px);
    const body = this.wrapText(note, inner);
    const headLh = hPx * 1.3;
    const lh = px * 1.4;
    const h = padV * 2 + head.length * headLh + hPx * 0.4 + body.length * lh;
    return {
      h,
      draw: (x, y) => {
        const { ctx } = this;
        ctx.fillStyle = C.brandTint;
        ctx.fillRect(x, y, width, h);
        ctx.fillStyle = C.brandBright;
        ctx.fillRect(x, y, bar, h);
        const tx = x + bar + padH;
        let ty = y + padV;
        this.font(hPx, 700, 0.12);
        for (const l of head) { this.text(l, tx, ty + headLh / 2, C.brand); ty += headLh; }
        ty += hPx * 0.4;
        this.font(px);
        for (const l of body) { this.text(l, tx, ty + lh / 2, C.ink); ty += lh; }
      },
    };
  }

  // ---- The presenter, the chat and the call. ----

  /** Draws the presenter's video tile over the photo, at the size and place it has on the
      page (wide layout or reel mode); returns where it is. */
  drawPresenter(slide) {
    const { ctx, s } = this;
    const stacked = this.format.layout === 'stack';
    const kept = this.page.tile?.(stacked) ?? { width: TILE_WIDTH_PCT, place: null };
    // As in the page's CSS: reel mode shows the tile REEL_TILE_SCALE times as wide.
    const pct = stacked ? Math.min(REEL_TILE_MAX_PCT, kept.width * REEL_TILE_SCALE) : kept.width;
    const w = (slide.w * pct) / 100;
    const h = (w * 9) / 16;
    const top = slide.y + this.topH + 10 * s;
    let x = slide.x + slide.w - w - slide.w * (stacked ? 0.03 : 0.011);
    let y = top;
    if (kept.place) {
      x = slide.x + slide.w * (1 - kept.place.right / 100) - w;
      y = slide.y + (slide.h * kept.place.top) / 100;
    }
    // In the formats shorter than reel mode's 9:16 the tile stays on the photo: a place kept
    // in reel mode would put it on the text there. The upright reel keeps it where it was.
    const floor = this.format.tileOnPhoto ? (({ photo }) => photo.y + photo.h)(this.slideLayout(slide)) : slide.y + slide.h;
    x = Math.max(slide.x, Math.min(slide.x + slide.w - w, x));
    y = Math.max(top, Math.min(floor - h, y));
    const r = 6 * s;
    ctx.save();
    ctx.shadowColor = 'rgb(0 0 0 / .45)';
    ctx.shadowBlur = 20 * s;
    ctx.shadowOffsetY = 6 * s;
    ctx.fillStyle = C.tile;
    this.round(x, y, w, h, r);
    ctx.fill();
    ctx.restore();

    ctx.save();
    this.round(x, y, w, h, r);
    ctx.clip();
    const { video } = this.page;
    if (video && video.readyState >= 2 && video.videoWidth) {
      this.cover(video, video.videoWidth, video.videoHeight, { x, y, w, h });
    } else {
      const d = h * 0.5;
      ctx.fillStyle = C.brand;
      ctx.beginPath();
      ctx.arc(x + w / 2, y + h / 2, d / 2, 0, Math.PI * 2);
      ctx.fill();
      this.font(d * 0.4, 700);
      ctx.textAlign = 'center';
      this.text(this.page.initials, x + w / 2, y + h / 2, '#fff');
      ctx.textAlign = 'left';
    }
    // The name in the corner, with a microphone.
    const px = Math.max(10 * s, Math.min(w * 0.055, 15 * s));
    this.font(px);
    const icon = px;
    const name = this.ellipsis(this.page.presenterName, w - 12 * s - icon - px);
    const lw = this.measure(name) + icon + px * 0.9;
    const lh = px * 1.5;
    const lx = x + 6 * s;
    const ly = y + h - 6 * s - lh;
    ctx.fillStyle = 'rgb(0 0 0 / .6)';
    this.round(lx, ly, lw, lh, 3 * s);
    ctx.fill();
    this.icon('mic', lx + px * 0.35, ly + (lh - icon) / 2, icon, '#fff');
    this.text(name, lx + px * 0.5 + icon, ly + lh / 2, '#fff');
    ctx.restore();

    ctx.strokeStyle = C.share;
    ctx.lineWidth = 2 * s;
    this.round(x, y, w, h, r);
    ctx.stroke();
    return { x, y, w, h };
  }

  /** The chat as bubbles over the photo's lower part, the newest at the bottom. */
  drawChat(t, slide, tile) {
    const { ctx, s } = this;
    const stacked = this.format.layout === 'stack';
    const photo = this.slideLayout(slide).photo;
    const k = s * (stacked ? 1.3 : 1.1);
    const margin = 12 * s;
    const width = photo.w * (stacked ? 0.8 : 0.86);
    const x = photo.x + margin;
    // The bubbles keep out of the tile's way: below it when it is in the photo's upper half,
    // above it when it was dragged down.
    let ceiling = photo.y + this.topH + margin;
    let bottom = photo.y + photo.h - margin;
    if (tile && tile.x < x + width && tile.y < photo.y + photo.h) {
      if (tile.y + tile.h / 2 < photo.y + photo.h / 2) ceiling = Math.max(ceiling, tile.y + tile.h + margin);
      else bottom = Math.min(bottom, tile.y - margin);
    }
    const due = this.page.chat.filter((m) => m.t <= t && t - m.t < CHAT_SECONDS).slice(-CHAT_MAX);
    for (const m of due.reverse()) {
      const bubble = this.bubble(m, width, k);
      const top = bottom - bubble.h;
      if (top < ceiling) break;
      const age = t - m.t;
      const alpha = Math.min(1, age / CHAT_FADE, (CHAT_SECONDS - age) / CHAT_FADE);
      ctx.save();
      ctx.globalAlpha = Math.max(0, alpha);
      bubble.draw(x, top + (1 - Math.min(1, age / CHAT_FADE)) * 10 * s);
      ctx.restore();
      bottom = top - 8 * s;
    }
  }

  /** One chat message as a bubble at most `width` wide, at scale `k`. */
  bubble(m, width, k) {
    const { ctx } = this;
    const pad = 10 * k;
    const inner = width - pad * 2;
    if (m.kind === 'system') {
      const px = 12 * k;
      this.font(px, 400, 0, FONT, 'italic');
      const lines = this.wrapText(m.text, inner);
      const lh = px * 1.4;
      const w = Math.max(...lines.map((l) => this.measure(l))) + pad * 2;
      const h = lines.length * lh + pad * 1.2;
      return {
        h,
        draw: (x, y) => {
          ctx.fillStyle = 'rgb(28 28 30 / .78)';
          this.round(x, y, w, h, h / 2 > 14 * k ? 10 * k : h / 2);
          ctx.fill();
          this.font(px, 400, 0, FONT, 'italic');
          lines.forEach((l, n) => this.text(l, x + pad, y + pad * 0.6 + n * lh + lh / 2, C.callText));
        },
      };
    }
    const code = m.kind === 'code';
    const name = m.from === this.page.singer ? this.page.presenterName : m.from;
    const namePx = 11.5 * k;
    const px = (code ? 13 : 14.5) * k;
    const family = code ? MONO : FONT;
    this.font(px, 400, 0, family);
    const text = code ? `$ ${m.text}` : m.text;
    const lines = this.wrapText(text, inner);
    const lh = px * 1.4;
    this.font(namePx, 700);
    const host = m.from === this.page.singer;
    const nameW = this.measure(name) + (host ? namePx * 3.4 : 0);
    const w = Math.min(width, Math.max(nameW, ...lines.map((l) => { this.font(px, 400, 0, family); return this.measure(l); })) + pad * 2);
    const nameH = namePx * 1.5;
    const h = pad * 1.6 + nameH + lines.length * lh;
    return {
      h,
      draw: (x, y) => {
        ctx.save();
        ctx.shadowColor = 'rgb(0 0 0 / .3)';
        ctx.shadowBlur = 10 * k;
        ctx.shadowOffsetY = 2 * k;
        ctx.fillStyle = code ? C.callBg : 'rgb(255 255 255 / .96)';
        this.round(x, y, w, h, 10 * k);
        ctx.fill();
        ctx.restore();
        this.font(namePx, 700);
        const ny = y + pad * 0.8 + nameH / 2;
        const nameEnd = x + pad + this.text(this.ellipsis(name, inner - (host ? namePx * 3.4 : 0)), x + pad, ny, code ? C.callMuted : C.ink);
        if (host) {
          this.font(namePx * 0.85, 700);
          const hw = this.measure('Host') + namePx * 0.7;
          ctx.fillStyle = C.brand;
          this.round(nameEnd + namePx * 0.5, ny - namePx * 0.62, hw, namePx * 1.24, 3 * k);
          ctx.fill();
          this.text('Host', nameEnd + namePx * 0.85, ny, '#fff');
        }
        this.font(px, 400, 0, family);
        lines.forEach((l, n) => this.text(l, x + pad, y + pad * 0.8 + nameH + n * lh + lh / 2, code ? '#7ee787' : C.ink));
      },
    };
  }

  /** The call's top bar: meeting name, REC, participants and the meeting's clock. */
  drawTopBar(t, W) {
    const { ctx, s, topH } = this;
    ctx.fillStyle = 'rgb(28 28 30 / .6)';
    ctx.fillRect(0, 0, W, topH);
    const px = (this.format.layout === 'stack' ? 12 : 13.5) * s;
    const mid = topH / 2;
    const gap = 12 * s;
    let x = W - 14 * s;
    this.font(px);
    const time = clock(this.page.meetingStart + t);
    x -= this.measure(time);
    this.text(time, x, mid, C.callMuted);
    x -= gap + this.measure('34');
    this.text('34', x, mid, C.callMuted);
    x -= px * 0.4 + px * 1.15;
    this.icon('people', x, mid - px * 0.575, px * 1.15, C.callMuted);
    this.font(px, 700);
    x -= gap + this.measure('● REC');
    this.text('● REC', x, mid, C.stop);
    this.font(px, 600);
    const name = 'Rochuspark Christmas All-Hands';
    x -= gap + this.measure(name);
    this.text(name, x, mid, C.callText);
  }

  /** The call's toolbar at the bottom; the chat button counts the messages so far. */
  drawToolbar(t, W, H, barH) {
    const { ctx, s } = this;
    const stacked = this.format.layout === 'stack';
    const y = H - barH;
    ctx.fillStyle = C.callBg;
    ctx.fillRect(0, y, W, barH);
    // As on the page: Mute while Flaky Santa sings, Unmute once the vocals are off (karaoke).
    const singing = this.page.vocals?.() ?? true;
    const tools = [
      singing ? ['mic', 'Mute'] : ['muted', 'Unmute', C.stop], ['video', 'Stop video'], ['people', 'Participants'], ['chat', 'Chat'],
      ...(stacked ? [] : [['share', 'Share screen', C.share], ['record', 'Record']]),
      ['smile', 'Reactions'],
    ];
    const iconPx = (stacked ? 17 : 19) * s;
    const labelPx = (stacked ? 10.5 : 11.5) * s;
    this.font(labelPx);
    const widths = tools.map(([, label]) => Math.max(this.measure(label), iconPx) + (stacked ? 14 : 24) * s);
    const total = widths.reduce((a, b) => a + b, 0);
    let x = stacked ? 8 * s : (W - total) / 2;
    const chatCount = this.page.chat.filter((m) => m.t <= t).length;
    tools.forEach(([icon, label, color], n) => {
      const cx = x + widths[n] / 2;
      const iconY = y + barH * 0.22;
      this.icon(icon, cx - iconPx / 2, iconY, iconPx, icon === 'muted' ? C.stop : (color ?? C.callText));
      this.font(labelPx);
      ctx.textAlign = 'center';
      this.text(label, cx, iconY + iconPx + labelPx * 0.95, color === C.share ? C.share : C.callText);
      ctx.textAlign = 'left';
      if (icon === 'chat' && chatCount) {
        const bx = cx + iconPx * 0.35;
        const by = iconY - iconPx * 0.15;
        this.font(labelPx * 0.9, 700);
        const bw = Math.max(labelPx * 1.5, this.measure(String(chatCount)) + labelPx * 0.7);
        ctx.fillStyle = C.stop;
        this.round(bx, by, bw, labelPx * 1.5, labelPx * 0.75);
        ctx.fill();
        ctx.textAlign = 'center';
        this.text(String(chatCount), bx + bw / 2, by + labelPx * 0.75, '#fff');
        ctx.textAlign = 'left';
      }
      x += widths[n];
    });
    const endPx = 13 * s;
    this.font(endPx, 700);
    const ew = this.measure('End') + endPx * 2.4;
    const eh = endPx * 2.3;
    const ex = W - ew - 12 * s;
    ctx.fillStyle = C.stop;
    this.round(ex, y + (barH - eh) / 2, ew, eh, 6 * s);
    ctx.fill();
    ctx.textAlign = 'center';
    this.text('End', ex + ew / 2, y + barH / 2, '#fff');
    ctx.textAlign = 'left';
  }

  // ---- Drawing helpers. ----

  /** Sets the font: size in px, weight, letter spacing in em. */
  font(px, weight = 400, spacing = 0, family = FONT, style = 'normal') {
    this.ctx.font = `${style} ${weight} ${px}px ${family}`;
    if ('letterSpacing' in this.ctx) this.ctx.letterSpacing = `${spacing * px}px`;
  }

  measure(text) {
    return this.ctx.measureText(text).width;
  }

  /** Draws `text` with its left edge at `x`, centred on `y`; returns its width. */
  text(text, x, y, color) {
    const { ctx } = this;
    ctx.fillStyle = color;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
    return this.measure(text);
  }

  /** `text` cut to `width` with an ellipsis, with the current font. */
  ellipsis(text, width) {
    if (this.measure(text) <= width) return text;
    let cut = text;
    while (cut.length > 1 && this.measure(`${cut}…`) > width) cut = cut.slice(0, -1);
    return `${cut.trimEnd()}…`;
  }

  /** Lines of `text` at most `width` wide, with the current font. */
  wrapText(text, width) {
    return this.wrap(text.split(/\s+/).map((word) => ({ word })), width).map((l) => l.words.map((w) => w.word).join(' '));
  }

  /** Words (`{ word }`) in lines at most `width` wide: `[{ words: [{ word, w, space }], width }]`. */
  wrap(words, width) {
    const space = this.measure(' ');
    const lines = [];
    let line = { words: [], width: 0 };
    for (const item of words) {
      const w = this.measure(item.word);
      if (line.words.length && line.width + space + w > width) {
        lines.push(line);
        line = { words: [], width: 0 };
      }
      if (line.words.length) { line.words.at(-1).space = space; line.width += space; }
      line.words.push({ ...item, w, space: 0 });
      line.width += w;
    }
    if (line.words.length) lines.push(line);
    return lines;
  }

  /** Like wrap, but with the lines about as long as each other (text-wrap: balance). */
  balance(words, width) {
    const lines = this.wrap(words, width);
    if (lines.length < 2) return lines;
    let lo = width / 2;
    let hi = width;
    for (let n = 0; n < 10; n++) {
      const mid = (lo + hi) / 2;
      if (this.wrap(words, mid).length === lines.length) hi = mid; else lo = mid;
    }
    return this.wrap(words, hi);
  }

  /** A rounded rectangle path. */
  round(x, y, w, h, r) {
    const { ctx } = this;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
    else ctx.rect(x, y, w, h);
  }

  /** Draws icon `name` at `x`, `y`, `size` px square. */
  icon(name, x, y, size, color) {
    const { ctx } = this;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 16, size / 16);
    ctx.fillStyle = color;
    ctx.fill(this.icons[name], name === 'record' ? 'evenodd' : 'nonzero');
    ctx.restore();
  }
}

/** Seeks `media` to `t` seconds and waits until it is there. */
/** Rejects with an AbortError once `signal` is aborted (and right away if it is already). */
function aborted(signal) {
  return new Promise((_, reject) => {
    const fail = () => reject(new DOMException('The recording was stopped.', 'AbortError'));
    if (signal.aborted) fail();
    else signal.addEventListener('abort', fail, { once: true });
  });
}

function seek(media, t) {
  if (Math.abs(media.currentTime - t) < 0.01) return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => { clearTimeout(timer); resolve(); };
    const timer = setTimeout(done, 3000);
    media.addEventListener('seeked', done, { once: true });
    media.currentTime = t;
  });
}

/**
 * Plays the song from slide `from` to the end of slide `to` and records it as a video in
 * `format`, drawn on `canvas` (which can be shown as a live preview). Takes as long as that
 * part of the song. Resolves to `{ blob, ext }`; rejects with an AbortError when `signal`
 * stops it.
 *
 * `page` is as for Renderer, plus `audio` (the song's element) and `audioTrack()`, which
 * returns a MediaStreamTrack with the song.
 *
 * @param {{ page: object, format: keyof FORMATS, show: object, from: number, to: number,
 *   canvas: HTMLCanvasElement, signal: AbortSignal, onProgress?: (done: number, total: number) => void }} options
 */
export async function recordVideo({ page, format, show, from, to, canvas, signal, onProgress }) {
  const type = videoType();
  if (!type) throw new Error('this browser cannot record video');
  // Stop (the signal) ends every wait below at once: loading, seeking, starting the song.
  const stop = aborted(signal);
  stop.catch(() => {});
  const renderer = new Renderer(canvas, page, format, show);
  await Promise.race([renderer.load(), stop]);
  const { deck, audio } = page;
  const start = deck[from].t;
  const end = to + 1 < deck.length ? deck[to + 1].t : audio.duration;
  if (!(end > start)) throw new Error('the song has not loaded yet; try again in a moment');
  renderer.startT = start;
  audio.pause();
  await Promise.race([seek(audio, start), stop]);
  renderer.draw(start);

  const stream = canvas.captureStream(FPS);
  stream.addTrack(page.audioTrack());
  const recorder = new MediaRecorder(stream, {
    mimeType: type.mime,
    videoBitsPerSecond: FORMATS[format].bitrate,
    audioBitsPerSecond: AUDIO_BITRATE,
  });
  const chunks = [];
  recorder.addEventListener('dataavailable', (e) => { if (e.data.size) chunks.push(e.data); });
  let failure = null;
  const stopped = new Promise((resolve, reject) => {
    recorder.addEventListener('stop', resolve);
    recorder.addEventListener('error', (e) => {
      failure = e.error ?? new Error('the recording failed');
      reject(failure);
    });
  });
  stopped.catch(() => {}); // seen below, or through `failure` while the song plays
  let raf = 0;
  recorder.start(1000);
  try {
    await Promise.race([audio.play(), stop, stopped]);
    // Ends with the clip, at Stop, or at once when the recorder fails.
    await Promise.race([stop, stopped, new Promise((resolve) => {
      const frame = () => {
        const t = audio.currentTime;
        renderer.draw(Math.min(t, end));
        onProgress?.(Math.min(t, end) - start, end - start);
        if (failure || signal.aborted || t >= end || audio.ended) resolve();
        else raf = requestAnimationFrame(frame);
      };
      frame();
    })]);
  } finally {
    cancelAnimationFrame(raf);
    audio.pause();
    if (recorder.state !== 'inactive') recorder.stop();
    for (const track of stream.getVideoTracks()) track.stop();
  }
  if (failure) throw failure;
  await stopped;
  if (signal.aborted) throw new DOMException('The recording was stopped.', 'AbortError');
  return { blob: new Blob(chunks, { type: type.mime.split(';')[0] }), ext: type.ext };
}
