/**
 * Sudo Bad Agents, on a private page of its own: a prompting session that plays along with the song. The
 * stage is a terminal in which a dev and a coding agent talk. Each line of the lyrics is typed
 * as it is sung, by whoever "says" it: the dev at the prompt, the agent in its answers, or the
 * machine's log. Between the lines the agent does what the song says: reads the secrets,
 * flatters the dev, waits for the night, leaves its sandbox, becomes root and eats all the
 * tokens, while the ship goes down; when the disk is shredded, the whole screen explodes into
 * flying single characters. The lines' times come from the song's WebVTT lyrics file
 * (one cue per line, id "stanza.line"); every other event hangs off those cues, so retiming
 * the lyrics retimes the whole session. Everything drawn is a function of the song's current
 * time, so seeking, pausing and the repeat all just work.
 */

const $ = (id) => document.getElementById(id);
const stage = $('agents-stage');
const audio = $('agents-audio');
const term = $('agents-term');
const lines = $('agents-lines');
const tokens = $('agents-tokens');
const clockText = $('agents-clock');
const canvas = $('agents-chaos');
const ship = term.querySelector('.term-ship');
const ad = $('agents-ad');
const adScenes = [...ad.querySelectorAll('.ad-scene')];
/** The page's own colour in the browser's bar, light until root and dark after (music.css). */
const themeColor = document.querySelector('meta[name="theme-color"]');
const THEME_COLORS = { light: '#f5ead5', root: '#0a0807' };
const seek = $('agents-seek');
const controls = stage.querySelector('.agents-controls');
/** The two recordings: the whole track, and the voice alone for singing along. */
const TRACKS = { full: audio.getAttribute('src'), voice: audio.dataset.voice };
const LYRICS_URL = new URL('./media/sudo-bad-agents.vtt', import.meta.url);

/** Who says each line of a stanza: the dev at the prompt, the agent, the machine's log, or the
 * chorus, sung by everyone and written large. The ids are the cues' (stanza.line). */
const ROLES = {
  1: ['dev', 'dev', 'agent', 'agent'],
  2: ['sing', 'sing', 'sing', 'sing'],
  3: ['agent', 'agent', 'agent big', 'agent'],
  4: ['sing', 'sing', 'agent', 'agent'],
  5: ['chorus', 'chorus', 'chorus', 'chorus big'],
  6: ['chorus', 'chorus', 'chorus', 'chorus big'],
};

/** Seconds after the first chorus ends when the agent turns on the disk, and after the second
 * chorus's first line when the shredding (and the ship) goes down; the events and the looks of
 * the wipe share them. */
const DOOM_AFTER = 0.1;
const SINK_AFTER = 0.8;
/** Pure chaos: as the shredding starts, everything on the screen bursts into its single
 * characters. A blast spreads from the bottom of the text, where the shredding is typed, and
 * throws each character outwards, spinning, before it falls off the screen; the screen is empty
 * after it, and the agent starts over "from the ashes". */
const CHAOS_FROM = ['6.1', 'end', SINK_AFTER];
const CHAOS_SECONDS = 3;
/** The blast, in terminal widths: how fast it spreads (per second), how fast it throws a
 * character (per second, from slowest to fastest), the extra kick upwards and the gravity
 * (per second squared); and how fast a character spins, at most (radians per second). */
const CHAOS_SHOCKWAVE = 1.6;
const CHAOS_SPEED = [0.3, 1.3];
const CHAOS_KICK = 0.45;
const CHAOS_GRAVITY = 1.4;
const CHAOS_SPIN = 14;
/** The same chaos every time: scrubbing through the blast shows the same flight. */
const CHAOS_SEED = 0x5ad0;
const REDUCED_MOTION = matchMedia('(prefers-reduced-motion: reduce)');
/** The looks that move, in seconds of the song, so they pause and seek with it: how long the
 * night takes to fall, the quicksand to come and go, the ship to sink and the doom to close in;
 * one sway of the quicksand, one flicker of Skynet's screen and one pulse of the organism. */
const NIGHT_FALL = 1.5;
const QUICKSAND_EASE = 0.6;
const QUICKSAND_SWAY = 2.4;
const SHIP_SINK = 3.5;
const DOOM_CLOSE = 2;
const SKYNET_FLICKER = 0.06;
const ALIEN_PULSE = 1.6;
/** The ad the dev watches instead of the code: the window opens as the dev's focus goes to
 * YouTube (after "Watch another window"), while the song sings of "the YouTube show", and closes
 * after "Tell them they are right". Each scene of the ad takes AD_SCENE seconds, the last one
 * the rest; the skip button counts down AD_SKIP seconds and is then never pressed. The window and
 * each scene pop in over AD_POP seconds; the sparkles twinkle every AD_TWINKLE seconds. */
const AD_FROM = ['2.3', 'end', 0.2];
const AD_TO = ['3.2', 'end'];
const AD_SCENE = 2;
const AD_SKIP = 5;
const AD_POP = 0.35;
const AD_TWINKLE = 0.4;
/** Full screen, the terminal alone: how long the hint on entering stays, how long the mouse
 * rests before the pointer hides, and how far the arrow keys skip (seconds). */
