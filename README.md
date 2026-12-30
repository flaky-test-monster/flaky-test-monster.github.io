# Flakifier

Turn a webcam photo into a 3D-printable STL figure: the Flaky
Test Monster in one of three looks, a marble bust, or a LEGO-style minifigure. The app
itself is plain Node and vanilla JavaScript: no npm dependencies, no bundler, no
database. The models run in the cloud (OpenAI, Tripo3D) or, with the local pipeline,
entirely on your Mac.

Before clicking **Flakify**, pick **how to make it** (the 3D method, each explained in
plain words on the form) and then a **figure** (what the photo turns into). Methods that
cannot run here are greyed out with the reason, for example a missing API key or no server
on the GitHub Pages preview. The figure list depends on the method: the server methods offer
the figures below, the in-browser method offers its relief shapes.

Figures for the server methods, defined with their prompts in `lib/figures.js`:

- **Marble bust**
- **LEGO minifigure**
- **Flaky Test Monster** (default): a green monster figurine with your hair, glasses and beard
- **Monster LEGO minifigure** and **Monster Playmobil pirate:** the monster as a toy

The three monster prompts refer to the reference image in
`figures/flaky-test-monster.jpg`, which the OpenAI pipelines send along with the photo;
without it, the prompt's own description has to carry the look. The local pipeline
uses only the photo, because FLUX.1 Kontext takes a single image.

3D methods:

- **Tripo3D (default):** photo → OpenAI Images (figure PNG) → Tripo3D (image to 3D, GLB)
  → STL.
- **Simple shapes (OpenAI only):** photo → OpenAI Images (figure PNG) → GPT vision model
  (figure as a list of solid shapes, JSON) → local mesher (STL).
