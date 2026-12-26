/* The beat grid of DIY Spaceship: when each beat falls in the song, in seconds. From the tempo
 * map of the song's lead vocal MIDI (Suno), shifted 0.27 s to where the drums are in the audio
 * (where the beats score highest against the music's onsets). It runs at 98 BPM, and starts at
 * the beat before the first bar. No DOM. */

/** Seconds of each beat. Beat 1 is the first downbeat: bars start on beats 1, 5, 9, ... (where the crashes are). */
export const BEATS = [
  0.270, 0.882, 1.494, 2.107, 2.719, 3.331, 3.943, 4.556, 5.168, 5.780, 6.392, 7.005,
  7.617, 8.229, 8.841, 9.454, 10.066, 10.678, 11.290, 11.903, 12.515, 13.127, 13.739, 14.352,
  14.964, 15.576, 16.188, 16.801, 17.413, 18.025, 18.637, 19.250, 19.862, 20.474, 21.086, 21.699,
  22.311, 22.923, 23.535, 24.147, 24.760, 25.372, 25.984, 26.596, 27.209, 27.821, 28.433, 29.045,
  29.658, 30.270, 30.882, 31.494, 32.107, 32.719, 33.331, 33.943, 34.556, 35.168, 35.780, 36.392,
  37.005, 37.617, 38.229, 38.841, 39.454, 40.066, 40.678, 41.290, 41.903, 42.515, 43.127, 43.739,
  44.352, 44.964, 45.576, 46.188, 46.801, 47.413, 48.025, 48.637, 49.250, 49.862, 50.474, 51.086,
  51.699, 52.311, 52.923, 53.535, 54.147, 54.760, 55.372, 55.984, 56.596, 57.209, 57.821, 58.433,
  59.045, 59.658, 60.270, 60.882, 61.494, 62.107, 62.719, 63.331, 63.943, 64.556, 65.168, 65.780,
  66.392, 67.005, 67.617, 68.229, 68.841, 69.454, 70.066, 70.678, 71.290, 71.903, 72.515, 73.127,
  73.739, 74.352, 74.964, 75.576, 76.188, 76.801, 77.413, 78.025, 78.637, 79.250, 79.862, 80.474,
  81.086, 81.699, 82.311, 82.923, 83.535, 84.147, 84.760, 85.372, 85.984, 86.596, 87.209, 87.821,
  88.433, 89.045, 89.658, 90.270, 90.882, 91.494, 92.107, 92.719, 93.331, 93.943, 94.556, 95.168,
  95.780, 96.392, 97.005, 97.617, 98.229, 98.841, 99.454, 100.066, 100.678, 101.290, 101.903, 102.515,
  103.127, 103.739,
];
export const DOWNBEAT_PHASE = 1;
export const BEATS_PER_BAR = 4;

/**
 * Where a time falls on the grid, in beats (fractional). Before the first beat and after the
 * last one, the nearest beat's length goes on.
 * @param {number} time seconds into the song
 */
export function beatAt(time) {
  const last = BEATS.length - 1;
  if (time <= BEATS[0]) return (time - BEATS[0]) / (BEATS[1] - BEATS[0]);
  if (time >= BEATS[last]) return last + (time - BEATS[last]) / (BEATS[last] - BEATS[last - 1]);
  let lo = 0;
  let hi = last;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (BEATS[mid] <= time) lo = mid;
    else hi = mid;
  }
  return lo + (time - BEATS[lo]) / (BEATS[lo + 1] - BEATS[lo]);
}

/**
 * The time of a point on the grid, in beats (fractional).
 * @param {number} beat
 */
export function timeOfBeat(beat) {
  const last = BEATS.length - 1;
  const i = Math.max(0, Math.min(last - 1, Math.floor(beat)));
  return BEATS[i] + (beat - i) * (BEATS[i + 1] - BEATS[i]);
}