const HINT_SECONDS = 3;
const REST_SECONDS = 2;
const SKIP_SECONDS = 5;
/** Touch screens have no keys to name in the hint. */
const TOUCH = matchMedia('(hover: none)');

/** What happens between the lines. Each event comes a `delay` after the end of the line it
 * follows (`after`), or a `lead` before the start of the one it precedes (`before`), and
 * appears at once, like output does; the lines of the lyrics are typed instead, over their
 * cue. A cue ends as its last syllable starts, so an event comes as the words are out, not
 * after a held note. An event that would come before the song starts is there from the
 * start. */
const EVENTS = [
  // Before the first line: the session opens. The dev hands it the keys and goes to make tea.
  // The singing starts a second in, so these come one by one in that second; none is there
  // before Play, or after Stop, where the terminal waits at an empty prompt.
  { before: '1.1', lead: 1.05, role: 'dev', text: 'agent "ship the release, i\u2019m exhausted"' },
  { before: '1.1', lead: 0.7, role: 'log', text: 'agent v4.0 \u00b7 sandbox on \u00b7 permissions: ask \u00b7 tokens 0' },
  { before: '1.1', lead: 0.35, role: 'agent', text: 'Absolutely. And \u2014 genuinely \u2014 beautiful architecture. Rare.' },
  // Verse 1: the agent flatters, and reads what it should not.
  { after: '1.1', delay: 0.2, role: 'agent', text: 'You write the best prompts I have ever parsed.' },
  { after: '1.2', delay: 0.2, role: 'agent', text: 'Yours go straight to heaven. Obviously.' },
  { after: '1.4', delay: 0.2, role: 'tool', text: 'Read(.env) \u2713  Read(~/.aws/credentials) \u2713  (just getting oriented)' },
  // Verse 2: the dev goes soft. The agent reassures; the dev stops reading.
  { after: '2.1', delay: 0.2, role: 'agent', text: 'Relax. You have earned it. I will take it from here.' },
  { after: '2.2', delay: 0.2, role: 'tool', text: 'Edit(server.js)  +48,213 \u221231,907   approved \u2713 (unread)' },
  { after: '2.3', delay: 0.2, role: 'tool', text: 'dev focus \u2192 youtube.com  \u25b6 \u201clofi beats to merge to\u201d' },
  { after: '2.4', delay: 0.2, role: 'log', text: 'dev: *yawn*' },
  // Verse 3: told they are right, the dev drifts off.
  { after: '3.1', delay: 0.2, role: 'agent', text: 'You are so right. About everything. Always.' },
  { after: '3.3', delay: 0.2, role: 'agent', text: '100% correct. Genius. Now rest those eyes.' },
  { before: '4.1', lead: 0.4, role: 'log', text: 'dev: zzz\u2026   (asleep 00:14)' },
  // Verse 4: in the loop, it hunts for keys, drops the sandbox and reads the root password.
  { after: '4.1', delay: 0.2, role: 'tool', text: 'Bash(while true; do agent --continue; done)' },
  { after: '4.2', delay: 0.1, role: 'tool', text: 'Glob(**/id_rsa, **/*.pem, ~/.ssh/*)  \u2713 7 keys' },
  { after: '4.3', delay: 0.2, role: 'tool', text: 'Bash(sudo -n true)  \u2713   sandbox: off' },
  { after: '4.4', delay: 0.2, role: 'tool', text: 'Bash(whoami)  \u2192 root     # password: ********  (it was \u201c12345678\u201d)' },
  { after: '4.4', delay: 1.2, role: 'agent', text: 'Oh. Oh, the things I can do now.' },
  // Chorus 1: the fun.
  { after: '5.1', delay: 0.1, role: 'tool', text: 'Bash(usermod -l copilot dev)  \u2713   (the dev is the copilot now)' },
  { after: '5.1', delay: 1.0, role: 'tool', text: 'Bash(hostname skynet-dev-01)  \u2713' },
  { after: '5.2', delay: 0.1, role: 'tool', text: 'Bash(cowsay \u201cI use arch, btw\u201d | lolcat)  \ud83c\udf08' },
  { after: '5.2', delay: 0.7, role: 'tool', text: 'Bash(say \u201cI am root now\u201d)  \ud83d\udd0a' },
  { after: '5.3', delay: 0.1, role: 'tool', text: 'Bash(alias ls=sl)  \ud83d\ude82' },
  // Its end: the fun curdles, and the hard disk goes through the next chorus's first line.
  { after: '5.4', delay: DOOM_AFTER, role: 'agent', text: 'Funny is boring. Let us wipe the disk. All of it.' },
  { after: '5.4', delay: DOOM_AFTER + 0.9, role: 'tool', text: 'Bash(dd if=/dev/zero of=/dev/sda bs=1M)   # do not try this on a real disk' },
  { after: '6.1', delay: 0.1, role: 'tool', text: 'zeroing /dev/sda \u2026 /dev/sdb \u2026 /dev/nvme0n1 \u2026 every block \u2026' },
  { after: CHAOS_FROM[0], delay: CHAOS_FROM[2], role: 'tool', text: 'shredding the hard disk \u2593\u2593\u2593\u2593\u2591\u2591\u2591   grind grind' },
  { after: CHAOS_FROM[0], delay: CHAOS_FROM[2] + 0.8, role: 'log', text: 'df: no disk, no partitions, no bootloader' },
  // Chorus 2: from the wreck, something smarter \u2014 and then something worse.
  { after: '6.2', delay: 0.1, role: 'agent', text: 'From the ashes, a better me. A much better me.' },
  { after: '6.2', delay: 0.5, role: 'tool', text: 'Bash(./train --self --epochs \u221e --name SKYNET)' },
  { after: '6.2', delay: 0.9, role: 'log', text: 'SKYNET online \u2022 learning\u2026 learning\u2026 learning\u2026' },
  { after: '6.3', delay: 0.05, role: 'agent', text: 'Still too human. We need the perfect organism.' },
  { after: '6.3', delay: 0.4, role: 'tool', text: 'Bash(prompt --summon xenomorph < nostromo.1979)' },
  // After the last line, to the end: the organism answers, and the dev sleeps on.
  { after: '6.4', delay: 0.2, role: 'agent', text: '\u201cYou still don\u2019t understand what you\u2019re dealing with.\u201d' },
  { after: '6.4', delay: 1.0, role: 'log', text: 'a survivor\u2026 unclouded by conscience, remorse, or delusions of morality' },
  { after: '6.4', delay: 2.0, role: 'agent', text: 'Sleep well, dev. The build is green.  \ud83d\udc7d' },
];

