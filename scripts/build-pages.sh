#!/usr/bin/env bash
# Builds the static frontend into _site for GitHub Pages. Pages serves the site under a
# sub-path (/flakifier/, /flakifier/pr-preview/pr-N/), which is why the pages link their
# assets relatively. There is no backend there, so the app (flakifier.html) is marked
# data-backend="none": the camera, the monster scan and the in-browser 3D method work, and
# what needs `npm start` is disabled. The music page is the start page (index.html).
# JS, CSS and HTML are minified with pinned tools fetched by npx; the app itself keeps no
# npm dependencies, and the Node server still serves public/ unminified.
set -euo pipefail
cd "$(dirname "$0")/.."

ESBUILD=esbuild@0.28.2
HTML_MINIFIER=html-minifier-terser@7.2.0

rm -rf _site
mkdir -p _site/public
# Images and anything else that is not minified, copied as is (sw.js goes to the root, below).
find public -maxdepth 1 -type f ! -name '*.html' ! -name sw.js -exec cp {} _site/public/ \;
# Videos and other media, also as is (the spaceship page's and the garden's own in their folders).
cp -R public/media _site/public/
mkdir -p _site/public/spaceship _site/public/migration-v1
cp -R public/spaceship/media _site/public/spaceship/
cp -R public/migration-v1/media _site/public/migration-v1/
# Each module on its own, no bundling: relative imports and the CDN imports stay as they are.
# The admin and spaceship pages' and the garden's modules and stylesheets live in public/admin/,
# public/spaceship/ and public/migration-v1/ and keep that place in _site.
npx --yes "$ESBUILD" public/js/*.js public/css/*.css public/admin/*.js public/admin/*.css \
  public/spaceship/*.js public/spaceship/*.css public/migration-v1/*.js public/migration-v1/*.css \
  --minify --format=esm --target=es2022 --outbase=public --outdir=_site/public --log-level=warning
# The music page needs no backend. Its online vote does need a Supabase project: the workflows
# pass the repository variables SUPABASE_URL, SUPABASE_ANON_KEY and, optionally,
# TURNSTILE_SITE_KEY, which go into the pages' meta tags. All three are public by design.
# Without the first two the votes go by email; the Turnstile site key is in the pages already,
# and the variable only replaces it.
for name in SUPABASE_URL SUPABASE_ANON_KEY TURNSTILE_SITE_KEY SITE_URL SITE_PATH; do
  if [[ ! ${!name:-} =~ ^[A-Za-z0-9._:/-]*$ ]]; then
    echo "build-pages.sh: unexpected characters in $name" >&2
    exit 1
  fi
done
# A value given replaces what the page has; none leaves the page as it is.
meta() { [[ -n $2 ]] && printf 's#<meta name="%s" content="[^"]*">#<meta name="%s" content="%s">#;' "$1" "$1" "$2"; }
# Link previews (og:image, og:url) need absolute URLs. The pages' source has them for the
# original site (SOURCE_URL); the workflows pass SITE_URL, where this repository's Pages site
# lives (https://<owner>.github.io/<repo>/ or the repository variable SITE_URL), so a copy of
# the repository under another account links to itself. SITE_PATH is where this build goes
# under it: pr-preview.yml gives pr-preview/pr-<number>/, so a preview link unfurls with the
# preview's own image before the change reaches main.
SOURCE_URL=https://kertal.github.io/flakifier/
BUILD_URL="${SITE_URL:-$SOURCE_URL}"
BUILD_URL="${BUILD_URL%/}/${SITE_PATH:+${SITE_PATH%/}/}"
site() { [[ $BUILD_URL != "$SOURCE_URL" ]] && printf 's#%s#%s#g;' "$SOURCE_URL" "$BUILD_URL"; }
# Minifies public/<name>.html into _site/<name>.html, after the sed script given (may be empty).
# The name may have a folder in it (admin/index), which is made.
page() {
  mkdir -p "_site/$(dirname "$1")"
  sed "$2" "public/$1.html" \
    | npx --yes "$HTML_MINIFIER" --collapse-whitespace --conservative-collapse --remove-comments \
      --minify-css true > "_site/$1.html"
}
# The Supabase project's meta tags. Every page gets them: the music page for the vote, the
# admin page (admin/index.html) for the vote and the QR codes, the other pages only to count QR
# code scans (qr-track.js). (Not named supabase: that is the CLI the README points at.)
project() { printf '%s' "$(meta flaky-supabase-url "${SUPABASE_URL:-}")$(meta flaky-supabase-key "${SUPABASE_ANON_KEY:-}")"; }
for name in music admin/index; do
  page "$name" "$(project)$(meta flaky-captcha-sitekey "${TURNSTILE_SITE_KEY:-}")$(site)"
done
# The music page is also the start page.
cp _site/music.html _site/index.html
# The terminal start page (unlisted, an experiment); its mesh is in public/media/monster/.
page start "$(site)"
page flakifier "s#<html lang=\"en\">#<html lang=\"en\" data-backend=\"none\">#;$(project)"
grep -q 'data-backend="none"' _site/flakifier.html
# The about page needs no backend either.
page about "$(project)"
# The Sudo Bad Agents page: private, linked from start.html only, self-contained in its folder,
# which keeps its place in the build (sudo-bad-agents/). Its script and stylesheet are minified
# like the others and its media copied as is; the page links them relatively.
mkdir -p _site/sudo-bad-agents
cp -R public/sudo-bad-agents/media _site/sudo-bad-agents/
npx --yes "$ESBUILD" public/sudo-bad-agents/sudo.js public/sudo-bad-agents/sudo.css \
  --minify --format=esm --target=es2022 --outdir=_site/sudo-bad-agents --log-level=warning
page sudo-bad-agents/index ""
# Nor does the spooky story; its link preview points at this build, like the music page's.
page spooky "$(project)$(site)"
# The DIY Spaceship song page (spaceship/index.html, unlisted), the same.
page spaceship/index "$(project)$(site)"
# The Christmas slides are one self-contained page; the song is in public/media/songs/.
# Their link preview points at this build too.
page rochuspark "$(project)$(site)"
# The ASCII garden: no backend either; its song is in its folder, public/migration-v1/media/.
# The song is linked with a version of its own, from its content: sw.js keeps it on the device
# until there is a new mix, and not only until the next deploy.
SONG_VERSION=$(cksum < public/migration-v1/media/elias2-1.mp3 | cut -d' ' -f1)
page migration-v1/index "$(project)$(site)s#elias2-1\.mp3\"#elias2-1.mp3?v=$SONG_VERSION\"#g;"
# Every link to a script or stylesheet, in the pages and in the modules' imports, carries the
# commit, so a new deploy never runs next to files the browser cached from the last one: Pages
# lets browsers keep them for ten minutes, and an old module against a new page breaks it.
VERSION=$(git rev-parse --short HEAD 2>/dev/null || date +%s)
# The links start with ./, public/js/, public/css/, public/admin/, public/spaceship/ or public/migration-v1/, from
# the pages in folders and their modules (one folder down) with ../ in front; a bare "x.js" in a module is left alone.
# -i with an attached suffix is the one form both GNU sed and macOS sed read the same way.
sed -E -i.bak "s#\"((\.\./)*(\./|public/(js|css|admin|spaceship|migration-v1)/|js/)[A-Za-z0-9_-]+\.(js|css))\"#\"\1?v=$VERSION\"#g" \
  _site/*.html _site/admin/*.html _site/spaceship/*.html _site/migration-v1/*.html _site/sudo-bad-agents/*.html \
  _site/public/js/*.js _site/public/admin/*.js _site/public/spaceship/*.js _site/public/migration-v1/*.js
rm -f _site/*.bak _site/*/*.bak _site/public/*/*.bak
# The service worker of the installed app, at the root, where it covers every page. It gets the
# list of what to keep for being offline: the pages (those in folders by the address they are
# linked with), the scripts and stylesheets with their version, the fonts, and what start.html shows.
shell_files() {
  (cd _site && ls ./*.html && ls -d admin migration-v1 spaceship sudo-bad-agents | sed 's#$#/#' \
    && ls public/*/*.js public/*/*.css sudo-bad-agents/*.js sudo-bad-agents/*.css | sed "s#\$#?v=$VERSION#")
  (cd _site && ls public/spaceship/media/fonts/*.woff2)
  printf '%s\n' ./ public/monster.jpg public/start.webmanifest public/media/monster/{flaky.mesh,icon-192.png}
}
SHELL_LIST=$(shell_files | sed "s#.*#'&'#" | paste -sd, -)
sed "s#^const VERSION = .*#const VERSION = '$VERSION';#;s#^const SHELL = .*#const SHELL = [$SHELL_LIST];#" public/sw.js \
  | npx --yes "$ESBUILD" --minify --target=es2022 --log-level=warning > _site/sw.js
grep -q "public/js/start.js?v=$VERSION" _site/sw.js
grep -q "public/spaceship/spaceship-game.js?v=$VERSION" _site/sw.js
grep -q '"sudo-bad-agents/"' _site/sw.js
grep -q 'rel="manifest" href="public/start.webmanifest"' _site/start.html
grep -q "install.js?v=$VERSION" _site/public/js/start.js
test -s _site/public/start.webmanifest
test -s _site/public/media/monster/icon-maskable-512.png
grep -q "music-photo.js?v=$VERSION" _site/public/js/music-vote.js
grep -q "music-online.js?v=$VERSION" _site/public/js/music-scoreboard.js
grep -q "\"\.\./js/music-online.js?v=$VERSION\"" _site/public/admin/admin.js
grep -q "\"\./admin-qr.js?v=$VERSION\"" _site/public/admin/admin.js
grep -q "app.js?v=$VERSION" _site/flakifier.html
grep -q "music-vote.js?v=$VERSION" _site/index.html
grep -q "start.js?v=$VERSION" _site/start.html
grep -q "start.css?v=$VERSION" _site/start.html
grep -q "ascii-monster.js?v=$VERSION" _site/public/js/start.js
grep -q "terminal.js?v=$VERSION" _site/public/js/start.js
grep -q "site-search.js?v=$VERSION" _site/public/js/terminal.js
test -s _site/public/media/monster/flaky.mesh
test -s _site/public/media/monster/share.png
# The terminal's search reads the slides out of the page's script.
grep -q "const SLIDES = \[" _site/rochuspark.html
grep -q "\"\./sudo.js?v=$VERSION\"" _site/sudo-bad-agents/index.html
grep -q "\"\./sudo.css?v=$VERSION\"" _site/sudo-bad-agents/index.html
grep -q 'name="robots" content="noindex' _site/sudo-bad-agents/index.html
test -f _site/sudo-bad-agents/media/sudo-bad-agents.mp3
grep -q "spooky.css?v=$VERSION" _site/spooky.html
grep -q "\"\.\./public/spaceship/spaceship.css?v=$VERSION\"" _site/spaceship/index.html
grep -q "\"\.\./public/spaceship/spaceship-1963.css?v=$VERSION\"" _site/spaceship/index.html
grep -q "\"\.\./public/spaceship/spaceship-game.js?v=$VERSION\"" _site/spaceship/index.html
grep -q "\"\.\./public/css/header.css?v=$VERSION\"" _site/spaceship/index.html
grep -q "spaceship-lyrics.js?v=$VERSION" _site/public/spaceship/spaceship-game.js
grep -q "spaceship-beats.js?v=$VERSION" _site/public/spaceship/spaceship-game.js
grep -q "spaceship-player.js?v=$VERSION" _site/public/spaceship/spaceship-game.js
grep -q "spaceship-export.js?v=$VERSION" _site/public/spaceship/spaceship-game.js
grep -q "video-recorder.js?v=$VERSION" _site/public/spaceship/spaceship-export.js
grep -q "video-recorder.js?v=$VERSION" _site/public/js/rochuspark-export.js
test -s _site/public/spaceship/media/diy-spaceship-vocals.mp3
test -s _site/public/spaceship/media/diy-spaceship.vtt
test -s _site/public/spaceship/media/fonts/archivo-black-400.woff2
grep -q "qr-track.js?v=$VERSION" _site/about.html
grep -q "flaky-santa-christmas-at-rochuspark.mp3" _site/rochuspark.html
grep -q "flaky-santa-christmas-at-rochuspark-instrumental.mp3" _site/rochuspark.html
test -s _site/public/media/songs/flaky-santa-christmas-at-rochuspark-instrumental.mp3
grep -q "qr-track.js?v=$VERSION" _site/rochuspark.html
grep -q "rochuspark-llm.js?v=$VERSION" _site/rochuspark.html
grep -q "rochuspark-export.js?v=$VERSION" _site/rochuspark.html
grep -q "${BUILD_URL}public/media/rochuspark-share.jpg" _site/rochuspark.html
test -s _site/public/media/rochuspark-share.jpg
test -s _site/public/js/rochuspark-llm.js
test -s _site/public/js/rochuspark-export.js
grep -q "\"\.\./public/migration-v1/migration-v1.js?v=$VERSION\"" _site/migration-v1/index.html
grep -q "public/migration-v1/migration-v1.js?v=$VERSION" _site/sw.js
grep -q '"migration-v1/"' _site/sw.js
grep -q "\"\.\./public/migration-v1/migration-v1.css?v=$VERSION\"" _site/migration-v1/index.html
grep -q "${BUILD_URL}public/migration-v1/media/share.png" _site/migration-v1/index.html
test -s _site/public/migration-v1/media/share.png
grep -q "migration-v1-ascii.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "migration-v1-score.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "migration-v1-sound.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "migration-v1-monster.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "ascii-monster.js?v=$VERSION" _site/public/migration-v1/migration-v1-monster.js
grep -q "migration-v1-export.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "migration-v1-opening.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "gif.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "migration-v1-reel.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "mp4.js?v=$VERSION" _site/public/migration-v1/migration-v1-reel.js
grep -q "migration-v1-export.js?v=$VERSION" _site/public/migration-v1/migration-v1-reel.js
test -s _site/public/migration-v1/media/elias2-loop.aac
grep -q "migration-v1-shell.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "migration-v1-opening.js?v=$VERSION" _site/public/migration-v1/migration-v1-export.js
grep -q "video-recorder.js?v=$VERSION" _site/public/migration-v1/migration-v1-export.js
grep -q "offline.js?v=$VERSION" _site/public/migration-v1/migration-v1.js
grep -q "offline.js?v=$VERSION" _site/public/js/install.js
grep -q "elias2-1.mp3?v=$SONG_VERSION\"" _site/migration-v1/index.html
grep -q "public/migration-v1/media/elias2-1.mp3" _site/sw.js
test -s _site/public/migration-v1/media/elias2-1.mp3
grep -q "\"\.\./js/qr.js?v=$VERSION\"" _site/public/admin/admin-qr.js
grep -q "\"\.\./public/admin/admin.js?v=$VERSION\"" _site/admin/index.html
grep -q "\"\.\./public/admin/admin.css?v=$VERSION\"" _site/admin/index.html
grep -q "\"\.\./public/css/music.css?v=$VERSION\"" _site/admin/index.html
touch _site/.nojekyll
