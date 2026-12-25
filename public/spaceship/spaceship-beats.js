/* The beat grid of DIY Spaceship: when each beat falls in the song, in seconds. From the tempo
 * map of the song's lead vocal MIDI (Suno), shifted 0.28 s to where the drums are in the audio
 * (where the beats score highest against the music's onsets). The tempo drifts between about
 * 96 and 98 BPM, so a constant tempo would slide off the music within a few bars. No DOM. */

/** Seconds of each beat. Beat 3 is the first downbeat: bars start on beats 3, 7, 11, ... */
export const BEATS = [
  0.280, 0.890, 1.502, 2.116, 2.732, 3.349, 3.969, 4.591, 5.214, 5.838, 6.462, 7.086,
  7.708, 8.327, 8.943, 9.558, 10.171, 10.786, 11.403, 12.020, 12.639, 13.259, 13.881, 14.504,
  15.126, 15.749, 16.369, 16.989, 17.607, 18.225, 18.841, 19.455, 20.067, 20.678, 21.288, 21.901,
  22.515, 23.131, 23.750, 24.367, 24.984, 25.600, 26.215, 26.831, 27.446, 28.062, 28.677, 29.293,
  29.908, 30.523, 31.138, 31.751, 32.363, 32.973, 33.583, 34.193, 34.803, 35.414, 36.023, 36.632,
  37.241, 37.850, 38.459, 39.067, 39.675, 40.283, 40.892, 41.503, 42.116, 42.729, 43.345, 43.959,
  44.572, 45.183, 45.794, 46.404, 47.012, 47.620, 48.227, 48.835, 49.443, 50.051, 50.659, 51.267,
  51.875, 52.483, 53.092, 53.701, 54.309, 54.917, 55.525, 56.134, 56.742, 57.350, 57.959, 58.567,
  59.175, 59.782, 60.388, 60.994, 61.599, 62.204, 62.809, 63.413, 64.018, 64.622, 65.227, 65.831,
  66.436, 67.040, 67.646, 68.252, 68.859, 69.465, 70.072, 70.679, 71.286, 71.893, 72.499, 73.106,
  73.713, 74.319, 74.925, 75.532, 76.139, 76.745, 77.351, 77.957, 78.562, 79.167, 79.772, 80.378,
  80.983, 81.589, 82.195, 82.801, 83.407, 84.012, 84.618, 85.223, 85.829, 86.434, 87.038, 87.642,
  88.245, 88.848, 89.452, 90.056, 90.661, 91.267, 91.873, 92.478, 93.081, 93.683, 94.286, 94.890,
  95.495, 96.101, 96.707, 97.314, 97.920, 98.525, 99.128, 99.730, 100.332, 100.934, 101.536, 102.139,
  102.741, 103.344, 103.949, 104.553, 105.157, 105.761, 106.365, 106.969, 107.570, 108.170, 108.768, 109.366,
  109.969, 110.576, 111.189, 111.810, 112.437, 113.071, 113.712, 114.352, 114.993, 115.634, 116.274, 116.915,
  117.556, 118.196, 118.837, 119.476, 120.111, 120.743, 121.369, 121.991, 122.608, 123.220, 123.827, 124.430,
  125.027, 125.625, 126.222, 126.820, 127.417, 128.015,
];
export const DOWNBEAT_PHASE = 3;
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