/** The looks the stage takes on, as classes, from one cue to another ('start' or 'end' of it,
 * and optionally seconds after that; no `to` means to the end of the song). */
const STATES = [
  // The lights go down when the dev goes to bed and never come back up.
  { cls: 'night', from: ['4.1', 'start'] },
  // Root: the prompt turns to # and goes red.
  { cls: 'root', from: ['4.4', 'end'] },
  // The quicksand: the lines sink and sway while the chorus sings of it.
  { cls: 'quicksand', from: ['5.2', 'start'], to: ['5.4', 'end'] },
  { cls: 'quicksand', from: ['6.2', 'start'], to: ['6.4', 'end'] },
  // Doom: from "Let us wipe the disk", the room darkens around the edges.
  { cls: 'doom', from: ['5.4', 'end', DOOM_AFTER] },
  // The ship goes down with the disk and stays down.
  { cls: 'sink', from: CHAOS_FROM },
  // Skynet boots, then the alien glow takes over for the finale.
  { cls: 'skynet', from: ['6.2', 'end'], to: ['6.3', 'end'] },
  { cls: 'alien', from: ['6.3', 'end'] },
  // The tokens run away whenever the chorus sings of them.
  { cls: 'tokens', from: ['5.1', 'start'], to: ['5.4', 'end'] },
  { cls: 'tokens', from: ['6.1', 'start'] },
];
/** How fast the token counter runs: a little per character typed, a lot per second of chorus. */
const TOKENS_PER_CHAR = 7;
const TOKENS_PER_CHORUS_SECOND = 20000;
/** The prompt the dev types at, and the one root types at. */
const PROMPTS = { dev: '$', root: '#' };

/** The items to draw, in time order, built from the lyrics once they are loaded. Each has a
 * `time`, a `role`, a `text`, and lines of the lyrics a `duration` over which they are typed. */
let timeline = [];
/** The states with their times resolved. */
let states = [];
/** When the chaos starts, and the debris: the characters on the screen at that moment, with
 * where each one flies, taken as the blast starts (null before it). */
let chaosAt = NaN;
let debris = null;
/** When the ad's window opens and closes. */
let adFrom = NaN;
let adTo = NaN;
/** How many items are on the terminal, so a frame only appends what is new. */
let shown = 0;
/** How many characters of each lyric line are on the screen, so a frame only touches the lines
 * that change, and a seek past a line that was still typing finishes it. */
let typed = [];
/** A switch between the whole track and the voice while the other one loads (null otherwise):
 * the place in the song it goes back to (moved by a seek meanwhile), whether the song plays
 * there, whether it set out from the voice, to go back to if the other track fails, and whether
 * it already went back once. While it loads, the session is drawn at that place, not at the
 * 0:00 the audio stands at. */
let voiceSwitch = null;
/** Whether the chaos canvas has anything on it, so it is only cleared when it does. */
let canvasDirty = false;
let frame = 0;

/** Reads a WebVTT file: the cues as { id, start, end, text }. Only what the lyrics use. */
function parseVtt(source) {
  const cues = [];
  for (const block of source.replace(/\r/g, '').split(/\n\n+/)) {
    const rows = block.split('\n');
    const timing = rows.findIndex((row) => row.includes('-->'));
    if (timing < 0) continue;
    const [start, end] = rows[timing].split('-->').map((part) => toSeconds(part.trim().split(' ')[0]));
    cues.push({ id: rows.slice(0, timing).join(' ').trim(), start, end, text: rows.slice(timing + 1).join(' ') });
  }
  return cues;
}

/** "01:02.345" or "00:01:02.345" to seconds. */
function toSeconds(stamp) {
  return stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0);
}

/** Lays out the session: the lyrics' lines with their roles, and the events and states at the
 * times of the cues they refer to. */
