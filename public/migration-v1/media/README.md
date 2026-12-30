# Media of the ASCII garden

`share.png` is the picture of the link preview, 1200 × 1200.

The ASCII garden (`migration-v1/`) plays `elias2-1.mp3`: the new version of a 25-year-old MP3, with the original
in front. The original (99 bpm, pitch kept) is stretched so that its beats are those of `BEATS`, and its first 16 beats
are looped. The new version fades in from beat 8 to 28, and the loop fades out from beat 16 to 102. From beat 32 to 40,
where the new bass sets in, the loop loses its bass (below 220 Hz). After beat 102 it is the new version alone. Its beats and sung notes are in
`../migration-v1-score.js`, so replace the two together.
`elias2-loop.aac` is one round of that loop on its own, for the endless video: `../migration-v1-reel.js` puts its packets into the
video as they are. It is 370 packets of 1024 samples (48 kHz) long, cut out of a longer recording of the loop, so that the last one runs into the first,
with one packet before them that a decoder needs and nobody hears. The song itself has to have a constant bitrate: browsers
jump up to a second off in an MP3 with a variable one, and then nothing is on the beat.
`node scripts/make-seekable-mp3.js in.mp3 out.mp3` repacks a song that way, without a loss.
