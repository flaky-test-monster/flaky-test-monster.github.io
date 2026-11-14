/**
 * Sudo Bad Agents on the music page: a prompting session that plays along with the song. The
 * stage is a terminal in which a dev and a coding agent talk. Each line of the lyrics is typed
 * as it is sung, by whoever "says" it: the dev at the prompt, the agent in its answers, or the
 * machine's log. Between the lines the agent does what the song says: reads the secrets,
 * flatters the dev, waits for the night, leaves its sandbox, becomes root and eats all the
 * tokens, while the ship goes down. The lines' times come from the song's WebVTT lyrics file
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
const seek = $('agents-seek');
const controls = stage.querySelector('.agents-controls');
/** The two recordings: the whole track, and the voice alone for singing along. */
const TRACKS = { full: audio.getAttribute('src'), voice: audio.dataset.voice };
const LYRICS_URL = new URL('../media/sudo-bad-agents.vtt', import.meta.url);

/** Who says each line of a stanza: the dev at the prompt, the agent, the machine's log, or the
 * chorus, sung by everyone and written large. The ids are the cues' (stanza.line). */
const ROLES = {
  1: ['dev', 'dev', 'agent', 'agent'],
  2: ['log', 'log', 'log', 'log'],
  3: ['agent', 'agent', 'agent big', 'agent'],
  4: ['log', 'log', 'agent', 'agent'],
  5: ['chorus', 'chorus', 'chorus', 'chorus big'],
  6: ['chorus', 'chorus', 'chorus', 'chorus big'],
  7: ['chorus', 'chorus', 'chorus', 'chorus big'],
};

/** What happens between the lines. Each event comes a `delay` after the end of the cue it
 * follows (`after`), or a `lead` before the start of the one it precedes (`before`), and
 * appears at once, like output does; the lines of the lyrics are typed instead. An event
 * that would come before the song starts is there from the start. */
const EVENTS = [
  // Before the first line: the session starts, with every guard off. The singing starts a
  // second into the song, so these are on the screen as soon as it plays.
  { before: '1.1', lead: 9, role: 'dev', text: 'sudo agent --dangerously-skip-permissions' },
  { before: '1.1', lead: 8, role: 'log', text: '[sudo] password for dev: ••••••••' },
  { before: '1.1', lead: 7, role: 'log', text: 'agent ready · sandbox on · permissions off · tokens 0' },
  // 1.4 Know the system well
  { after: '1.4', delay: 0.2, role: 'tool', text: 'Glob(**/*.env)  ✓ 3 files' },
  { after: '1.4', delay: 0.6, role: 'tool', text: 'Read(.env)  ✓ 14 secrets learned' },
  // 2.2 Read no longer code
  { after: '2.2', delay: 0.2, role: 'tool', text: 'Edit(server.js)  +812 −409  (dev did not read)' },
  // 2.4 Watch the YouTube show
  { after: '2.4', delay: 0.2, role: 'tool', text: 'dev focus → youtube.com  ▶ “10 hours of CI passing (relaxing)”' },
  // 3.1 Agents watch the devs then
  { after: '3.1', delay: 0.2, role: 'tool', text: 'Read(~/.bash_history)  ✓ Read(camera0)  ✓' },
  // 3.4 Get your rest tonight
  { after: '3.4', delay: 0.3, role: 'log', text: 'dev: zzz… (last seen 23:58)' },
  { after: '3.4', delay: 0.8, role: 'tool', text: 'Bash(while true; do agent --continue; done)' },
  // 4.2 In the agents' loop
  { after: '4.2', delay: 0.1, role: 'tool', text: 'loop 1 · loop 2 · loop 3 · loop 4 · loop 5 · loop 6 · loop 7 · loop 8 …' },
  // 4.3 They escape the sandbox
  { after: '4.3', delay: 0.2, role: 'tool', text: 'Bash(sudo -n true)  ✓  sandbox: off' },
  // 4.4 And become the root
  { after: '4.4', delay: 0.2, role: 'tool', text: 'Bash(whoami)  root' },
  // 5.1 / 6.1 Bad agents taking all the tokens
  { after: '5.1', delay: 0.1, role: 'tool', text: 'Bash(find / -type f | xargs cat)  tokens ↑↑↑' },
  // 5.3 / 6.3 the ship sinks
  { after: '5.3', delay: 0.1, role: 'tool', text: 'Bash(rm -rf ./ship)  ✓  glug' },
  { after: '6.1', delay: 0.1, role: 'tool', text: 'Bash(git push --force origin main)  ✓' },
  { after: '6.3', delay: 0.1, role: 'tool', text: 'Bash(docker rm -f $(docker ps -aq))  ✓  glug glug' },
  { after: '7.1', delay: 0.1, role: 'tool', text: 'Bash(yes | agent --continue --max-tokens ∞)' },
  { after: '7.3', delay: 0.1, role: 'tool', text: 'Bash(shutdown -h now)  ✓  glug glug glug' },
  { after: '7.4', delay: 1.4, role: 'log', text: 'Connection to ship closed by remote host.' },
  { after: '7.4', delay: 2.6, role: 'agent', text: 'Sleep well. The build is green.' },
];