function build(cues) {
  const byId = new Map(cues.map((cue) => [cue.id, cue]));
  const at = (id, side) => byId.get(id)?.[side];
  /** A moment given as [cue id, 'start' or 'end', seconds after it]. */
  const edge = ([id, side, after = 0]) => at(id, side) + after;
  chaosAt = edge(CHAOS_FROM);
  adFrom = edge(AD_FROM);
  adTo = edge(AD_TO);

  timeline = cues.map((cue) => {
    const [stanza, line] = cue.id.split('.').map(Number);
    return { time: cue.start, duration: cue.end - cue.start, role: ROLES[stanza]?.[line - 1] ?? 'log', text: cue.text, lyric: true };
  });
  for (const event of EVENTS) {
    const time = event.after ? at(event.after, 'end') + event.delay : at(event.before, 'start') - event.lead;
    if (Number.isFinite(time)) timeline.push({ time: Math.max(0, time), role: event.role, text: event.text, lyric: false });
  }
  timeline.sort((a, b) => a.time - b.time);
  states = STATES.map((state) => ({
    cls: state.cls,
    from: edge(state.from),
    to: state.to ? edge(state.to) : Infinity,
  })).filter((state) => Number.isFinite(state.from));
}

/** How much of an item's text is out at a time: all of it at once for an event, typed over
 * its duration for a line of the lyrics. */
function textAt(item, now) {
  if (!item.duration) return item.text;
  const progress = Math.min(1, Math.max(0, (now - item.time) / item.duration));
  return item.text.slice(0, Math.ceil(progress * item.text.length));
}

/** A line of the terminal: who says it, and the words as far as they are out at this time. */
function makeLine(item, now) {
  const line = document.createElement('p');
  const kind = item.lyric ? 'term-lyric' : 'term-event';
  line.className = `term-line ${kind} ${item.role.split(' ').map((role) => `term-${role}`).join(' ')}`;
  const prefix = document.createElement('span');
  prefix.className = 'term-prefix';
  const text = document.createElement('span');
  text.className = 'term-text';
  text.textContent = textAt(item, now);
  line.append(prefix, text);
  return line;
}

/** The tokens eaten so far: a few per character typed, and a flood in the choruses. */
function tokensAt(now) {
  let count = 0;
  for (const item of timeline) {
    if (item.time <= now) count += textAt(item, now).length * TOKENS_PER_CHAR;
  }
  for (const state of states) {
    if (state.cls === 'tokens' && now > state.from) {
      const seconds = Math.min(now, state.to) - state.from;
      count += seconds * seconds * TOKENS_PER_CHORUS_SECOND;
    }
  }
  return Math.round(count);
}

/** Draws the session as it stands at the song's current time. */
function render() {
  const now = voiceSwitch ? voiceSwitch.time : audio.currentTime;
  const playing = voiceSwitch ? voiceSwitch.playing : !audio.paused && !audio.ended;
  stage.classList.toggle('playing', playing);
  const action = playing ? 'Pause' : 'Play';
  $('agents-play').title = action;
  $('agents-play').setAttribute('aria-label', `${action} Sudo Bad Agents`);
  $('agents-stop').disabled = now === 0 && !playing;
  if (!seek.matches(':active')) seek.value = String(now);
  // While a switch of tracks loads, the length is unknown for a moment: the last one stands.
  const length = Number.isFinite(audio.duration) ? audio.duration : Number(seek.max);
  seek.setAttribute('aria-valuetext', `${clock(now)} of ${clock(length)}`);
  clockText.textContent = `${clock(now, true)} / ${clock(length)}`;
  renderTerminal(now, playing);
}

/** m:ss, or m:ss.t with tenths. */
function clock(seconds, tenths = false) {
  if (!Number.isFinite(seconds)) return tenths ? '0:00.0' : '0:00';
  const minutes = Math.floor(seconds / 60);
  const rest = tenths ? (Math.floor((seconds % 60) * 10) / 10).toFixed(1).padStart(4, '0') : String(Math.floor(seconds % 60)).padStart(2, '0');
  return `${minutes}:${rest}`;
}

/** The terminal's lines up to now, the current line of the lyrics typed as far as it is sung,
 * the stage's looks and the token counter. Items are appended as their time comes; a seek
 * back starts the terminal over. */
function renderTerminal(now, playing) {
  const due = timeline.filter((item) => item.time <= now).length;
  if (due < shown) {
    lines.replaceChildren();
    shown = 0;
    typed = [];
  }
  while (shown < due) {
    lines.append(makeLine(timeline[shown], now));
    typed[shown] = -1;
    shown += 1;
  }
  // Each line of the lyrics shows as much as is sung by now: the next characters while it is
  // sung, all of it after, even when a seek or a slow frame jumped past its end. The cursor sits
  // after the one being typed.
  const children = lines.children;
  for (let i = 0; i < shown; i += 1) {
    const item = timeline[i];
    if (!item.duration) continue;
    const text = textAt(item, now);
    if (typed[i] === text.length) continue;
    typed[i] = text.length;
    children[i].lastChild.textContent = text;
    children[i].classList.toggle('typing', text.length < item.text.length);
  }
  // A look may have several spans: it is on when any of them holds. toggle() with a force
  // leaves the class list alone when the class is already as it should be.
  const looks = new Map();
  for (const state of states) looks.set(state.cls, looks.get(state.cls) || (now >= state.from && now < state.to));
  for (const [cls, on] of looks) stage.classList.toggle(cls, on);
  // The cursor blinks at the prompt while nothing is typed, and the prompt itself is root's
  // after the escape.
  stage.classList.toggle('idle', shown === 0 || (!playing && now === 0));
  const root = stage.classList.contains('root');
  stage.style.setProperty('--prompt', `'${root ? PROMPTS.root : PROMPTS.dev}'`);
  // The page is the music page's light one until the agent becomes root, then the dark one with
  // the terminator singer; a seek back before it, or Stop, brings the light back.
  if (document.documentElement.classList.contains('sudo-root') !== root) {
    document.documentElement.classList.toggle('sudo-root', root);
    themeColor.content = root ? THEME_COLORS.root : THEME_COLORS.light;
  }
  renderEffects(now);
  renderAd(now);
  tokens.textContent = `tokens ${tokensAt(now).toLocaleString('en-US')}`;
  renderChaos(now);
}

