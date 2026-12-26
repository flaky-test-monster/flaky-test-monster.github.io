/**
 * Searches the text of the site's own pages, for the terminal of start.html. There is no index
 * to build or keep up to date: the first search fetches the pages and reads their text.
 */

/** The elements whose text is one entry each, unless they hold another of these. */
const BLOCKS = 'h1, h2, h3, h4, p, li, figcaption, summary, dt, dd';
/** The spaceship page has its lyrics in a dialog, which is there to be read. */
const LYRICS_DIALOG = 'dialog[data-lyrics-dialog]';
/** What a visitor who opens the page does not read there. */
const SKIPPED = `[hidden], [aria-hidden="true"], script, style, noscript, template, nav, dialog:not(${LYRICS_DIALOG}), .visually-hidden`;
/** The Rochuspark deck draws its slides from this list in its script, so they are read there. */
const SLIDES = /const SLIDES = \[([\s\S]*?)\n\s*\];/;
/** The number in the address of the first of them: the deck's cover is #1. */
const FIRST_SLIDE = 2;
const SLIDE = /\{\s*section:.*/g;
/** Characters of an entry shown around the match. */
const SNIPPET_BEFORE = 50;
const SNIPPET_LENGTH = 170;
/** Words of an entry in its link, enough for the browser to find the place. */
const LINK_WORDS = 6;
const LINE_BREAK = ' / ';

/**
 * @typedef {{ name: string, href: string }} Page
 * @typedef {{ page: Page, text: string, plain: string, heading: boolean, href: string }} Entry
 * @typedef {{ page: Page, href: string, parts: { text: string, match: boolean }[] }} Result
 */

/** Lower case, without accents and typographic quotes; every character keeps its place, so a
 * match in it is a match at the same place in the original. */
const plainText = (text) => text.replace(/[^\n -~]/g, (char) => ({ '’': "'", '‘': "'", '“': '"', '”': '"' }[char]
  ?? char.normalize('NFD')[0])).replace(/[^\n]/g, (char) => char.toLowerCase()[0]);

/** A string property out of a slide's source, which is written in either kind of quotes. */
function slideText(source, property) {
  const match = source.match(new RegExp(`\\b${property}: (?:'((?:\\\\.|[^'\\\\])*)'|"((?:\\\\.|[^"\\\\])*)")`));
  return (match?.[1] ?? match?.[2] ?? '').replace(/\\(.)/g, '$1');
}

/** A link that opens the page at a text; browsers that do not know these just open the page. */
function linkTo(href, text) {
  const words = text.split(LINE_BREAK)[0].split(' ').slice(0, LINK_WORDS).join(' ');
  // Dashes, commas and ampersands have a meaning in such a link.
  return `${href}#:~:text=${encodeURIComponent(words).replace(/-/g, '%2D')}`;
}

/** Reads the entries out of a page's HTML. */
function readPage(page, html) {
  const entries = [];
  const add = (text, href, heading = false) => entries.push({ page, text, plain: plainText(text), heading, href });
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const slides = html.match(SLIDES)?.[1].match(SLIDE) ?? [];
  slides.forEach((slide, i) => {
    add([slideText(slide, 'line'), slideText(slide, 'takeaway')].filter(Boolean).join(LINE_BREAK), `${page.href}#${i + FIRST_SLIDE}`);
  });
  const about = doc.querySelector('meta[name="description"]')?.content;
  if (about) add(about, page.href);
  // A deck's other text is the buttons around it, not something to read.
  if (slides.length) return entries;
  doc.querySelectorAll(SKIPPED).forEach((element) => element.remove());
  doc.querySelectorAll('br').forEach((element) => element.replaceWith(LINE_BREAK));
  for (const element of doc.querySelectorAll(BLOCKS)) {
    if (element.querySelector(BLOCKS)) continue;
    const text = element.textContent.replace(/\s+/g, ' ').trim();
    // A link cannot point into a dialog, which is closed when the page opens.
    const href = element.closest(LYRICS_DIALOG) ? page.href : linkTo(page.href, text);
    if (text) add(text, href, /^H\d$/.test(element.tagName));
  }
  return entries;
}

/** Cuts an entry to the part around its first match, and splits it at the matches. */
function snippet({ text, plain }, words) {
  const first = Math.min(...words.map((word) => plain.indexOf(word)));
  let start = Math.max(0, first - SNIPPET_BEFORE);
  if (start > 0) start = text.indexOf(' ', start) + 1 || start;
  start = Math.min(start, first);
  let end = Math.min(text.length, start + SNIPPET_LENGTH);
  if (end < text.length) end = Math.max(text.lastIndexOf(' ', end), first + 1);
  const marked = new Uint8Array(end - start);
  for (const word of words) {
    for (let at = plain.indexOf(word, start); at >= 0 && at < end; at = plain.indexOf(word, at + word.length)) {
      marked.fill(1, at - start, at - start + word.length);
    }
  }
  const parts = [];
  if (start > 0) parts.push({ text: '… ', match: false });
  for (let from = start, to; from < end; from = to) {
    to = from;
    while (to < end && marked[to - start] === marked[from - start]) to++;
    parts.push({ text: text.slice(from, to), match: marked[from - start] === 1 });
  }
  if (end < text.length) parts.push({ text: ' …', match: false });
  return parts;
}

/**
 * Makes the search over some pages.
 * @param {Page[]} pages
 * @returns {(query: string) => Promise<{ results: Result[], unread: string[] }>} finds the
 *   entries with every word of the query, the best first; unread names the pages that could
 *   not be fetched, which the next search tries again
 */
export function createSearch(pages) {
  /** @type {Map<Page, Entry[]>} */
  const read = new Map();

  return async function search(query) {
    await Promise.all(pages.filter((page) => !read.has(page)).map(async (page) => {
      try {
        const response = await fetch(page.href);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        read.set(page, readPage(page, await response.text()));
      } catch (err) {
        console.error(`Could not read ${page.href}:`, err);
      }
    }));
    const phrase = plainText(query).trim().replace(/\s+/g, ' ');
    const words = [...new Set(phrase.split(' '))].filter(Boolean);
    const score = (entry) => (entry.plain.includes(phrase) ? 2 : 0) + (entry.heading ? 1 : 0);
    const results = !words.length ? [] : pages.flatMap((page) => read.get(page) ?? [])
      .filter((entry) => words.every((word) => entry.plain.includes(word)))
      .map((entry) => ({ entry, score: score(entry) }))
      .sort((a, b) => b.score - a.score)
      .map(({ entry }) => ({ page: entry.page, href: entry.href, parts: snippet(entry, words) }));
    return { results, unread: pages.filter((page) => !read.has(page)).map((page) => page.name) };
  };
}
