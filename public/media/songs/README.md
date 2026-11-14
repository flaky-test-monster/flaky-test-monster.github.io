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
| `sudo-bad-agents.mp3`                                | Sudo Bad Agents, the whole track |
| `sudo-bad-agents-voice.mp3`                          | Sudo Bad Agents, the voice alone |

The two Sudo Bad Agents files are converted from the recordings with ffmpeg
(`ffmpeg -i in.wav -codec:a libmp3lame -q:a 2 out.mp3`); the lyrics timed to them are
`../sudo-bad-agents.vtt`, which the prompting session on the music page runs on.