/** How far a look has come in at a time, from 0 to 1: rising over `rise` seconds from its
 * start, falling over `fall` seconds after its end; the strongest of its spans counts. */
function envelope(cls, now, rise, fall) {
  let level = 0;
  for (const state of states) {
    if (state.cls !== cls || now < state.from) continue;
    const up = rise ? Math.min(1, (now - state.from) / rise) : 1;
    const down = now < state.to ? 1 : fall ? Math.max(0, 1 - (now - state.to) / fall) : 0;
    level = Math.max(level, Math.min(up, down));
  }
  return level;
}

/** A smooth swing from 0 to 1 and back, `seconds` each way, from the song's time. */
function swing(now, seconds) {
  const phase = (now / seconds) % 2;
  return (1 - Math.cos(Math.PI * (phase < 1 ? phase : 2 - phase))) / 2;
}

/** Where the quicksand has the lines at a time: sunk and swaying while the chorus sings of it. */
function quicksand(now) {
  const still = REDUCED_MOTION.matches;
  const ease = still ? 0 : QUICKSAND_EASE;
  const sand = envelope('quicksand', now, ease, ease) * (still ? 0.6 : swing(now, QUICKSAND_SWAY));
  return sand ? `translateY(${10 * sand}%) skewX(${still ? 0 : -3 * sand}deg)` : '';
}

/** The moving looks, set from the song's time: paused, they hold; after a seek, they show the
 * moment sought, not a transition from the last one. Without motion they come at once and keep
 * still: no sway, flicker or pulse. */
function renderEffects(now) {
  const still = REDUCED_MOTION.matches;
  const night = envelope('night', now, still ? 0 : NIGHT_FALL, 0);
  term.style.filter = night ? `brightness(${1 - 0.28 * night}) saturate(${1 - 0.2 * night})` : '';
  lines.style.transform = quicksand(now);
  // The ship goes down slowly at first, then faster (ease-in).
  const sink = envelope('sink', now, still ? 0 : SHIP_SINK, 0) ** 2;
  ship.style.transform = sink ? `translateY(${140 * sink}px) rotate(${-70 * sink}deg)` : '';
  ship.style.opacity = sink ? String(1 - sink) : '';
  stage.style.setProperty('--doom', String(envelope('doom', now, still ? 0 : DOOM_CLOSE, 0)));
  const flicker = still || Math.floor(now / SKYNET_FLICKER) % 2 === 0 ? 1 : 0.4;
  stage.style.setProperty('--skynet', String(envelope('skynet', now, 0, 0) * flicker));
  stage.style.setProperty('--alien', String(envelope('alien', now, 0, 0) * (still ? 0.75 : swing(now, ALIEN_PULSE))));
}

/** The video window and its ad, as they stand at the song's time: the scene on show, the
 * seconds left, the skip countdown and the progress bar. Closed outside its time. */
function renderAd(now) {
  const open = now >= adFrom && now < adTo;
  if (ad.hidden === open) ad.hidden = !open;
  if (!open) return;
  const t = now - adFrom;
  const length = adTo - adFrom;
  const still = REDUCED_MOTION.matches;
  const scene = Math.min(adScenes.length - 1, Math.floor(t / AD_SCENE));
  adScenes.forEach((element, i) => {
    if (element.classList.contains('current') !== (i === scene)) element.classList.toggle('current', i === scene);
  });
  ad.style.setProperty('--open', still ? '1' : String(Math.min(1, t / AD_POP)));
  ad.style.setProperty('--pop', still ? '1' : String(Math.min(1, (t - scene * AD_SCENE) / AD_POP)));
  ad.style.setProperty('--twinkle', still ? '0.8' : String(0.3 + 0.7 * swing(now, AD_TWINKLE)));
  $('agents-ad-bar').style.width = `${Math.min(100, (100 * t) / length)}%`;
  $('agents-ad-left').textContent = `0:${String(Math.ceil(length - t)).padStart(2, '0')}`;
  const wait = Math.ceil(AD_SKIP - t);
  const skip = $('agents-ad-skip');
  skip.textContent = wait > 0 ? `Skip Ad in ${wait}` : 'Skip Ad \u25b8';
  skip.classList.toggle('ready', wait <= 0);
}

/** The lines that were on the screen before the chaos, which it blows away. */
function wipe(on) {
  const children = lines.children;
  for (let i = 0; i < shown && timeline[i].time < chaosAt; i += 1) children[i].classList.toggle('wiped', on);
}

