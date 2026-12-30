/**
 * The command line at the top of the ASCII garden (migration-v1/index.html). The line always says how the
 * garden plays right now, such as `migrate elias2*.mp3 --christmas --glow`. Flags are typed, or
 * tapped in the list below it, and Return runs the line. What the flags do is up to migration-v1.js.
 */

const SONG = 'elias2*.mp3';
/** Names of the only song there is, with those it had before. */
const SONG_NAMES = [SONG, '*', '*.mp3', 'elias2*', 'elias2 1.mp3', 'elias2 1', 'elias2_1.mp3', 'elias2_1', 'elias2 1 (1).mp3', 'elias2 1 (1)', 'elias2.mp3', 'elias2', 'EliasV2.23b.mp3', 'EliasV2.23b'].map((name) => name.toLowerCase());
/** The song is played by migrating it; the others do the same. */
const PLAYS = ['migrate', 'upgrade', 'play'];
const PLAY = `${PLAYS[0]} ${SONG}`;
/**
 * The flags of migrate. value: what the list puts after a flag that needs one; words: that may be more
 * than one word, up to the next flag, and is written with an equals sign; edition: the last
 * one of those counts, and without any it is the usual one, which the line leaves out.
 */
const FLAGS = {
  standard: { about: 'a giant starship to fill with color', edition: true },
  supernova: { about: 'a supernova at the end of the road', edition: true },
  christmas: { about: 'a Christmas tree at the end of the road', edition: true },
  newyear: { about: 'the next year, and big fireworks', edition: true, usual: true },
  for: { about: 'your name, in the prompt and the wish', value: 'human', words: true },
  glow: { about: 'soft characters that glow' },
  mute: { about: 'no sound' },
  volume: { about: 'how loud it is, 0 to 100', value: '50' },
  from: { about: '2:31 is the warp, 3:01 the finale', value: '2:31' },
  full: { about: 'full screen' },
  video: { about: 'save it as a video' },
};
/** Keys that do not edit the line, so they do not open the list. */
const KEYS_BESIDE = ['Enter', 'Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta', 'CapsLock'];
const EDITIONS = Object.keys(FLAGS).filter((name) => FLAGS[name].edition);
const COMMANDS = [...PLAYS, 'pause', 'options', 'info', 'help', 'cd'];
const HELP = 'migrate [flags] plays the song, pause stops it, options has the settings, info tells what it is about, cd .. leaves. Type flags or tap them, then press Return. Up brings back earlier lines.';

