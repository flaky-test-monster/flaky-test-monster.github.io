/**
 * The controls the music pages' players share: play and pause, stop, and full screen. The
 * karaoke video (music-video.js) and the Sudo Bad Agents session (music-agents.js) each use them
 * with their own media element, stage and buttons.
 */

/**
 * Plays the media, or pauses it while it plays.
 * @param {HTMLMediaElement} media
 */
export function togglePlay(media) {
  if (media.paused || media.ended) media.play().catch(() => {});
  else media.pause();
}

/**
 * Stops the media, goes back to its start and redraws the player. Stop is then disabled, so
 * keyboard focus moves on to Play instead of falling back to the top of the page.
 * @param {HTMLMediaElement} media
 * @param {{ play: HTMLElement, stop: HTMLElement }} buttons
 * @param {() => void} render
 */
export function stop(media, buttons, render) {
  const hadFocus = document.activeElement === buttons.stop;
  media.pause();
  media.currentTime = 0;
  render();
  if (hadFocus) buttons.play.focus();
}

/**
 * Full screen for the whole stage, so what is drawn over the media and the controls stay with
 * it; or, where elements cannot go full screen (the iPhone), the video's own player.
 * @param {HTMLElement} stage
 * @param {HTMLMediaElement} media
 */
export function fullscreen(stage, media) {
  if (document.fullscreenElement) document.exitFullscreen();
  else if (stage.requestFullscreen) stage.requestFullscreen().catch(() => {});
  else media.webkitEnterFullscreen?.();
}

/**
 * Whether full screen is possible at all: for an element, or in the video's own player.
 * @param {HTMLMediaElement} media
 */
export function canFullscreen(media) {
  return Boolean(document.fullscreenEnabled || media.webkitEnterFullscreen);
}