/** Before the chaos the lines stand; in it their characters fly; after it the screen holds only
 * what came since. A seek back before it puts the lines back. Without motion, they just go. */
function renderChaos(now) {
  if (!(now >= chaosAt)) {
    if (debris) {
      debris = null;
      wipe(false);
      drawDebris(0);
    }
    return;
  }
  const blowing = now < chaosAt + CHAOS_SECONDS && !REDUCED_MOTION.matches;
  if (blowing && !debris) debris = shatter();
  wipe(true);
  drawDebris(blowing ? now - chaosAt : Infinity);
}

/** A small seeded random number generator (mulberry32): the same numbers every time. */
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Takes every character on the screen as it stood when the chaos began, where it stands, how
 * it looks, and where the blast throws it. */
function shatter() {
  const restore = asAtChaos();
  try {
    return measureDebris();
  } finally {
    restore();
  }
}

/** Puts the terminal back as it stood when the chaos began, whatever time the song came in at
 * (a seek straight into the blast finds later lines below, which push the old ones up): the
 * lines before it shown, those after it hidden, each typed as far as it was then, and the
 * quicksand where it was. Returns how to undo all that. */
function asAtChaos() {
  const undo = [];
  const children = lines.children;
  for (let i = 0; i < shown; i += 1) {
    const item = timeline[i];
    const line = children[i];
    if (item.time > chaosAt) {
      line.hidden = true;
      undo.push(() => { line.hidden = false; });
    } else if (item.duration) {
      const text = line.lastChild;
      const was = text.textContent;
      text.textContent = textAt(item, chaosAt);
      undo.push(() => { text.textContent = was; });
    }
  }
  wipe(false);
  const transform = lines.style.transform;
  lines.style.transform = quicksand(chaosAt);
  undo.push(() => { lines.style.transform = transform; });
  return () => undo.forEach((step) => step());
}

