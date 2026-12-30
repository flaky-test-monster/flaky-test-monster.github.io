# Song MP3s

The music page plays these files with its own player:

| File                                                 | Song                             |
| ---------------------------------------------------- | -------------------------------- |
| `the-flaky-test-monster-with-love-international.mp3` | From Flaky with love, in English |
| `the-flaky-test-monster-with-love-greek.mp3`         | The Greek version                |
| `the-flaky-test-monster-with-love-austrian.mp3`      | The Austrian version             |
| `the-flaky-test-monster-with-love-klingon.mp3`       | The Klingon version              |
| `the-flaky-test-monster-with-love-spanish.mp3`       | The Spanish version              |
| `the-flaky-test-monster-with-love-italian.mp3`       | The Italian version              |
| `the-flaky-test-monster-with-love-polish.mp3`        | The Polish version               |
| `the-flaky-test-monster-with-love-french.mp3`        | The French version               |
| `the-flaky-test-monster-with-love-cat.mp3`           | The cat version                  |

The DIY Spaceship song is not here: its page keeps everything of its own, its stems
included, in `public/spaceship/` (see `public/spaceship/media/README.md`).

The Christmas slides (`rochuspark.html`) play these, with their own player:

| File                                                   | Song                                      |
| ------------------------------------------------------ | ----------------------------------------- |
| `flaky-santa-christmas-at-rochuspark.mp3`              | Christmas at Rochuspark, with vocals      |
| `flaky-santa-christmas-at-rochuspark-instrumental.mp3` | The same song without vocals, for karaoke |

The ASCII garden (`bloom.html`) plays `elias2-1.mp3`: the new version of a 25-year-old MP3, with the original
in front. The original (99 bpm, pitch kept) is stretched so that its beats are those of `BEATS`, and its first 16 beats
are looped. The new version fades in from beat 8 to 28, and the loop fades out from beat 16 to 102. From beat 32 to 40,
where the new bass sets in, the loop loses its bass (below 220 Hz). After beat 102 it is the new version alone. Its beats and sung notes are in
`public/js/bloom-score.js`, so replace the two together.
`elias2-loop.aac` is one round of that loop on its own, for the endless video: `public/js/bloom-reel.js` puts its packets into the
video as they are. It is 370 packets of 1024 samples (48 kHz) long, cut out of a longer recording of the loop, so that the last one runs into the first,
with one packet before them that a decoder needs and nobody hears. The song itself has to have a constant bitrate: browsers
jump up to a second off in an MP3 with a variable one, and then nothing is on the beat.
`node scripts/make-seekable-mp3.js in.mp3 out.mp3` repacks a song that way, without a loss.