- **Local, on this Mac:** photo → FLUX.1 Kontext via mflux (figure PNG) → pixal3d.cpp
  `trellis-server` (image to 3D, GLB) → STL. No API keys, no cloud, no cost per run. See
  [Local pipeline](#local-pipeline-apple-silicon).

- **Free and private, in this browser:** photo → face landmarks, background removal and
  depth map → relief STL, with free open models that the browser downloads and runs itself.
  No API keys, no install and no GPU server; the photo never leaves the device. It makes a
  3D relief (a monster bobblehead, smooth, rounded or LEGO-style bricks) rather than a full
  statue. See
  [In-browser pipeline](#in-browser-pipeline).

The form lists them as *Best quality, in the cloud* (Tripo3D), *Chunky toy look, in the
cloud* (simple shapes), *Private, on the Flakifier Mac* (local) and *Free and private, in
this browser*, and picks the first one that can run. `GET /api/pipelines` tells the page
which server methods are set up.

OpenAI has no image-to-3D API, so with simple shapes the GPT model doesn't return a
mesh directly. It looks at the figure image and describes the figure as 20 to 100
simple solids: ellipsoids, boxes, cylinders or cones, and tori, with sizes and positions
in millimetres. `lib/mesh.js` turns those solids into triangles, centers the result on
the build plate and scales it to 100 mm tall. Expect a stylised toy look, not a sculpted
likeness.

## Requirements

- macOS (the install script) and Node 22 or newer, which the script installs
- For the local pipeline: an Apple Silicon Mac, ideally with 32 GB of memory, and about
  50 GB of free disk space
- An OpenAI API key with access to `gpt-image-1` and, for the simple-shapes method, a vision
  model that supports structured outputs (default `gpt-5`)
- A Tripo3D API key for the Tripo3D method

## Get the API keys

**OpenAI.** Sign in at <https://platform.openai.com/>, open *API keys* and create a new
secret key. Usage is billed, so add a small amount of credit to the account first. The
key starts with `sk-`.

**Tripo3D.** Sign in at <https://platform.tripo3d.ai/>, open *API keys* and create a key.
It starts with `tsk_`. New accounts get some free credits; image-to-3D runs cost credits
per model.

## Install

```sh
scripts/install.sh              # everything, including the local pipeline
scripts/install.sh --cloud-only # just Node, for the OpenAI and Tripo3D pipelines
```

The installer is macOS only and safe to re-run; finished steps are skipped. It installs
the Xcode command line tools and Homebrew if they are missing, Node 22+, and, unless you
pass `--cloud-only`, everything the [local pipeline](#local-pipeline-apple-silicon)
needs. The full install downloads about 45 GB and pauses twice for you: to paste a
Hugging Face token, and to accept the FLUX.1 Kontext licence in the browser.

For the cloud pipelines, add your keys:

```sh
cp .env.example .env
```

Edit `.env` and paste the keys:

```
OPENAI_API_KEY=sk-...
TRIPO_API_KEY=tsk_...
```

The server always starts and logs which pipelines are unavailable and why: without
`TRIPO_API_KEY` the Tripo3D method is off, and without any `.env` only the local
pipeline can run. Optional overrides: `OPENAI_IMAGE_MODEL`
(default `gpt-image-1`), `OPENAI_MODEL` (default `gpt-5`), `TARGET_HEIGHT_MM` (simple-shapes
figure height, default `100`) and `PORT` (default `3000`, read from the shell).

The keys are read on the server with `process.loadEnvFile()` and never sent to the
browser. `.env` and the `jobs/` folder are gitignored.

## Run

```sh
scripts/start.sh
```

This starts the local 3D server in the background when the local pipeline is installed
(log in `logs/trellis-server.log`), waits until it is ready, then starts Flakifier. Ctrl-C
stops both. A 3D server you already started yourself is reused and left running.
`node server.js` still works when you only use the cloud pipelines.

Open <http://localhost:3000/flakifier> (the start page, <http://localhost:3000>, is the music
page). Take a photo, choose how to make it and a figure, and click
**Flakify**. The stepper lights up as each stage finishes, the styled image
appears as soon as it is ready, and the final screen shows the model in a rotating 3D
viewer with download buttons for the STL, the styled image and the original photo, plus
the GLB from Tripo3D or the local pipeline.

Every run writes its files to `jobs/<uuid>/`: `pipeline.txt`, `figure.txt`, `name.txt`
(when named), `input.png` or `input.jpg`, then `figure.png`, then `model.glb` (Tripo3D
and local) or `model.json` (simple shapes, the shape list the model returned), then
`model.stl`, and `error.txt` if something went wrong. Older runs have `statue.png` or
`lego.png` instead of `figure.png` and still open. Past runs are listed on the start
screen, where you can reopen or delete them.

## Terminal start page (experiment)

`start.html` (`/start` with `npm start`) is a possible new start page. It is unlisted: no page
links to it, and it asks search engines not to index it. It looks like a terminal, in black
and white: a list of all the pages, the unlisted ones (`spaceship/`, `sudo-bad-agents/`) and the
admin page (`admin/`, which asks for a sign-in) included, and the Flaky Test Monster in ASCII, drawn live from a 3D model.

- **Keys:** ↑ and ↓ (or 1 to 9) pick a page and Enter opens it; ← and → turn the monster,
  Shift with ↑ and ↓ tilts it, Space lets it sway or holds it still, L
  switches between the line drawing and a filled one (`?filled` opens that one). It can also be dragged
  with the mouse or a finger. With reduced motion it only moves when you turn it.
- **Terminal:** Escape (or the **terminal** button) swaps the menu for a plain command line,
  and back. Type any words to search the text of the pages in the menu, song lyrics and slides
  included; matches link to their place on the page, and `open 2` opens the second one. The
  other commands are `ls`, `open music`, `monster`, `install`, `clear`, `exit` and `help`; ↑ and ↓ go
  through earlier commands and Tab completes one. The search runs in the browser: the first
  one fetches the pages, so there is no index to update.
- **An app to install:** the page is a PWA. Where the browser has an install dialog (Chrome,
  Edge), an **install** button shows (or press I); elsewhere use the browser's own menu, *Add to
  Home Screen* on an iPhone or iPad, *Add to Dock* in Safari on a Mac. The app opens on this page
  and covers the whole site. No other page offers it, so visitors of those are not led here.
  - **Offline:** on GitHub Pages, the first visit of the start page or the ASCII garden keeps every page with its
    scripts and styles (`public/sw.js`), and photos are kept once seen. Online, pages
    come fresh from the network, unless it takes longer than 3 seconds. The garden also keeps its song. Other songs, videos, votes, the 3D viewer and models that load from
    other servers need a connection. With `npm start`, the start page is
    kept and whatever else was opened before.
  - **Files:** `public/start.webmanifest`, `public/js/install.js`, `public/js/offline.js`, `public/sw.js` (served at
    `/sw.js`) and the icons `public/media/monster/icon-*.png`, the filled-in ASCII monster.
- **The model** is `public/media/monster/flaky.mesh`, about 15,000 triangles made from the
  500,000 of the printable STL (not in the repository) with
  `node scripts/make-ascii-monster.js flaky.stl`. The script also gives eyes, teeth, hair and
  body their brightness, by their place on this model, and adds the pupils.
- **Link preview:** `public/media/monster/share.png` (1200 × 630).

## Monster scan

The camera does not start by itself: click **Start the camera** on the camera card. After
that it turns on again whenever you come back to the start, until you reload the page.

The monster scan is always on while the camera is: it tracks your face in the live webcam
video and keeps a **monster score** from 0 (human) to 100 (Flaky Test Monster). Nothing is
uploaded and no API key is needed.

The score is all in the mouth: closed is 0, wide open is 100. Up to four faces are
tracked at once, each with its own score; the preview shows the highest. Openness is the gap between the lips
over the width of the mouth, so it does not matter how close you sit to the camera (see
`public/js/monster-score.js`). Below 40 is human, 60 and up is a monster, in between is
suspicious. Each frame is blended with the previous score so the score does not jitter.
The score sits over the camera preview, as a compact badge in the page and larger in full
screen (with how many faces in view are monsters). A checkbox next to the verdict stays
unchecked while you are human and is checked once you are a monster, and a polite
instruction says what to do: look into the camera, then open your eyes and mouth wide like
the monster. Screen readers hear the verdict and the monster count from the status line under the
camera.

As the score climbs the preview turns into a high-contrast poster. Once you are a monster
it goes green, and every monster face gets white eyes with small black pupils and a red
tongue in its open mouth. **Take photo** keeps what the preview shows: the photo it hands
to the 3D methods has the poster look at the strength the score has reached, and the green,
eyes and tongue if you are a monster. Keep your mouth closed for a plain photo.

When the score hits 100 the scan takes a **monster photo** of the preview, effects and
all, with a white flash and a shutter click. While the score stays at 100 it takes another
every 5 seconds. The last 6 show as small thumbnails to the right of the video (below it
on a phone, over it in full screen). Click one to see it in place of the video, with
**Back to camera** (or Escape), **Download**, and **Save to recent runs**, which keeps it
as a "Monster photo" run that holds only the photo and costs nothing; open that run to
flakify the photo. New photos keep coming in as thumbnails without taking over the view. Saving goes through `POST /api/photos`.

Faces are tracked by [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)
(`public/js/monster-face.js`), loaded from jsDelivr with its model from Google's storage when
the camera first starts (a few MB, then cached by the browser). The shutter click plays
from the first click or tap on the page on, since browsers keep pages silent until then.

## Local pipeline (Apple Silicon)

Runs the whole pipeline on your Mac with two open models, for every figure preset. Tested
hardware for the underlying projects is Apple Silicon with 24 to 32 GB of unified memory;
on 32 GB, run nothing else heavy alongside. The two steps run one after the other, so their memory
needs don't add up.

| Step | Model | Licence |
|---|---|---|
| Figure image | [FLUX.1 Kontext \[dev\]](https://huggingface.co/black-forest-labs/FLUX.1-Kontext-dev) via [mflux](https://github.com/filipstrand/mflux) | FLUX.1 \[dev\] Non-Commercial: personal use is fine, commercial use needs a licence from Black Forest Labs |
| LEGO style (LEGO figures only) | [Kontext-Style/LEGO_lora](https://huggingface.co/Kontext-Style/LEGO_lora), a LoRA for FLUX.1 Kontext | Check the model page; as a FLUX.1 \[dev\] add-on it is non-commercial at most |
| Image to 3D | TRELLIS.2 via [pixal3d.cpp](https://github.com/LighthausInc/pixal3d.cpp) | MIT (code and TRELLIS.2 weights); the DINOv3 encoder is under Meta's DINOv3 licence |

Neither is restricted to particular regions. Hunyuan3D was not chosen because its
licence excludes the EU, UK and South Korea.

### What `scripts/install.sh` sets up

- **uv, CMake and Ninja** from Homebrew.
- **mflux** with `uv tool install mflux`, which puts `mflux-generate-kontext` in
  `~/.local/bin`. `scripts/start.sh` adds that folder to `PATH`; if you start
  Flakifier another way, set `MFLUX_COMMAND` to the full path.
- **pixal3d.cpp**, cloned into `vendor/pixal3d.cpp` and built with Metal.
- **TRELLIS.2 weights**, the 8-bit GGUF set (about 11 GB) from
  [`ilintar/trellis2-gguf`](https://huggingface.co/ilintar/trellis2-gguf), into
  `models/trellis2/q8`.
- **FLUX.1 Kontext weights** (about 34 GB), cached by running one tiny edit, so the first
  bust doesn't stall on the download. The model is gated, so the installer asks you to
  accept its licence on Hugging Face first.
- **LEGO style LoRA** (about 360 MB), cached the same way. If it fails to load, the
  installer says so and carries on.

`vendor/`, `models/` and `logs/` are gitignored. Delete them and
`~/.cache/huggingface` to reclaim the space.

### Tuning

- `LOCAL_FAST=1` (or `scripts/start.sh --fast`) renders the statue image at 512×512 with
  8 steps instead of 1024×1024 with 20, roughly 10x less work, for testing the pipeline.
  The result is rougher.
- **LEGO figures** (*LEGO minifigure* and *Monster LEGO minifigure*) run FLUX.1 Kontext with
  the [LEGO style LoRA](https://huggingface.co/Kontext-Style/LEGO_lora), and their prompt
  starts with its trigger sentence, "Turn this image into the LEGO style." mflux downloads
  the LoRA on first use if the installer didn't. `LOCAL_LORAS=0` turns it off; those
  figures then use their plain prompt.
- `MFLUX_QUANTIZE` (default `8`) can be lowered to `4` to save memory at some cost in
  quality.
- `LOCAL_3D_RESOLUTION` (default `512`) can be `1024` or `1536` for more detail and
  longer runs.
- `LOCAL_3D_URL` (default `http://127.0.0.1:8080`) moves the 3D server; `scripts/start.sh`
  starts it on that address.
- The 3D server runs with `--no-texture`: a print only needs the shape, and skipping the
  texture bake saves several minutes.

### Use it

Pick **Local, on this Mac** as the 3D model method. If the 3D server isn't reachable or the mflux
command isn't found, Flakifier says so as soon as you click **Flakify**. Expect roughly
10 to 20 minutes per figure: 1 to 2 minutes for the image and the rest for the 3D model.
These times are estimates from the projects' published benchmarks, not measured with
Flakifier.

## In-browser pipeline

Pick **Free and private, in this browser** on the form. Everything runs in a Web Worker in
the page (`public/js/browser-worker.js`); the server only hands out the files, so this method
also works on the [GitHub Pages build](#github-pages-and-pr-previews), which has no server.
The progress steps read Models, Cut-out, Depth and STL, and the result shows the cut-out in
place of the figure image, with the depth map as an extra download.

| Step | Model | Licence | Download |
|---|---|---|---|
| Background removal | [MODNet](https://huggingface.co/Xenova/modnet) (ONNX) | Apache-2.0 | about 25 MB |
| Depth estimation | [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small) (ONNX) | Apache-2.0 | about 100 MB |
| Face landmarks | [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker), the monster scan's | Apache-2.0 | about 4 MB |
| Face depth, caricature, monster parts | `public/js/caricature.js`, no model | MIT (this repo) | none |
| Relief mesh and STL | `public/js/relief.js`, no model | MIT (this repo) | none |

The face landmarks are found on the page, since MediaPipe needs WebGL, and sent to the worker
with the photo. They are optional: without a face, or if the tracker cannot load, the figure
is made without the face touches below.

Both Transformers.js models run with [Transformers.js](https://github.com/huggingface/transformers.js)
3.8.1, loaded from the jsDelivr CDN. They are fetched from the Hugging Face Hub on the
first run (the page shows download progress) and kept in the browser's cache, so later
runs work without downloading again. WebGPU is used when the browser offers it (current
Chrome and Edge); otherwise the models run on the CPU through WebAssembly, which is slower
but works everywhere.

How the smooth STL is built: the cut-out's outline becomes a grid of square cells, 160
across the subject. Each cell gets a front face raised
by the depth map plus a dome that rounds the outline, a back face, and side walls along the
outline, so the mesh is closed and watertight. Only the largest connected piece of the
subject is kept, small gaps inside it (often in hair) are filled, and the outline is
smoothed so it does not show the grid's stair steps. Depth models make faces nearly flat,
so when a face is found its landmarks' own depth is blended in, which brings out the nose
and chin. The model is 100 mm tall, stands upright (Z up) and faces the front.

- **Monster bobblehead** (default): a relief with a flat back, warped into a caricature
  first. The head is 1.5 times bigger, and the eyes, nose and mouth are enlarged on top.
  Then the monster parts are added as separate solids sunk into the front: googly eyes
  with pupils looking two different ways, a tongue hanging over the chin (longer the wider
  the mouth is open), two fangs and two horns on the hair. The warp and the parts come
  from `public/js/caricature.js`. Without a face in the photo it is a plain relief.
- **Relief with a flat back:** about 3 to 17 mm thick. Lay it on its back in the slicer
  and it prints without supports.
- **Rounded on both sides:** also domed at the back, for a free-standing piece. A photo
  cropped at the shoulders gives it a flat bottom to stand on.
- **LEGO-style bricks:** the same relief built from bricks. Each grid point inside the
  outline becomes a stud-wide column, as thick as the relief there rounded to whole plates
  (LEGO proportions: a plate is 0.4 of the stud pitch), with a stud on its front, 32 studs
  across the subject. Flat back, so it prints lying down with the
  studs up. The columns form one closed mesh; each stud is its own closed shell sunk
  slightly into its column, which slicers merge when slicing. It is a printed look-alike,
  not a buildable LEGO set.

Results stay in the page: they are not listed under recent runs and are gone after a
reload or **Start over**, so download what you want to keep. Depth from a single photo is an estimate:
faces come out recognisable but flattened, and the back of a rounded figure is invented.

## GitHub Pages and PR previews

The frontend is published as a static site on GitHub Pages, so changes to the UI can be
tried without installing anything. Pages has no backend, so the build marks the page with
`data-backend="none"` and the app runs browser-only: the camera and the
[monster scan](#monster-scan) work, a taken photo can be downloaded, and a notice says
that the rest needs the Node server (`npm start`). Flakify works with the
[in-browser method](#in-browser-pipeline); the server methods are greyed out on the form,
saving scan photos is disabled and the recent runs are hidden.

- `.github/workflows/pages.yml` deploys `main` to the `gh-pages` branch.
- `.github/workflows/pr-preview.yml` deploys each pull request to
  `pr-preview/pr-<number>/` on the same branch, comments the preview URL on the PR, and
  removes the preview when the PR is closed. PRs from forks get no preview, because
  their token cannot push.
- `scripts/build-pages.sh` builds the site into `_site/`, minifying the JS and CSS with
  esbuild and the HTML with html-minifier-terser. Both are pinned and fetched by `npx`,
  so the app still has no npm dependencies; the Node server serves `public/` unminified.

One-time setup: in the repository's **Settings → Pages**, set **Source** to
**Deploy from a branch**, branch `gh-pages`, folder `/ (root)`. The branch is created by
the first deploy.

The site works from any account: the workflows build it for this repository's own Pages
address, `https://<owner>.github.io/<repo>/`, which the absolute links need (the
link preview images). A repository named `<owner>.github.io` is served at the root,
`https://<owner>.github.io/`, and the workflows build for that. If the site is served
somewhere else, such as a custom domain, set the repository variable `SITE_URL` (**Settings → Secrets and variables → Actions → Variables**) to that address,
for example `https://flaky.example.com/`. To build locally for another address, run
`SITE_URL=https://<owner>.github.io/<repo>/ scripts/build-pages.sh`.

## Music page vote and scoreboard

The music page (`public/music.html`) lets visitors give the songs Eurovision points (12, 10,
8 and down to 1, each score to one song only). With a [Supabase](https://supabase.com)
project the votes are cast online and a scoreboard shows the totals. The scoreboard starts
closed, so the points so far do not sway a jury before it votes; it loads only once opened,
then updates every 30 seconds and right after a vote. The votes can also be sent by email or
copied to paste into webmail, online or not; those reach you by email and are not counted on
the scoreboard. Without a project, email is the main button and the scoreboard stays hidden.

How it stays safe, with only a static page and the public anon key in the browser:

- **One ballot per voter.** Voters sign in anonymously with Supabase Auth, only when they
  cast their first votes. A ballot is final: a second one is turned away, so nobody can
  move their points after peeking at the scoreboard. The browser keeps the session, so a
  returning jury sees the votes it cast.
- **No direct table access.** Row level security is on and anon and authenticated have no
  rights on the tables. The page can only call three functions:
  `cast_ballot` checks every vote in the database (known songs, valid points, each score
  once, a jury name of at most 60 characters, voting open, no ballot cast before),
  `my_ballot` returns the caller's own ballot only, and `scoreboard` returns the totals
  only: never who gave what, and never the typed-in jury names.
- **The voter's country, from the connection.** Each ballot keeps the two-letter country
  Cloudflare, in front of Supabase, names for the caller (the `CF-IPCountry` header),
  never the IP address. The scoreboard shows only how many countries voted. The page says
  so next to the vote button. It is a best guess: a VPN changes it, and a ballot whose
  country is unknown (or comes through Tor) is kept without one. Whether Supabase passes
  the header on to the database is not documented, so check after the first votes:
  `select country, count(*) from public.ballots group by country;` If every row is
  empty, the header does not arrive and the count stays hidden.
- **An admin page, for admins only.** `admin/` (`public/admin/index.html`) lists every ballot, adds ballots
  (say for votes that came by email, checked like online ones) and deletes them, and opens
  or closes voting. Admins sign in with an email and password. Being signed in is not
  enough, since every voter is signed in too: each admin function checks that the account
  is not anonymous and is listed in `public.admins`, which only the SQL editor can change.
  The admin's session is kept apart from a voter's in the same browser.
- **Limits on new voters.** Supabase rate-limits anonymous sign-ins per IP address, and a
  Cloudflare Turnstile captcha can be required on top. Someone who clears their browser
  can still vote again; that is the trade-off of voting without an account.

Setup:

1. Create a Supabase project. In **Authentication → Sign In / Providers**, turn on
   **Allow anonymous sign-ins**. Use a project of its own for the vote: anonymous sign-ins
   are for the whole project, and anonymous users get the `authenticated` role, so any
   existing policy written `to authenticated` would let any visitor in. If you share a
   project, check those policies for `(auth.jwt() ->> 'is_anonymous')::boolean`.
   Supabase limits new anonymous users to 30 an hour per IP address by default. If many
   juries vote from one network, such as a party's Wi-Fi, raise it under
   **Authentication → Rate Limits**.
2. Run `supabase/migrations/20261011000000_music_votes.sql` in the SQL editor (or
   `supabase db push`). It can be run again; it upserts the songs. A song's id is the
   `data-song` attribute of its list item on the music page, so add new songs to both.
3. Give the page the project URL and the anon (publishable) key from **Project Settings →
   API**. For GitHub Pages, set them as repository variables (**Settings → Secrets and
   variables → Actions → Variables**) named `SUPABASE_URL` and `SUPABASE_ANON_KEY`; the
   build writes them into the pages' meta tags. For `npm start`, which serves the pages
   unbuilt, fill in the `flaky-supabase-*` meta tags in both `public/music.html` and
   `public/admin/index.html`, or try it as in "To try it locally" below. Both values are
   public by design.
4. Recommended: add a captcha. Create a Cloudflare Turnstile widget for your Pages host
   (for example `kertal.github.io`, and `localhost` to test), enter its secret key in Supabase under **Authentication →
   Attack Protection**. The site key of the project's widget is already in the
   `flaky-captcha-sitekey` meta tags of both pages; a repository variable
   `TURNSTILE_SITE_KEY` replaces it, say for a widget of your own. Supabase then asks for
   the captcha at every sign-in, the admin page's too, so a page without the site key
   cannot sign anyone in, admins included. The captcha is checked by Supabase, with the
   secret key, never in the browser.

5. For the admin page: in **Authentication → Users**, choose **Add user → Create new user**,
   with your email and a strong password, and tick **Auto Confirm User**. Then make that
   account an admin in the SQL editor:

   ```sql
   insert into public.admins (user_id) select id from auth.users where email = 'you@example.com';
   ```

   Open `admin/` (with the slash; the old address `music-admin.html` still works with
   `npm start`) and sign in. To remove an admin, delete their row from
   `public.admins`. Anyone else who signs in there, or signs up, gets no admin rights.

To close voting: the admin page's **Close voting**, or
`update public.contest set open = false;` (and `true` to open it again). The scoreboard
keeps showing the final totals.

### QR codes with counted scans

The admin page also makes QR codes, say for a poster, a flyer or a slide. Give the code a
description, a short name (filled in from the description; it goes into the link and cannot
change once printed) and the page it opens: the music page, the about page, the spooky story or
the app. The code links to that page with `?qr=<short name>`, for example
`https://kertal.github.io/flakifier/?qr=happylab-poster`. Each code shows its link, its scans
in all and in the last 7 days, the last scan, a bar for each of the last 30 days (UTC) and
the countries the scans came from, and can be saved as SVG (for print) or PNG.

- **What is counted.** When a page is opened with `?qr=`, it calls `track_qr_scan` once and
  takes the parameter out of the address bar, so a reload or a shared link does not count
  again. Each scan keeps the time and the two-letter country from `CF-IPCountry`, as the
  ballots do: no IP address and no user. Unknown short names are ignored.
- **Counts are a good guess, not proof.** Anyone can call `track_qr_scan` by hand, so a
  count can be inflated; at most 60 scans a minute count per code, which keeps the table
  small. A phone that opens the link twice, or a link preview in a chat, can count too.
- **Make codes for print on the main site.** The links point at the site the admin page is
  on. The admin page warns when that is a PR preview or `localhost`.
- **Deleting a code** deletes its scans too; printed copies still open the page, uncounted.

Setup: run `supabase/migrations/20261020000000_qr_links.sql` after the vote's migration, in
the SQL editor or with `supabase db push`. It can be run again. The pages that count scans
(`music.html`, `about.html`, `spooky.html`, `flakifier.html`) get the project from the same
`SUPABASE_URL` and `SUPABASE_ANON_KEY` repository variables; for `npm start`, fill in their
`flaky-supabase-*` meta tags. Without a project, the codes cannot be made and the pages just
ignore `?qr=`. To see the raw numbers:
`select slug, count(*) from public.qr_scans group by slug;`

To try it locally without touching the pages, build the site the way Pages does,
with the values in the environment, and serve the build:

```sh
SUPABASE_URL=https://YOUR-PROJECT.supabase.co SUPABASE_ANON_KEY=YOUR-ANON-KEY scripts/build-pages.sh
npx --yes serve _site   # then open /music.html, and /admin/ for the admin page
```

## Christmas at Rochuspark (song slides)

`rochuspark.html` (`/rochuspark` with `npm start`) is Flaky Santa's coworking carol as a
mock corporate all-hands deck, one lyric line per slide, in time with the song. The line
fills with green while it is sung, the next line waits underneath, and a “key takeaway” box
adds one short, deadpan line about coworking life (“Who ate my chocolate?”). Slides push
in from the side, like a presentation. The song is
`public/media/songs/flaky-santa-christmas-at-rochuspark.mp3`. It is one self-contained page
and needs no backend.

- **Screen share look:** the deck sits in a made-up video call, as if someone were sharing
  their screen: a half-transparent top bar over the shared screen with the meeting name, REC, a participant count
  and a meeting timer, a green frame around the shared screen, and the call's toolbar. In
  the top right is the presenter's video tile. It plays `public/media/rochuspark/presenter.mp4`
  (muted, in step with the song) when there is one, and otherwise shows the presenter's
  initials. `?presenter=Name` sets the name on the tile (default: Flaky Santa Ltd Super Intelligence). G turns the
  tile chroma green, for keying a video over it in an editor. The call's **Stop video** button
  (or V) hides the presenter's video and shows the initials; **Start video** brings it back.
  The video tile moves: drag it anywhere on the shared screen (mouse or finger). It also scales:
  drag its bottom-left corner, or press + and -. With the corner focused, the arrow keys scale
  it and Shift with the arrow keys moves it. Double-click it for the usual place and size. Both
  are remembered.
  On tablets the chat floats over the slide; on phones (upright or sideways) the call gets
  compact and the chat covers the screen. Touch screens hide the key list.
- **Chat:** the call's Chat button opens the meeting chat, where made-up participants heckle
  the show in time with the song (lame jokes, the singing, the forced rhymes, “it's all AI generated”); a badge
  counts unread messages. The singer (the host) answers back, a sysadmin keeps trying to
  `sudo silence flaky`, and the meeting app posts notices. You can type your own (try `sudo`).
  The messages are `CHAT` in the page.
- **Local AI in the chat:** the **Local AI** button in the message box loads a small language model
  (Qwen2.5-0.5B-Instruct, about 500 MB, once; the browser caches it) with Transformers.js and
  runs it in the browser: on the graphics card with WebGPU, otherwise on the CPU, slowly.
  Then one of the hecklers answers what you type, and new heckles about the line being sung
  arrive while the song plays, marked **AI**. Nothing you type leaves the device. The worker
  is `public/js/rochuspark-llm.js`; the personas are `PERSONAS` in the page.
- **Photos:** each slide shows a photo from `public/media/rochuspark/`, by name; that
  folder's README lists the file for each slide and the credits. A missing photo shows a
  plain green panel.
- **Pictures in time with a word:** on “The C, the O, the coworking” the picture builds up as
  each word is sung. The times are the slide's `cues` in the page. “Co co coworking” fills
  syllable by syllable; those times are the slide's `sung`.
- **Reactions:** the call's Reactions button (or M) lets a few pixel Flaky Test Monsters fly
  over the call until they vanish. With reduced motion they only fade in and out.
- **Karaoke:** the call starts unmuted, with Flaky Santa singing. The call's **Mute** button
  (or K) is your turn to sing: the vocals go off and the band plays on at the same spot; the
  button and Flaky Santa's tile show a muted mic. **Unmute** brings the singing back. The page
  loads both versions when it opens (the one that plays first, then the other), so a switch
  is instant.
  Without vocals it plays `public/media/songs/flaky-santa-christmas-at-rochuspark-instrumental.mp3`,
  which has the same timing as the full song. The choice is remembered in that browser;
  `?karaoke` (or `?vocals=0`) in the address opens the deck without vocals.
- **The rest of the toolbar:** Participants, Share screen, Record and End do nothing real;
  each shows a flaky-test joke instead (a new one on every click). Record toggles, and End
  fails like a flaky test, passing now and then. The lines are `JOKES` in the page.
- **Links to slides:** `#6` at the end of the address opens the sixth slide, with the song at
  that line. The address follows the slide being shown, so it can be copied at any time.
- **Reel mode (9:16):** the **Reel 9:16** button in the playback bar (or P) puts the whole
  call into an upright 9:16 column, for a screen recording to post as an Instagram reel. The
  slides stand upright: photo on top, the lyric in the middle, the takeaway below; the call's
  bars sit at the top and bottom, where Instagram puts its own name, caption and buttons. The
  column fits the window (on a phone it sits in the middle, with black above and below);
  record the window and crop to the column (a 1080 × 1920 video is the same shape). Start the song and rest the mouse: the playback bar and the pointer
  fade out. The photo takes the upper half; the presenter's video starts small in its corner
  and can be dragged anywhere (+ and -, or its corner, resize it; a double-click puts it back).
  Reel mode keeps its own place for the video, apart from the wide layout's. The mode is kept
  in that browser; `?reel` in the address turns it on, `?reel=0` off.
- **Export as a video:** the **Export video** button (or E) records the deck as a video file,
  drawn at the exact size of the format chosen: landscape 16:9 (1920 × 1080, for YouTube or a
  presentation), upright 9:16 (1080 × 1920, for Instagram Reels and Stories, TikTok, YouTube
  Shorts), portrait 4:5 (1080 × 1350, a feed post) or square (1080 × 1080). The upright
  formats stack the photo above the lyric. The call around the slides, the presenter's video
  and the chat's heckles can each be left out, and a range of slides can be picked instead of
  the whole song. The presenter's video is where it was dragged to on the page (reel mode's
  place for the upright formats; in portrait and square it stays on the photo). The song is recorded with the picture, as it plays: with K (karaoke) first, the video has no vocals. Recording runs in real time (the
  dialog says how long), so keep the tab in front until it is done; closing the dialog stops
  it. Chrome, Edge and Safari save an MP4; Firefox can only save WebM, which most apps also
  take (convert with `ffmpeg -i in.webm out.mp4` if one does not). The drawing is
  `public/js/rochuspark-export.js`.
- **Link preview:** a link shared in WhatsApp or another chat shows the opening screen with a
  play button, `public/media/rochuspark-share.jpg` (1200 × 630). It is a still picture, since
  WhatsApp does not play videos in link previews; make a new one when the first slide changes.
- **Keys:** Space plays and pauses, → and ← go to the next or previous slide and move the
  song there, Home and End skip to the start and the end, K switches the vocals off and on,
  F or the **Full screen** button is full screen, P is reel mode, E exports a video, `?` lists
  the keys.
- **Mouse and touch:** a click or tap on the slide goes to the next one, on its left edge to
  the previous one; on a touch screen, swipe left or right. The arrow buttons beside
  play do the same, and the ones with a bar skip to the start or the end. The song always
  jumps to the slide, also before it has been started: Play then begins at the slide shown.
- **Timing:** the line start times come from Whisper word timestamps on the recording. To
  adjust them, press T: the song starts from the top, and you press ↓ as each line starts.
  The times are kept in that browser; C copies them, R resets them. To make them the
  default, paste the copied list into `DEFAULT_TIMES` in the page.

## ASCII garden (migrate elias2\*.mp3)

`migration-v1/` migrates a 25-year-old MP3, as a gift to old friends, in a black and white terminal.
The song (`elias2-1.mp3`) starts with a loop of the first four bars of the original recording, brought from 99 to the
121 beats per minute of the new version at its old pitch. The new version fades in from 0:04 on, beat on beat, and the
loop fades out slowly below it until 0:51; its bass is gone at 0:20, when the new one sets in.
The start screen has only the title, below it the command with the name of the player (`--for=human`), play, “options” and “about”; the command line at the top and the bar at the bottom come with the song. “About” (or `info`
on the command line) tells that story and how to play. “Options” (or `options` on the command line) has the edition,
the glow, full screen, the sound and its volume, and the way back to the music page.
The player is called `human` until another name is typed, right into that command, at the blinking cursor over the dotted green line, or with `--for=` on the command line, up to 15 characters. The name shows in the prompt at the top, and only the browser remembers it.
When the page opens and while the name is typed, its letters come walking from the other direction in the hearts of flowers that are transparent like ghosts and as small as the daisy, each of its own shape and slant, and fade out as they jump over the daisy.
With a keyboard the name has the keys when the page loads: type it, and Return plays.
The seek bar is the progress bar of the migration: it fills up, with the percentage next to it, and a tap or a drag anywhere on it jumps there.

A little white daisy with a yellow heart walks from left to right as in a jump and run, over
pipes, crates and mushrooms for the coins above them. It is always in front and grows with what it
collects. The garden is black and white, and the daisy shoots color. Nothing is destroyed: the flowers that come
from the other direction are filled with color when they are hit in the bloom, and walk on. So is what waits at the end
of the road, and with all of it the whole garden turns from black and white into color. Fireworks go up in the
background, on a beat; the big ones are at 2:31 and 3:01, marked `*` on the seek bar.

- **From black and white to color:** only the daisy's yellow heart and the color it shoots
  are there from the start. The flowers it fills bring a fifth of the color into the world (10 of them are enough), the song a part between 1:46 and 2:28 (in the
  New Year's Edition in four steps from 2:14 on), and the starship half of it, the more it is filled; in the New Year's Edition nearly all of that half comes with the new year. In the
  other two editions, and with reduced motion, the song brings that half too. The forest at the end is always in full color.
  After a skip in the song it is as if the daisy had played alone until there.

- **Look:** the characters of the garden are hard-edged: every pixel is either lit or black. The
  option “soft characters that glow” (`--glow` on the command line) makes them soft and antialiased, with a glow. The browser
  remembers the choice.
- **Opening:** the song starts like a cinema trailer: “The Flaky * Monster”, “presents”, and the
  title, “The Migration V1” with the command `$ migrate elias2*.mp3` below it, on the first bright notes (0:08), while the daisy already walks. The score comes after it. These words, the
  title on the start screen and the wish at the end all have the same letters and stand at the same height.
- **Build-up:** it starts with the daisy alone on a line, and every section of the song adds
  something: pollen (0:08), stars (0:17), the daisy's first jump, for a
  pollen up high, right on the beat when the bass sets in (0:20), the run with obstacles and hills (0:34), the first
  flower to fill (0:51), grass and fireworks (1:07), all the flowers (1:23) and stars (1:39).
  The bridge and the quiet bars before the finale (2:46) take most of it away again, the finale
  (3:01) has everything. From 3:34 a forest grows around the daisy: trees come up one after the
  other, birds cross the sky and deer walk along with it. Last of all, at 3:49, the Flaky Test Monster comes in
  from the left and walks along too. They all go on behind the end screen.
- **Steering:** the daisy walks, jumps and shoots by itself, and its jumps start and land on a
  beat. The first key hands it to you: left and right move it (from behind they change the lane),
  up jumps, down ducks and falls faster, space or a click shoots, and keeps shooting while held.
  Obstacles you hit break, and it stumbles; you cannot lose. After 10 seconds without a key it
  walks by itself again.
- **Flowers to fill with color:** a hit fills the bloom from its heart, in the color of the shot; stem, leaves and legs stay white. The flower jumps for joy, makes way and walks on. Their blooms are always above that of the daisy, however large it is, so it
  has to jump to hit them; shots through the stem do nothing. One that gets through without color counts as a
  crash. From behind they come in the five lanes and can be dodged.
- **Sounds:** shots play the note that is sung at that moment, and go on through the harmony above it while
  it is held; a hit is a small chord on that note. Where nobody sings, they are notes of the song's
  chords. They fall on its sixteenths; held down, space fires on every half beat. Their lengths and their echo, half a beat later, follow
  the tempo of the song, and the delay of the speakers is made up for. Mute silences them too.
- **Pollen:** pollen and coins are white until the daisy gets them or a shot hits them. Then they turn green and stay where they are. Pollen lies in the rhythm of the song: the daisy, walking by itself, reaches each one on a beat.
- **Score:** a flower filled gives 50 points, times the multiplier, and the points (`+50`) rise
  where it was hit. Pollen gives 5, a coin over an obstacle 10, and
  landing on an obstacle 25, which also throws the daisy up again. All of it makes the daisy grow; a crash shrinks it a
  little. While you steer, every 8 things in a row without a crash raise the multiplier, up to
  ×5. Some pollen hangs high, and from behind it lies in changing lanes, so the daisy alone gets
  less of it. Skipping in the song keeps the score, and a starship that is filled stays filled; starting it from the beginning resets it, and
  the best score is kept in the browser.
- **Equalizer:** each flower listens to its own part of the sound. Its bloom opens and closes with
  how loud that part is, so it is easier to hit when it is loud.
- **Stars:** the big ones are small round equalizers: a ray for each part of the sound, longer the
  louder it is. They stay in place until the view turns, and then move to the left with it.
- **Editions:** “options” has four to choose from, the Standard Edition, the Supernova Edition, the Christmas Edition and the New Year's
  Edition, which is chosen at first. The address keeps the choice (`?standard`, `?supernova`, `?christmas`, `?newyear`), so a link opens it.
- **Links that start by themselves:** `migration-v1/?newyear&autoplay&from=3:28` plays from 3:28 on. `autoplay` starts the
  song, `from` is the place in it (`3:28` or seconds; without `autoplay` the play button starts there), and `mute`, `volume=50` and `glow` are the flags of
  the command line. Browsers mostly allow sound only after a tap or a key; then the garden starts silent, and the first
  tap or key turns the sound on. Where a browser does not allow even that, such as in some power saving modes, it waits at that place for a tap or Return.
- **Starship (Standard Edition):** the turn brings it into view, above the end of the road: a giant
  Flaky Test Monster with a hull, wings and engines. From 2:03 on every shot that gets past the
  flowers flies on to it: 10 points a hit. It is gray at first, and the color rises through it from the bottom to the top; the bar over it shows how much it has. Before the finale (3:01) every hit brings a little less color than the one before, up to 85% at most; only in the finale can it be filled. From 2:31 on, on the
  beat it throws crosses, failed tests, that get redder with the world, along the daisy's lane: change the lane or jump over them, or it
  counts as a crash. In the quiet bars (2:46 to 3:01) its shield is up. All in color, it dances among fireworks for a bar and
  turns into the supernova on a beat, for 1000 points. The daisy alone gets there at about 3:26, a player who keeps
  shooting sooner; if it is still there at 3:31, it gets away. With reduced motion there is no starship.
- **Supernova:** in the Supernova Edition it is at the end of the road from the start, without a fight; in the
  Standard Edition it is what is left of the starship. It is a large round equalizer
  that sends out a ring of light on every beat, and leaves to the right when the view turns back.
- **Speed:** it walks at first, one step per beat, and runs from 0:34, when the melody sets off.
  The larger the daisy, the longer its strides: it takes fewer steps, still on the beat.
- **Camera and warp:** from 1:46 the view slowly turns from the side into a 3D scene, seen from
  behind. There they all stop and wait for the bridge of the song to end. When the bass drops out
  (2:11) they dance: they sway, and hop to land on every hit, and with each hit the camera takes
  a step back. Shortly before the beat is back (2:27) it draws far back, like a bow, and then
  shoots in along the road like an arrow, to land exactly on the beat, on which the
  run is at full speed at once. They crouch, and on that beat (2:31) shoot off at warp speed: stars become streaks, and from there
  it gets faster, to 17 times the speed of the start. Everything that does not show the
  speed is gone by then, until the break: hills, grass, the round stars and most fireworks. In the
  break (2:46) the daisy slows down to a walk and looks around, with nothing in its way, while
  the camera (from 2:48) goes round the daisy, slowly at first and
  then like a whirlwind, five times in all. It is behind it again on the bar
  where the beat is back (3:02) and the warp goes on. At 3:34 the view turns back and they slow down to a walk. With
  reduced motion there is no turn, no wait, no dance, no shot of the camera, no warp and no way round.
- **The end screen:** it comes three seconds after the song, so that the garden has the end to itself. In the New Year's Edition it comes at once: the wish and the year are there in the last seconds of the song already. Below the title or the wish it has only three small links: “play again”,
  “share”, and “return to start”, where the options and “about” are.
- **Sharing:** “share” on the end screen opens a dialog: first choose what, an image, an animated GIF, a video or a link to this edition, then how, with
  a preview in between. “Send to an app” opens the share menu of the device, where the browser has one; an image and the link can be copied, and
  the GIF, the video and the image downloaded. For a video, the choices come first, in the place of the preview: the format, and whether it is to be the whole video or this screen, endless, see “Endless video” and “Save as video”. The image is as large as the window (PNG).
- **Animated GIF:** in it the daisy, the deer and the Flaky Test Monster walk on
  forever: after 7 seconds everything is back in place, so the loop has no visible seam. It is made once it is chosen, which takes some seconds; an image or
  the link can be shared meanwhile. It is 960 × 540, or
  540 × 960 in an upright window, about 2 to 3 MB, always with hard characters, and keeps the view as you have turned it. The words
  are those of the edition; in the New Year's Edition the year is in the sky, and the wish has the name of the player. It is made in the browser and
  sent nowhere unless you share it.
- **Endless video:** the same scene with sound, for apps that repeat videos, in the four formats of “Save as video” (MP4, 10 to 12 MB). They walk on the beat
  to the loop the song starts with, four bars or 7.9 seconds, and the end of picture and sound runs into the start. Some players
  still stop for a moment before they repeat a video. It does not play while it is made, which can be faster or slower than that, and needs a browser that encodes H.264 frame by frame
  (WebCodecs), such as Chrome, Edge or Safari; others say so. It glows if the garden does.
- **Looking around:** after the song the end scene can be turned all the way round the daisy: with
  the left and right arrow keys, or by dragging with a finger or the mouse. Pinching, the mouse
  wheel or the up and down arrow keys (or `+` and `-`) zoom. The supernova or the Christmas tree
  stands at the end of the road; in the New Year's Edition the new year stands behind the daisy, which has run through it, so it comes into view on looking back. The words step back meanwhile, and playing again
  turns the view back to the side.
- **Pointer:** flowers lean toward it a little, fast moves make wind, and it drops small blossoms.
  Left to right picks the colors of the shots and the fireworks, higher makes the bursts wider.
- **Fireworks:** they open beside the daisy, and their light and the warp streaks fade near it,
  so it always stands in a clear space.
- **Christmas Edition:** it puts a Christmas tree where the starship
  is, without a fight; the color rises through it from 2:30 on: eight tiers of branches as wide as their part of the sound is loud, baubles that light up in
  turn, and a star that shines on every beat. The trees at the end are decorated too, and the first
  deer has a red nose. The last words are “Merry Xmas!”.
- **New Year's Edition:** it puts the year there, in lights: the old one until
  3:02, then the next one (in January the one that has just begun). From 2:14 on a little color comes
  in on the beat, every two bars a step more, and each time a digit of the year jumps. The old year itself stays white until 2:03. From then on it
  is there to be filled: every shot that gets past the flowers flies on to it, for 10 points a hit, and it takes only a little color, a quarter of it at most. It smokes from the start, in light gray behind the white digits, and with every hit less. The bar over it shows
  how much of the smoke is gone. Every hit clears a little less than the one before, up to 85% at most; the rest goes right before the turn at 3:02. The daisy shoots at it by itself until 2:46; you can go on through the break, whenever it is
  in view. In the last eight beats before 3:02 it is hit on every beat and
  shakes, with drums and a rush of air, and the last smoke goes. The daisy, whoever steers it, fires at it by itself
  meanwhile, faster and faster. When the beat is back it
  bursts into light and color with a boom, a crash and a chord, and the new year jumps out. That always happens on this beat, however much was shot,
  but the 1000 points for it need 40 hits in this game; what is cleared after a skip in the song does not count. The new year is all lights: bands of color run through its digits, sparks fly off it on every beat, rings of light go out and fireworks burst beside it for two bars. Each digit grows with its part of the sound. From then on everything is in
  purple, red, orange and yellow, also the trees. The song then ends with
  big fireworks, from 3:33 on. On that beat, right before the view turns back to the side, the daisy runs through the new
  year: it comes closer, and its first two digits pass on the left and the last two on the right. The largest firework is in the middle of the sky at 3:42.
  The last words, in the song and on the end screen, are “Happy New Year!”.
  They are for the player, with the name from the start screen (“Happy New Year, human!”). After the song the new year
  appears in the sky above, and it is in what you share.
  The name does not leave the browser unless it is shared. With
  reduced motion the fireworks are fewer, and the year is only on the road behind the daisy when you look around after the song.
- **Command line:** the prompt at the top works. It is not on the start screen, where the line below the title is the same command. While the song plays it shows when the pointer moves, and it stays on the end screen. Tap or click it (or press `-`, except
  after the song, where that zooms, and while the name has the keys), and the list of flags opens. Type flags or tap them in the list, and press Return:
  `migrate elias2*.mp3 --christmas --glow --from 2:31`. `--standard`, `--supernova`, `--christmas`
  and `--newyear` are the editions, `--for=` the name of the player (with spaces, if it has some, and in quotes if a word of it starts with a hyphen), `--glow` and `--mute` the switches, `--volume` how loud it is (0 to 100), `--from` a time in the song,
  `--full` full screen and `--video` opens the video dialog. All but `--from`, `--video` and the name are in the options too;
  the `m` key mutes too. The line always shows what is on, also when it was chosen elsewhere; a switch that is
  taken out goes off, without the flag of an edition it is the New Year's Edition, which the line does not name, and the last one typed counts. Without `--from`, a song that plays
  goes on. `play` does the same as `migrate`; `pause`, `options`, `info` and `help` work too, and `cd ..` leads where the name in the prompt does. Tab
  completes, up and down go through earlier lines, Escape leaves. On the start screen, Return alone
  plays.
- **Save as video:** “Video” in the share dialog of the end screen, or the dialog that `--video` on the command line opens at any time, records the garden with the song and the
  shots as a video file: landscape 1920 × 1080, upright 1080 × 1920, portrait 1080 × 1350 or square
  1080 × 1080, the whole song or, with `--video`, a part of it, with or without the opening (and the
  wish at the end of an edition, in the New Year's Edition with the name of the player) and the score. A
  video from the middle of the song has a faster opening. It records in real time, so keep the tab
  in front; watch it, or play it yourself meanwhile. A pause is left out of the video, and
  **stop and save** keeps what there is. Muting the page or its volume does not change the video. Chrome, Edge and Safari save an MP4, Firefox a WebM.
- **Touch:** drag to move the daisy, or to change lanes from behind; tap on the left half to jump
  and on the right half to shoot; swipe up jumps too, swipe down
  ducks. One finger can drag while another taps. A tap also goes on with a paused song. The
  screen stays on while the song plays, where the browser allows it.
- **Way back:** the name in the prompt at the top left links to the music page, in the installed app to its menu. On the start screen that link is in the options.
- **Local first:** after the first visit the garden is on the device, with its song (10 MB): it opens and plays without a network, and
  a network that takes longer than 3 seconds is not waited for. The options say when it is ready. The song is loaded once, and again only
  for a new mix; with the browser's data saver on it is not kept. The best score, the name and the glow are only kept in the browser.
- **Other keys:** `p` plays and pauses, `j` and `l` skip 5 seconds, `m` mutes, `f` is full screen.
- Nothing starts by itself: press play or Return.
- **Without a mouse:** Tab goes to every control, also to each edition: space chooses it, Enter starts it. Screen
  readers get names for all of them, and read out the edition chosen and the score at the end.
- With reduced motion set in the system, the movement is calmer and the fireworks fewer. On a
  slow computer the characters get larger, to stay smooth.
- The beats are measured in advance, and the notes that are sung are from the song's vocal MIDI (both in
  `public/migration-v1/migration-v1-score.js`), so another song needs its own.
- **Link preview:** `public/migration-v1/media/share.png` (1200 × 1200), the daisy in the garden's own characters.

## Notes

- **The songs on the music page play as a playlist.** When a song ends, the next one in
  the list starts, skipping any song that cannot be loaded; after the last song it stops.
- **The music page announces the top three of the vote.** Spain won, France came second and
  the international version third. The section under the title shows the French version
  performed live (`public/media/winner-french.mp4`, with `winner-french.jpg` as its poster);
  the other two show a work-in-progress note until their videos are made. The three songs
  are marked with their place in the list. The vote itself stays open.
- **The karaoke video shows the lyrics.** They are a WebVTT file next to the video
  (`public/media/from-flaky-with-love.vtt`), one cue per line, timed to the music, with the
  stanza and line as the cue id (`3.2`). The page shows the line being sung over the video,
  lit up a touch before it starts, with the next line dim under it, classic karaoke; the
  lines roll up when the next one starts. The panel fades in just before a sung part and
  out after it, so the instrumental parts have none. The Lyrics button hides them. In the
  iPhone's own player (full screen) they show as the player's subtitles. The times are the
  sung notes of the song's vocal MIDI (from the Suno stems of the international version),
  shifted to where the music sits in the video, whose own audio has no vocals. Retime the
  file if the video is cut again.
- **The DIY Spaceship page is a game console.** It is unlisted while it is worked on:
  only the terminal start page links to it, no other page or QR code option does, and it asks search engines not to index it
  (its address is `spaceship/`). It keeps all its files in `public/spaceship/`:
  the page (`index.html`), its stylesheets and modules, and its `media/`. The site's header
  is hidden for now (`hidden` in `index.html`), so the page is a 1960s console: one teal cabinet with the screen of *Save the world with DIY*,
  an invaders shooter with the song as its soundtrack in which the song's words are the
  invaders, and under it a deck of controls in
  icons, without words: ▶ ❚❚ ■ as bakelite keys, then toggles for the autopilot (rocket),
  the vocals (note), the lyrics (lines), the video export (arrow) and full screen (corners), the song's time to the
  millisecond (m:ss.mmm, live while it plays), its progress as an orange bar with a notch
  for each part, and the volume (not on touch screens, which have
  their own buttons). Each control has its name for screen readers and as a tooltip. The
  screen keeps words to a minimum too: the score and best score in pills, a monster badge, and under the rail the laser cutters left, the laser tube's
  heat and a dot for each part of the song. Nothing starts by itself. **▶ (Play)** starts the
  song (from the top) and a round together; while the song is still loading, ▶ blinks, the
  game shows *Tuning in…* and how much has come, and the round starts when the song does
  (or after 10 seconds without it). **❚❚ (Pause)** holds both, **■ (Stop)** ends the round and
  sends the song back to its start, **Lyrics** pauses the invaders and shows the lyrics while
  the song plays on. The progress bar is the song's position (its tooltip tells the time and
  the part), with a notch for each part: click one (or press [ and ] for the previous and
  next part), or click or drag the bar, to go anywhere in the song, also in the middle of a
  round; the game follows (its clock, the part's wave, the words coming down). A
  round with a jump does not count for the best score. **Full screen** (or F) shows just
  the game, without the console around it, in the shape of the screen: an upright phone gets
  a tall sky with the longer lines in two rows (falling faster, so only a few are up at once), a wide monitor a wide one with more
  monsters and plywood, both drawn at the screen's resolution and playing in the same time
  with the song. A round goes on when the phone is turned or the window changes. A slim bar
  over its bottom keeps Play or Pause, the video export, the time, the
  progress and the way back out; it fades away while the song plays and comes back when
  the mouse moves or the screen is tapped (while you fly by touch, at the top of the game: taps
  elsewhere cut). On phones without the browser's full screen
  the page fills the screen itself. A phone on its side becomes a handheld: the arrows at
  the left thumb, Cut at the right one, the game between them. Escape leaves.
  **Export as a video** (the arrow key on the deck, or E) works as on the Rochuspark page: pick a
  format (landscape 1920 × 1080, upright 1080 × 1920, portrait 1080 × 1350 or square
  1080 × 1080; the game takes the shape of each), whether the counters and the vocals are in
  it, and from which part of the song to which. The autopilot plays that stretch in the
  preview and it is recorded in real time, then downloaded as MP4 (Chrome, Edge, Safari) or
  WebM (Firefox). In a video the autopilot never loses its last laser cutter, so the clip always gets
  to its end. A round of your own waits, paused, until the dialog is closed. While the tab is
  in the background the recording waits too.
  **The words are the invaders.** The intro's title (*The Flaky Test Monster* · *Presents* ·
  *Save the world with DIY*) and then every sung line come in at the top about three seconds
  before they are due and march down in steps on the beat (faster in the choruses and the
  outro), the words swaying and hopping, only the word being sung orange, the lowest line
  firing on the beat. Cut a word and it shatters into letters: 5 points a letter, double
  while it is sung. A line that reaches the plywood smashes into it (only the rays cost
  laser cutters). Meanwhile Flaky Test Monsters swoop across the top of the sky, one coming
  in on each bar (a few at a time), firing now and then: 50 points each. The finale,
  which has no words, brings a whole wave of them (white pixel heads,
  `public/spaceship/media/flaky-test-monster-pixel.svg`, turning on the beat) and a mothership. The lyrics' times are
  `public/spaceship/media/diy-spaceship.vtt`, one cue per line as sung (the lyrics dialog has
  the same words) with a time stamp for every word, so each word is orange exactly while it
  is sung, held notes included. They are measured in the lead vocal the page plays, good to a
  few hundredths of a second, and fit that recording only: another take needs its own.
  **Vocals on and off.** The song plays as its two Suno stems, the music
  (`diy-spaceship-instrumental.mp3`) and the lead vocal (`diy-spaceship-vocals.mp3`), played
  as one by `public/spaceship/spaceship-player.js`: both are downloaded when the page opens, decoded
  with Web Audio and started on the same sample of one audio clock, so the vocal sits exactly
  where it does in the original song. That clock, less the delay to the speakers, is also the
  game's clock. The **Vocals** toggle (the note) mutes the singer: karaoke, sung along to the
  falling words. If the song is still loading 10 seconds after Play, the round starts
  without it and the song joins at the game's time when it comes; where the browser cannot
  decode it ahead (some iPhones), it decodes with the audio that Play starts. On an iPhone,
  Web Audio is silent while the ring switch is on silent, so the player sets the audio
  session to playback (and, on older iOS, plays a moment of silent audio in the click), as a
  music player does.
  **The game grooves with the song.** It runs on the song's real beat grid
  (`public/spaceship/spaceship-beats.js`): every beat's time from the tempo map of the song's lead
  vocal MIDI (Suno), shifted 0.27 s to where the drums are in the audio, at 98 BPM. The song is the
  clock: the words and the finale's monsters march in steps on the beat (the monsters on
  half beats once half of them are gone, on sixteenths for the last few), hop and sway on it and blink in time, fire on beats (in the
  choruses and everything after the second one on the off-beat eighths too), and the mothership
  comes in at the start of a bar, when the sky flashes. The cutter's beam throbs on every
  beat, and the autopilot starts each burst of fire on an eighth note. **The song's parts
  are the waves:** Intro, Verse 1, Chorus, Verse 2, Chorus, Outro and Finale, each
  starting half a bar before its singing; the parts with words bring their words,
  the finale its monsters (left over when the part ends, they fly off; cleared before, they
  score a bonus). Later parts are harder: faster words, more fire. **A round lasts as long as the song:** whoever still
  has a laser cutter when it ends has saved the human race, with 500 points for each cutter
  left. **Autopilot** is on from the start, so Play starts a round that flies itself: it
  steps out of the way of rays, cuts the lowest words and monsters it can reach without
  cutting its own plywood (unless a line is about to land), and fires in bursts so the tube never
  overheats; it wins the round. Any game key (or a swipe or tap on the game, or the touch pad) takes over, and the
  Autopilot key switches it off and on. A round flown by the autopilot does not count for the best score.
  The laser cutter on its gantry rail cuts the monsters in two with its beam (and the plywood
  sheets it hides behind), and the laser tube overheats if the beam stays on too long. Arrow
  keys or A/D move, Space cuts, P or Escape pauses. On touch screens, swipe
  anywhere on the game to move the cutter and tap to cut; hold a finger still to keep cutting
  (and slide it to move meanwhile), or tap with a second finger while the first one steers. The
  buttons under the game do the same. The best score is kept in the browser's local storage.
  The game's screen is black and white (the painted background is turned to grey once, the
  rest is drawn in greys), except for the red laser beam and orange, which is only for text:
  the word being sung (one at a time), and the letters of a word cut while it was sung.
  The page's 1963 look (atomic-age radio, bakelite buttons, a CRT frame, paper grain) is
  `public/spaceship/spaceship-1963.css` over `spaceship.css`; its fonts (Archivo Black, DM Mono,
  Space Mono, SIL Open Font License) are served from `public/spaceship/media/fonts/`, so the page asks
  no font service.
- **Sudo Bad Agents has a private page.** `/sudo-bad-agents/` (`sudo-bad-agents/` on Pages)
  is a song with a prompting session that plays along with it. It is linked only from the
  unlisted terminal start page and is kept out of search engines. Everything it needs is in `public/sudo-bad-agents/`, so it
  can change without touching the rest of the site; its README there says how it works.
- **Webcam access only works on `localhost` or over HTTPS.** Browsers block
  `getUserMedia` on plain `http://` for any other host. If camera permission is denied
  or there is no camera, the camera card says so and **Take photo** stays disabled;
  allow the camera and click **Start the camera** again.
- **Run time is about 1 to 4 minutes.** The OpenAI image edit takes 20 to 60 seconds.
  The Tripo3D method then spends 1 to 2 minutes in Tripo3D plus a short STL export; the
  server polls Tripo3D every 3 seconds and gives up after 10 minutes. The simple-shapes
  method spends 30 seconds to 3 minutes generating the shape list, depending on the model.
- **Approximate cost per run.** Roughly $0.10 to $0.30 for the OpenAI image edit
  (1024×1024, high input fidelity). The Tripo3D method adds roughly 20 to 30 Tripo3D
  credits for the model plus the STL conversion, in the region of $0.30 to $0.60 on paid
  plans. The simple-shapes method adds a few cents for the shape generation. Check the
  providers' current pricing pages for exact numbers.
- The local pipeline, and the Tripo3D method when Tripo3D's STL export is unavailable,
  use the built-in GLB→STL converter (`lib/stl.js`). It reads the mesh positions and
  indices, turns the Y-up glTF model upright for Z-up slicers, and writes a binary STL.
  The mesh is not repaired or checked for watertightness.
- **Printing a simple-shapes figure.** Each solid is its own closed, outward-facing shell, and
  the solids overlap. Slicers such as PrusaSlicer, Cura and Bambu Studio merge
  overlapping shells when slicing. If a tool needs one manifold mesh, run a boolean
  union or "repair" first. Add supports under the arms if your slicer asks for them.
- The 3D viewer loads Three.js from the jsDelivr CDN through an import map, so the result
  page needs internet access. The in-browser pipeline also loads Transformers.js from
  jsDelivr and its models from Hugging Face. Everything else is served locally.
- The app, music, about, spooky, Rochuspark and ASCII garden pages count page views with
  [GoatCounter](https://www.goatcounter.com/) (`gc.zgo.at/count.js`): no cookies and no
  personal data. The Rochuspark page also counts each message a visitor sends in the chat, as
  the event `rochuspark-chat-message`; the text is never sent. Visits from localhost are not
  counted. Blocking it changes nothing else.
- The printed model is only as good as the photo: face the camera, use even lighting and
  keep the background plain.