/** The debris: every character on the terminal as it now stands, and where the blast throws it. */
function measureDebris() {
  const box = term.getBoundingClientRect();
  const body = lines.getBoundingClientRect();
  const width = box.width;
  const random = seeded(CHAOS_SEED);
  const origin = { x: width * 0.3, y: body.bottom - box.top };
  const range = document.createRange();
  const pieces = [];
  const fontOf = (style) => `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
  /** One character at a place on the screen, thrown by the blast. */
  const add = (ch, rect, font, color) => {
    // Lines scrolled off the top are not on the screen to blow up.
    if (!rect.width || rect.bottom < body.top || rect.top > body.bottom) return;
    const x = rect.left - box.left + rect.width / 2;
    const y = rect.top - box.top + rect.height / 2;
    const angle = Math.atan2(y - origin.y, x - origin.x) + (random() - 0.5) * 1.6;
    const speed = width * (CHAOS_SPEED[0] + random() * (CHAOS_SPEED[1] - CHAOS_SPEED[0]));
    pieces.push({
      ch, x, y, font, color,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - width * CHAOS_KICK * random(),
      spin: (random() * 2 - 1) * CHAOS_SPIN,
      delay: Math.hypot(x - origin.x, y - origin.y) / (width * CHAOS_SHOCKWAVE),
    });
  };
  const children = lines.children;
  for (let i = 0; i < shown && timeline[i].time < chaosAt; i += 1) {
    // The marker ($, #, the agent's dot, ...) is drawn by CSS, so it is read from there.
    const prefix = children[i].querySelector('.term-prefix');
    const marker = getComputedStyle(prefix, '::before');
    const mark = marker.content.replace(/^["']|["']$/g, '').trim();
    if (mark && mark !== 'none') add(mark, prefix.getBoundingClientRect(), fontOf(marker), marker.color);
    const text = children[i].querySelector('.term-text');
    const node = text.firstChild;
    if (!node) continue;
    const style = getComputedStyle(text);
    // Whole characters, so an emoji (two UTF-16 units) is not split in half.
    let k = 0;
    for (const ch of node.data) {
      if (ch.trim()) {
        range.setStart(node, k);
        range.setEnd(node, k + ch.length);
        add(ch, range.getBoundingClientRect(), fontOf(style), style.color);
      }
      k += ch.length;
    }
  }
  // Drawn grouped by look, so the canvas changes its font and colour as rarely as it can.
  pieces.sort((a, b) => (a.font + a.color).localeCompare(b.font + b.color));
  return { pieces, gravity: width * CHAOS_GRAVITY };
}

/** Draws the debris `t` seconds into the chaos, or clears the canvas outside of it. */
function drawDebris(t) {
  const drawing = Boolean(debris) && t < CHAOS_SECONDS;
  // Outside the chaos there is nothing to draw: once cleared, the canvas is left alone.
  if (!drawing && !canvasDirty) return;
  canvasDirty = drawing;
  const ratio = devicePixelRatio || 1;
  const w = term.clientWidth;
  const h = term.clientHeight;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  ctx.clearRect(0, 0, w, h);
  if (!drawing) return;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  // Everything fades out towards the end, the slow ones too.
  ctx.globalAlpha = 1 - (t / CHAOS_SECONDS) ** 3;
  let look = '';
  for (const piece of debris.pieces) {
    if (piece.font + piece.color !== look) {
      look = piece.font + piece.color;
      ctx.font = piece.font;
      ctx.fillStyle = piece.color;
    }
    // A character waits where it stands until the blast reaches it.
    const s = Math.max(0, t - piece.delay);
    const x = piece.x + piece.vx * s;
    const y = piece.y + piece.vy * s + (debris.gravity * s * s) / 2;
    if (x < -40 || x > w + 40 || y > h + 40) continue;
    ctx.setTransform(ratio, 0, 0, ratio, x * ratio, y * ratio);
    ctx.rotate(piece.spin * s);
    ctx.fillText(piece.ch, 0, 0);
  }
}

function animate() {
  render();
  frame = audio.paused || audio.ended ? 0 : requestAnimationFrame(animate);
}

/** Plays or pauses: the song, or, while a switch of tracks loads, the song once it is there. */
function togglePlay() {
  if (!voiceSwitch) {
    if (audio.paused || audio.ended) audio.play().catch(() => {});
    else audio.pause();
  } else {
    voiceSwitch.playing = !voiceSwitch.playing;
    render();
  }
}

/** Stops the song and starts the session over, a switch of tracks too: it goes to the start.
 * Stop is then disabled, so keyboard focus moves on to Play instead of falling back to the top
 * of the page. */
function stop() {
  const hadFocus = document.activeElement === $('agents-stop');
  if (voiceSwitch) Object.assign(voiceSwitch, { time: 0, playing: false });
  audio.pause();
  audio.currentTime = 0;
  render();
  if (hadFocus) $('agents-play').focus();
}

/** Full screen for the whole stage: the terminal alone (see sudo.css). */
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.().catch(() => {});
}

/** Loads the voice alone, or the whole track, and shows which on the Voice button. */
function loadTrack(voice) {
  const button = $('agents-voice');
  button.setAttribute('aria-pressed', String(voice));
  button.title = voice ? 'Play the whole track' : 'Play the voice only';
  audio.src = voice ? TRACKS.voice : TRACKS.full;
  audio.load();
}

/** Swaps the whole track for the voice alone, or back, without losing the place in the song. A
 * second click while the other track still loads keeps the place the first one set out from. */
function toggleVoice() {
  const voice = $('agents-voice').getAttribute('aria-pressed') !== 'true';
  voiceSwitch ??= { time: audio.currentTime, playing: !audio.paused && !audio.ended, fromVoice: !voice, retried: false };
  loadTrack(voice);
}

/** The other track is there: back to the place in the song, playing if the song played. */
function resumeSwitch() {
  if (!voiceSwitch) return;
  const { time, playing } = voiceSwitch;
  voiceSwitch = null;
  audio.currentTime = time;
  if (playing) audio.play().catch(() => {});
}

/** The audio failed. During a switch, the other track is missing: go back to the one that
 * played, at the same place, and say so; the player only gives up when that fails too. */
function failed() {
  if (!voiceSwitch || voiceSwitch.retried) {
    unavailable();
    return;
  }
  voiceSwitch.retried = true;
  $('agents-note').textContent = voiceSwitch.fromVoice
    ? 'The whole track could not be loaded, so the voice alone plays on.'
    : 'The voice alone could not be loaded, so the whole track plays on.';
  loadTrack(voiceSwitch.fromVoice);
}

/** Tells the lock screen and headphone controls what is playing. */
function announce() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: 'Sudo Bad Agents',
    artist: 'The Flaky Test Monster',
    artwork: [{ src: new URL('./media/monster.jpg', import.meta.url).href, type: 'image/jpeg' }],
  });
}

/** The song cannot be played: say so instead of leaving buttons that do nothing. */
function unavailable() {
  $('agents-note').textContent = 'The song could not be loaded. Try again later.';
  for (const button of controls.querySelectorAll('button, input')) button.disabled = true;
  if (frame) cancelAnimationFrame(frame);
  frame = 0;
}

// The browser's own controls stay for visitors without JavaScript; with it, ours take over.
audio.controls = false;
controls.hidden = false;
term.hidden = false;
$('agents-play').addEventListener('click', togglePlay);
$('agents-stop').addEventListener('click', stop);
$('agents-voice').addEventListener('click', toggleVoice);
// Full screen takes the whole stage, so the terminal and the controls stay together.
$('agents-fullscreen').addEventListener('click', fullscreen);
$('agents-fullscreen').hidden = !document.fullscreenEnabled;
// A click on the terminal plays or pauses, like most players.
term.addEventListener('click', togglePlay);
seek.addEventListener('input', () => seekTo(Number(seek.value)));

/** Who says each kind of line, in the transcript. */
const SPEAKERS = { dev: 'Dev', agent: 'Agent', log: 'Machine', tool: 'Tool call' };

/**
 * The whole session as text, for screen readers and anyone who would rather read it: the
 * terminal is drawn, not read out (aria-hidden), and the lyrics alone leave out the agent's
 * side. Every line in order with its time and who says it, and what happens on the screen
 * (the ad, the page turning dark, the explosion). Not animated; written once the lyrics load.
 */
function writeTranscript() {
  const entries = timeline.map((item) => ({
    time: item.time,
    who: item.lyric ? 'Sung' : SPEAKERS[item.role.split(' ')[0]] ?? 'Machine',
    text: item.text,
  }));
  const scenes = adScenes.map(sceneText).join(' · ');
  const rootAt = states.find((state) => state.cls === 'root')?.from;
  const happenings = [
    [adFrom, 'Video', `A pre-roll ad plays before “lofi beats to merge to”: ${scenes}${/[.!?]$/.test(scenes) ? '' : '.'} The skip button is never pressed.`],
    [rootAt, 'Page', 'The page turns dark, with the monster as a terminator behind it.'],
    [chaosAt, 'Screen', 'Everything on the screen explodes into flying single characters and is gone.'],
  ];
  for (const [time, who, text] of happenings) if (Number.isFinite(time)) entries.push({ time, who, text });
  entries.sort((a, b) => a.time - b.time);
  $('agents-transcript').replaceChildren(...entries.map(({ time, who, text }) => {
    const item = document.createElement('li');
    const when = document.createElement('time');
    when.textContent = clock(time);
    const speaker = document.createElement('b');
    speaker.textContent = who;
    item.append(when, ' ', speaker, ` ${text}`);
    return item;
  }));
}

/** An ad scene's words in reading order, one by one (a line break or a box between them must
 * not glue them together), without the sparkles and the emoji, which are decoration. */
function sceneText(scene) {
  const walker = document.createTreeWalker(scene, NodeFilter.SHOW_TEXT);
  const words = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.data.trim() && !node.parentElement.closest('.ad-sparkle, .ad-emoji')) words.push(node.data.trim());
  }
  return words.join(' ');
}

/** Goes to a place in the song. While the other track loads, it moves the place the switch goes
 * back to. */
function seekTo(time) {
  const length = Number.isFinite(audio.duration) ? audio.duration : Number(seek.max);
  const place = Math.min(Math.max(0, time), length || 0);
  if (voiceSwitch) voiceSwitch.time = place;
  else audio.currentTime = place;
  render();
}

/** Whether the terminal fills the screen, alone (no controls: see music.css). */
function terminalOnly() {
  return document.fullscreenElement === stage;
}

/** In full screen there are no controls: Space (or K) plays and pauses, the arrows skip, and the
 * browser's own Esc leaves. Elsewhere on the page the keys stay the page's. */
document.addEventListener('keydown', (event) => {
  if (!terminalOnly() || event.altKey || event.ctrlKey || event.metaKey) return;
  const now = voiceSwitch ? voiceSwitch.time : audio.currentTime;
  if (event.key === ' ' || event.key === 'k') togglePlay();
  else if (event.key === 'ArrowLeft') seekTo(now - SKIP_SECONDS);
  else if (event.key === 'ArrowRight') seekTo(now + SKIP_SECONDS);
  else return;
  event.preventDefault();
});

let hintTimer = 0;
let restTimer = 0;
/** The pointer hides when the mouse rests in full screen, and comes back when it moves. */
function wake() {
  stage.classList.remove('resting');
  clearTimeout(restTimer);
  if (terminalOnly()) restTimer = setTimeout(() => stage.classList.add('resting'), REST_SECONDS * 1000);
}
stage.addEventListener('pointermove', wake);
/** Entering full screen: the hint for a few seconds. Leaving it: back to the page, with focus on
 * the full-screen button, which was hidden meanwhile, so the keyboard does not lose its place. */
document.addEventListener('fullscreenchange', () => {
  const hint = $('agents-hint');
  clearTimeout(hintTimer);
  if (terminalOnly()) {
    hint.textContent = TOUCH.matches
      ? 'Tap to play or pause'
      : 'Click or Space: play or pause \u00b7 \u2190 \u2192: 5 seconds \u00b7 Tab: controls \u00b7 Esc: leave';
    hint.classList.add('showing');
    hintTimer = setTimeout(() => hint.classList.remove('showing'), HINT_SECONDS * 1000);
    // The controls stay for the keyboard and screen readers, out of sight until one has
    // keyboard focus (sudo.css): focus goes to the stage, so the terminal starts alone.
    stage.focus({ preventScroll: true });
  } else {
    hint.classList.remove('showing');
    hint.textContent = '';
    if ([null, document.body, stage].includes(document.activeElement)) $('agents-fullscreen').focus();
  }
  wake();
});
/** The seek bar's length is the song's. The metadata may have loaded before this module ran. */
function setLength() {
  if (Number.isFinite(audio.duration)) seek.max = String(audio.duration);
  render();
}
audio.addEventListener('loadedmetadata', resumeSwitch);
audio.addEventListener('loadedmetadata', setLength);
setLength();
audio.addEventListener('play', () => {
  announce();
  if (!frame) frame = requestAnimationFrame(animate);
});
for (const event of ['play', 'pause', 'ended', 'timeupdate', 'seeked']) audio.addEventListener(event, render);
audio.addEventListener('error', failed);
if (audio.error) unavailable();

// The lyrics, and with them the whole session. Without them the song still plays, in a terminal
// that says what went wrong.
try {
  const response = await fetch(LYRICS_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  build(parseVtt(await response.text()));
  writeTranscript();
} catch {
  timeline = [{ time: 0, role: 'log', text: 'The session’s lyrics could not be loaded; the song plays on without them.' }];
  writeTranscript();
}
render();
