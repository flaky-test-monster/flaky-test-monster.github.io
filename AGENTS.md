# AGENTS.md

Guidance for coding agents working on Flakifier. Read `README.md` for what the app does
and how it is used; this file covers how the code is laid out and how to change it safely.

## What this is

Flakifier turns a webcam photo into a 3D-printable STL figure (Flaky Test Monster, marble
bust, LEGO-style minifigure, ...). A plain Node server (`server.js`) serves a vanilla JS
frontend (`public/`) and runs the server-side pipelines; an in-browser pipeline and the
monster scan run entirely client-side. `public/music.html` is a separate music page with no
backend of its own; its jury vote and scoreboard can optionally run on a Supabase project
(`supabase/migrations/`), called straight from the browser.

## Hard rules

- **No npm dependencies, no bundler, no framework, no database.** `package.json` has no
  `dependencies` and must stay that way. Use Node built-ins (`node:http`, `node:fs/promises`,
  `node:crypto`, ...) and browser APIs. The only exceptions:
  - Browser libraries loaded from jsDelivr by URL with a pinned version (Three.js via the
    import map in `public/flakifier.html`, Transformers.js in `public/js/browser-worker.js` and
    `public/js/rochuspark-llm.js`).
  - Build tools pinned in `scripts/build-pages.sh` and fetched by `npx` at build time.
  - The music page's optional online vote: supabase-js from jsDelivr, pinned, in
    `public/js/music-online.js`, against a Supabase project. Its schema lives in
    `supabase/migrations/`; the tables are closed to the browser and reached only through
    the functions there, which check every input. Keep it that way, and keep the email
    vote working when no project is configured. The same project counts QR code scans:
    `public/js/qr-track.js`, on every public page but `start.html`, calls `track_qr_scan` with a plain
    `fetch` (no library) and must never affect the page when it fails or is not set up.
  - GoatCounter page-view counting (`gc.zgo.at/count.js`) on `start.html`, `flakifier.html`, `music.html`, `about.html`,
    `spooky.html`, `migration-v1/` and `rochuspark.html` (there also an event per chat message sent, without its text).
    It is optional by nature: nothing may depend on it loading.
- **Node 22+, ES modules only** (`"type": "module"`). Use `import.meta.dirname`, top-level
  `await`, `process.loadEnvFile()`; no CommonJS.
- **API keys stay on the server.** They are read from `.env` and never sent to the browser
  or written to job files or logs. Never commit `.env`, `jobs/`, `logs/`, `models/`,
  `vendor/` or `_site/`.
- **Every server method must degrade gracefully.** A missing key or missing local install
  disables that method with a human-readable reason (see `API_KEY_SERVICES` and
  `localUnavailableReason`); the server must still start.
- **The frontend must work on GitHub Pages**, where there is no backend
  (`data-backend="none"` on `<html>`). Anything that calls `/api/...` must check for that
  and disable itself with a clear notice instead of failing.

## Layout

