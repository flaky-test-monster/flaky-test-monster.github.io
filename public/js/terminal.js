/**
 * The terminal of start.html: Escape turns the menu into a plain command line and back. What is
 * not a command is searched for on the pages (site-search.js).
 */

import { createSearch } from './site-search.js';

const PROMPT = '$ ';
/** Matches listed at once; more words narrow it down better than scrolling. */
const RESULTS_SHOWN = 12;
const HELP = [
  ['search <words>', 'find words on the pages; just typing them does the same'],
  ['open <name or number>', 'open a page, or a match of the last search'],
  ['ls', 'list the pages'],
  ['monster', 'print the monster'],
  ['install', 'install the pages as an app'],
  ['clear', 'empty the screen'],
  ['exit', 'back to the menu, like Escape'],
];
/** Other names people try. */
const ALIASES = { grep: 'search', find: 'search', cd: 'open', dir: 'ls', '?': 'help', cls: 'clear', quit: 'exit', menu: 'exit' };
/** What installing came to, by the outcome (install.js); the dialog says the rest itself. */
const INSTALL_NOTES = {
  accepted: 'Installing …',
  dismissed: 'Not installed. Flaky understands.',
  installed: 'This is the app already.',
  manual: 'This browser has no install dialog for a page to open. Look in its menu for “Install”, “Add to Dock” or “Add to Home Screen”.',
};
const WITH_ARGUMENT = ['search', 'open'];

/**
 * Makes the terminal in its section of the page.
 * @param {{ section: HTMLElement, pages: { name: string, href: string, about: string }[],
 *   monster: () => string, install: () => Promise<import('./install.js').InstallOutcome>,
 *   onToggle: (open: boolean) => void }} options monster returns the
 *   picture as it was last drawn, or '' when there is none
 * @returns {{ toggle: () => void, isOpen: () => boolean }}
 */
