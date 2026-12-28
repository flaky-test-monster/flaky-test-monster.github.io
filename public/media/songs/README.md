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

The ASCII garden (`bloom.html`) plays `elias2.mp3`: the new version of a 25-year-old MP3, with the original
in front. The original (99 bpm, pitch kept) is stretched so that its beats are those of `BEATS`, from its first one on.
The new version fades in from beat 8 to 28, the original goes from beat 20 to 32, and only its high notes go on
until beat 40, where the new bass sets in. From there on it is the new version alone. Its beats and sung notes are in
`public/js/bloom-score.js`, so replace the two together. It has to have a constant bitrate: browsers
jump up to a second off in an MP3 with a variable one, and then nothing is on the beat.
`node scripts/make-seekable-mp3.js in.mp3 out.mp3` repacks a song that way, without a loss.