```
server.js               HTTP server: routing table, static files, /api endpoints, job runner
lib/
  figures.js            figure presets: prompts, local prompts/LoRAs, reference images
  openai.js             OpenAI image edit (figure PNG) and shape-list generation (JSON)
  tripo.js              Tripo3D image → GLB/STL, polling
  local.js              local pipeline: mflux (FLUX.1 Kontext) + pixal3d.cpp trellis-server
  mesh.js               shape list → STL (simple-shapes method)
  stl.js                GLB → binary STL converter
  jobs.js               jobs/<uuid>/ storage; the only module-level state on the server
public/
  flakifier.html        main app page (import map for Three.js lives here)
  music.html            music page, also the start page (/); optional Supabase vote (meta tags)
  start.html            terminal start page (unlisted experiment: nothing links to it): a menu
                        of all the pages, installable as an app (start.webmanifest,
                        js/install.js), the monster in ASCII 3D (start.css, js/start.js,
                        js/ascii-monster.js, media/monster/) and, behind Escape, a command line
                        that searches the pages (js/terminal.js)
  sw.js                 service worker of the installed app and the garden, served at /sw.js: offline copies of
                        the pages; the Pages build fills in its version and file list
  sudo-bad-agents/      private page, linked from start.html only, served at /sudo-bad-agents/: self-contained
                        (index.html, sudo.css, sudo.js, media/); see its README.md
  admin/                admin page of the vote, served at /admin/: index.html (sign in, list,
                        add and delete ballots, QR codes), admin.js, admin-qr.js (the QR
                        codes), admin.css; imports the shared modules with '../js/x.js'
  about.html            about page: the monster's story, a timeline with photos (media/about/)
  spooky.html           “From Failure to Fun”, two Halloween stories for Syntax (spooky.css)
  spaceship/            “DIY Spaceship” (unlisted: only start.html links to it), served at /spaceship/;
                        all its files are here: index.html, a console with the screen of an
                        invaders shooter on the song's beat whose invaders are the song's
                        words, over a deck of icon keys; spaceship.css plus
                        spaceship-1963.css (its 1963 look, over it); spaceship-game.js (the
                        game and the deck), spaceship-lyrics.js (the lyrics read into cues, no
                        DOM), spaceship-beats.js (the beat grid from the MIDI tempo map, no
                        DOM), spaceship-player.js (the two stems played as one with Web
                        Audio), spaceship-export.js (the video export's dialog); media/ (stems, lyrics VTT, pixel monster SVG, fonts/)
  rochuspark.html       “Christmas at Rochuspark”, karaoke song deck; inline CSS/JS
                        (photos: media/rochuspark/; the chat's local AI: js/rochuspark-llm.js)
  migration-v1/         “The Migration V1”, the ASCII garden, served at /migration-v1/; all its files are here: index.html,
                        flowers that walk, jump and become fireworks on the beat of elias2-1.mp3; migration-v1.css;
                        migration-v1.js (player and choreography), -ascii.js (its screen: light buffer to characters,
                        drawn with WebGL), -shell.js (its command line: flags typed or tapped, and Return), -monster.js
                        (the Flaky Test Monster in it, as a starship and walking along; mesh: ../media/monster/),
                        -sound.js (its shots and hits as notes, with Web Audio), -opening.js (the opening as in a
                        trailer, on the page and in the video), -export.js (records the garden, as it is played, as
                        MP4/WebM), -reel.js (its endless loop as a video with sound, encoded frame by frame with
                        WebCodecs), -score.js (beats, sung notes, chords and loudness of the song, measured once; a new
                        mix needs a new one); media/ (the song, its loop for the endless video, the link preview's picture)
  css/                  header.css (the header all pages share), style.css (app), music.css
                        (music page), about.css (about page), spooky.css,
                        start.css (terminal start page)
  js/                   ES modules, imported with relative './x.js' paths
    app.js              main UI controller
    start.js            start.html: menu keys, turning the monster; terminal.js is its command
                        line, site-search.js searches the text of the pages for it (and reads
                        SLIDES in rochuspark.html)
    install.js          start.html as an app: opens the install dialog
    offline.js          registers sw.js (start.html and the garden), has it keep the garden's song
    ascii-monster.js    low-poly mesh → ASCII text; runs in browser and Node (no DOM)
    browser-worker.js   in-browser pipeline worker (Transformers.js models)
    rochuspark-llm.js   worker for the Rochuspark chat's optional local language model
    rochuspark-export.js  draws the Rochuspark deck on a canvas for the video export
    video-recorder.js   records a canvas with a sound track as MP4/WebM (Rochuspark, spaceship; the garden takes its settings)
    gif.js              animated GIF encoder (no DOM), for the garden's end screen; the loop itself is walkOn() in migration-v1.js
    mp4.js              MP4 writer (no DOM), for the garden's endless video
    relief.js           mask + depth → watertight relief STL; runs in browser and Node (no DOM)
    caricature.js       face warp and monster parts for the relief
    monster-*.js        live face tracking and the monster score
    music-*.js          music page modules
    qr.js               QR code encoder (no DOM); qr-track.js counts scans of the codes
    viewer.js, zip.js   3D viewer, tiny zip writer
  media/                videos, songs, photos, the video's lyrics (WebVTT); copied as is into
                        the Pages build
supabase/migrations/    music vote schema: tables, RLS, cast_ballot / my_ballot / scoreboard,
                        and the admin_* functions, open to the users in public.admins only;
                        QR codes and their scans (track_qr_scan, admin_*_qr_link*)
figures/                reference images for figure presets (see figures/README.md)
scripts/
  install.sh            macOS installer (Node, plus local pipeline unless --cloud-only)
  start.sh              starts trellis-server (if installed) and the Node server
  make-seekable-mp3.js  repacks an MP3 at a constant bitrate without a loss, so that jumps in it are exact
  make-ascii-monster.js  the monster's STL → start.html's small mesh
  build-pages.sh        builds the static site into _site/ for GitHub Pages
.github/workflows/      pages.yml (deploy main), pr-preview.yml (per-PR previews)
```