export function createTerminal({ section, pages, monster, install, onToggle }) {
  const output = section.querySelector('[role="log"]');
  const form = section.querySelector('form');
  const input = section.querySelector('input');
  const search = createSearch(pages);
  const history = [];
  let historyAt = 0;
  /** What `open <number>` opens: the last list shown. */
  let listed = pages;
  let busy = false;

  /** Prints a line of texts and elements. */
  function print(...content) {
    const line = document.createElement('p');
    line.append(...content);
    output.append(line);
    return line;
  }

  function element(tag, text, properties = {}) {
    return Object.assign(document.createElement(tag), { textContent: text, ...properties });
  }

  /** Prints two columns, the first as wide as its longest text. */
  function printTable(rows) {
    const table = element('dl', '');
    for (const [term, ...details] of rows) {
      const dt = element('dt', '');
      const dd = element('dd', '');
      dt.append(term);
      dd.append(...details);
      table.append(dt, dd);
    }
    output.append(table);
  }

  const commands = {
    help: () => printTable(HELP),
    ls() {
      listed = pages;
      printTable(pages.map((page, i) => [`${i + 1}`, element('a', page.name, { href: page.href }), ` ${page.about}`]));
    },
    open(target) {
      const name = target.toLowerCase().replace(/^[./]+|(\.html)?\/?$/g, '');
      const found = /^\d+$/.test(name) ? listed[Number(name) - 1] : pages.find((page) => page.name === name || [`${name}.html`, `${name}/`].includes(page.href));
      if (found) {
        print(`Opening ${found.name ?? found.page.name} …`);
        location.href = found.href;
      } else {
        print(target ? `There is no “${target}” to open. ls lists the pages.` : 'Open what? For example: open music');
      }
    },
    async search(words) {
      if (!words) {
        print('Search for what? For example: search cookies');
        return;
      }
      const note = print('Searching …');
      const { results, unread } = await search(words);
      note.remove();
      const shown = results.slice(0, RESULTS_SHOWN);
      // Also when there are none, so that a number cannot open a match of an earlier search.
      listed = shown;
      printTable(shown.map(({ page, href, parts }, i) => {
        const link = element('a', '', { href });
        link.append(...parts.map(({ text, match }) => (match ? element('mark', text) : text)));
        return [`${i + 1}`, element('b', page.name), ' ', link];
      }));
      if (!results.length) print(`Nothing found for “${words}”. help lists the commands.`);
      else if (results.length > shown.length) print(`The best ${shown.length} of ${results.length} matches. Add a word to narrow it down, or open one by its number.`);
      else print(`${results.length} ${results.length === 1 ? 'match' : 'matches'}. Open one by its number: open 1`);
      if (unread.length) print(`Could not read: ${unread.join(', ')}. Search again to retry.`);
    },
    monster() {
      const lines = monster().split('\n').filter((line) => line.trim());
      if (!lines.length) {
        print('The monster is not here. Flaky, as ever.');
        return;
      }
      const indent = Math.min(...lines.map((line) => line.search(/\S/)));
      const picture = element('pre', lines.map((line) => line.slice(indent).trimEnd()).join('\n'), { className: 'ascii' });
      picture.setAttribute('role', 'img');
      picture.setAttribute('aria-label', 'The Flaky Test Monster in ASCII');
      output.append(picture);
    },
    async install() {
      print(INSTALL_NOTES[await install()]);
    },
    clear: () => output.replaceChildren(),
    exit: () => toggle(),
  };

  /** Runs one line. */
  async function run(line) {
    print(element('b', PROMPT + line));
    if (!line) return;
    const [first, ...rest] = line.split(/\s+/);
    const typed = first.toLowerCase();
    const name = Object.hasOwn(ALIASES, typed) ? ALIASES[typed] : typed;
    // "open source" is a command, "clear nights" are words to look for.
    if (Object.hasOwn(commands, name) && (!rest.length || WITH_ARGUMENT.includes(name))) await commands[name](rest.join(' '));
    else await commands.search(line);
  }

  /** The one command or page name that starts like the word being typed, for Tab. */
  function completion() {
    const [, before, word] = input.value.match(/^(.*\s)?(\S*)$/);
    if (!word) return null;
    const names = !before ? Object.keys(commands) : /^\s*(open|cd)\s+$/i.test(before) ? pages.map((page) => page.name) : [];
    const matches = names.filter((name) => name.startsWith(word.toLowerCase()) && name !== word);
    return matches.length === 1 ? `${before ?? ''}${matches[0]}${WITH_ARGUMENT.includes(matches[0]) ? ' ' : ''}` : null;
  }

  function toggle() {
    const open = section.hidden;
    section.hidden = !open;
    document.body.classList.toggle('in-terminal', open);
    if (open) {
      if (!output.childElementCount) print('Type words to search the pages, or help for the commands. Escape goes back to the menu.');
      input.focus();
    }
    onToggle(open);
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (busy) return;
    const line = input.value.trim();
    input.value = '';
    if (line && history.at(-1) !== line) history.push(line);
    historyAt = history.length;
    busy = true;
    try {
      await run(line);
    } finally {
      busy = false;
    }
    section.scrollTop = section.scrollHeight;
  });

  input.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey || event.isComposing) return;
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      historyAt = Math.max(0, Math.min(history.length, historyAt + (event.key === 'ArrowUp' ? -1 : 1)));
      input.value = history[historyAt] ?? '';
    } else if (event.key === 'Tab') {
      // Only when there is something to complete: otherwise Tab moves on, as everywhere.
      const completed = completion();
      if (!completed) return;
      input.value = completed;
    } else {
      return;
    }
    event.preventDefault();
  });

  // As in a terminal, a click anywhere is a click on the prompt, unless it selects text.
  section.addEventListener('click', (event) => {
    if (!event.target.closest('a, button') && getSelection().isCollapsed) input.focus();
  });

  return { toggle, isOpen: () => !section.hidden };
}