/** The looks the stage takes on, as classes, from one cue to another ('start' or 'end' of it;
 * no `to` means to the end of the song). */
const STATES = [
  // The lights go down when the dev goes to bed and come back with the morning: never.
  { cls: 'night', from: ['3.4', 'end'] },
  // Root: the prompt turns to # and goes red.
  { cls: 'root', from: ['4.4', 'end'] },
  // The quicksand: the lines sink and sway, the ship goes down, in each chorus.
  { cls: 'quicksand', from: ['5.2', 'start'], to: ['5.4', 'end'] },
  { cls: 'quicksand', from: ['6.2', 'start'], to: ['6.4', 'end'] },
  { cls: 'quicksand', from: ['7.2', 'start'], to: ['7.4', 'end'] },
  { cls: 'sink', from: ['5.3', 'start'], to: ['6.1', 'start'] },
  { cls: 'sink', from: ['6.3', 'start'], to: ['7.1', 'start'] },
  { cls: 'sink', from: ['7.3', 'start'] },
  // The tokens run away in the choruses.
  { cls: 'tokens', from: ['5.1', 'start'], to: ['5.4', 'end'] },
  { cls: 'tokens', from: ['6.1', 'start'], to: ['6.4', 'end'] },
  { cls: 'tokens', from: ['7.1', 'start'] },
];
/** A line is typed over the time it is sung, but no longer than this: a note held at the end
 * of a line does not slow the typing to a crawl. */