## Running and checking changes

```sh
node server.js          # cloud pipelines only; http://localhost:3000
scripts/start.sh        # also starts the local 3D server when installed (--fast for quick tests)
scripts/build-pages.sh  # static build into _site/, as GitHub Pages will serve it
```

There is no test suite and no linter config. To check a change:

- `node --check <file>.js` for syntax on any changed JS file.
- Start the server and load the page; watch the server log and the browser console.
- For frontend changes, also run `scripts/build-pages.sh` and serve `_site/` (for example
  `npx --yes serve _site`) to confirm the backend-free build still works. The build script
  ends with `grep -q` sanity checks; keep them passing.
- Pure modules such as `lib/mesh.js`, `lib/stl.js` and `public/js/relief.js` can be
  exercised directly from a small `node -e` / `node --input-type=module` script.
- Full pipeline runs cost money (OpenAI, Tripo3D) or take minutes (local). Don't trigger
  them without the user's go-ahead.

## Conventions

- **Style:** 2-space indent, single quotes, semicolons, `const` by default. Named
  `UPPER_SNAKE_CASE` constants at the top of a module instead of magic numbers.
- **Comments:** each module starts with a short comment saying what it does; exported
  functions and non-obvious constants get JSDoc (`/** ... */`, with `@param` types).
  Comments explain *why*, in plain sentences.
- **Errors:** server handlers throw `HttpError(status, message)`; messages are short,
  user-facing and say what to do. Failed jobs write `error.txt`.
- **Frontend modules** import each other with relative paths (`./monster-face.js`). Pages
  link assets relatively (`public/js/...`, `public/css/...`) because GitHub Pages serves
  the site under a sub-path. Don't introduce absolute `/public/...` URLs.
- **CSS:** shared values are custom properties (tokens); reuse them rather than adding
  near-duplicate colors or sizes. Keep it accessible: semantic HTML, visible focus,
  readable in high contrast.
- **Job files** follow the fixed names in `lib/jobs.js` (`JOB_FILE_PATTERN`). If you add a
  file type, update that pattern and keep older job folders readable.
- **Backwards compatibility:** old pipeline names (`LEGACY_PIPELINES`) and old image names
  (`statue.png`, `lego.png`) are still accepted; don't drop them.

## When you change things, also update

- **`README.md`** whenever user-visible behavior, setup, env vars, methods, figures or
  costs change. It is the user documentation and is kept accurate.
- **`.env.example`** when adding or renaming an environment variable.
- **`scripts/build-pages.sh`** when adding, moving or renaming files under `public/`: it
  copies media, minifies `public/js/*.js` and `public/css/*.css`, and rewrites asset links
  with a `?v=<commit>` cache buster. It also lists the pages, scripts and stylesheets for
  `sw.js`, which keeps them for being offline: a page in a new folder has to be added there. New HTML pages need their own build line, and the
  `sed` that versions links must still match the new paths.
- **`STATIC_TYPES` in `server.js`** when serving a new file extension.
- **`lib/figures.js`** (and `figures/` + `figures/README.md` for reference images) when
  adding a figure preset.

## Commits and PRs

- Small, focused commits with a short, descriptive subject (for example
  `Music page: ...` or `fix: ...`).
- Every PR from a branch in this repo gets a preview on GitHub Pages under
  `pr-preview/pr-<number>/`; check it for frontend changes.