/** Words that would be read as something else, such as a name with a hyphen before a word, stand in quotes. */
const quoted = (value) => (/^["']|(^|\s)[-–—]/.test(value) ? `"${value.replace(/["\\]/g, '\\$&')}"` : value);
/** What is in the quotes, or the words as they are. */
const unquoted = (word) => (/^(["']).*\1$/.test(word) && word.length > 1 ? word.slice(1, -1).replace(/\\(.)/g, '$1') : word);
/** A flag as the line has it. */
const written = (name, value) => `--${name}${value ? (FLAGS[name].words ? `=${quoted(value)}` : ` ${value}`) : ''}`;

/** One word of the line. What is in quotes is one, with the flag it is given to, as in --for="Anna - Maria". */
const WORD = /(?:[^\s"'=]+=)?(["'])(?:\\.|(?!\1)[^\\])*\1(?!\S)|\S+/g;
/** Phones like to turn two hyphens into a dash. That is only undone before a word: a name can have a dash in it. */
const wordsOf = (line) => (line.match(WORD) ?? []).map((word) => word.replace(/^(-*)[–—]/, '$1--'));
const isPlay = (word) => PLAYS.includes(word?.toLowerCase());
/** The name of the flag a word stands for, or null. */
const flagOf = (word) => (word.startsWith('-') ? word.replace(/^-+/, '').split('=')[0].toLowerCase() : null);

/** The name of a song from its words. In quotes, as another shell would want it, or with backslashes it is fine too. */
const plain = (words) => words.join(' ').replace(/[\\'"]/g, '');
const isSong = (words) => SONG_NAMES.includes(plain(words).toLowerCase());

/**
 * Reads the words after `migrate`. The name of the song has a space, so it is all the words that belong to no flag.
 * @param {string[]} words
 * @returns {{ flags: Record<string, string | true> } | { error: string }}
 */
export function readFlags(words) {
  const flags = {};
  const names = [];
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const name = flagOf(word);
    if (name === null) {
      names.push(word);
      continue;
    }
    if (name === 'help') return { error: HELP };
    if (!Object.hasOwn(FLAGS, name)) return { error: `migrate: ${word}: no such flag. These are the ones there are:` };
    const { value, edition, words: many } = FLAGS[name];
    // The line may have an edition already, so one that is typed behind it takes its place.
    if (edition) for (const other of EDITIONS) delete flags[other];
    const given = word.includes('=') ? word.slice(word.indexOf('=') + 1) : null;
    if (!value) {
      if (given !== null) return { error: `migrate: --${name} takes no value.` };
      flags[name] = true;
    } else {
      const values = given === null ? [] : [given];
      while ((many || !values.length) && words[i + 1] && flagOf(words[i + 1]) === null) values.push(words[++i]);
      // The song may come last. Without one in the line yet, its name behind the words is that, and not a part of them.
      if (many && !names.length) {
        const from = values.findIndex((_, at) => at > 0 && isSong(values.slice(at)));
        if (from > 0) names.push(...values.splice(from));
      }
      flags[name] = (values.length === 1 ? unquoted(values[0]) : values.join(' ')).trim();
      if (!flags[name]) return { error: `migrate: --${name} needs a value, for example ${written(name, value)}` };
    }
  }
  if (names.length && !isSong(names)) return { error: `migrate: ${plain(names)}: no such song. There is only ${SONG}.` };
  return { flags };
}

/** The line with a flag switched on or off; everything else in it stays. value is for a flag that needs one. */
export function withFlag(line, name, on, value = FLAGS[name].value) {
  let words = wordsOf(line);
  if (!isPlay(words[0])) words = wordsOf(PLAY);
  const drop = on && FLAGS[name].edition ? EDITIONS : [name];
  let left = 0; // how many more words belong to the flag that was dropped
  const kept = words.filter((word, i) => {
    const flag = flagOf(word);
    // Bare hyphens, or the first letters of this flag at the end, are its unfinished name.
    if (flag === '' || drop.includes(flag) || (on && flag !== null && i === words.length - 1 && name.startsWith(flag))) {
      const { value: needed, words: many } = FLAGS[flag] ?? {};
      left = many ? Infinity : Number(Boolean(needed) && !word.includes('='));
      return false;
    }
    if (flag !== null) left = 0;
    // The value of a flag goes with it.
    return left-- <= 0;
  });
  if (on) kept.push(written(name, value));
  return kept.join(' ');
}

/**
 * Makes the command line work.
 * @param {{ form: HTMLFormElement, without: string[],
 *   play: (flags: Record<string, string | true>) => string | undefined,
 *   pause: () => void, options: () => void, info: () => void, leave: () => void }} options without: flags this browser cannot do;
 *   play does what the flags say, or changes nothing and returns what is wrong with them
 */
export function createShell({ form, without, play, pause, options, info, leave }) {
  const input = form.querySelector('input');
  const panel = form.querySelector('.flags');
  const list = panel.querySelector('ul');
  const status = panel.querySelector('[role="status"]');
  /** The flags that are on right now, for a fresh line, and the values of those that have one. */
  const active = new Map();
  const history = [];
  let historyAt = 0;

  const keys = Object.entries(FLAGS).filter(([name]) => !without.includes(name)).map(([name, { about, value }]) => {
    const key = document.createElement('button');
    key.type = 'button';
    const flag = document.createElement('b');
    flag.textContent = written(name, value);
    const text = document.createElement('span');
    text.textContent = about;
    key.append(flag, ' ', text);
    key.addEventListener('click', () => {
      const on = key.getAttribute('aria-pressed') !== 'true';
      write(`${withFlag(input.value, name, on)} `);
      // The value is only an example, so typing takes its place. Out of focus, this would take the focus in Safari.
      const end = input.value.length - 1;
      if (on && value && document.activeElement === input) input.setSelectionRange(end - value.length, end);
      status.textContent = '';
    });
    const item = document.createElement('li');
    item.append(key);
    list.append(item);
    return { name, key };
  });

  /** After every change of the line: its width, for the cursor behind it, and the list. */
  function show() {
    input.style.setProperty('--length', input.value.length);
    const star = input.value.indexOf('*');
    input.style.setProperty('--star', star);
    input.classList.toggle('starred', star >= 0);
    const words = wordsOf(input.value);
    const flags = isPlay(words[0]) ? words.map(flagOf) : [];
    const edition = flags.findLast((name) => EDITIONS.includes(name)) ?? EDITIONS.find((name) => FLAGS[name].usual);
    for (const { name, key } of keys) key.setAttribute('aria-pressed', FLAGS[name].edition ? name === edition : flags.includes(name));
  }

  function write(line) {
    input.value = line;
    // The end is where typing goes on. Out of focus, this would take the focus in Safari.
    if (document.activeElement === input) {
      input.setSelectionRange(line.length, line.length);
      input.scrollLeft = input.scrollWidth;
    }
    show();
  }

  const reset = () => write([...active].reduce((line, [name, value]) => withFlag(line, name, true, value), PLAY));
  const isOpen = () => !panel.hidden;

  function open() {
    if (isOpen()) return;
    panel.hidden = false;
    form.parentElement.classList.add('open');
    // Ready for the next flag, so that nobody types it onto the name of the song. Where the cursor
    // is or what is selected stays, and all of the line selected is about to be replaced.
    const { selectionStart: from, selectionEnd: to, value } = input;
    if (value.trim() && !(from === 0 && to === value.length)) {
      write(`${value.trimEnd()} `);
      if (from < value.length && document.activeElement === input) input.setSelectionRange(from, to);
    }
    fit();
  }

  /** Lets go of the keys too. @returns {boolean} whether the list was open */
  function close() {
    if (form.contains(document.activeElement)) document.activeElement.blur();
    if (!isOpen()) return false;
    panel.hidden = true;
    form.parentElement.classList.remove('open');
    status.textContent = '';
    write(input.value.trimEnd());
    return true;
  }

  /** The keyboard of a phone lies over the page, so the list gets the room above it. */
  function fit() {
    if (isOpen() && window.visualViewport) panel.style.maxHeight = `${visualViewport.height - panel.getBoundingClientRect().top - 8}px`;
  }

  function fail(text) {
    open();
    status.textContent = text;
    panel.scrollTop = 0;
  }

  /** Runs the line. */
  function run() {
    const line = input.value.trim();
    if (line && history.at(-1) !== line) history.push(line);
    historyAt = history.length;
    const [first = '', ...rest] = wordsOf(line);
    const command = first.toLowerCase();
    if (PLAYS.includes(command)) {
      const { flags, error } = readFlags(rest);
      const wrong = error ?? play(flags);
      if (wrong) {
        fail(wrong);
        return;
      }
    } else if (command === 'pause') {
      pause();
    } else if (command === 'options') {
      options();
    } else if (command === 'info') {
      info();
    } else if (command === 'cd') {
      if (rest.length && !/^\.\.\/?$/.test(rest[0])) {
        fail(`cd: ${rest[0]}: no such place. cd .. goes back to the music page.`);
        return;
      }
      leave();
    } else if (command) {
      fail(command === 'help' ? HELP : `${first}: command not found. ${HELP}`);
      return;
    }
    reset();
    close();
  }

  /** The line with the word at its end completed, or null if that is not clear. */
  function completion() {
    const [, before = '', word] = input.value.match(/^(.*\s)?(\S*)$/);
    if (!word || input.selectionStart !== input.value.length) return null;
    const names = before ? keys.map(({ name }) => `--${name}`) : COMMANDS;
    const matches = names.filter((name) => name.startsWith(word.toLowerCase()) && name !== word);
    return matches.length === 1 ? `${before}${matches[0]} ` : null;
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); run(); });
  // The focus alone does not open the list, which would cover the start screen: the browser
  // gives it to the line again whenever its window or tab comes to the front.
  input.addEventListener('click', open);
  input.addEventListener('input', () => { open(); status.textContent = ''; show(); });
  form.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (event.target === input && !KEYS_BESIDE.includes(event.key)) open();
    if (event.shiftKey) return;
    if (event.key === 'Escape') {
      reset();
      close();
    } else if (event.target !== input) {
      return;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      const at = Math.max(0, Math.min(history.length, historyAt + (event.key === 'ArrowUp' ? -1 : 1)));
      // At either end there is no other line, and what was typed stays.
      if (at !== historyAt) {
        historyAt = at;
        if (at < history.length) write(history[at]);
        else reset();
      }
    } else if (event.key === 'Tab') {
      // Only when there is something to complete: otherwise Tab moves on to the list.
      const completed = completion();
      if (completed === null) return;
      write(completed);
    } else {
      return;
    }
    event.preventDefault();
  });
  // A tap on a flag leaves the focus in the line, and with it the keyboard of a phone.
  panel.addEventListener('mousedown', (event) => event.preventDefault());
  // Without a new place for the focus it is only the keyboard of a phone that was put away.
  form.addEventListener('focusout', (event) => { if (event.relatedTarget && !form.contains(event.relatedTarget)) close(); });
  document.addEventListener('pointerdown', (event) => { if (!form.contains(event.target)) close(); });
  window.visualViewport?.addEventListener('resize', fit);
  reset();

  return {
    run,
    close,
    isOpen,
    /** Whether the line can be run as it is and plays the song. */
    plays() {
      const [command, ...rest] = wordsOf(input.value);
      return isPlay(command) && !readFlags(rest).error;
    },
    /** Goes to the line to type one more flag. */
    typeFlag() {
      open(); // first, as the line may be hidden until then, and could not take the focus
      input.focus();
      write(`${input.value.trim()} --`);
    },
    /** Tells the line that an option was switched elsewhere on the page. @param {string} [value] of a flag that needs one */
    set(name, on, value) {
      if (active.has(name) === on && active.get(name) === value) return;
      if (on) active.set(name, value);
      else active.delete(name);
      write(withFlag(input.value, name, on, value));
    },
  };
}
