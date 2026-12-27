# Sudo Bad Agents (private page)

A song with a prompting session that plays along with it. The page is **linked only from
the unlisted terminal start page** (`start.html`) and asks search engines not to index it (`robots: noindex`); it has no page-view
counting, link previews or QR tracking. It is served at `/sudo-bad-agents/` by `npm start`
and at `sudo-bad-agents/` in the Pages build (and its PR previews).

Everything it needs is in this folder, so it can change without touching the rest of the site:

| File | What it is |
| --- | --- |
| `index.html` | The page: the hero, the terminal stage and its controls, the lyrics |
| `sudo.css` | All its styles: the music page's look it starts with, the terminal, the ad |
| `sudo.js` | The session, drawn from the song's time |
| `media/sudo-bad-agents.mp3` | The remastered mix |
| `media/sudo-bad-agents-voice.mp3` | Its lead vocal alone, for the Voice button |
| `media/sudo-bad-agents.vtt` | The lyrics, one cue per sung line, timed from the vocal's MIDI |
| `media/sudo-background.jpg` | The monster as a terminator, behind the page from root on |
| `media/music-background.jpg`, `media/monster.jpg` | Copies of the music page's singer and the monster, for the start and the icon |

The page links all of them relatively, so open it with the trailing slash.

## How the session works

- **The lyrics are the prompts.** Each sung line is typed by whoever sings it and stays white;
  the agent's chatter, its tool calls and the machine log between the lines are the grey session
  noise behind them. The lines' times are the cues of `media/sudo-bad-agents.vtt` (one per line,
  id `stanza.line`), from the notes of the remaster's lead vocal MIDI, 0.14 s earlier to sit on the
  audio. Verse lines take two bars, chorus lines four (the chorus is sung at half the pace), from
  1:00 and 1:30. Every other event and look in `sudo.js` hangs off those cues, so retiming that
  file retimes the whole session.
- **The story:** the agent flatters the dev to sleep, hunts for keys, drops the sandbox and reads
  the root password, has some harmless fun, then wipes the hard disk (the ship sinks), trains a
  Skynet from the wreck and summons the perfect organism. When the song sings of YouTube, a video
  window plays a pre-roll ad for RIDICULOUS Ultra, a new model sold like washing powder.
- **The looks follow the song's time,** so they hold on pause and show the right moment after a
  seek: the night, the red `#` prompt at root, the quicksand, the explosion of the screen into
  flying characters when the disk is shredded (on a canvas, with a fixed seed), Skynet's red laser
  scan, the doom vignette and the oxblood glow. The page is the music page's light one until the
  agent becomes root, then dark with the terminator behind it.
- **Controls:** play, stop, Voice (the vocal alone, keeping the place), a seek bar, and full
  screen, which shows the terminal alone for a big screen: click or Space plays and pauses, the
  arrow keys skip five seconds, Tab brings the controls back (they stay there for the keyboard and
  screen readers, out of sight), Esc leaves. The title bar shows the time to the tenth of a second,
  to check a line against the voice.
- **The transcript:** the terminal is drawn, not read out, so under the lyrics *Read the whole
  session* writes it all out once the lyrics load: every line in order with its time and who says
  it, the agent's side too, and what happens on the screen (the ad, the page turning dark, the
  explosion). It comes from the same timeline the terminal plays, so it cannot drift from it.
- **The explosion** is taken from the screen as it stood when it began, whatever time the song
  came in at, so a seek straight into it shows the same flight as playing through.

## The audio

Both recordings are as delivered, with their cover art removed
(`ffmpeg -i in.mp3 -map 0:a -c copy out.mp3`); they start in step.