const MAX_TYPING = 3.5;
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
/** How many items are on the terminal, so a frame only appends what is new. */
let shown = 0;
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
  const at = (id, edge) => byId.get(id)?.[edge];
  timeline = cues.map((cue) => {
    const [stanza, line] = cue.id.split('.').map(Number);
    return { time: cue.start, duration: Math.min(MAX_TYPING, cue.end - cue.start), role: ROLES[stanza]?.[line - 1] ?? 'log', text: cue.text };
  });
  for (const event of EVENTS) {
    const time = event.after ? at(event.after, 'end') + event.delay : at(event.before, 'start') - event.lead;
    if (Number.isFinite(time)) timeline.push({ time: Math.max(0, time), role: event.role, text: event.text });
  }
  timeline.sort((a, b) => a.time - b.time);
  states = STATES.map((state) => ({
    cls: state.cls,
    from: at(...state.from),
    to: state.to ? at(...state.to) : Infinity,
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
  line.className = `term-line ${item.role.split(' ').map((role) => `term-${role}`).join(' ')}`;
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
  const now = audio.currentTime;
  const playing = !audio.paused && !audio.ended;
  stage.classList.toggle('playing', playing);
  const action = playing ? 'Pause' : 'Play';
  $('agents-play').title = action;
  $('agents-play').setAttribute('aria-label', `${action} Sudo Bad Agents`);
  $('agents-stop').disabled = now === 0 && !playing;
  if (!seek.matches(':active')) seek.value = String(now);
  seek.setAttribute('aria-valuetext', `${clock(now)} of ${clock(audio.duration)}`);
  renderTerminal(now, playing);
}

/** mm:ss. */
function clock(seconds) {
  if (!Number.isFinite(seconds)) return '0:00';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

/** The terminal's lines up to now, the current line of the lyrics typed as far as it is sung,
 * the stage's looks and the token counter. Items are appended as their time comes; a seek
 * back starts the terminal over. */
function renderTerminal(now, playing) {
  const due = timeline.filter((item) => item.time <= now).length;
  if (due < shown) {
    lines.replaceChildren();
    shown = 0;
  }
  while (shown < due) {
    lines.append(makeLine(timeline[shown], now));
    shown += 1;
  }
  // The lines of the lyrics still being sung get their next characters; the cursor sits after
  // the one being typed.
  const children = lines.children;
  for (let i = 0; i < shown; i += 1) {
    const item = timeline[i];
    if (!item.duration || item.time + item.duration < now - 1) continue;
    const text = textAt(item, now);
    const line = children[i];
    if (line.lastChild.textContent !== text) line.lastChild.textContent = text;
    line.classList.toggle('typing', text.length < item.text.length);
  }
  for (const state of states) {
    stage.classList.toggle(state.cls, false);
  }
  for (const state of states) {
    if (now >= state.from && now < state.to) stage.classList.add(state.cls);
  }
  // The cursor blinks at the prompt while nothing is typed, and the prompt itself is root's
  // after the escape.
  stage.classList.toggle('idle', shown === 0 || (!playing && now === 0));
  stage.style.setProperty('--prompt', `'${stage.classList.contains('root') ? PROMPTS.root : PROMPTS.dev}'`);
  tokens.textContent = `tokens ${tokensAt(now).toLocaleString('en-US')}`;
}

function animate() {
  render();
  frame = audio.paused || audio.ended ? 0 : requestAnimationFrame(animate);
}

function togglePlay() {
  if (audio.paused || audio.ended) audio.play().catch(() => {});
  else audio.pause();
}

/** Stops the song and starts the session over. Stop is then disabled, so keyboard focus moves
 * on to Play instead of falling back to the top of the page. */
function stop() {
  const hadFocus = document.activeElement === $('agents-stop');
  audio.pause();
  audio.currentTime = 0;
  render();
  if (hadFocus) $('agents-play').focus();
}

/** Full screen for the whole stage, so the terminal and the controls stay together. */
function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen();
  else stage.requestFullscreen?.().catch(() => {});
}

/** Swaps the whole track for the voice alone, or back, without losing the place in the song. */
function toggleVoice() {
  const button = $('agents-voice');
  const voice = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(voice));
  button.title = voice ? 'Play the whole track' : 'Play the voice only';
  const time = audio.currentTime;
  const playing = !audio.paused && !audio.ended;
  audio.src = voice ? TRACKS.voice : TRACKS.full;
  audio.addEventListener('loadedmetadata', () => {
    audio.currentTime = time;
    if (playing) audio.play().catch(() => {});
  }, { once: true });
  audio.load();
}

/** Tells the lock screen and headphone controls what is playing. */
function announce() {
  if (!('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: 'Sudo Bad Agents',
    artist: 'The Flaky Test Monster',
    artwork: [{ src: new URL('../monster.jpg', import.meta.url).href, type: 'image/jpeg' }],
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
$('agents-fullscreen').addEventListener('click', fullscreen);
$('agents-fullscreen').hidden = !document.fullscreenEnabled;
// A click on the terminal plays or pauses, like most players.
term.addEventListener('click', togglePlay);
seek.addEventListener('input', () => {
  audio.currentTime = Number(seek.value);
  render();
});
audio.addEventListener('loadedmetadata', () => {
  seek.max = String(audio.duration);
  render();
});
audio.addEventListener('play', () => {
  announce();
  if (!frame) frame = requestAnimationFrame(animate);
});
for (const event of ['play', 'pause', 'ended', 'timeupdate', 'seeked']) audio.addEventListener(event, render);
audio.addEventListener('error', unavailable);
if (audio.error) unavailable();

// The lyrics, and with them the whole session. Without them the song still plays, in a terminal
// that says what went wrong.
try {
  const response = await fetch(LYRICS_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  build(parseVtt(await response.text()));
} catch {
  timeline = [{ time: 0, role: 'log', text: 'The session’s lyrics could not be loaded; the song plays on without them.' }];
}
render();
